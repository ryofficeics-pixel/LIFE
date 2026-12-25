import { expect, test } from 'vitest';
import { noise } from './noise';

test('noise is even and neighbours are unrelated', () => {
  const values = Array.from({ length: 10_000 }, (_, i) => noise(i, 3));
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  expect(mean).toBeGreaterThan(0.48);
  expect(mean).toBeLessThan(0.52);
  for (const step of [1, 2, 96, 191, 192, 193]) {
    let product = 0;
    for (let i = step; i < values.length; i++) product += (values[i]! - mean) * (values[i - step]! - mean);
    expect(Math.abs((product / values.length) * 12), `step ${step}`).toBeLessThan(0.05);
  }
});
