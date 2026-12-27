import { expect, test, type Page } from '@playwright/test';
import { expectColours, list, rgb } from './page.ts';
import { sampleProject, useSite } from './site.ts';

test.use({ viewport: { width: 1280, height: 680 } });

// Eight Projects in the launch mix: four Building, three Shipped, one Paused.
// Long names and Next Steps, so that the list is as tall as it is likely to get.
const long = 'Finish sending every finished sample to both of the places that asked for one.';
const kinds = {
  building: { status: 'Building' },
  shipped: { status: 'Shipped', nextStep: undefined },
  paused: { status: 'Paused', nextStep: undefined, pausedReason: 'Out of paper.', liveLink: 'https://example.com/' },
};
const all = [
  { id: 'one', name: 'Sample Number One', background: '#0f3d3a', text: '#dff5ee', nextStep: `One. ${long}`, ...kinds.building },
  { id: 'two', name: 'Two', background: '#f0c419', text: '#201a00', nextStep: `Two. ${long}`, ...kinds.building },
  { id: 'three', name: 'Backend Sample Three', background: '#b3261e', text: '#fff1ec', nextStep: `Three. ${long}`, ...kinds.building },
  { id: 'four', name: 'SampleFour', background: '#dfe4e8', text: '#16202a', nextStep: `Four. ${long}`, ...kinds.building },
  { id: 'five', name: 'Five Tracker', background: '#1d4f91', text: '#e4eefa', ...kinds.shipped },
  { id: 'six', name: 'Type-aware Sample Six', background: '#767676', text: '#ffffff', ...kinds.shipped },
  { id: 'seven', name: 'Seven for Samples', background: '#145c34', text: '#d9fbe5', ...kinds.shipped },
  { id: 'eight', name: 'Eight Tracker', background: '#6b3550', text: '#fbe6ee', ...kinds.paused },
];
const site = useSite({
  projects: Object.fromEntries(all.map(({ id, ...fields }, order) => [id, sampleProject({ ...fields, order })])),
});

async function expectCurrent(page: Page, project: (typeof all)[number]) {
  await expect(list(page).locator('[aria-current]')).toHaveText([project.name]);
  await expectColours(page, project);
}

test('the list names every Project, with the Next Step under each one being built', async ({ page }) => {
  await page.goto(site.url);
  await expect(list(page).getByRole('link')).toHaveText(all.map(({ name }) => name));
  await expect(list(page).getByRole('listitem')).toHaveText(
    all.map(({ name, nextStep }) => (nextStep ? new RegExp(`^\\s*${name}\\s*Next: ${nextStep}\\s*$`) : name)),
  );
});

test('scrolling to a Project makes it current: its name grows and the page takes its colours', async ({ page }) => {
  await page.goto(site.url);
  await expectCurrent(page, all[0]);
  const name = (index: number) => list(page).getByRole('link').nth(index);
  const size = (index: number) => name(index).evaluate((link) => parseFloat(getComputedStyle(link).fontSize));

  // Down past every Project, then back up.
  for (const index of [1, 2, 3, 4, 5, 6, 7, 3, 0]) {
    const section = page.getByRole('main').getByRole('region').nth(index);
    await section.evaluate((element) => element.scrollIntoView({ behavior: 'instant' }));
    await expectCurrent(page, all[index]);
    await expect.poll(() => size(index)).toBeGreaterThan(2 * (await size((index + 1) % 8)));
  }
});

test('clicking a name moves to that Project', async ({ page }) => {
  await page.goto(site.url);
  await list(page).getByRole('link', { name: 'Five Tracker' }).click();
  await expect(page).toHaveURL(`${site.url}#five`);
  await expect(page.getByRole('region', { name: 'Five Tracker' })).toBeInViewport({ ratio: 0.9 });
  await expectCurrent(page, all[4]);
});

test('an address for one Project opens there with its name current', async ({ page }) => {
  await page.goto(`${site.url}#six`);
  await expect(page.getByRole('region', { name: 'Type-aware Sample Six' })).toBeInViewport({ ratio: 0.9 });
  await expectCurrent(page, all[5]);
});

test('the whole list and every Next Step fit on one screen, whichever Project is current', async ({ page }) => {
  await page.goto(site.url);
  await page.evaluate(() => document.fonts.ready);
  const expectAllOnScreen = async () => {
    // Wait for the growing name to stop.
    await page.evaluate(() => Promise.all(document.getAnimations().map(({ finished }) => finished)));
    for (const item of [...(await list(page).getByRole('link').all()), ...(await list(page).getByText('Next:').all())]) {
      await expect(item).toBeInViewport({ ratio: 1 });
    }
  };
  await expect(list(page).getByText('Next:')).toHaveCount(4);
  await expectAllOnScreen(); // at the very top, under the header
  for (const project of all) {
    await page.goto(`${site.url}#${project.id}`);
    await expectCurrent(page, project);
    await expectAllOnScreen();
  }
});

