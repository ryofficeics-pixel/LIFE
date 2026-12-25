import { expect, type Page, test } from '@playwright/test';
import { day } from './app';

/** Presses Tab until the wanted control has focus. */
async function tabTo(page: Page, name: string | RegExp, role: 'button' | 'application') {
  const target = page.getByRole(role, { name });
  for (let i = 0; i < 40; i++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`${name} cannot be reached with Tab`);
}

test('T19: J1 works with the keyboard alone', async ({ page }) => {
  await page.goto('./');
  await tabTo(page, 'Create world', 'button');
  await page.keyboard.press('Enter');
  const name = page.getByRole('dialog').getByLabel('Name');
  await expect(name).toBeFocused();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Keys');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Keys' })).toBeVisible();

  await tabTo(page, /^Map/, 'application');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('+');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Elevation')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Elevation')).toBeHidden();
  await page.keyboard.press(' ');
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect.poll(() => day(page)).toBeGreaterThan(2);
  await page.keyboard.press(' ');
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
});
