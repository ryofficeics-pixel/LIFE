import type { HistoryRow } from '../sim/history';

export function range(rows: HistoryRow[], days: number): HistoryRow[] {
  const newest = rows.at(-1)?.day ?? 0;
  return rows.filter((row) => row.day >= newest - days);
}

/** At most `max` points: levels are the last of each group, births and deaths a daily mean. */
export function thin(rows: HistoryRow[], max: number): HistoryRow[] {
  const group = Math.ceil(rows.length / max);
  const points: HistoryRow[] = [];
  // Groups end at the newest row, so the right edge of a chart is always current.
  for (let end = rows.length; end > 0; end -= group) {
    const part = rows.slice(Math.max(end - group, 0), end);
    const days = part.reduce((sum, row) => sum + row.span, 0);
    const mean = (pick: (row: HistoryRow) => number) =>
      part.reduce((sum, row) => sum + pick(row), 0) / days;
    const last = part.at(-1)!;
    points.push({
      ...last,
      span: days,
      births: last.births.map((_, s) => mean((r) => r.births[s]!)) as HistoryRow['births'],
      deaths: last.deaths.map((causes, s) =>
        causes.map((_, c) => mean((r) => r.deaths[s]![c]!)),
      ) as HistoryRow['deaths'],
      rain: mean((r) => r.rain),
    });
  }
  return points.reverse();
}

const STEPS = [1, 1.2, 1.6, 2, 3, 4, 5, 6, 8, 10];

/** The next round number whose half is short too, for the middle grid line. */
export function niceMax(value: number): number {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = STEPS.find((m) => value <= m * power * (1 + 1e-9))!;
  return Number((step * power).toPrecision(2));
}
