import { causes, wide } from '../sim/testing';
import { expect, test } from 'vitest';
import type { HistoryRow } from '../sim/history';
import type { EventRow } from '../sim/protocol';
import { type Content, checksum } from './checksum';
import { exportFile, fileName, MAX_FILE_BYTES, readFile } from './file';

const row: HistoryRow = {
  day: 1,
  span: 1,
  counts: wide(1, 2, 3),
  births: wide(0, 0, 0),
  deaths: causes([[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]),
  grass: 1,
  animalBiomass: 1,
  groups: 4,
  shannon: 1,
  soilWater: 1,
  temperature: 1,
  people: 0,
  rain: 0,
};
const event: EventRow = { day: 1, event: { type: 'season', season: 'spring' } };
const content: Content = { state: '{"day":1}', metrics: [row], events: [event] };
const blob = (text: string) => new Blob([text]);
const file = async (change: object) =>
  blob(JSON.stringify({ ...JSON.parse(await exportFile('Island', '0.1.0', content)), ...change }));

/** A file that was edited by hand, with a matching checksum. */
const edited = async (change: Partial<Record<keyof Content, unknown>>) => {
  const next = { ...content, ...change } as Content;
  return file({ ...next, checksum: await checksum(next) });
};

test('an exported world reads back the same', async () => {
  const text = await exportFile('<b>Île 🏝</b>', '0.1.0', content);
  expect(await readFile(blob(text))).toEqual({ name: '<b>Île 🏝</b>', content });
});

test('T15: damaged and foreign files are rejected with a reason', async () => {
  const text = await exportFile('Island', '0.1.0', content);
  await expect(readFile(blob(text.slice(0, -20)))).rejects.toThrow('not a complete JSON file');
  await expect(readFile(blob('null'))).rejects.toThrow('not a LIFE world');
  await expect(readFile(await file({ format: 'other' }))).rejects.toThrow('not a LIFE world');
  await expect(readFile(await file({ schemaVersion: 3 }))).rejects.toThrow('newer version');
  await expect(readFile(await file({ state: '{"day":2}' }))).rejects.toThrow('damaged');
  await expect(readFile(await file({ name: 5 }))).rejects.toThrow('damaged');
  await expect(readFile(await file({ metrics: undefined }))).rejects.toThrow('damaged');
});

test('T15: an oversize file is rejected before it is read', async () => {
  const huge = { size: MAX_FILE_BYTES + 1, text: () => Promise.reject(new Error('was read')) };
  await expect(readFile(huge as unknown as Blob)).rejects.toThrow('20 MB');
});

test('T15: rows of the wrong shape are rejected even with a valid checksum', async () => {
  const bad = [
    { metrics: [{ ...row, counts: [1, 2] }] },
    { metrics: [{ ...row, grass: null }] },
    { metrics: [{ ...row, deaths: [[0], [0], [0]] }] },
    { metrics: [{ ...row, people: null }] },
    { metrics: [{ ...row, span: '1' }] },
    { metrics: [null] },
    { events: [{ day: 1, event: { type: 'unknown' } }] },
    { events: [{ day: 1, event: { type: 'extinction', species: 'cat' } }] },
    { events: [{ day: 1, event: { type: 'intervention', command: { type: 'spawn' } } }] },
    { events: [{ event: event.event }] },
  ];
  for (const change of bad) {
    await expect(readFile(await edited(change)), JSON.stringify(change)).rejects.toThrow('damaged');
  }
});

test('a file from before the new species is refused as older', async () => {
  await expect(readFile(await file({ schemaVersion: 1 }))).rejects.toThrow('older version');
});

test('disaster and settlement records survive a round trip', async () => {
  const events: EventRow[] = [
    { day: 1, event: { type: 'disaster', disaster: 'wildfire' } },
    { day: 2, event: { type: 'advanced', stage: 'portTown' } },
    { day: 3, event: { type: 'intervention', command: { type: 'settle', cell: 4 } } },
  ];
  await expect(readFile(await edited({ events }))).resolves.toBeTruthy();
});

test('file names keep letters of any language and drop what file systems refuse', () => {
  expect(fileName('Île: a/b?', 12)).toBe('Île-a-b-day-12.life.json');
  expect(fileName('///', 0)).toBe('world-day-0.life.json');
});
