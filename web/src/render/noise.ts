/** 0 to 1, fixed for each pair of integers, with no visible pattern across neighbouring cells. */
export function noise(n: number, salt = 0): number {
  let h = Math.imul(n ^ Math.imul(salt + 1, 0x9e3779b9), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 2 ** 32;
}
