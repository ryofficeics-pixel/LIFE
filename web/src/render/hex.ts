// World units: a cell is 1 wide. Odd rows are shifted right by half a cell, as in the engine.
export const ROW_HEIGHT = Math.sqrt(3) / 2;
export const HEX_RADIUS = 1 / Math.sqrt(3);

export function mapExtent(size: number) {
  return { width: size + 0.5, height: (size - 1) * ROW_HEIGHT + 2 * HEX_RADIUS };
}

export function cellCenter(cell: number, size: number) {
  const row = Math.floor(cell / size);
  return {
    x: (cell % size) + (row % 2 === 1 ? 1 : 0.5),
    y: row * ROW_HEIGHT + HEX_RADIUS,
  };
}

/** The cell whose centre is nearest, or null outside the map. */
export function cellAt(x: number, y: number, size: number): number | null {
  const nearRow = Math.round((y - HEX_RADIUS) / ROW_HEIGHT);
  let best: number | null = null;
  let bestDistance = HEX_RADIUS * HEX_RADIUS + 1e-9;
  for (let row = nearRow - 1; row <= nearRow + 1; row++) {
    const col = Math.round(x - (row % 2 === 1 ? 1 : 0.5));
    if (row < 0 || row >= size || col < 0 || col >= size) continue;
    const cell = row * size + col;
    const center = cellCenter(cell, size);
    const distance = (center.x - x) ** 2 + (center.y - y) ** 2;
    if (distance < bestDistance) {
      best = cell;
      bestDistance = distance;
    }
  }
  return best;
}

export type ArrowKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown';

export function neighbourToward(cell: number, key: ArrowKey, size: number): number {
  const row = Math.floor(cell / size);
  const col = cell % size;
  const nextRow = row + (key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : 0);
  const nextCol = col + (key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0);
  const inside = nextRow >= 0 && nextRow < size && nextCol >= 0 && nextCol < size;
  return inside ? nextRow * size + nextCol : cell;
}

/** All cells within `radius` steps, the way the paint tool changes them. */
export function cellsAround(cell: number, radius: number, size: number): number[] {
  const { x } = cellCenter(cell, size);
  const row = Math.floor(cell / size);
  const cells: number[] = [];
  for (let r = Math.max(row - radius, 0); r <= Math.min(row + radius, size - 1); r++) {
    // Each row away from the middle has one cell less.
    const half = radius - Math.abs(r - row) / 2;
    for (let col = Math.max((cell % size) - radius - 1, 0); col < size; col++) {
      const near = cellCenter(r * size + col, size).x - x;
      if (near > half) break;
      if (near >= -half) cells.push(r * size + col);
    }
  }
  return cells;
}
