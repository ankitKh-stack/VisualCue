import { expect, test } from '@playwright/test';
import { expectNowhere, sampleProject, useSite } from './site.ts';

const site = useSite({
  projects: {
    open: sampleProject({ name: 'Open', repo: 'sam-sample/open-kite', showCodeLink: true }),
    // Its summary only resembles the repo name, which is fine.
    closed: sampleProject({ name: 'Closed', summary: 'A hidden kite, or hidden-kite.', repo: 'sam-sample/Hidden_Kite' }),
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

test('the repo name of a private Project is nowhere in the built files or the build log', () =>
  expectNowhere(site, /hidden_kite/i));
