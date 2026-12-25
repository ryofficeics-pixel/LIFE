import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { createWorld, day, living, runDays, screen, start, tapMiddle } from './app';

test.beforeEach(({ page }) => {
  // Any uncaught error or console error fails the journey.
  page.on('pageerror', (error) => {
    throw error;
  });
  page.on('console', (message) => {
    if (message.type() === 'error') throw new Error(message.text());
  });
});

test('J1: create a world, play and watch the populations', async ({ page }) => {
  await start(page, '<b>Île 🏝</b>');
  expect(await living(page, 'Rabbits')).toBe(1000);
  await page.getByRole('button', { name: 'Step' }).click();
  await expect(page.getByText('Day 1 ·')).toBeVisible();
  await runDays(page, 60);
  expect(await living(page, 'Rabbits')).not.toBe(1000);
  await expect(page.getByText(/^Saved at day/)).toBeVisible();
});

test('J2: ten wolves arrive and show up in counts, events and data', async ({ page }) => {
  await start(page);
  const before = await living(page, 'Wolves');
  await page.getByRole('button', { name: 'Paint' }).click();
  await page.getByRole('radio', { name: 'Grassland' }).check();
  await tapMiddle(page);
  await expect(page.getByText('Painted.')).toBeVisible();
  await page.getByRole('button', { name: 'Add' }).click();
  await page.getByRole('radio', { name: 'Wolves' }).check();
  await page.getByRole('radio', { name: '10', exact: true }).check();
  await tapMiddle(page);
  await expect(page.getByText('Added 10 wolves.')).toBeVisible();
  expect(await living(page, 'Wolves')).toBe(before + 10);

  await page.getByRole('button', { name: 'Inspect' }).click();
  await tapMiddle(page);
  await expect(page.getByRole('heading', { name: '10 wolves' })).toBeVisible();
  await runDays(page, 30);
  await screen(page, 'Events');
  await expect(page.getByText('You added 10 wolves.')).toBeVisible();
  await page.getByRole('radio', { name: 'Seasons' }).check();
  await expect(page.getByText('You added 10 wolves.')).toBeHidden();
  await screen(page, 'Data');
  await page.getByRole('radio', { name: 'All', exact: true }).check();
  await page.getByRole('region', { name: 'Wolves' }).getByRole('button', { name: 'Table' }).click();
  const rows = page.getByRole('region', { name: 'Wolves, table' }).getByRole('row');
  expect(await rows.count()).toBeGreaterThan(10);
});

test('J3: a year without rain starves the island', async ({ page }) => {
  await start(page);
  const before = await living(page, 'Rabbits');
  await page.getByRole('button', { name: 'Climate' }).click();
  await page.getByRole('slider', { name: 'Rain' }).fill('0');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText('Climate changed.')).toBeVisible();
  await runDays(page, 360);
  expect(await living(page, 'Rabbits')).toBeLessThan(before / 2);
  await screen(page, 'Events');
  await page.getByRole('radio', { name: 'Droughts' }).check();
  await expect(page.getByText(/Drought: soil water/)).toBeVisible();
  // A year of 21 species fills the list, so narrow it to see the change.
  await page.getByRole('radio', { name: 'Your changes' }).check();
  await expect(page.getByText('You set temperature to 0 °C and rain to 0%.')).toBeVisible();
  await screen(page, 'Data');
  await expect(page.getByRole('heading', { name: /Grass/ })).toBeVisible();
});

test('J4: the world resumes after the page closes', async ({ page, context }) => {
  await start(page, 'Resumed');
  await runDays(page, 20);
  const last = await day(page);
  await expect(page.getByText(`Saved at day ${last}`)).toBeVisible();
  await page.close();
  const next = await context.newPage();
  await next.goto('./');
  await expect(next.getByRole('heading', { level: 1, name: 'Resumed' })).toBeVisible();
  expect(await day(next)).toBe(last);
});

