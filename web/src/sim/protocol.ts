export interface Config {
  seed: string;
  size: number;
  /** Starting numbers in the order of SPECIES. */
  animals: number[];
  tempOffset: number;
  rainMult: number;
  /** 0 never, 1 normal, 2 twice as often. */
  disasterRate: number;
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
  'Field',
  'Plantation',
  'Town',
  'Port',
] as const;

export const SPECIES = [
  'rabbit', 'deer', 'wolf', 'vole', 'beaver', 'boar', 'fox', 'lynx', 'bear', 'otter', 'seal',
  'mallard', 'heron', 'stork', 'owl', 'eagle', 'gull', 'frog', 'pike', 'carp', 'herring',
] as const;
export type Species = (typeof SPECIES)[number];

export const CAUSES = [
  'Starvation',
  'Predation',
  'Old age',
  'Background',
  'Disaster',
  'People',
] as const;

export const DISASTERS = [
  'wildfire', 'flood', 'drought', 'hardWinter', 'storm', 'epidemic', 'earthquake', 'ashfall',
  'locusts', 'spill',
] as const;
export type Disaster = (typeof DISASTERS)[number];

export const STAGES = ['camp', 'village', 'town', 'portTown'] as const;
export type Stage = (typeof STAGES)[number];

/** Days per second. Infinity runs as fast as the device allows. */
export const SPEEDS = [1, 5, 20, Infinity] as const;

export type Command =
  | { type: 'spawn'; species: Species; count: number; cell: number }
  | { type: 'paint'; cell: number; radius: number; terrain: number }
  | { type: 'climate'; tempOffset: number; rainMult: number }
  | { type: 'disaster'; kind: Disaster; cell: number }
  | { type: 'settle'; cell: number };

export interface MetricRow {
  day: number;
  /** By species, in the order of SPECIES. */
  counts: number[];
  births: number[];
  /** By species, then by the order of CAUSES. */
  deaths: number[][];
  people: number;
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
  | { type: 'disaster' | 'disasterOver'; disaster: Disaster }
  | { type: 'arrived'; species: Species }
  | { type: 'founded' | 'abandoned' }
  | { type: 'advanced'; stage: Stage }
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
  settlement: { people: number; food: number; wood: number; stage: Stage } | null;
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
  /** One bit per species that has left the map for the season. */
  away: number;
  people: number;
  disasters: Disaster[];
}

export type Request =
  | { type: 'create'; config: Config }
  | { type: 'load'; state: string }
  | { type: 'step' }
  | { type: 'run'; daysPerSecond: number }
  | { type: 'pause' }
  | { type: 'save' }
  | { type: 'command'; command: Command }
  | { type: 'inspect'; cell: number };

export interface Opened {
  config: Config;
  day: number;
  modelVersion: string;
}

export interface Replies {
  create: Opened;
  load: Opened;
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
