import { expect, test } from '@playwright/test';
import { sampleProject, useSite } from './site.ts';

const site = useSite({
  projects: {
    kite: sampleProject({
      name: 'Paper Kite',
      summary: 'Folds itself.',
      status: 'Shipped',
      milestones: [
        { name: 'First flight', done: true },
        { name: 'Night flight', done: false },
      ],
    }),
  },
});

test('a Project file becomes a section with its name, summary, Status and Milestones', async ({ page }) => {
  await page.goto(site.url);
  const section = page.getByRole('region', { name: 'Paper Kite' });
  await expect(section.getByRole('heading', { name: 'Paper Kite' })).toBeVisible();
  await expect(section.getByText('Folds itself.')).toBeVisible();
  await expect(section.getByText('Shipped', { exact: true })).toBeVisible();
  await expect(section.getByRole('listitem')).toHaveCount(2);
});

test('Milestones are shown and announced as done or not done', async ({ page }) => {
  await page.goto(site.url);
  await expect(page.getByRole('region', { name: 'Paper Kite' }).getByRole('list')).toMatchAriaSnapshot(`
    - list:
      - listitem: "Done: First flight"
      - listitem: "Not done: Night flight"
  `);
  await expect(page.getByText('Not done:')).toBeVisible();
});
