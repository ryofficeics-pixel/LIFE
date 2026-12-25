import { causes, wide } from '../sim/testing';
import { expect, test, vi } from 'vitest';
import { SimClient } from './client';
import { DEFAULT_CONFIG } from './presets';
import type { Frame, Message, MetricRow, ToWorker } from './protocol';

class FakeWorker {
  onmessage: ((event: { data: Message }) => void) | null = null;
  onerror: ((event: { message: string; preventDefault(): void }) => void) | null = null;
  sent: Extract<ToWorker, { id: number }>[] = [];
  terminate = vi.fn();
  postMessage(message: ToWorker) {
    if ('id' in message) this.sent.push(message);
  }
  emit(data: Message) {
    this.onmessage?.({ data });
  }
}

function setup() {
  const worker = new FakeWorker();
  const client = new SimClient(() => worker as unknown as Worker);
  return { worker, client };
}

test('requests wait until the engine is ready, then resolve by id', async () => {
  const { worker, client } = setup();
  const saved = client.request({ type: 'save' });
  expect(worker.sent).toHaveLength(0);
  worker.emit({ type: 'ready' });
  await vi.waitFor(() => expect(worker.sent).toHaveLength(1));
  worker.emit({ type: 'reply', id: worker.sent[0]!.id, ok: true, value: 'state' });
  await expect(saved).resolves.toBe('state');
});

test('an engine error rejects the matching request', async () => {
  const { worker, client } = setup();
  worker.emit({ type: 'ready' });
  const step = client.request({ type: 'step' });
  await vi.waitFor(() => expect(worker.sent).toHaveLength(1));
  worker.emit({ type: 'reply', id: worker.sent[0]!.id, ok: false, message: 'No world is open' });
  await expect(step).rejects.toThrow('No world is open');
});

test('a crash rejects open requests and reports the failure', async () => {
  const { worker, client } = setup();
  worker.emit({ type: 'ready' });
  const step = client.request({ type: 'step' });
  await vi.waitFor(() => expect(worker.sent).toHaveLength(1));
  worker.onerror?.({ message: 'unreachable', preventDefault() {} });
  await expect(step).rejects.toThrow('unreachable');
  expect(client.getState().failure).toBe('unreachable');
  expect(worker.terminate).toHaveBeenCalled();
});

const frame: Frame = {
  day: 0,
  temperature: 6,
  tempOffset: 0,
  rainMult: 1,
  grass: new Float32Array(1),
  animalCells: new Uint32Array(),
  animalSpecies: new Uint8Array(),
  animalIds: new Uint32Array(),
  away: 0,
  people: 0,
  disasters: [],
};
const land = {
  size: 1,
  terrain: new Uint8Array(1),
  elevation: new Float32Array(1),
  tempLapse: 12,
};
const row = (day: number): MetricRow => ({
  day,
  counts: wide(1, 1, 1),
  births: wide(0, 0, 0),
  deaths: causes([[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]),
  grass: 1,
  animalBiomass: 1,
  groups: 4,
  shannon: 1,
  soilWater: 1,
  temperature: 1,
  people: 0,
  rain: 0,
});

async function open(client: SimClient, worker: FakeWorker) {
  const created = client.create(DEFAULT_CONFIG);
  await vi.waitFor(() => expect(worker.sent.at(-1)!.request.type).toBe('create'));
  worker.emit({ type: 'reply', id: worker.sent.at(-1)!.id, ok: true, value: { config: DEFAULT_CONFIG, day: 0, modelVersion: '0.1.0' } });
  await created;
}

test('frames add to the history of the open world', async () => {
  const { worker, client } = setup();
  worker.emit({ type: 'ready' });
  await open(client, worker);
  worker.emit({ type: 'frame', frame, land, metrics: [row(0)], events: [] });
  worker.emit({ type: 'frame', frame: { ...frame, day: 1 }, land: null, metrics: [row(1)], events: [] });
  const state = client.getState();
  expect(state.frame!.day).toBe(1);
  expect(state.land).toBe(land);
  expect(state.metrics.map((r) => r.day)).toEqual([0, 1]);
});

test('opening another world drops the history of the previous one', async () => {
  const { worker, client } = setup();
  worker.emit({ type: 'ready' });
  await open(client, worker);
  worker.emit({ type: 'frame', frame, land, metrics: [row(0)], events: [] });
  await open(client, worker);
  expect(client.getState().metrics).toEqual([]);
  expect(client.getState().frame).toBeNull();
});
