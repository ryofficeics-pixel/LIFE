import type { Species } from '../sim/protocol';
/** Outline points per species in units of the shape's radius. The rabbit is a circle. */
export const DEER: readonly (readonly [number, number])[] = [
  [0, -1.1],
  [1, 0.75],
  [-1, 0.75],
];
export const WOLF: readonly (readonly [number, number])[] = [
  [0, -1.15],
  [1.15, 0],
  [0, 1.15],
  [-1.15, 0],
];
export const OUTLINE = '#0c2029';

export type Shape = 'circle' | 'triangle' | 'diamond' | 'bird' | 'fish';

/** Wings raised, seen from the front. */
export const BIRD = [
  [0, -0.1], [1.35, -0.85], [0.35, 0.8], [-0.35, 0.8], [-1.35, -0.85],
] as const;

export const FISH = [
  [1.25, 0], [0.55, -0.65], [-0.45, -0.35], [-1.25, -0.75], [-1, 0], [-1.25, 0.75], [-0.45, 0.35],
  [0.55, 0.65],
] as const;

/** The shape says what kind of animal it is, so colour is never the only cue. */
export const SPECIES_SHAPE: Record<Species, Shape> = {
  rabbit: 'circle', vole: 'circle', beaver: 'circle', frog: 'circle',
  deer: 'triangle', boar: 'triangle', bear: 'triangle',
  wolf: 'diamond', fox: 'diamond', lynx: 'diamond', otter: 'diamond', seal: 'diamond',
  mallard: 'bird', heron: 'bird', stork: 'bird', owl: 'bird', eagle: 'bird', gull: 'bird',
  pike: 'fish', carp: 'fish', herring: 'fish',
};

export const OUTLINES = { triangle: DEER, diamond: WOLF, bird: BIRD, fish: FISH } as const;

/** Marker radius in cells, then the smallest it is drawn in pixels. */
const SMALL = [0.16, 1.5] as const;
const MIDDLE = [0.22, 2.4] as const;
const LARGE = [0.3, 3.6] as const;
export const SPECIES_SIZE: Record<Species, readonly [number, number]> = {
  vole: SMALL, frog: SMALL, herring: SMALL, rabbit: SMALL,
  beaver: MIDDLE, otter: MIDDLE, mallard: MIDDLE, gull: MIDDLE, owl: MIDDLE, carp: MIDDLE,
  fox: MIDDLE, heron: MIDDLE, pike: MIDDLE, stork: MIDDLE, deer: MIDDLE,
  wolf: LARGE, boar: LARGE, bear: LARGE, lynx: LARGE, seal: LARGE, eagle: LARGE,
};
