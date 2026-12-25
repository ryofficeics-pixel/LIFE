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
