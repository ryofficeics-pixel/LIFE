import type { Land, Species } from '../sim/protocol';
import { noise } from './noise';

type Rgb = readonly [number, number, number];

const hex = (text: string): Rgb => {
  const n = Number.parseInt(text.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};

/** Bare ground and full sward, by terrain code. Water uses its own depth scale. */
const GROUND: readonly (readonly [Rgb, Rgb])[] = [
  [hex('#b9a468'), hex('#5d9445')],
  [hex('#5f7044'), hex('#2f6238')],
  [hex('#7d8a68'), hex('#4d8168')],
  [hex('#dcc896'), hex('#b7bd7c')],
  [hex('#a3936c'), hex('#74915a')],
  [hex('#7f7c78'), hex('#7f7c78')],
  [hex('#3f8a9c'), hex('#3f8a9c')],
  // The deep end is the page background, so the map has no visible border.
  [hex('#102a33'), hex('#3a8194')],
  // Field, plantation, town, port.
  [hex('#8a6a45'), hex('#d9bd4a')],
  [hex('#6b6a3c'), hex('#48602a')],
  [hex('#a89a8c'), hex('#a89a8c')],
  [hex('#8c6f55'), hex('#8c6f55')],
];
const water = (code: number) => code === LAKE || code === SEA;
const SNOW = hex('#eef3f1');
const SEA = 7;
const LAKE = 6;
/** Matches `sea_level` in the engine, so shallow water ends at the shore. */
const SEA_LEVEL = 0.3;

/** For legends: a sample colour per terrain code. */
export const TERRAIN_SWATCH = [
  '#7f9a50',
  '#3f673b',
  '#5f8568',
  '#dcc896',
  '#8b9262',
  '#7f7c78',
  '#3f8a9c',
  '#235566',
  '#b89a47',
  '#566a2e',
  '#a89a8c',
  '#8c6f55',
] as const;

export const SPECIES_COLOUR: Record<Species, string> = {
  rabbit: '#5a9fe0',
  deer: '#d08a2e',
  wolf: '#c65fb0',
  vole: '#c9b29b',
  beaver: '#9a6a4a',
  boar: '#6f5a63',
  fox: '#e2632f',
  lynx: '#e8c15a',
  bear: '#5b3a29',
  otter: '#b0855f',
  seal: '#8fa3ad',
  mallard: '#2f9e6e',
  heron: '#aebfd6',
  stork: '#f4f1ea',
  owl: '#b79f6a',
  eagle: '#b5423a',
  gull: '#dfe9ee',
  frog: '#8fd14f',
  pike: '#46795f',
  carp: '#e39a6a',
  herring: '#b9d8e8',
};

/** One packed little-endian RGBA value per cell. `air` is °C at middle elevation. */
export function cellColours(land: Land, grass: Float32Array, air: number): Uint32Array {
  const { size, terrain, elevation, tempLapse } = land;
  const colours = new Uint32Array(terrain.length);
  for (let cell = 0; cell < terrain.length; cell++) {
    const code = terrain[cell]!;
    const height = elevation[cell]!;
    const [bare, full] = GROUND[code] ?? GROUND[0]!;
    // The eye reads the first few blades more than the last ones, hence the root.
    let mix = code === SEA ? Math.min(height / SEA_LEVEL, 1) : Math.sqrt(grass[cell]!);
    let snow = 0;
    if (!water(code)) snow = Math.min(Math.max(-(air - tempLapse * (height - 0.5)) / 4, 0), 0.85);
    // A fixed grain per cell keeps large meadows from looking flat.
    const grain = (noise(cell) - 0.5) * (water(code) ? 5 : 14);
    // Light from the upper left. Water stays flat.
    const slope = (elevation[cell + 1] ?? height) + (elevation[cell + size] ?? height) - 2 * height;
    const light = grain + (!water(code) ? Math.max(-34, Math.min(34, -slope * 420)) : 0);
    let packed = 255 << 24;
    for (let i = 0; i < 3; i++) {
      const ground = bare[i]! + (full[i]! - bare[i]!) * mix + light;
      const value = ground + (SNOW[i]! - ground) * snow;
      packed |= Math.min(Math.max(value, 0), 255) << (8 * i);
    }
    colours[cell] = packed;
  }
  return colours;
}
