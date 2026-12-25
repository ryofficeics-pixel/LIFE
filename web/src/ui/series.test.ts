import { causes, wide } from '../sim/testing';
import { expect, test } from 'vitest';
import type { HistoryRow } from '../sim/history';
import { niceMax, range, thin } from './series';

const row = (day: number, span = 1): HistoryRow => ({
  day,
  span,
  counts: wide(day, 0, 0),
  births: wide(2 * span, 0, 0),
  deaths: causes([[span, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]),
  grass: 1,
  animalBiomass: 1,
  groups: 4,
  shannon: 1,
  soilWater: 1,
  temperature: 1,
  people: 0,
  rain: 0,
});

test('thinning keeps the last level and turns totals into daily means', () => {
  const points = thin(Array.from({ length: 1000 }, (_, i) => row(i + 1)), 100);
  expect(points.length).toBeLessThanOrEqual(100);
  expect(points.at(-1)!.day).toBe(1000);
  expect(points.at(-1)!.counts[0]).toBe(1000);
  for (const point of points) expect(point.births[0]).toBeCloseTo(2);
});

test('merged rows weigh by the days they cover', () => {
  expect(thin([row(30, 30), row(31)], 1)[0]!.births[0]).toBeCloseTo(2);
});

test('a range counts back from the newest day', () => {
  const rows = Array.from({ length: 400 }, (_, i) => row(i));
  expect(range(rows, 90)).toHaveLength(91);
  expect(range(rows, Infinity)).toHaveLength(400);
  expect(range([], 90)).toEqual([]);
});

test('axis limits are round and never zero', () => {
  expect([0, 0.6, 7, 11, 260, 11300].map(niceMax)).toEqual([1, 0.6, 8, 12, 300, 12000]);
});
