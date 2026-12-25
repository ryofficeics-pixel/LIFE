import 'fake-indexeddb/auto';
import { deleteDB, openDB } from 'idb';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { SimState } from '../sim/client';
import { DEFAULT_CONFIG } from '../sim/presets';
import type { Command, Config } from '../sim/protocol';
import { openStore, type Store } from '../storage/store';
import { type Engine, Session } from './session';

const memory = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => memory.set(key, value),
});

/** Stands in for the worker: the state string is "seed:day", and "bad" cannot be loaded. */
class FakeEngine implements Engine {
  private state = {
    opened: null,
    frame: null,
    metrics: [],
    events: [],
    running: false,
    failure: null,
  } as unknown as SimState;
  private listeners = new Set<() => void>();
  getState = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  update(change: object) {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }
  day(day: number) {
    this.update({ frame: { day } });
  }
  private open(seed: string, day: number, rest = {}) {
    const config = { ...DEFAULT_CONFIG, seed };
    this.update({
      opened: { config, day, modelVersion: '0.1.0' },
      metrics: [],
      events: [],
      running: false,
      ...rest,
    });
    this.day(day);
  }
  async create(config: Config) {
    this.open(config.seed, 0);
  }
  async load(state: string, metrics: SimState['metrics'], events: SimState['events']) {
    if (state.startsWith('bad')) throw new Error('snapshot is not readable');
    const [seed, day] = state.split(':');
    this.open(seed!, Number(day), { metrics, events });
  }
  async save() {
    return `${this.state.opened!.config.seed}:${this.state.frame!.day}`;
  }
  async run() {
    this.update({ running: true });
  }
  async pause() {
    this.update({ running: false });
  }
  async command(command: Command) {
    const event = { day: this.state.frame!.day, event: { type: 'intervention', command } };
    this.update({ events: [...this.state.events, event] });
    return null;
  }
  async close() {
    this.update({ opened: null, frame: null });
  }
  restart() {
    this.update({ failure: null, opened: null, frame: null });
  }
}

let store: Store;
let engine: FakeEngine;
let session: Session;

async function start() {
  engine = new FakeEngine();
  store = await openStore();
  session = new Session(engine, async () => store);
  await session.start();
}

beforeEach(async () => {
  memory.clear();
  await start();
});

afterEach(async () => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  session.stop();
  store.close();
  await deleteDB('life');
});

const config = { ...DEFAULT_CONFIG, seed: 'abc' };

test('J4: the last world resumes with its history', async () => {
  await session.create('Island', config);
  engine.day(40);
  await session.command({ type: 'climate', tempOffset: 1, rainMult: 1 });
  session.stop();
  store.close();
  await start();
  expect(session.getState().open?.name).toBe('Island');
  expect(engine.getState().frame!.day).toBe(40);
  expect(engine.getState().events).toHaveLength(1);
});

test('saves on pause and after a command, and not when nothing changed', async () => {
  await session.create('Island', config);
  const save = vi.spyOn(store, 'save');
  await session.run();
  engine.day(3);
  expect(session.getState().dirty).toBe(true);
  await session.pause();
  expect(save).toHaveBeenCalledTimes(1);
  expect(session.getState()).toMatchObject({ dirty: false, status: { kind: 'saved', day: 3 } });
  await session.pause();
  expect(save).toHaveBeenCalledTimes(1);
  await session.command({ type: 'climate', tempOffset: 2, rainMult: 1 });
  expect(save).toHaveBeenCalledTimes(2);
});

test('saves every 30 seconds while running', async () => {
  await session.create('Island', config);
  const save = vi.spyOn(session, 'save').mockResolvedValue();
  vi.useFakeTimers();
  await session.run();
  engine.day(3);
  vi.advanceTimersByTime(30_000);
  expect(save).toHaveBeenCalledTimes(1);
});

test('a save requested during a save runs after it', async () => {
  await session.create('Island', config);
  engine.day(1);
  const first = session.save();
  await Promise.resolve();
  engine.day(2);
  await Promise.all([first, session.save()]);
  const { saves } = await store.load(session.getState().open!.handle!.world.id);
  expect(saves[0]!.state).toBe('abc:2');
  expect(session.getState().dirty).toBe(false);
});

