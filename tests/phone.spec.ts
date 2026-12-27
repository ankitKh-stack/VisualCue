import { expect, test, type Page } from '@playwright/test';
import { sampleProject, useSite } from './site.ts';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const long = 'Pneumonoultramicroscopicsilicovolcanoconiosis';
const all = [
  { id: 'one', name: 'Sample Number One', background: '#0f3d3a', text: '#dff5ee', status: 'Building', nextStep: 'Cut the paper.' },
  { id: 'two', name: 'Two', background: '#f0c419', text: '#201a00', status: 'Building', nextStep: 'Fold the wings.' },
  { id: 'three', name: long, background: '#b3261e', text: '#fff1ec', status: 'Shipped', problem: long, madeWith: long, liveLink: 'https://example.com/' },
  { id: 'four', name: 'Backend Sample Four', background: '#dfe4e8', text: '#16202a', status: 'Paused', pausedReason: 'Out of paper.', repo: 'sam-sample/four', showCodeLink: true },
  // As short as a section can be, and last, so it cannot scroll to the top of the screen.
  { id: 'five', name: 'Five', background: '#1d4f91', text: '#e4eefa', status: 'Idea', milestones: undefined, picture: { file: 'flat.svg', description: 'A flat drawing' } },
];
const projects = (some: typeof all) =>
  Object.fromEntries(some.map(({ id, ...fields }, order) => [id, sampleProject({ nextStep: undefined, ...fields, order })]));
const media = { 'flat.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="40" viewBox="0 0 400 40"><rect width="400" height="40"/></svg>' };
const site = useSite({ projects: projects(all), media });

const list = (page: Page) => page.getByRole('navigation', { name: 'Projects' });
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16)).join(', ')})`;

async function expectColours(page: Page, { background, text }: (typeof all)[number]) {
  await expect(page.locator('body')).toHaveCSS('background-color', rgb(background));
  await expect(page.locator('body')).toHaveCSS('color', rgb(text));
}

test('the page opens with only the Projects being built and their Next Steps, once', async ({ page }) => {
  await page.goto(site.url);
  const items = list(page).getByRole('listitem');
  await expect(items).toHaveText([/^\s*Sample Number One\s*Next: Cut the paper\.\s*$/, /^\s*Two\s*Next: Fold the wings\.\s*$/]);
  for (const item of await items.all()) await expect(item).toBeInViewport({ ratio: 1 });
  await page.getByRole('region', { name: 'Five' }).scrollIntoViewIfNeeded();
  await expect(items.first()).not.toBeInViewport();
});

test.describe('when nothing is being built', () => {
  const idle = useSite({ projects: projects(all.slice(2)), media });

  test('there is no empty list on a phone, and the first Project follows the header', async ({ page }) => {
    await page.goto(idle.url);
    await expect(page.getByRole('heading', { name: long })).toBeInViewport();
    await expect(page.getByRole('navigation')).toHaveCount(0);
  });

  test('a wide screen still lists every Project', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 680 });
    await page.goto(idle.url);
    await expect(list(page).getByRole('link')).toHaveCount(3);
  });
});

test('tapping a name in the list goes to that Project', async ({ page }) => {
  await page.goto(site.url);
  await list(page).getByRole('link', { name: 'Two' }).tap();
  await expect(page).toHaveURL(`${site.url}#two`);
  await expect.poll(async () => Math.abs(Math.round((await page.getByRole('region', { name: 'Two' }).boundingBox())!.y))).toBe(0);
  await expectColours(page, all[1]);
});

test('every Project shows its name as a heading, and the page takes its colours as it is reached', async ({ page }) => {
  await page.goto(site.url);
  await expectColours(page, all[0]);
  for (const project of [...all, all[2], all[0]]) {
    const section = page.getByRole('region', { name: project.name });
    // As far as the page can scroll: the last sections may stop short of the top.
    await section.evaluate((element) => element.scrollIntoView({ behavior: 'instant' }));
    const heading = section.getByRole('heading', { name: project.name });
    await expect(heading).toBeInViewport({ ratio: 1 });
    expect((await heading.boundingBox())!.height).toBeGreaterThan(20);
    await expectColours(page, project);
  }
});

test('nothing is cut off and there is no sideways scrolling', async ({ page }) => {
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 568 });
    await page.goto(site.url);
    await page.evaluate(() => document.fonts.ready);
    const outside = await page.evaluate(() => {
      const wide = document.documentElement.clientWidth;
      const range = document.createRange();
      return [...document.querySelectorAll('body, body *:not(script)')]
        .filter((element) => {
          range.selectNodeContents(element); // the text itself, which may be wider than its box
          return [element.getBoundingClientRect(), range.getBoundingClientRect()].some(({ left, right }) => left < 0 || right > wide + 0.5);
        })
        .map(({ tagName, textContent }) => `${tagName} ${textContent!.trim().slice(0, 40)}`);
    });
    expect(outside, `at ${width} wide`).toEqual([]);
    const spare = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(spare, `at ${width} wide`).toBe(0);
  }
});

test('names and links are large enough to tap, and do not overlap', async ({ page }) => {
  await page.goto(site.url);
  const links = await page.getByRole('link').all();
  expect(links).toHaveLength(5); // GitHub, two names, See it live, View the code
  let bottom = 0;
  for (const link of links) {
    const { y, width, height } = (await link.boundingBox())!;
    expect(height, (await link.textContent())!).toBeGreaterThanOrEqual(44);
    expect(width, (await link.textContent())!).toBeGreaterThanOrEqual(44);
    expect(y, (await link.textContent())!).toBeGreaterThanOrEqual(bottom);
    bottom = y + height;
  }
});

test('headings run Owner, Project, details, on a phone and on a wide screen', async ({ page }) => {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 680 });
    await page.goto(site.url);
    const headings = page.getByRole('heading');
    await expect(headings.first()).toHaveText('Sam Sample');
    const levels = await headings.evaluateAll((all) => all.map(({ tagName }) => tagName).join(' '));
    expect(levels, `at ${width} wide`).toMatch(/^H1( H2( H3)+){5}$/);
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(all.map(({ name }) => name));
  }
});

test.describe('with scripts turned off', () => {
  test.use({ javaScriptEnabled: false });

  test("each Project's colour reaches both edges of the screen, with its text set in from them", async ({ page }) => {
    await page.goto(site.url);
    for (const { name, background } of all) {
      const section = page.getByRole('region', { name });
      await expect(section).toHaveCSS('background-color', rgb(background));
      expect(await section.boundingBox()).toMatchObject({ x: 0, width: 390 });
      expect((await section.getByRole('heading', { name }).boundingBox())!.x).toBeGreaterThanOrEqual(16);
    }
    await list(page).getByRole('link', { name: 'Two' }).tap();
    await expect(page.getByRole('heading', { name: 'Two' })).toBeInViewport();
  });
});
