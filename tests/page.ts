// What look.spec.ts and phone.spec.ts both look for on the page.
import { expect, type Page } from '@playwright/test';

export const list = (page: Page) => page.getByRole('navigation', { name: 'Projects' });

export const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16)).join(', ')})`;

export async function expectColours(page: Page, { background, text }: { background: string; text: string }) {
  await expect(page.locator('body')).toHaveCSS('background-color', rgb(background));
  await expect(page.locator('body')).toHaveCSS('color', rgb(text));
}
