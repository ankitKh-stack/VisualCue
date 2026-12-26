import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { sampleProject, useSite } from './site.ts';

const site = useSite({
  projects: {
    open: sampleProject({ name: 'Open', repo: 'sam-sample/open-kite', showCodeLink: true }),
    closed: sampleProject({ name: 'Closed', repo: 'sam-sample/Hidden_Kite' }),
    none: sampleProject({ name: 'No repo' }),
  },
});

test('a code link appears only when it is turned on', async ({ page }) => {
  await page.goto(site.url);
  const open = page.getByRole('region', { name: 'Open' });
  await expect(open.getByRole('link', { name: 'code' })).toHaveAttribute(
    'href',
    'https://github.com/sam-sample/open-kite',
  );
  await expect(open.getByText('private')).toHaveCount(0);

  const closed = page.getByRole('region', { name: 'Closed' });
  await expect(closed.getByText('The code is private')).toBeVisible();
  await expect(closed.getByRole('link')).toHaveCount(0);
});

test('a Project without a repo says nothing about code', async ({ page }) => {
  await page.goto(site.url);
  await expect(page.getByRole('region', { name: 'No repo' }).getByText(/code/i)).toHaveCount(0);
});

test('the repo name of a private Project is nowhere in the built files or the build log', async () => {
  expect(site.output).not.toMatch(/hidden_kite/i);
  const files = await readdir(site.dist, { recursive: true, withFileTypes: true });
  expect(files.some((file) => file.name === 'index.html')).toBe(true);
  for (const file of files) {
    expect(file.name).not.toMatch(/hidden_kite/i);
    if (file.isFile()) expect(await readFile(join(file.parentPath, file.name), 'latin1')).not.toMatch(/hidden_kite/i);
  }
});