test('T14: a full disk shows a failed save and keeps the old one', async () => {
  await session.create('Island', config);
  engine.day(9);
  vi.spyOn(store, 'save').mockRejectedValueOnce(new DOMException('x', 'QuotaExceededError'));
  await session.save();
  const { status, dirty, open } = session.getState();
  expect(status).toMatchObject({ kind: 'failed', reason: expect.stringMatching(/storage is full/) });
  expect(dirty).toBe(true);
  expect((await store.load(open!.handle!.world.id)).saves[0]!.state).toBe('abc:0');
  await session.save();
  expect(session.getState().status).toMatchObject({ kind: 'saved', day: 9 });
});

test('a state the engine refuses falls back to the save before it', async () => {
  await session.create('Island', config);
  const { id } = session.getState().open!.handle!.world;
  engine.day(5);
  vi.spyOn(engine, 'save').mockResolvedValueOnce('bad:5');
  await session.save();
  await session.open(id);
  expect(engine.getState().frame!.day).toBe(0);
  expect(session.getState().notice).toBe('The newest save was damaged. Restored day 0.');
});

test('a world with no usable save stays stored and the open world stays open', async () => {
  await session.create('Broken', config);
  const { id } = session.getState().open!.handle!.world;
  const db = await openDB('life');
  await db.put('saves', { ...(await db.get('saves', [id, 1])), state: 'bad:1' });
  db.close();
  await session.create('Fine', config);
  await expect(session.open(id)).rejects.toThrow(/could not be opened/);
  expect(session.getState().open!.name).toBe('Fine');
  expect(session.getState().worlds).toHaveLength(2);
});

test('J5: an exported world imports as a new world with the same state', async () => {
  await session.create('Island', config);
  engine.day(12);
  await session.save();
  const { id } = session.getState().open!.handle!.world;
  const file = await session.exportWorld(id);
  expect(file.name).toBe('Island-day-12.life.json');
  await session.importWorld(new Blob([file.text]));
  expect(session.getState().open!.handle!.world.id).not.toBe(id);
  expect(engine.getState().frame!.day).toBe(12);
  expect(session.getState().worlds).toHaveLength(2);
});

test('AC-06: an import the engine refuses writes nothing', async () => {
  await session.create('Island', config);
  engine.day(1);
  vi.spyOn(engine, 'save').mockResolvedValueOnce('bad:1');
  await session.save();
  const file = await session.exportWorld(session.getState().open!.handle!.world.id);
  await expect(session.importWorld(new Blob([file.text]))).rejects.toThrow('not readable');
  expect(await store.list()).toHaveLength(1);
});

test('reset starts again from the same configuration', async () => {
  await session.create('Island', config);
  engine.day(30);
  await session.reset();
  expect(engine.getState().frame!.day).toBe(0);
  expect(session.getState().worlds).toMatchObject([{ day: 0, seed: 'abc' }]);
});

test('deleting the open world closes it', async () => {
  await session.create('Island', config);
  await session.remove(session.getState().open!.handle!.world.id);
  expect(session.getState()).toMatchObject({ open: null, worlds: [] });
  expect(engine.getState().opened).toBeNull();
});

test('leaving is safe only when the world is saved', async () => {
  expect(await session.settle()).toBe(true);
  await session.create('Island', config);
  engine.day(4);
  expect(await session.settle()).toBe(true);
  engine.day(5);
  vi.spyOn(store, 'save').mockRejectedValueOnce(new Error('no'));
  expect(await session.settle()).toBe(false);
});

test('without storage the app runs, says so and still exports', async () => {
  session.stop();
  engine = new FakeEngine();
  session = new Session(engine, () => Promise.reject(new Error('blocked')));
  await session.start();
  await session.create('Island', config);
  engine.day(2);
  await session.save();
  expect(session.getState().status).toEqual({ kind: 'off' });
  expect((await session.exportWorld(null)).name).toBe('Island-day-2.life.json');
  expect(await session.settle()).toBe(false);
});

test('hiding the page pauses and saves, showing it resumes', async () => {
  await session.create('Island', config);
  await session.run();
  engine.day(6);
  await session.hide();
  expect(engine.getState().running).toBe(false);
  expect(session.getState().status).toMatchObject({ kind: 'saved', day: 6 });
  await session.show();
  expect(engine.getState().running).toBe(true);
});

test('after an engine failure the last save opens again', async () => {
  await session.create('Island', config);
  engine.day(6);
  await session.save();
  engine.day(8);
  engine.update({ failure: 'trap' });
  await session.recover();
  expect(engine.getState()).toMatchObject({ failure: null, frame: { day: 6 } });
});
