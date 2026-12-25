import 'fake-indexeddb/auto';
import { deleteDB, openDB } from 'idb';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DEFAULT_CONFIG } from '../sim/presets';
import type { Content } from './checksum';
import { openStore, type Store } from './store';

const opened = { config: DEFAULT_CONFIG, day: 0, modelVersion: '0.1.0' };
const content = (state: string): Content => ({ state, metrics: [], events: [] });
let store: Store;

beforeEach(async () => {
  store = await openStore();
});

afterEach(async () => {
  vi.restoreAllMocks();
  store.close();
  await deleteDB('life');
});

/** Changes the newest save behind the store's back. */
async function damage(worldId: string, generation: number) {
  const db = await openDB('life');
  const save = await db.get('saves', [worldId, generation]);
  await db.put('saves', { ...save, state: `${save.state} damaged` });
  db.close();
}

test('a saved world comes back with its content', async () => {
  const handle = await store.create('Island', opened, content('day 0'));
  await store.save(handle, 5, content('day 5'));
  const { world, saves } = await store.load(handle.world.id);
  expect(world).toMatchObject({ name: 'Island', day: 5, generation: 2, seed: 'life', size: 192 });
  expect(saves.map((s) => s.state)).toEqual(['day 5', 'day 0']);
});

test('only the last two generations are kept', async () => {
  let handle = await store.create('Island', opened, content('0'));
  for (const day of [1, 2, 3]) handle = await store.save(handle, day, content(String(day)));
  const { saves } = await store.load(handle.world.id);
  expect(saves.map((s) => s.state)).toEqual(['3', '2']);
});

test('T12: an aborted transaction keeps the previous save', async () => {
  const handle = await store.create('Island', opened, content('day 0'));
  const { put } = IDBObjectStore.prototype;
  let calls = 0;
  // The save itself is written, then updating the world record fails.
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
    if (++calls === 2) throw new DOMException('full', 'QuotaExceededError');
    return put.apply(this, args);
  });
  await expect(store.save(handle, 5, content('day 5'))).rejects.toThrow('full');
  vi.restoreAllMocks();
  const { world, saves } = await store.load(handle.world.id);
  expect(world).toMatchObject({ day: 0, generation: 1 });
  expect(saves.map((s) => s.state)).toEqual(['day 0']);
  await store.save(handle, 6, content('day 6'));
  expect((await store.load(handle.world.id)).world.day).toBe(6);
});

test('T13: a damaged newest save is skipped', async () => {
  const handle = await store.create('Island', opened, content('day 0'));
  await store.save(handle, 5, content('day 5'));
  await damage(handle.world.id, 2);
  const { saves } = await store.load(handle.world.id);
  expect(saves.map((s) => s.state)).toEqual(['day 0']);
});

test('saving after a recovery keeps the recovered save, not the damaged one', async () => {
  const handle = await store.create('Island', opened, content('day 0'));
  await store.save(handle, 5, content('day 5'));
  await damage(handle.world.id, 2);
  const { world, saves } = await store.load(handle.world.id);
  await store.save({ world, base: saves[0]!.generation }, 1, content('day 1'));
  const after = await store.load(handle.world.id);
  expect(after.saves.map((s) => s.state)).toEqual(['day 1', 'day 0']);
});

test('T16: a tab with an older generation cannot overwrite a newer save', async () => {
  const handle = await store.create('Island', opened, content('day 0'));
  await store.save(handle, 5, content('other tab'));
  await expect(store.save(handle, 3, content('this tab'))).rejects.toThrow(/another tab/);
  expect((await store.load(handle.world.id)).saves[0]!.state).toBe('other tab');
});

test('a world deleted elsewhere is not recreated by a save', async () => {
  const handle = await store.create('Island', opened, content('day 0'));
  await store.remove(handle.world.id);
  await expect(store.save(handle, 3, content('x'))).rejects.toThrow(/deleted/);
  expect(await store.list()).toEqual([]);
});

test('worlds are listed newest first and can be renamed', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: 1000 });
  const first = await store.create('A', opened, content('a'));
  vi.setSystemTime(2000);
  await store.create('B', opened, content('b'));
  vi.useRealTimers();
  await store.rename(first.world.id, 'C');
  expect((await store.list()).map((w) => w.name)).toEqual(['B', 'C']);
  const saved = await store.save(first, 1, content('a1'));
  expect(saved.world.name).toBe('C');
});
