import { expect, test } from '@playwright/test';
import { sampleOwner, sampleProject, useSite } from './site.ts';

const projects = { sample: sampleProject() };

test.describe('with only a GitHub address', () => {
  const site = useSite({ projects, owner: sampleOwner });

  test('the header says who the Owner is and links only to GitHub', async ({ page }) => {
    await page.goto(site.url);
    const header = page.getByRole('banner');
    await expect(header.getByRole('heading', { level: 1, name: 'Sam Sample' })).toBeVisible();
    await expect(header.getByText('I make sample things.')).toBeVisible();
    await expect(header.getByRole('link')).toHaveCount(1);
    await expect(header.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/sam-sample');
  });

  test('a shared link has a title and description', async ({ page }) => {
    await page.goto(site.url);
    await expect(page).toHaveTitle('Sam Sample | VisualCue');
    const meta = (key: string) => page.locator(`meta[name="${key}"], meta[property="${key}"]`);
    await expect(meta('description')).toHaveAttribute('content', 'I make sample things.');
    await expect(meta('og:title')).toHaveAttribute('content', 'Sam Sample | VisualCue');
    await expect(meta('og:description')).toHaveAttribute('content', 'I make sample things.');
    await expect(meta('og:type')).toHaveAttribute('content', 'website');
    await expect(meta('og:url')).toHaveAttribute('content', 'https://ankitkh-stack.github.io/VisualCue/');
  });
});

test.describe('with LinkedIn and resume addresses', () => {
  const site = useSite({
    projects,
    owner: { ...sampleOwner, linkedin: 'https://example.com/in/sam', resume: 'https://example.com/sam.pdf' },
  });

  test('the header links to them too', async ({ page }) => {
    await page.goto(site.url);
    const header = page.getByRole('banner');
    await expect(header.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute('href', 'https://example.com/in/sam');
    await expect(header.getByRole('link', { name: 'Resume' })).toHaveAttribute('href', 'https://example.com/sam.pdf');
  });
});
