import type { Config } from './protocol';

/** The same values as `Config::default` in the engine. */
export const DEFAULT_CONFIG: Config = {
  seed: 'life',
  size: 192,
  rabbits: 4000,
  deer: 300,
  wolves: 12,
  tempOffset: 0,
  rainMult: 1,
};

/** The default populations at the same density on another map size. */
export function sized(size: number): Config {
  const share = (size / DEFAULT_CONFIG.size) ** 2;
  const { rabbits, deer, wolves } = DEFAULT_CONFIG;
  return {
    ...DEFAULT_CONFIG,
    size,
    rabbits: Math.round(rabbits * share),
    deer: Math.round(deer * share),
    wolves: Math.round(wolves * share),
  };
}

export const randomSeed = () =>
  Array.from(crypto.getRandomValues(new Uint32Array(2)), (n) => n.toString(36))
    .join('')
    .slice(0, 8);
