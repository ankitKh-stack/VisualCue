import { expect, test } from '@playwright/test';
import { sampleProject, useSite } from './site.ts';

// File names run against the expected order, so that sorting by file cannot pass.
const site = useSite({
  projects: {
    a: sampleProject({ name: 'Idea two', status: 'Idea', order: 2, nextStep: undefined, milestones: undefined }),
    b: sampleProject({ name: 'Idea one', status: 'Idea', order: 1, nextStep: 'Sketch the idea.', milestones: [] }),
    c: sampleProject({
      name: 'Paused one',
      status: 'Paused',
      order: 1,
      nextStep: 'Hidden.',
      pausedReason: 'Out of paper.',
    }),
    d: sampleProject({
      name: 'Shipped one',
      status: 'Shipped',
      order: 1,
      nextStep: 'Hidden.',
      pausedReason: 'Out of glue.',
    }),
    e: sampleProject({ name: 'Building ten', order: 10, nextStep: 'Fold the wings.' }),
    f: sampleProject({ name: 'Building two', order: 2, nextStep: 'Cut the paper.' }),
  },
});

test('Projects run Building, Shipped, Paused, Idea, and by order number within each', async ({ page }) => {
  await page.goto(site.url);
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText([
    'Building two',
    'Building ten',
    'Shipped one',
    'Paused one',
    'Idea one',
    'Idea two',
  ]);
});

test('the Next Step shows for Building, and for an Idea that has one', async ({ page }) => {
  await page.goto(site.url);
  await expect(page.getByRole('region', { name: 'Building two' }).getByText('Cut the paper.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Idea one' }).getByText('Sketch the idea.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Idea two' }).getByText('Next Step')).toHaveCount(0);
});

test('Shipped and Paused never show a Next Step, and only Paused shows its reason', async ({ page }) => {
  await page.goto(site.url);
  await expect(page.getByText('Hidden.')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Paused one' }).getByText('Out of paper.')).toBeVisible();
  await expect(page.getByText('Out of glue.')).toHaveCount(0);
});

test('an Idea without Milestones has no Milestones heading', async ({ page }) => {
  await page.goto(site.url);
  await expect(page.getByRole('region', { name: /^Idea/ }).getByText('Milestones')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Paused one' }).getByText('Milestones')).toBeVisible();
});
