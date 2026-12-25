import { expect, test } from '@playwright/test';
import { day, runDays, start } from './app';

test('T18: after the first visit the app and its world open offline', async ({ page, context }) => {
  await start(page, 'Offline');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await runDays(page, 5);
  const last = await day(page);
  await expect(page.getByText(`Saved at day ${last}`)).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Offline' })).toBeVisible();
  await page.getByRole('button', { name: 'Step' }).click();
  await expect(page.getByText(`Day ${last + 1} ·`)).toBeVisible();
});
