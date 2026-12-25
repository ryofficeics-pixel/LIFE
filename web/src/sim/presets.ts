import type { Config } from './protocol';

/** The same values as `Config::default` in the engine. */
export const DEFAULT_CONFIG: Config = {
  seed: 'life',
  size: 192,
  animals: [
    4000, 300, 12, 1500, 40, 120, 40, 8, 8, 10, 8, 120, 12, 30, 30, 6, 40, 800, 16, 200, 2000,
  ],
  tempOffset: 0,
  rainMult: 1,
  disasterRate: 1,
};

/** The default populations at the same density on another map size. */
export function sized(size: number): Config {
  const share = (size / DEFAULT_CONFIG.size) ** 2;
  const animals = DEFAULT_CONFIG.animals.map((n) => Math.round(n * share));
  return { ...DEFAULT_CONFIG, size, animals };
}

export const randomSeed = () =>
  Array.from(crypto.getRandomValues(new Uint32Array(2)), (n) => n.toString(36))
    .join('')
    .slice(0, 8);
