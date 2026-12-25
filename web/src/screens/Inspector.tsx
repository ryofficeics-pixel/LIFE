import { useEffect, useState } from 'react';
import { client, useSim } from '../app/instance';
import { TERRAIN_SWATCH } from '../render/palette';
import { type CellReport, SPECIES, TERRAIN } from '../sim/protocol';
import { HexMark, SpeciesMark } from '../ui/marks';
import { ageText, animals, count, STAGE_NAMES } from '../ui/text';
import { Panel } from './Tools';

const REFRESH_MS = 250;
const LISTED = 30;

export function Inspector({ cell, onClose }: { cell: number; onClose: () => void }) {
  const [report, setReport] = useState<CellReport | null>(null);
  const running = useSim((s) => s.running);
  const frame = useSim((s) => (s.running ? null : s.frame));

  useEffect(() => {
    let current = true;
    const ask = () =>
      client.inspect(cell).then(
        (next) => current && setReport(next),
        () => {},
      );
    void ask();
    const timer = running ? setInterval(ask, REFRESH_MS) : undefined;
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [cell, running, frame]);

  if (!report) return null;
  const { terrain, grass, capacity, water, temperature, elevation, fertility, settlement } = report;
  const wet = TERRAIN[terrain] === 'Lake' || TERRAIN[terrain] === 'Sea';
  const living = SPECIES.map((s) => ({
    species: s,
    list: report.animals.filter((a) => a.species === s),
  })).filter(({ list }) => list.length > 0);
  return (
    <Panel title={TERRAIN[terrain] ?? 'Cell'} onClose={onClose}>
      <dl className="facts">
        <div>
          <dt>Ground</dt>
          <dd>
            <HexMark colour={TERRAIN_SWATCH[terrain] ?? '#fff'} /> cell {report.cell}
          </dd>
        </div>
        <div>
          <dt>Temperature</dt>
          <dd>{temperature.toFixed(1)} °C</dd>
        </div>
        {capacity > 0 && (
          <>
            <div>
              <dt>{wet ? 'Water plants' : TERRAIN[terrain] === 'Field' ? 'Crop' : 'Grass'}</dt>
              <dd>
                {grass.toFixed(1)} of {capacity.toFixed(0)} kg
              </dd>
            </div>
            {!wet && (
              <>
                <div>
                  <dt>Soil water</dt>
                  <dd>{water.toFixed(0)} mm</dd>
                </div>
                <div>
                  <dt>Fertility</dt>
                  <dd>{Math.round(fertility * 100)}%</dd>
                </div>
              </>
            )}
          </>
        )}
        <div>
          <dt>Elevation</dt>
          <dd>{Math.round(elevation * 100)}%</dd>
        </div>
      </dl>
      {settlement && (
        <p>
          A {STAGE_NAMES[settlement.stage]} of {count(settlement.people)} people, with food for{' '}
          {count(settlement.food / Math.max(settlement.people * 10, 1))} days.
        </p>
      )}
      {living.length === 0 ? (
        <p className="hint">No animals on this cell.</p>
      ) : (
        living.map(({ species, list }) => (
          <div key={species}>
            <h3>
              <SpeciesMark species={species} /> {animals(list.length, species)}
            </h3>
            <ul className="animals">
              {list.slice(0, LISTED).map((a) => (
                <li key={a.id}>
                  <span>
                    {ageText(a.age)}, {a.mature ? 'adult' : 'young'}
                  </span>
                  <span>
                    {a.energy.toFixed(1)} of {a.energyMax} MJ
                  </span>
                  <meter
                    aria-label="Energy"
                    min={0}
                    max={a.energyMax}
                    low={a.energyMax * 0.25}
                    value={a.energy}
                  />
                </li>
              ))}
            </ul>
            {list.length > LISTED && <p className="hint">and {list.length - LISTED} more</p>}
          </div>
        ))
      )}
    </Panel>
  );
}
