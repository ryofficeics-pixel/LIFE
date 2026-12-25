import { expect, test } from 'vitest';
import { clampCamera, fitCamera, toWorld, zoomAt } from './camera';

const view = { width: 400, height: 800 };

test('the fitted camera shows the whole map centred', () => {
  const camera = fitCamera(192, view);
  const left = toWorld(camera, view, 0, 400);
  const right = toWorld(camera, view, 400, 400);
  expect(left.x).toBeLessThanOrEqual(0);
  expect(right.x).toBeGreaterThanOrEqual(192.5);
  expect((left.x + right.x) / 2).toBeCloseTo(192.5 / 2);
});

test('zooming keeps the point under the pointer still', () => {
  const start = zoomAt(fitCamera(192, view), view, 192, 5, 200, 400);
  const before = toWorld(start, view, 230, 420);
  const after = toWorld(zoomAt(start, view, 192, 1.5, 230, 420), view, 230, 420);
  expect(after.x).toBeCloseTo(before.x);
  expect(after.y).toBeCloseTo(before.y);
});

test('zoom and pan stay inside limits', () => {
  const fit = fitCamera(192, view);
  expect(zoomAt(fit, view, 192, 0.01, 0, 0).scale).toBeCloseTo(fit.scale);
  expect(zoomAt(fit, view, 192, 1e6, 0, 0).scale).toBe(64);
  const away = clampCamera({ x: 9999, y: -9999, scale: 20 }, view, 192);
  expect(away.x).toBeCloseTo(192.5 - 10);
  expect(away.y).toBeCloseTo(20);
});
