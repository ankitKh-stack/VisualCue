import { expect, test } from '@playwright/test';
import { sampleProject, useSite } from './site.ts';

const video = 'not a real video '.repeat(500); // big enough to stay a file of its own

const site = useSite({
  media: { 'flight.mp4': video },
  projects: {
    kite: sampleProject({
      name: 'Paper Kite',
      summary: 'Folds itself.',
      problem: 'Kites take too long to fold.',
      madeWith: 'Paper, string',
      role: 'Designed and folded it alone.',
      hardestDecision: 'Leaving out the tail.',
      liveLink: 'https://example.com/kite',
      status: 'Shipped',
      milestones: [
        { name: 'First flight', done: true },
        { name: 'Night flight', done: false },
      ],
      background: '#401020',
      text: '#ffeedd',
      picture: { file: 'sample.svg', description: 'Drawing of a kite' },
    }),
    lantern: sampleProject({
      name: 'Paper Lantern',
      role: null,
      hardestDecision: '',
      liveLink: undefined,
      picture: { file: 'flight.mp4', description: 'A lantern rising' },
    }),
  },
});

test('a Project file becomes a section with everything it says', async ({ page }) => {
  await page.goto(site.url);
  const section = page.getByRole('region', { name: 'Paper Kite' });
  await expect(section.getByRole('heading', { name: 'Paper Kite' })).toBeVisible();
  for (const text of [
    'Folds itself.',
    'Kites take too long to fold.',
    'Designed and folded it alone.',
    'Leaving out the tail.',
  ]) {
    await expect(section.getByText(text)).toBeVisible();
  }
  await expect(section.getByText('Paper, string')).toBeVisible();
  await expect(section.getByText('Shipped', { exact: true })).toBeVisible();
  await expect(section.getByRole('listitem')).toHaveCount(2);
  await expect(section.getByRole('link', { name: 'live' })).toHaveAttribute('href', 'https://example.com/kite');
});

test('role, hardest decision and live link are left out when empty', async ({ page }) => {
  await page.goto(site.url);
  const section = page.getByRole('region', { name: 'Paper Lantern' });
  await expect(section).toBeVisible();
  await expect(section.getByText(/role|hardest decision/i)).toHaveCount(0);
  await expect(section.getByRole('link')).toHaveCount(0);
});

test('Milestones are shown and announced as done or not done', async ({ page }) => {
  await page.goto(site.url);
  await expect(page.getByRole('region', { name: 'Paper Kite' }).getByRole('list')).toMatchAriaSnapshot(`
    - list:
      - listitem: "Done: First flight"
      - listitem: "Not done: Night flight"
  `);
  await expect(page.getByText('Not done: Night flight')).toBeVisible();
});

test('a picture loads and has its description', async ({ page }) => {
  await page.goto(site.url);
  const picture = page.getByRole('img', { name: 'Drawing of a kite' });
  await picture.scrollIntoViewIfNeeded();
  await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(40);
});

test('a video has controls, its description and a file that loads', async ({ page }) => {
  await page.goto(site.url);
  const player = page.getByLabel('A lantern rising');
  await expect(player).toHaveJSProperty('controls', true);
  const src = await player.evaluate((element: HTMLVideoElement) => element.src);
  expect(new URL(src).pathname).toMatch(/^\/VisualCue\//);
  const response = await page.request.get(src);
  expect(await response.text()).toBe(video);
});

test("a section takes its Project's colours, links included", async ({ page }) => {
  await page.goto(site.url);
  const section = page.getByRole('region', { name: 'Paper Kite' });
  await expect(section).toHaveCSS('background-color', 'rgb(64, 16, 32)');
  await expect(section).toHaveCSS('color', 'rgb(255, 238, 221)');
  await expect(section.getByRole('link').first()).toHaveCSS('color', 'rgb(255, 238, 221)');
});

test("each section has its own address, taken from its file's name", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 300 });
  await page.goto(`${site.url}#kite`);
  await expect(page.getByRole('heading', { name: 'Paper Kite' })).toBeInViewport();
  await page.goto(`${site.url}#lantern`);
  await expect(page.getByRole('heading', { name: 'Paper Lantern' })).toBeInViewport();
});
