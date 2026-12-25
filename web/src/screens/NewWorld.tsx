import { type FormEvent, useState } from 'react';
import { leaveWorld, messageOf } from '../app/actions';
import { session } from '../app/instance';
import { randomSeed, sized } from '../sim/presets';
import { SPECIES } from '../sim/protocol';
import { Choice } from '../ui/choice';
import { Dialog } from '../ui/dialog';
import { SpeciesMark } from '../ui/marks';
import { PLURAL } from '../ui/text';
import { Slider } from './Tools';

const SIZES = [
  { value: 96, label: 'Small, 96' },
  { value: 192, label: 'Medium, 192' },
  { value: 288, label: 'Large, 288' },
];
const COUNT_KEYS = ['rabbits', 'deer', 'wolves'] as const;

export function NewWorld({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState('Island');
  const [config, setConfig] = useState(() => ({ ...sized(192), seed: randomSeed() }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const change = (part: Partial<typeof config>) => setConfig({ ...config, ...part });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await leaveWorld(async () => {
        await session.create(name.trim(), config);
        onCreated();
      });
    } catch (reason) {
      setError(messageOf(reason));
    }
    setBusy(false);
  };

  return (
    <Dialog title="New world" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>
          Name
          <input
            type="text"
            required
            pattern=".*\S.*"
            maxLength={60}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <div className="seed">
          <label>
            Seed
            <input
              type="text"
              required
              maxLength={60}
              autoComplete="off"
              spellCheck={false}
              value={config.seed}
              onChange={(event) => change({ seed: event.target.value })}
            />
          </label>
          <button type="button" onClick={() => change({ seed: randomSeed() })}>
            New seed
          </button>
        </div>
        <p className="hint">The same seed and settings always give the same world.</p>
        <Choice
          legend="Size, cells per side"
          options={SIZES}
          value={config.size}
          onChange={(size) => {
            const { rabbits, deer, wolves } = sized(size);
            change({ size, rabbits, deer, wolves });
          }}
        />
        <fieldset className="numbers">
          <legend>Animals at the start</legend>
          {COUNT_KEYS.map((key, i) => (
            <label key={key}>
              <span>
                <SpeciesMark species={SPECIES[i]!} /> {PLURAL[SPECIES[i]!]}
              </span>
              <input
                type="number"
                inputMode="numeric"
                required
                min={0}
                max={15000}
                value={Number.isNaN(config[key]) ? '' : config[key]}
                onChange={(event) => change({ [key]: event.target.valueAsNumber })}
              />
            </label>
          ))}
        </fieldset>
        <Slider
          label="Temperature"
          value={config.tempOffset}
          text={`${config.tempOffset > 0 ? '+' : ''}${config.tempOffset} °C`}
          min={-10}
          max={10}
          step={1}
          onChange={(tempOffset) => change({ tempOffset })}
        />
        <Slider
          label="Rain"
          value={Math.round(config.rainMult * 100)}
          text={`${Math.round(config.rainMult * 100)}%`}
          min={0}
          max={200}
          step={10}
          onChange={(rain) => change({ rainMult: rain / 100 })}
        />
        {error && (
          <p role="alert" className="problem">
            {error}
          </p>
        )}
        <div className="actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Generating world' : 'Create world'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
