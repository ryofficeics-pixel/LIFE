import { type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { count, seasonName } from './text';
import { niceMax } from './series';

export interface Line {
  name: string;
  colour: string;
  dash?: string;
  mark?: ReactNode;
  values: number[];
}

interface ChartProps {
  title: string;
  unit: string;
  days: number[];
  lines: Line[];
  digits?: number;
}

const HEIGHT = 150;
const PAD = { top: 8, right: 8, bottom: 22, left: 44 };

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

export function Chart({ title, unit, days, lines, digits = 0 }: ChartProps) {
  const box = useRef<HTMLDivElement>(null);
  const heading = useId();
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  const [table, setTable] = useState(false);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const format = (value: number) => (digits > 0 ? value.toFixed(digits) : count(value));
  const first = days[0] ?? 0;
  const last = days.at(-1) ?? 0;
  const top = niceMax(Math.max(...lines.flatMap((line) => line.values)));
  const inner = { width: Math.max(width - PAD.left - PAD.right, 1), height: HEIGHT - PAD.top - PAD.bottom };
  const x = (day: number) => PAD.left + ((day - first) / Math.max(last - first, 1)) * inner.width;
  const y = (value: number) => PAD.top + (1 - value / top) * inner.height;
  // The data can shrink below the hovered index when the range changes.
  const index = at === null ? null : Math.min(at, days.length - 1);

  const point = (event: PointerEvent<SVGSVGElement>) => {
    const left = event.clientX - event.currentTarget.getBoundingClientRect().left;
    let best = 0;
    days.forEach((day, i) => {
      if (Math.abs(x(day) - left) < Math.abs(x(days[best]!) - left)) best = i;
    });
    setAt(best);
  };
  const key = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (step === 0) return;
    event.preventDefault();
    setAt(Math.min(Math.max((index ?? days.length) + step, 0), days.length - 1));
  };

  const shown = index ?? days.length - 1;
  return (
    <section className="chart" aria-labelledby={heading}>
      <header>
        <h3 id={heading}>
          {title} <small>{unit}</small>
        </h3>
        <button type="button" aria-pressed={table} onClick={() => setTable(!table)}>
          Table
        </button>
      </header>
      <p className="reading">
        <span>
          Day {count(days[shown] ?? 0)}, {seasonName(days[shown] ?? 0).toLowerCase()}
        </span>
        {lines.map((line) => (
          <span key={line.name}>
            {line.mark ?? (
              <svg className="key" viewBox="0 0 16 4" aria-hidden="true">
                <line x1="0" x2="16" y1="2" y2="2" stroke={line.colour} strokeWidth="3" strokeDasharray={line.dash} />
              </svg>
            )}
            {line.name} <strong>{format(line.values[shown] ?? 0)}</strong>
          </span>
        ))}
      </p>
      <div ref={box}>
        {table ? (
          <DataTable {...{ title, days, lines, format }} />
        ) : (
          <svg
            width={width}
            height={HEIGHT}
            role="img"
            aria-label={`${title}, day ${first} to ${last}. Left and right arrow keys read single days.`}
            tabIndex={0}
            onPointerMove={point}
            onPointerDown={point}
            onPointerLeave={() => setAt(null)}
            onBlur={() => setAt(null)}
            onKeyDown={key}
          >
            {[0, 0.5, 1].map((share) => (
              <g key={share}>
                <line
                  className="grid"
                  x1={PAD.left}
                  x2={width - PAD.right}
                  y1={y(top * share)}
                  y2={y(top * share)}
                />
                <text x={PAD.left - 6} y={y(top * share) + 4} textAnchor="end">
                  {compact.format(top * share)}
                </text>
              </g>
            ))}
            <text x={PAD.left} y={HEIGHT - 5}>
              day {count(first)}
            </text>
            <text x={width - PAD.right} y={HEIGHT - 5} textAnchor="end">
              {count(last)}
            </text>
            {lines.map((line) => (
              <polyline
                key={line.name}
                points={line.values.map((value, i) => `${x(days[i]!).toFixed(1)},${y(value).toFixed(1)}`).join(' ')}
                stroke={line.colour}
                strokeDasharray={line.dash}
              />
            ))}
            {index !== null && (
              <>
                <line className="cross" x1={x(days[index]!)} x2={x(days[index]!)} y1={PAD.top} y2={HEIGHT - PAD.bottom} />
                {lines.map((line) => (
                  <circle key={line.name} cx={x(days[index]!)} cy={y(line.values[index]!)} r="4" fill={line.colour} />
                ))}
              </>
            )}
          </svg>
        )}
      </div>
    </section>
  );
}

function DataTable({ title, days, lines, format }: { title: string; days: number[]; lines: Line[]; format: (value: number) => string }) {
  return (
    // Focusable, so the keyboard can scroll it.
    <div className="table" tabIndex={0} role="region" aria-label={`${title}, table`}>
      <table>
        <thead>
          <tr>
            <th scope="col">Day</th>
            {lines.map((line) => (
              <th key={line.name} scope="col">
                {line.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {days
            .map((day, i) => (
              <tr key={day}>
                <th scope="row">{count(day)}</th>
                {lines.map((line) => (
                  <td key={line.name}>{format(line.values[i]!)}</td>
                ))}
              </tr>
            ))
            .reverse()}
        </tbody>
      </table>
    </div>
  );
}
