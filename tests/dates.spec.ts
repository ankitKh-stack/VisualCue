import { readdir, readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { buildSite, sampleProject, useSite } from './site.ts';

let github: Server;
const key = 'sample-key-1234';
const env: Record<string, string> = { LAST_PUSH_KEY: key };
const expiredKeyEnv: Record<string, string> = { LAST_PUSH_KEY: 'expired-key-1234' };

// Stands in for GitHub: Hidden_Kite is private, so only the right key can see it.
test.beforeAll(async () => {
  github = createServer((request, response) => {
    const sent = request.headers.authorization;
    const answer = (status: number, body: string) => response.writeHead(status).end(body);
    if (sent && sent !== `Bearer ${key}`) return answer(401, '{"message":"Bad credentials"}');
    switch (request.url) {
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
  github.closeAllConnections();
  github.close();
});

const open = sampleProject({ name: 'Open', repo: 'sam-sample/open-kite', showCodeLink: true });
const closed = sampleProject({ name: 'Closed', repo: 'sam-sample/Hidden_Kite' });
const date = (page: Page, name: string) => page.getByRole('region', { name }).getByText('Last worked on');

async function expectNoSecrets(site: { dist: string; output: string }) {
  const secrets = /hidden_|[a-z]+-key-1234/i;
  expect(site.output).not.toMatch(secrets);
  const files = await readdir(site.dist, { recursive: true, withFileTypes: true });
  expect(files.some((file) => file.name === 'index.html')).toBe(true);
  for (const file of files) {
    if (file.isFile()) expect(await readFile(join(file.parentPath, file.name), 'latin1')).not.toMatch(secrets);
  }
}

test.describe('with a working key', () => {
  const failing = ['Down', 'Empty', 'Garbled', 'Silent'];
  const site = useSite({
    env,
    projects: {
      open,
      closed,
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
