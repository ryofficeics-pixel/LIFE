import { useEffect, useState } from 'react';
import { messageOf } from '../app/actions';
import { client, session, useSession, useSim } from '../app/instance';
import { readPrefs } from '../app/prefs';
import type { SaveStatus } from '../app/session';
import { cellsAround } from '../render/hex';
import { MapView } from '../render/MapView';
import { type Disaster, SPECIES, type Species } from '../sim/protocol';
import { Choice } from '../ui/choice';
import { SpeciesMark } from '../ui/marks';
import { animals, count, DISASTER_NAMES, PLURAL, seasonName } from '../ui/text';
import { Inspector } from './Inspector';
import { AddPanel, ClimatePanel, DisasterPanel, PaintPanel, SettlePanel } from './Tools';

const TOOLS = ['Inspect', 'Add', 'Paint', 'Climate', 'Disaster', 'Settle'] as const;
type Tool = (typeof TOOLS)[number];

const SPEED_LABELS = ['1', '5', '20', 'Max'];

function statusText(status: SaveStatus, dirty: boolean, running: boolean): string {
  switch (status.kind) {
    case 'saving':
      return 'Saving';
    case 'saved':
      return dirty && !running ? 'Unsaved changes' : `Saved at day ${count(status.day)}`;
    case 'failed':
      return `Not saved. ${status.reason}`;
    case 'off':
      return 'Saving is off in this browser';
  }
}

export function World({ still, onCreate }: { still: boolean; onCreate: () => void }) {
  const open = useSession((s) => s.open);
  const ready = useSession((s) => s.ready);
  if (!open) {
    return (
      <div className="empty">
        {ready ? (
          <>
            <h1>LIFE</h1>
            <p>
              An island with 21 kinds of animal, weather, disasters and people who settle it. One tick
              is one day. Change something and see who survives it.
            </p>
            <button type="button" className="primary" onClick={onCreate}>
              Create world
            </button>
          </>
        ) : (
          <p role="status">Opening the last world</p>
        )}
      </div>
    );
  }
  return <OpenWorld name={open.name} still={still} />;
}

