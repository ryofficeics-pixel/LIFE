import { readFileSync } from 'node:fs';
import { beforeAll, expect, test } from 'vitest';
import golden from '../../../crates/life-core/tests/golden.json';
import { initSync, Sim } from '../wasm/life_wasm.js';

function fnv1a(text: string): string {
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(text)) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  }
  return hash.toString(16).padStart(16, '0');
}

beforeAll(() => {
  initSync({ module: readFileSync(new URL('../wasm/life_wasm_bg.wasm', import.meta.url)) });
});

test('WASM reaches the same snapshot as the native engine', () => {
  const sim = Sim.create(JSON.stringify(golden.config));
  sim.step(golden.days);
  expect(fnv1a(sim.save())).toBe(golden.fnv1a64);
});

test('a snapshot survives the round trip through JavaScript', () => {
  const sim = Sim.create(JSON.stringify(golden.config));
  sim.step(10);
  const state = sim.save();
  expect(Sim.load(state).save()).toBe(state);
});

test('engine errors arrive as Error with a readable message', () => {
  expect(() => Sim.create(JSON.stringify({ ...golden.config, size: 7 }))).toThrow(/size/);
  expect(() => Sim.load('{')).toThrow(/snapshot/);
});
