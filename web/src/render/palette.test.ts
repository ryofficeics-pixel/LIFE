import { expect, test } from 'vitest';
import type { Land } from '../sim/protocol';
import { cellColours } from './palette';

const land = (terrain: number[]): Land => ({
  size: 4,
  terrain: Uint8Array.from(terrain),
  elevation: new Float32Array(terrain.length).fill(0.5),
  tempLapse: 12,
});
const rgb = (c: number) => [c & 255, (c >> 8) & 255, (c >> 16) & 255] as const;

test('grass turns the ground greener and snow covers it below freezing', () => {
  const ground = land([0, 0, 0]);
  const [bare, , lush] = cellColours(ground, Float32Array.of(0, 0.2, 0.9), 15);
  const green = (c: number) => rgb(c)[1] - rgb(c)[0];
  expect(green(lush!)).toBeGreaterThan(green(bare!) + 20);
  const [snow] = cellColours(ground, Float32Array.of(0, 0, 0), -4);
  expect(Math.min(...rgb(snow!))).toBeGreaterThan(Math.min(...rgb(bare!)) + 40);
});

test('snow reaches high ground first and never lies on water', () => {
  const high = { ...land([5, 0, 7]), elevation: Float32Array.of(1, 0.4, 0.1) };
  const grass = new Float32Array(3);
  const mild = cellColours(high, grass, 15);
  const cold = cellColours(high, grass, 3);
  expect(cold[0]).not.toBe(mild[0]);
  expect(cold[1]).toBe(mild[1]);
  expect(cellColours(high, grass, -20)[2]).toBe(mild[2]);
});