function OpenWorld({ name, still }: { name: string; still: boolean }) {
  const running = useSim((s) => s.running);
  const frame = useSim((s) => s.frame);
  const size = useSim((s) => s.opened?.config.size ?? 0);
  const status = useSession((s) => s.status);
  const dirty = useSession((s) => s.dirty);

  const [tool, setTool] = useState<Tool>('Inspect');
  const [selected, setSelected] = useState<number | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [species, setSpecies] = useState<Species>('wolf');
  const [amount, setAmount] = useState(10);
  const [terrain, setTerrain] = useState(6);
  const [radius, setRadius] = useState(1);
  const [disaster, setDisaster] = useState<Disaster>('wildfire');
  const [speed, setSpeed] = useState(() => readPrefs().speed);
  const [message, setMessage] = useState('');

  const attempt = (action: Promise<unknown>, done = '') =>
    action.then(
      () => setMessage(done),
      (error) => setMessage(messageOf(error)),
    );
  const toggle = () => attempt(running ? session.pause() : session.run(speed));
  const changeSpeed = (next: number) => {
    setSpeed(next);
    if (running) void attempt(session.run(next));
  };

  const pick = (cell: number) => {
    setSelected(cell);
    if (tool === 'Add') {
      void attempt(
        session.command({ type: 'spawn', species, count: amount, cell }),
        `Added ${animals(amount, species)}.`,
      );
    } else if (tool === 'Paint') {
      void attempt(session.command({ type: 'paint', cell, radius, terrain }), 'Painted.');
    } else if (tool === 'Disaster') {
      void attempt(
        session.command({ type: 'disaster', kind: disaster, cell }),
        `${DISASTER_NAMES[disaster]} started.`,
      );
    } else if (tool === 'Settle') {
      void attempt(session.command({ type: 'settle', cell }), 'Camp founded.');
    } else setInspecting(true);
  };
  const choose = (next: Tool) => {
    setTool(next);
    setInspecting(false);
    setMessage('');
  };
  const closePanels = () => {
    setInspecting(false);
    setSelected(null);
    choose('Inspect');
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const busy = target.closest('button, input, select, textarea, summary, a, dialog');
      if (event.key !== ' ' || busy) return;
      event.preventDefault();
      void toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const day = frame?.day ?? 0;
  // Counted from the frame: the daily metrics miss animals added since midnight.
  const living = SPECIES.map(() => 0);
  for (const s of frame?.animalSpecies ?? []) living[s]!++;
  return (
    <div className="world">
      <header className="ledger">
        <div className="ledger-title">
          <h1>{name}</h1>
          <p>
            Day {count(day)} · {seasonName(day)} · {frame ? Math.round(frame.temperature) : 0} °C
            {frame && (frame.people > 0 || frame.disasters.length > 0) && (
              <span>
                {[
                  ...(frame.people > 0 ? [`${count(frame.people)} people`] : []),
                  ...frame.disasters.map((d) => DISASTER_NAMES[d]),
                ].join(' · ')}
              </span>
            )}
          </p>
        </div>
        {/* Scrolls sideways, so it must take focus for keyboard users. */}
        <ul className="counts" aria-label="Living animals" tabIndex={0}>
          {SPECIES.map((s, i) => (
            <li key={s}>
              <SpeciesMark species={s} />
              <strong>{count(living[i]!)}</strong>
              <span>{PLURAL[s]}</span>
            </li>
          ))}
        </ul>
        <div className="saving">
          <p role="status" className={status.kind === 'failed' ? 'problem' : undefined}>
            {statusText(status, dirty, running)}
          </p>
          <button
            type="button"
            disabled={status.kind === 'saving' || status.kind === 'off' || !dirty}
            onClick={() => session.save()}
          >
            Save
          </button>
        </div>
      </header>

      <MapView
        overlay={{
          selected,
          brush:
            tool === 'Paint' && selected !== null && size > 0
              ? cellsAround(selected, radius, size)
              : [],
        }}
        speed={speed}
        still={still}
        onPick={pick}
        onSelect={setSelected}
        onEscape={closePanels}
      />

      {tool === 'Inspect' && inspecting && selected !== null && (
        <Inspector cell={selected} onClose={() => setInspecting(false)} />
      )}
      {tool === 'Add' && (
        <AddPanel {...{ species, amount, setSpecies, setAmount }} onClose={closePanels} />
      )}
      {tool === 'Paint' && (
        <PaintPanel {...{ terrain, radius, setTerrain, setRadius }} onClose={closePanels} />
      )}
      {tool === 'Disaster' && (
        <DisasterPanel {...{ disaster, setDisaster }} onClose={closePanels} />
      )}
      {tool === 'Settle' && <SettlePanel onClose={closePanels} />}
      {tool === 'Climate' && (
        <ClimatePanel
          tempOffset={client.getState().frame?.tempOffset ?? 0}
          rainMult={client.getState().frame?.rainMult ?? 1}
          onApply={(tempOffset, rainMult) =>
            attempt(session.command({ type: 'climate', tempOffset, rainMult }), 'Climate changed.')
          }
          onClose={closePanels}
        />
      )}

      <p className="message" role="status">
        {message}
      </p>

      <div className="controls">
        <div className="tools" role="group" aria-label="Tools">
          {TOOLS.map((t) => (
            <button key={t} type="button" aria-pressed={tool === t} onClick={() => choose(t)}>
              {t}
            </button>
          ))}
        </div>
        <div className="transport" role="group" aria-label="Time">
          <button type="button" className="primary" onClick={toggle}>
            {running ? 'Pause' : 'Play'}
          </button>
          <button type="button" disabled={running} onClick={() => attempt(client.step())}>
            Step
          </button>
          <Choice
            legend="Days per second"
            quiet
            options={SPEED_LABELS.map((label, value) => ({ value, label }))}
            value={speed}
            onChange={changeSpeed}
          />
        </div>
      </div>
    </div>
  );
}
