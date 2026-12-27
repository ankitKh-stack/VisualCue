// Builds the whole site from sample content and serves it the way GitHub Pages does.
// Each build has its own folder and port, so test files and worktrees can run at the same time.
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, resolve, sep } from 'node:path';
import { expect, test } from '@playwright/test';

const repo = resolve(import.meta.dirname, '..');

type Fields = Record<string, unknown>;
type Content = {
  /** Project files by name, without the extension. */
  projects: Record<string, Fields>;
  /** Extra pictures and videos beside the Project files, by full name. `sample.svg` is always there. */
  media?: Record<string, string>;
  owner?: Fields;
  /** Extra environment variables for the build. */
  env?: Record<string, string>;
};

export const sampleOwner = {
  name: 'Sam Sample',
  line: 'I make sample things.',
  github: 'https://github.com/sam-sample',
};

export const sampleSvg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30" viewBox="0 0 40 30"><rect width="40" height="30"/></svg>';

/** A valid Project. Override a field, or set it to undefined to leave it out. */
export const sampleProject = (overrides: Fields = {}): Fields => ({
  name: 'Sample Project',
  summary: 'A sample for the tests.',
  problem: 'There was nothing to test with.',
  madeWith: 'Paper',
  status: 'Building',
  order: 1,
  nextStep: 'Ship the sample.',
  milestones: [
    { name: 'Plan it', done: true },
    { name: 'Ship it', done: false },
  ],
  background: '#103050',
  text: '#ffffff',
  picture: { file: 'sample.svg', description: 'A sample drawing' },
  ...overrides,
});

// Keeps every sample build off the network: nothing listens at this address.
const offline = {
  GITHUB_API_URL: 'http://127.0.0.1:9',
  GITHUB_TOKEN: '',
  LAST_PUSH_KEY: '',
  ASTRO_TELEMETRY_DISABLED: '1',
};

export async function buildSite({ projects, media, owner = sampleOwner, env }: Content) {
  // Playwright empties test-results at the start of every run.
  await mkdir(join(repo, 'test-results'), { recursive: true });
  const root = await mkdtemp(join(repo, 'test-results', 'site-'));
  await mkdir(join(root, 'content', 'projects'), { recursive: true });
  // JSON is valid YAML
  await writeFile(join(root, 'content', 'owner.yaml'), JSON.stringify(owner));
  for (const [file, fields] of Object.entries(projects)) {
    await writeFile(join(root, 'content', 'projects', `${file}.yaml`), JSON.stringify(fields));
  }
  for (const [file, body] of Object.entries({ 'sample.svg': sampleSvg, ...media })) {
    await writeFile(join(root, 'content', 'projects', file), body);
  }

  const child = spawn(
    process.execPath,
    [join(repo, 'node_modules/astro/bin/astro.mjs'), 'build', '--root', root, '--config', '../../astro.config.mjs'],
    { cwd: repo, env: { ...process.env, ...offline, NO_COLOR: '1', FORCE_COLOR: '0', ...env } },
  );
  let output = '';
  child.stdout.on('data', (chunk) => (output += chunk));
  child.stderr.on('data', (chunk) => (output += chunk));
  const code = await new Promise((done, fail) => child.on('close', done).on('error', fail));
  return { ok: code === 0, output, dist: join(root, 'dist') };
}

/** Checks the build log, and the name and contents of every built file. */
export async function expectNowhere(site: { dist: string; output: string }, secret: RegExp) {
  expect(site.output).not.toMatch(secret);
  const files = await readdir(site.dist, { recursive: true, withFileTypes: true });
  expect(files.some((file) => file.name === 'index.html')).toBe(true);
  for (const file of files) {
    expect(file.name).not.toMatch(secret);
    if (file.isFile()) expect(await readFile(join(file.parentPath, file.name), 'latin1')).not.toMatch(secret);
  }
}

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
};

async function serve(dist: string) {
  const server = createServer(async (request, response) => {
    let path = decodeURIComponent(new URL(request.url!, 'http://localhost').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = join(dist, path.replace(/^\/VisualCue\//, ''));
    try {
      if (!path.startsWith('/VisualCue/') || !file.startsWith(dist + sep)) throw new Error('outside the site');
      const body = await readFile(file);
      response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  return server;
}

/** Call at the top of a test file or describe block. `site.url` is ready inside its tests. */
export function useSite(content: Content) {
  const site = { url: '', dist: '', output: '' };
  let server: Server | undefined;
  test.beforeAll(async () => {
    const built = await buildSite(content);
    if (!built.ok) throw new Error(`The sample site did not build:\n${built.output}`);
    server = await serve(built.dist);
    const { port } = server.address() as AddressInfo;
    Object.assign(site, built, { url: `http://127.0.0.1:${port}/VisualCue/` });
  });
  test.afterAll(() => {
    server?.closeAllConnections();
    server?.close();
  });
  return site;
}
