import { expect, test } from '@playwright/test';

test('create a world and advance one day', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Create world' }).click();
  await expect(page.getByText('Day 0')).toBeVisible();
  await page.getByRole('button', { name: 'Step' }).click();
  await expect(page.getByText('Day 1')).toBeVisible();
});
