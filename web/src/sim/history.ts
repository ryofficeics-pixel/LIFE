import type { EventRow, MetricRow } from './protocol';

const DAILY = 720;
const BUCKET = 30;
const MAX_EVENTS = 1000;

/** `span` days ending on `day`: births, deaths and rain are sums, the rest is the last day. */
export type HistoryRow = MetricRow & { span: number };

/** Adds new days and merges those older than two years into 30-day rows. */
export function appendMetrics(rows: HistoryRow[], added: MetricRow[]): HistoryRow[] {
  if (added.length === 0) return rows;
  const all = [...rows, ...added.map((row) => ({ ...row, span: 1 }))];
  const newest = all.at(-1)!.day;
  // Whole buckets only, so the result does not depend on how the days arrive.
  const cutoff = Math.floor((newest - DAILY) / BUCKET) * BUCKET;
  const firstDaily = all.findIndex((row) => row.span === 1);
  const firstKept = all.findIndex((row) => row.span === 1 && row.day > cutoff);
  if (firstKept <= firstDaily) return all;
  const merged: HistoryRow[] = [];
  for (const row of all.slice(firstDaily, firstKept)) {
    const bucket = Math.ceil(row.day / BUCKET) * BUCKET;
    const open = merged.at(-1);
    if (open && Math.ceil(open.day / BUCKET) * BUCKET === bucket) {
      merged[merged.length - 1] = merge(open, row);
    } else merged.push(row);
  }
  return [...all.slice(0, firstDaily), ...merged, ...all.slice(firstKept)];
}

function merge(a: HistoryRow, b: HistoryRow): HistoryRow {
  const add = <T extends number[]>(x: T, y: T) => x.map((v, i) => v + y[i]!) as T;
  return {
    ...b,
    span: a.span + b.span,
    births: add(a.births, b.births),
    deaths: a.deaths.map((d, i) => add(d, b.deaths[i]!)) as MetricRow['deaths'],
    rain: a.rain + b.rain,
  };
}

export function appendEvents(rows: EventRow[], added: EventRow[]): EventRow[] {
  return added.length === 0 ? rows : [...rows, ...added].slice(-MAX_EVENTS);
}
