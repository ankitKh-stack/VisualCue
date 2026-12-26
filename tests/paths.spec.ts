import { expect, test } from '@playwright/test';
import { sampleProject, useSite } from './site.ts';

const site = useSite({ projects: { sample: sampleProject() } });

test('the page and its assets load from under /VisualCue', async ({ page }) => {
  const loaded: { path: string; status: number }[] = [];
  page.on('response', (response) => {
    const { pathname } = new URL(response.url());
    if (pathname !== '/favicon.ico') loaded.push({ path: pathname, status: response.status() }); // Chrome asks for this itself
  });
  await page.goto(site.url, { waitUntil: 'networkidle' });

  expect(loaded.some(({ path }) => path.endsWith('.css'))).toBe(true);
  for (const { path, status } of loaded) {
    expect(path).toMatch(/^\/VisualCue\//);
    expect(status, path).toBe(200);
  }
});
