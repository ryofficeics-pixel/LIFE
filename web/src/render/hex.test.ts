import { expect, test } from 'vitest';
import { cellAt, cellCenter, cellsAround, mapExtent, neighbourToward } from './hex';

test('every cell centre maps back to its cell', () => {
  for (let cell = 0; cell < 32 * 32; cell++) {
    const { x, y } = cellCenter(cell, 32);
    expect(cellAt(x, y, 32)).toBe(cell);
    expect(cellAt(x + 0.4, y, 32)).toBe(cell);
    expect(cellAt(x, y - 0.5, 32)).toBe(cell);
  }
});

test('points outside the map have no cell', () => {
  const { width, height } = mapExtent(32);
  expect(cellAt(-0.5, 3, 32)).toBeNull();
  expect(cellAt(width + 1, 3, 32)).toBeNull();
  expect(cellAt(5, height + 1, 32)).toBeNull();
  expect(cellAt(Number.NaN, 1, 32)).toBeNull();
});

test('keyboard steps stay on the map', () => {
  expect(neighbourToward(0, 'ArrowLeft', 32)).toBe(0);
  expect(neighbourToward(0, 'ArrowUp', 32)).toBe(0);
  expect(neighbourToward(0, 'ArrowRight', 32)).toBe(1);
  expect(neighbourToward(33, 'ArrowDown', 32)).toBe(65);
  expect(neighbourToward(32 * 32 - 1, 'ArrowDown', 32)).toBe(32 * 32 - 1);
});

test('a brush covers full rings and stops at the edge', () => {
  const middle = 16 * 32 + 16;
  expect([0, 1, 2, 3].map((r) => cellsAround(middle, r, 32).length)).toEqual([1, 7, 19, 37]);
  expect(cellsAround(middle + 32, 1, 32)).toHaveLength(7);
  expect(cellsAround(0, 1, 32)).toEqual([0, 1, 32]);
});
