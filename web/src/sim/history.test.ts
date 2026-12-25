import { causes, wide } from '../sim/testing';
import { expect, test } from 'vitest';
import { appendEvents, appendMetrics, type HistoryRow } from './history';
import type { MetricRow } from './protocol';

const row = (day: number): MetricRow => ({
  day,
  counts: wide(day, 1, 1),
  births: wide(2, 1, 0),
  deaths: causes([[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 0, 1]]),
  grass: day,
  animalBiomass: 1,
  groups: 4,
  shannon: 1,
  soilWater: 50,
  temperature: 10,
  people: 0,
  rain: 3,
});
const days = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => row(from + i));

const sum = (rows: HistoryRow[], pick: (r: HistoryRow) => number) =>
  rows.reduce((total, r) => total + pick(r), 0);

test('the last 720 days stay daily and older ones merge into 30-day rows', () => {
  const rows = appendMetrics([], days(0, 2000));
  const daily = rows.filter((r) => r.span === 1);
  expect(daily.at(-1)!.day).toBe(2000);
  expect(daily.length).toBeGreaterThanOrEqual(720);
  expect(daily.length).toBeLessThan(720 + 30);
  const merged = rows.filter((r) => r.span > 1);
  expect(merged.every((r) => r.span === 30 && r.day % 30 === 0)).toBe(true);
});

test('merging keeps every birth, death and mm of rain', () => {
  const rows = appendMetrics([], days(0, 2000));
  expect(sum(rows, (r) => r.births[0]!)).toBe(2 * 2001);
  expect(sum(rows, (r) => r.deaths[1]![1]!)).toBe(2001);
  expect(sum(rows, (r) => r.rain)).toBe(3 * 2001);
});

test('a merged row shows levels as they were on its last day', () => {
  const merged = appendMetrics([], days(0, 2000)).find((r) => r.day === 300)!;
  expect(merged.counts[0]).toBe(300);
});

test('adding in one go or day by day gives the same history', () => {
  const all = appendMetrics([], days(0, 1500));
  let stepwise: HistoryRow[] = [];
  for (const r of days(0, 1500)) stepwise = appendMetrics(stepwise, [r]);
  expect(stepwise).toEqual(all);
});

test('only the newest 1,000 events are kept', () => {
  const events = Array.from({ length: 1200 }, (_, day) => ({
    day,
    event: { type: 'season' as const, season: 'spring' as const },
  }));
  const kept = appendEvents([], events);
  expect(kept).toHaveLength(1000);
  expect(kept[0]!.day).toBe(200);
});
