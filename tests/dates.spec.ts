import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { buildSite, expectNowhere, sampleProject, useSite } from './site.ts';

let github: Server;
let elsewhere: Server;
let askedElsewhere = 0;
const key = 'sample-key-1234';
const env: Record<string, string> = { LAST_PUSH_KEY: key };
const expiredKeyEnv: Record<string, string> = { LAST_PUSH_KEY: 'expired-key-1234' };

// Stands in for GitHub: Hidden_Kite is private, so only the right key can see it.
test.beforeAll(async () => {
  elsewhere = createServer((_, response) => {
    askedElsewhere++;
    response.end('{"pushed_at":"2026-01-02T03:04:05Z"}');
  });
  await new Promise<void>((ready) => elsewhere.listen(0, '127.0.0.1', ready));
  github = createServer((request, response) => {
    const sent = request.headers.authorization;
    const answer = (status: number, body: string) => response.writeHead(status).end(body);
    if (sent && sent !== `Bearer ${key}`) return answer(401, '{"message":"Bad credentials"}');
    const redirect = (status: number, location: string) => response.writeHead(status, { location }).end('{}');
    switch (request.url) {
      case '/repos/sam-sample/Hidden_Renamed':
        return redirect(301, `http://${request.headers.host}/repositories/7`);
      case '/repositories/7':
        return redirect(307, '/repositories/8');
      case '/repositories/8':
        return sent ? answer(200, '{"pushed_at":"2026-05-06T07:08:09Z"}') : answer(404, '{}');
      case '/repos/sam-sample/Hidden_Elsewhere':
        return redirect(301, `http://127.0.0.1:${(elsewhere.address() as AddressInfo).port}/repositories/7`);
      case '/repos/sam-sample/Hidden_Loop':
        return redirect(301, request.url);
      case '/repos/sam-sample/open-kite':
        return answer(200, '{"pushed_at":"2026-03-04T23:30:00Z"}');
      case '/repos/sam-sample/Hidden_Kite':
        return sent ? answer(200, '{"pushed_at":"2026-01-02T03:04:05Z"}') : answer(404, '{}');
      case '/repos/sam-sample/Hidden_Down':
        return answer(500, '{}');
      case '/repos/sam-sample/Hidden_Empty':
        return answer(200, '{"pushed_at":null}');
      case '/repos/sam-sample/Hidden_Garbled':
        return answer(200, 'Hidden_Garbled is not JSON');
      case '/repos/sam-sample/Hidden_Silent':
        return; // never answers
      default:
        return answer(404, '{}');
    }
  });
  await new Promise<void>((ready) => github.listen(0, '127.0.0.1', ready));
  const address = `http://127.0.0.1:${(github.address() as AddressInfo).port}`;
  env.GITHUB_API_URL = expiredKeyEnv.GITHUB_API_URL = address;
});
test.afterAll(() => {
  for (const server of [github, elsewhere]) {
    server.closeAllConnections();
    server.close();
  }
});

const open = sampleProject({ name: 'Open', repo: 'sam-sample/open-kite', showCodeLink: true });
const closed = sampleProject({ name: 'Closed', repo: 'sam-sample/Hidden_Kite' });
const date = (page: Page, name: string) => page.getByRole('region', { name }).getByText('Last worked on');

const expectNoSecrets = (site: { dist: string; output: string }) => expectNowhere(site, /hidden_|[a-z]+-key-1234/i);

test.describe('with a working key', () => {
  const failing = ['Down', 'Empty', 'Garbled', 'Silent', 'Elsewhere', 'Loop'];
  const site = useSite({
    env,
    projects: {
      open,
      closed,
      renamed: sampleProject({ name: 'Renamed', repo: 'sam-sample/Hidden_Renamed' }),
      none: sampleProject({ name: 'No repo' }),
      ...Object.fromEntries(
        failing.map((name) => [
          `kite-${name.toLowerCase()}`,
          sampleProject({ name, repo: `sam-sample/Hidden_${name}` }),
        ]),
      ),
    },
  });

  test('a Project with a repo shows the date of its latest push', async ({ page }) => {
    await page.goto(site.url);
    await expect(date(page, 'Open')).toHaveText('Last worked on 4 March 2026');
    await expect(date(page, 'Closed')).toHaveText('Last worked on 2 January 2026');
  });

  test('a Project whose repo was renamed or moved still shows its date', async ({ page }) => {
    await page.goto(site.url);
    await expect(date(page, 'Renamed')).toHaveText('Last worked on 6 May 2026');
  });

  test('a redirect to another address is not followed, so the key stays with GitHub', () => {
    expect(askedElsewhere).toBe(0);
  });

  test('a Project without a repo shows no date', async ({ page }) => {
    await page.goto(site.url);
    await expect(page.getByRole('region', { name: 'No repo' })).toBeVisible();
    await expect(date(page, 'No repo')).toHaveCount(0);
    expect(site.output).not.toContain('none.yaml');
  });

  for (const name of failing) {
    test(`a lookup that fails (${name}) leaves the date out and logs a warning`, async ({ page }) => {
      await page.goto(site.url);
      await expect(page.getByRole('region', { name })).toBeVisible();
      await expect(date(page, name)).toHaveCount(0);
      expect(site.output).toContain(`kite-${name.toLowerCase()}.yaml: no "last worked on" date`);
    });
  }

  test('the key and private repo names are nowhere in the built files or the build log', () => expectNoSecrets(site));
});

test.describe('with an expired key', () => {
  const site = useSite({ env: expiredKeyEnv, projects: { open, closed } });

  test('only private Projects lose their date, with a warning', async ({ page }) => {
    await page.goto(site.url);
    await expect(date(page, 'Open')).toHaveText('Last worked on 4 March 2026');
    await expect(page.getByRole('region', { name: 'Closed' })).toBeVisible();
    await expect(date(page, 'Closed')).toHaveCount(0);
    expect(site.output).toContain('closed.yaml: no "last worked on" date');
    await expectNoSecrets(site);
  });
});

test('a key pasted with a line break in it is not printed', async () => {
  const site = await buildSite({ env: { ...env, LAST_PUSH_KEY: 'broken\nother-key-1234' }, projects: { closed } });
  expect(site.ok, site.output).toBe(true);
  expect(site.output).toContain('closed.yaml: no "last worked on" date');
  await expectNoSecrets(site);
});

test('a sample build never asks the real GitHub, unless a test says otherwise', async () => {
  // This repo is real and public, so a date here means the build used the network.
  const { ok, output, dist } = await buildSite({
    projects: { real: sampleProject({ repo: 'withastro/astro', showCodeLink: true }) },
  });
  expect(ok, output).toBe(true);
  expect(output).toContain('real.yaml: no "last worked on" date');
  expect(await readFile(join(dist, 'index.html'), 'utf8')).not.toContain('Last worked on');
});