test('J5: an exported world has the same future on another device', async ({ page, browser }, info) => {
  await start(page, 'Traveller');
  await runDays(page, 20);
  await screen(page, 'Settings');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export' }).click(),
  ]);
  const path = info.outputPath('world.life.json');
  await download.saveAs(path);
  await screen(page, 'World');

  const other = await browser.newPage({ baseURL: info.project.use.baseURL });
  await other.goto('./');
  await screen(other, 'Settings');
  await other.getByLabel('Import file').setInputFiles(path);
  await expect(other.getByRole('heading', { level: 1, name: 'Traveller' })).toBeVisible();
  expect(await day(other)).toBe(await day(page));

  const states = [];
  for (const device of [page, other]) {
    for (let i = 0; i < 10; i++) await device.getByRole('button', { name: 'Step' }).click();
    const [file] = await Promise.all([
      device.waitForEvent('download'),
      screen(device, 'Settings').then(() => device.getByRole('button', { name: 'Export' }).click()),
    ]);
    states.push(JSON.parse(await readFile((await file.path())!, 'utf8')).state);
  }
  expect(states[1]).toBe(states[0]);
  await other.close();
});

test('AC-06: a broken import changes nothing and says why', async ({ page }) => {
  await start(page);
  await screen(page, 'Settings');
  await page.getByLabel('Import file').setInputFiles({
    name: 'x.life.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"format":"life-world","schemaVersion":1'),
  });
  await expect(page.getByText('This is not a complete JSON file.')).toBeVisible();
  await expect(page.getByRole('heading', { level: 3 })).toHaveCount(1);
});

test('worlds can be renamed, switched, reset and deleted', async ({ page }) => {
  await start(page, 'First');
  await runDays(page, 5);
  await screen(page, 'Settings');
  await page.getByRole('button', { name: 'New world' }).click();
  await createWorld(page, 'Second');
  await screen(page, 'Settings');
  const first = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'First' }) });
  await first.getByRole('button', { name: 'Rename' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Renamed');
  await page.getByRole('dialog').getByRole('button', { name: 'Rename' }).click();
  const renamed = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Renamed' }) });
  await renamed.getByRole('button', { name: 'Open' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Renamed' })).toBeVisible();
  expect(await day(page)).toBeGreaterThanOrEqual(5);

  await screen(page, 'Settings');
  await renamed.getByRole('button', { name: 'Reset' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await renamed.getByRole('button', { name: 'Reset' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Reset world' }).click();
  await expect(page.getByText('Day 0 ·')).toBeVisible();

  await screen(page, 'Settings');
  await renamed.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete world' }).click();
  await expect(page.getByRole('heading', { name: 'Renamed' })).toBeHidden();
  await screen(page, 'World');
  await expect(page.getByRole('button', { name: 'Create world' })).toBeVisible();
});

test('adding animals to the sea explains why nothing happened', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'Paint' }).click();
  await page.getByRole('radio', { name: 'Lake' }).check();
  await tapMiddle(page);
  await expect(page.getByText('Painted.')).toBeVisible();
  await page.getByRole('button', { name: 'Add' }).click();
  await tapMiddle(page);
  await expect(page.getByText('that species cannot live there')).toBeVisible();
});

test('no screen scrolls sideways', async ({ page }) => {
  await start(page);
  await runDays(page, 3);
  for (const name of ['World', 'Data', 'Events', 'Settings']) {
    await screen(page, name);
    const overflow = await page.evaluate(() => {
      const root = document.documentElement;
      return root.scrollWidth - root.clientWidth;
    });
    expect(overflow, name).toBe(0);
  }
  await screen(page, 'World');
  for (const tool of ['Add', 'Paint', 'Climate', 'Disaster', 'Settle']) {
    await page.getByRole('button', { name: tool }).click();
    await expect(page.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
  }
  const title = (await page.locator('.ledger-title').boundingBox())!;
  const status = (await page.locator('.saving p').boundingBox())!;
  expect(title.x + title.width).toBeLessThanOrEqual(status.x);
});

test('a camp is founded and a disaster struck from the toolbar', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'Paint' }).click();
  await page.getByRole('radio', { name: 'Grassland' }).check();
  await tapMiddle(page);
  await expect(page.getByText('Painted.')).toBeVisible();
  await page.getByRole('button', { name: 'Settle' }).click();
  await tapMiddle(page);
  await expect(page.getByText('Camp founded.')).toBeVisible();
  await expect(page.getByText(/20 people/)).toBeVisible();
  await page.getByRole('button', { name: 'Disaster' }).click();
  await page.getByRole('radio', { name: 'Ashfall' }).check();
  await tapMiddle(page);
  await expect(page.getByText('Ashfall started.')).toBeVisible();
  await runDays(page, 30);
  await screen(page, 'Events');
  await page.getByRole('radio', { name: 'Your changes' }).check();
  await expect(page.getByText('You founded a camp.')).toBeVisible();
  await expect(page.getByText('You set off an ashfall.')).toBeVisible();
});
