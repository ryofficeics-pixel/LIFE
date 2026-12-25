import { useEffect, useMemo, useState } from 'react';
import { client, useSession } from '../app/instance';
import { SPECIES_COLOUR } from '../render/palette';
import { CAUSES, SPECIES, type Species } from '../sim/protocol';
import { Chart } from '../ui/Chart';
import { Choice } from '../ui/choice';
import { SpeciesMark } from '../ui/marks';
import { range, thin } from '../ui/series';
import { count, PLURAL } from '../ui/text';

const RANGES = [
  { value: 90, label: 'Season' },
  { value: 360, label: 'Year' },
  { value: Infinity, label: 'All' },
];
const REFRESH_MS = 250;
const MAX_POINTS = 180;
const BIRTHS = '#2ba3bd';
const DEATHS = '#d9743f';

/** The history, at most four times a second: the charts cost more than the map. */
function useHistory() {
  const [metrics, setMetrics] = useState(() => client.getState().metrics);
  useEffect(() => {
    const timer = setInterval(() => setMetrics(client.getState().metrics), REFRESH_MS);
    return () => clearInterval(timer);
  }, []);
  return metrics;
}

export function Data() {
  const open = useSession((s) => s.open);
  const metrics = useHistory();
  const [span, setSpan] = useState(360);
  const [species, setSpecies] = useState<Species>('rabbit');
  const rows = useMemo(() => range(metrics, span), [metrics, span]);
  const points = useMemo(() => thin(rows, MAX_POINTS), [rows]);

  if (!open || metrics.length < 2) {
    return (
      <div className="page">
        <h1>Data</h1>
        <p>{open ? 'Run at least one day to see charts.' : 'No world is open.'}</p>
      </div>
    );
  }
  const days = points.map((p) => p.day);
  const s = SPECIES.indexOf(species);
  return (
    <div className="page wide">
      <h1>Data</h1>
      <Choice legend="Range" options={RANGES} value={span} onChange={setSpan} />
      <h2>Populations</h2>
      <div className="charts">
        {SPECIES.map((name, i) => (
          <Chart
            key={name}
            title={PLURAL[name]}
            unit="living"
            days={days}
            lines={[
              {
                name: PLURAL[name],
                colour: SPECIES_COLOUR[name],
                mark: <SpeciesMark species={name} />,
                values: points.map((p) => p.counts[i]!),
              },
            ]}
          />
        ))}
      </div>
      <h2>Births and deaths</h2>
      <Choice
        legend="Species"
        options={SPECIES.map((value) => ({
          value,
          label: (
            <>
              <SpeciesMark species={value} /> {PLURAL[value]}
            </>
          ),
        }))}
        value={species}
        onChange={setSpecies}
      />
      <div className="charts">
        <Chart
          title={`${PLURAL[species]} per day`}
          unit="mean"
          digits={2}
          days={days}
          lines={[
            { name: 'Births', colour: BIRTHS, values: points.map((p) => p.births[s]!) },
            {
              name: 'Deaths',
              colour: DEATHS,
              dash: '5 3',
              values: points.map((p) => p.deaths[s]!.reduce((a, b) => a + b, 0)),
            },
          ]}
        />
        <Causes
          title={`Why ${PLURAL[species].toLowerCase()} died`}
          totals={CAUSES.map((_, c) => rows.reduce((sum, row) => sum + row.deaths[s]![c]!, 0))}
        />
      </div>
      <h2>Island</h2>
      <div className="charts">
        <Chart
          title="Grass"
          unit="tonnes of dry matter"
          digits={1}
          days={days}
          lines={[{ name: 'Grass', colour: '#6fa84f', values: points.map((p) => p.grass / 1000) }]}
        />
        <Chart
          title="People"
          unit="living"
          days={days}
          lines={[{ name: 'People', colour: '#edf2e9', values: points.map((p) => p.people) }]}
        />
        <Chart
          title="Soil water"
          unit="mm, mean"
          days={days}
          lines={[{ name: 'Soil water', colour: BIRTHS, values: points.map((p) => p.soilWater) }]}
        />
        <Chart
          title="Animal diversity"
          unit="Shannon index"
          digits={2}
          days={days}
          lines={[{ name: 'Index', colour: '#f2b441', values: points.map((p) => p.shannon) }]}
        />
      </div>
      <p className="hint">
        The index is 0 with one species and 3.04 with 21 equally common ones. It counts animals
        only, so it is a rough measure.
      </p>
    </div>
  );
}

function Causes({ title, totals }: { title: string; totals: number[] }) {
  const most = Math.max(...totals, 1);
  return (
    <section className="chart">
      <header>
        <h3>
          {title} <small>in this range</small>
        </h3>
      </header>
      <dl className="bars">
        {CAUSES.map((cause, i) => (
          <div key={cause}>
            <dt>{cause}</dt>
            <dd>
              <span style={{ width: `${(100 * totals[i]!) / most}%` }} />
              {count(totals[i]!)}
            </dd>
          </div>
        ))}
      </dl>
      <p className="hint">Background covers accidents and ordinary illness. Epidemics count as Disaster.</p>
    </section>
  );
}
