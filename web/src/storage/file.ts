import type { HistoryRow } from '../sim/history';
import { CAUSES, DISASTERS, type EventRow, SPECIES, STAGES, TERRAIN } from '../sim/protocol';
import { type Content, checksum } from './checksum';

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
const FORMAT = 'life-world';
const SCHEMA_VERSION = 2;
const DAMAGED = 'This file is damaged. Nothing was imported.';

export async function exportFile(name: string, modelVersion: string, content: Content) {
  return JSON.stringify({
    format: FORMAT,
    schemaVersion: SCHEMA_VERSION,
    modelVersion,
    name,
    exportedAt: new Date().toISOString(),
    ...content,
    checksum: await checksum(content),
  });
}

export function fileName(name: string, day: number) {
  const safe = name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  return `${safe || 'world'}-day-${day}.life.json`;
}

/** Reads an exported file. The engine still has to accept `content.state`. */
export async function readFile(file: Blob): Promise<{ name: string; content: Content }> {
  if (file.size > MAX_FILE_BYTES) throw new Error('This file is larger than 20 MB.');
  const text = await file.text();
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This is not a complete JSON file.');
  }
  if (!isObject(data) || data.format !== FORMAT) throw new Error('This is not a LIFE world file.');
  if (typeof data.schemaVersion !== 'number' || data.schemaVersion > SCHEMA_VERSION) {
    throw new Error('This file comes from a newer version of LIFE. Update the app first.');
  }
  if (data.schemaVersion < SCHEMA_VERSION) {
    throw new Error('This file comes from an older version of LIFE, which cannot run here.');
  }
  const { name, state, metrics, events } = data;
  if (typeof name !== 'string' || typeof state !== 'string') throw new Error(DAMAGED);
  if (!Array.isArray(metrics) || !metrics.every(isMetricRow)) throw new Error(DAMAGED);
  if (!Array.isArray(events) || !events.every(isEventRow)) throw new Error(DAMAGED);
  const content = { state, metrics, events };
  if ((await checksum(content)) !== data.checksum) throw new Error(DAMAGED);
  return { name, content };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
const isNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value);
const isList = (value: unknown, length: number, test: (item: unknown) => boolean) =>
  Array.isArray(value) && value.length === length && value.every(test);
const oneOf = (list: readonly unknown[], value: unknown) => list.includes(value);
const isSpecies = (value: unknown) => (SPECIES as readonly unknown[]).includes(value);

const NUMBERS = [
  'day',
  'span',
  'grass',
  'animalBiomass',
  'groups',
  'shannon',
  'soilWater',
  'temperature',
  'rain',
  'people',
] satisfies (keyof HistoryRow)[];

function isMetricRow(row: unknown): row is HistoryRow {
  return (
    isObject(row) &&
    NUMBERS.every((key) => isNumber(row[key])) &&
    isList(row.counts, SPECIES.length, isNumber) &&
    isList(row.births, SPECIES.length, isNumber) &&
    isList(row.deaths, SPECIES.length, (d) => isList(d, CAUSES.length, isNumber))
  );
}

function isEventRow(row: unknown): row is EventRow {
  if (!isObject(row) || !isNumber(row.day) || !isObject(row.event)) return false;
  const { event } = row;
  switch (event.type) {
    case 'season':
      return ['spring', 'summer', 'autumn', 'winter'].includes(event.season as string);
    case 'extinction':
    case 'arrived':
      return isSpecies(event.species);
    case 'disaster':
    case 'disasterOver':
      return oneOf(DISASTERS, event.disaster);
    case 'founded':
    case 'abandoned':
      return true;
    case 'advanced':
      return oneOf(STAGES, event.stage);
    case 'surge':
    case 'crash':
      return isSpecies(event.species) && isNumber(event.from) && isNumber(event.to);
    case 'drought':
      return isNumber(event.water);
    case 'intervention':
      return isCommand(event.command);
    default:
      return false;
  }
}

function isCommand(command: unknown) {
  if (!isObject(command)) return false;
  switch (command.type) {
    case 'spawn':
      return isSpecies(command.species) && isNumber(command.count) && isNumber(command.cell);
    case 'paint':
      return (
        isNumber(command.terrain) && (command.terrain as number) in TERRAIN && isNumber(command.radius) && isNumber(command.cell)
      );
    case 'disaster':
      return oneOf(DISASTERS, command.kind) && isNumber(command.cell);
    case 'settle':
      return isNumber(command.cell);
    case 'climate':
      return isNumber(command.tempOffset) && isNumber(command.rainMult);
    default:
      return false;
  }
}
