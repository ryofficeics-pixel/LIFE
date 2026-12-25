export interface Config {
  seed: string;
  size: number;
  rabbits: number;
  deer: number;
  wolves: number;
  tempOffset: number;
  rainMult: number;
}

/** Codes match `Terrain` in life-core. */
export const TERRAIN = [
  'Grassland',
  'Forest',
  'Marsh',
  'Beach',
  'Hills',
  'Mountain',
  'Lake',
  'Sea',
] as const;

export const SPECIES = ['rabbit', 'deer', 'wolf'] as const;
export type Species = (typeof SPECIES)[number];

export const CAUSES = ['Starvation', 'Predation', 'Old age', 'Background'] as const;

/** Days per second. Infinity runs as fast as the device allows. */
export const SPEEDS = [1, 5, 20, Infinity] as const;

export type Command =
  | { type: 'spawn'; species: Species; count: number; cell: number }
  | { type: 'paint'; cell: number; radius: number; terrain: number }
  | { type: 'climate'; tempOffset: number; rainMult: number };

type Triple = [number, number, number];

export interface MetricRow {
  day: number;
  counts: Triple;
  births: Triple;
  /** By species, then by the order of CAUSES. */
  deaths: [number[], number[], number[]];
  grass: number;
  animalBiomass: number;
  groups: number;
  shannon: number;
  soilWater: number;
  temperature: number;
  rain: number;
}

export type SeasonName = 'spring' | 'summer' | 'autumn' | 'winter';

export type SimEvent =
  | { type: 'season'; season: SeasonName }
  | { type: 'extinction'; species: Species }
  | { type: 'surge' | 'crash'; species: Species; from: number; to: number }
  | { type: 'drought'; water: number }
  | { type: 'intervention'; command: Command };

export interface EventRow {
  day: number;
  event: SimEvent;
}

export interface CellReport {
  cell: number;
  terrain: number;
  elevation: number;
  fertility: number;
  water: number;
  temperature: number;
  grass: number;
  capacity: number;
  animals: {
    id: number;
    species: Species;
    age: number;
    energy: number;
    energyMax: number;
    mature: boolean;
  }[];
}

/** Changes only when a world is opened or painted. */
export interface Land {
  size: number;
  terrain: Uint8Array;
  elevation: Float32Array;
  tempLapse: number;
}

export interface Frame {
  day: number;
  /** °C at middle elevation. */
  temperature: number;
  tempOffset: number;
  rainMult: number;
  /** Share of the largest possible sward per cell, 0 to 1. */
  grass: Float32Array;
  animalCells: Uint32Array;
  animalSpecies: Uint8Array;
  /** Rising, so two frames can be matched in one pass. */
  animalIds: Uint32Array;
}

export type Request =
  | { type: 'create'; config: Config }
  | { type: 'load'; state: string }
  /** Loads a snapshot, reports its config and day, and throws it away. */
  | { type: 'check'; state: string }
  | { type: 'step' }
  | { type: 'run'; daysPerSecond: number }
  | { type: 'pause' }
  | { type: 'save' }
  | { type: 'command'; command: Command }
  | { type: 'inspect'; cell: number };

export interface Opened {
  config: Config;
  day: number;
}

export interface Replies {
  create: Opened;
  load: Opened;
  check: Opened;
  step: null;
  run: null;
  pause: null;
  save: string;
  command: null;
  inspect: CellReport | null;
}

export type ToWorker = { id: number; request: Request } | { drawn: true };

export type Message =
  | { type: 'ready' }
  | { type: 'fatal'; message: string }
  | { type: 'reply'; id: number; ok: true; value: Replies[Request['type']] }
  | { type: 'reply'; id: number; ok: false; message: string }
  | {
      type: 'frame';
      frame: Frame;
      land: Land | null;
      metrics: MetricRow[];
      events: EventRow[];
    };
