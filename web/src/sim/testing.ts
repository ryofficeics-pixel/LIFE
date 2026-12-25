import { CAUSES, SPECIES } from './protocol';

/** A per-species row for tests: the given values, then zeroes. */
export const wide = (...first: number[]) => SPECIES.map((_, i) => first[i] ?? 0);

export const causes = (first: number[][]) =>
  SPECIES.map((_, s) => CAUSES.map((_, c) => first[s]?.[c] ?? 0));