test('in a window too short for the whole list, the current name stays visible in it', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 }); // a phone on its side
  await page.goto(site.url);
  // Down past every Project, then back up.
  for (const project of [...all, all[3], all[0]]) {
    const section = page.getByRole('region', { name: project.name });
    await section.evaluate((element) => element.scrollIntoView({ behavior: 'instant' }));
    await expectCurrent(page, project);
    await page.evaluate(() => Promise.all(document.getAnimations().map(({ finished }) => finished)));
    await expect(list(page).getByRole('link', { name: project.name })).toBeInViewport({ ratio: 1 });
    // Only the list moved.
    expect(Math.abs((await section.boundingBox())!.y)).toBeLessThan(1);
  }
});

test('every name and Next Step in the list has the full text colour of the current Project', async ({ page }) => {
  // The build already refuses a text colour below 4.5 to 1, so nothing may fade it.
  await page.goto(site.url);
  for (const project of all) {
    await page.goto(`${site.url}#${project.id}`);
    await expectCurrent(page, project);
    for (const item of [...(await list(page).getByRole('link').all()), ...(await list(page).getByText('Next:').all())]) {
      await expect(item).toHaveCSS('color', rgb(project.text));
      const opacity = await item.evaluate((element) => {
        let product = 1;
        for (let e: Element | null = element; e; e = e.parentElement) product *= Number(getComputedStyle(e).opacity);
        return product;
      });
      expect(opacity).toBe(1);
    }
  }
});

test('every link can be reached by keyboard, shows a focus mark, and a name works with Enter', async ({ page }) => {
  await page.goto(site.url);
  const names = ['GitHub', ...all.map(({ name }) => name)];
  for (const name of names) {
    await page.keyboard.press('Tab');
    const link = page.getByRole('link', { name, exact: true });
    await expect(link).toBeFocused();
    await expect(link).toHaveCSS('outline-style', 'solid');
    await expect(link).toHaveCSS('outline-width', '3px');
  }
  await page.keyboard.press('Enter');
  await expectCurrent(page, all[7]);
  // The keyboard moves on from the Project, not from the list.
  await page.keyboard.press('Tab');
  await expect(page.getByRole('region', { name: 'Eight Tracker' }).getByRole('link', { name: 'See it live' })).toBeFocused();
});

test('with less motion requested, a click changes place, colour and size at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(site.url, { waitUntil: 'load' });
  const after = await list(page)
    .getByRole('link', { name: 'Five Tracker' })
    .evaluate(async (link: HTMLElement) => {
      link.click();
      // Two frames: one to scroll, one to be sure the scroll was seen.
      for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
      return {
        top: Math.abs(Math.round(document.getElementById('five')!.getBoundingClientRect().top)),
        background: getComputedStyle(document.body).backgroundColor,
        moving: document.getAnimations().length,
      };
    });
  expect(after).toEqual({ top: 0, background: rgb('#1d4f91'), moving: 0 });
});

test('there is no sideways scrolling', async ({ page }) => {
  for (const width of [1920, 1280, 801, 800]) {
    await page.setViewportSize({ width, height: 680 });
    await page.goto(`${site.url}#three`);
    await expectCurrent(page, all[2]);
    const spare = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(spare, `at ${width} wide`).toBe(0);
  }
});

test('the typeface comes from the site itself', async ({ page }) => {
  const fonts: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'font') fonts.push(request.url());
    expect(request.url().startsWith(new URL(site.url).origin)).toBe(true);
  });
  await page.goto(site.url, { waitUntil: 'networkidle' });
  expect(fonts.length).toBeGreaterThan(0);
  expect(await page.evaluate(() => [...document.fonts].some(({ status }) => status === 'loaded'))).toBe(true);
});

test.describe('with scripts turned off', () => {
  test.use({ javaScriptEnabled: false });

  test('each section shows its name and details in its own colours, and names link to them', async ({ page }) => {
    await page.goto(site.url);
    for (const { name, background, text } of all) {
      const section = page.getByRole('region', { name });
      const heading = section.getByRole('heading', { name });
      await expect(heading).toBeVisible();
      expect((await heading.boundingBox())!.height).toBeGreaterThan(20);
      await expect(section).toHaveCSS('background-color', rgb(background));
      await expect(section).toHaveCSS('color', rgb(text));
      await expect(section.getByText('There was nothing to test with.')).toBeVisible();
    }
    await expect(page.getByRole('region', { name: 'Eight Tracker' }).getByText('Out of paper.')).toBeVisible();
    await list(page).getByRole('link', { name: 'Eight Tracker' }).click();
    await expect(page.getByRole('heading', { name: 'Eight Tracker' })).toBeInViewport();
    await expect(list(page).getByRole('link', { name: 'Sample Number One' })).toBeInViewport();
  });
});
