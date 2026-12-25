export interface Config {
  seed: string;
  size: number;
  rabbits: number;
  deer: number;
  wolves: number;
  tempOffset: number;
  rainMult: number;
}

export const DEFAULT_CONFIG: Config = {
  seed: '',
  size: 64,
  rabbits: 200,
  deer: 30,
  wolves: 3,
  tempOffset: 0,
  rainMult: 1,
};

/** Days per second. Infinity runs as fast as the device allows. */
export const SPEEDS = [1, 5, 20, Infinity] as const;

export type Request =
  | { type: 'create'; config: Config }
  | { type: 'load'; state: string }
  | { type: 'step' }
  | { type: 'run'; daysPerSecond: number }
  | { type: 'pause' }
  | { type: 'save' };

export type Envelope = { id: number; request: Request };

export interface Frame {
  day: number;
}

export type Message =
  | { type: 'ready' }
  | { type: 'fatal'; message: string }
  | { type: 'reply'; id: number; ok: true; value: string | null }
  | { type: 'reply'; id: number; ok: false; message: string }
  | { type: 'frame'; frame: Frame };
