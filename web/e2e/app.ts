import { expect, type Page } from '@playwright/test';

export const screen = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name }).click();

export async function createWorld(page: Page, name = 'Island', seed = 'e2e') {
  const dialog = page.getByRole('dialog', { name: 'New world' });
  await dialog.getByLabel('Name').fill(name);
  await dialog.getByLabel('Seed', { exact: true }).fill(seed);
  await dialog.getByRole('radio', { name: 'Small, 96' }).check();
  await dialog.getByRole('button', { name: 'Create world' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(page.getByText('Saved at day 0')).toBeVisible();
}

export async function start(page: Page, name?: string, seed?: string) {
  await page.goto('./');
  await page.getByRole('button', { name: 'Create world' }).click();
  await createWorld(page, name, seed);
}

export const day = async (page: Page) =>
  Number((await page.locator('.ledger-title p').innerText()).match(/Day ([\d,]+)/)![1]!.replace(',', ''));

export const living = async (page: Page, species: string) =>
  Number(
    (
      await page
        .getByRole('list', { name: 'Living animals' })
        .getByRole('listitem')
        .filter({ has: page.getByText(species, { exact: true }) })
        .locator('strong')
        .innerText()
    ).replace(',', ''),
  );

/** Runs at full speed until at least `days` have passed, then pauses. */
export async function runDays(page: Page, days: number) {
  const from = await day(page);
  await page.getByRole('radio', { name: 'Max' }).check();
  await page.getByRole('button', { name: 'Play' }).click();
  await expect.poll(() => day(page), { timeout: 30_000 }).toBeGreaterThanOrEqual(from + days);
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
}

/** Taps the middle of the map, which the start camera puts on the middle cell. */
export async function tapMiddle(page: Page) {
  // A panel that just opened resizes the map, and the camera follows one frame later.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  const box = (await page.locator('.map canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}
