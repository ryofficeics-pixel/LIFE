import { expect, test } from 'vitest';
import { daysDue } from './clock';

test('fractions of a day carry over to the next call', () => {
  const first = daysDue(300, 5, 0);
  expect(first.days).toBe(1);
  expect(first.carry).toBeCloseTo(0.5);
  expect(daysDue(100, 5, first.carry).days).toBe(1);
});

test('nothing is due without elapsed time', () => {
  expect(daysDue(0, 20, 0)).toEqual({ days: 0, carry: 0 });
});

test('a long pause does not create a backlog beyond one second', () => {
  expect(daysDue(60_000, 20, 0).days).toBe(20);
});
