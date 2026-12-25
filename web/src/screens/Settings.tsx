import { type ChangeEvent, type FormEvent, useEffect, useState } from 'react';
import { download, leaveWorld, messageOf } from '../app/actions';
import { session, useSession, useSim } from '../app/instance';
import type { WorldRecord } from '../storage/store';
import { confirm, Dialog } from '../ui/dialog';
import { count } from '../ui/text';

interface SettingsProps {
  still: boolean;
  onStill: (still: boolean) => void;
  onNew: () => void;
  onOpened: () => void;
}

const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function useStorageUse(worlds: WorldRecord[]) {
  const [use, setUse] = useState<number | null>(null);
  useEffect(() => {
    navigator.storage?.estimate?.().then(
      ({ usage }) => setUse(usage ?? null),
      () => setUse(null),
    );
  }, [worlds]);
  return use;
}

export function Settings({ still, onStill, onNew, onOpened }: SettingsProps) {
  const worlds = useSession((s) => s.worlds);
  const open = useSession((s) => s.open);
  const modelVersion = useSim((s) => s.opened?.modelVersion);
  const [renaming, setRenaming] = useState<WorldRecord | null>(null);
  const [message, setMessage] = useState('');
  const use = useStorageUse(worlds);
  const openId = open?.handle?.world.id;

  const attempt = async (action: () => Promise<unknown>, done = '') => {
    setMessage('');
    try {
      await action();
      setMessage(done);
    } catch (error) {
      setMessage(messageOf(error));
    }
  };
  const exportWorld = (id: string | null) =>
    attempt(async () => {
      // The open world first gets its newest days into the store.
      if (id !== null && id === openId) await session.save();
      const file = await session.exportWorld(id);
      download(file.name, file.text);
    }, 'Exported. Keep the file outside this browser.');
  const importWorld = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Lets the same file be chosen again after an error.
    event.target.value = '';
    if (!file) return;
    void attempt(() =>
      leaveWorld(async () => {
        await session.importWorld(file);
        onOpened();
      }),
    );
  };
  const remove = (world: WorldRecord) =>
    attempt(async () => {
      const yes = await confirm(
        `Delete "${world.name}"?`,
        `Its ${count(world.day)} days are removed from this browser. This cannot be undone.`,
        'Delete world',
      );
      if (yes) await session.remove(world.id);
    });
  const reset = () =>
    attempt(async () => {
      const yes = await confirm(
        `Reset "${open?.name}" to day 0?`,
        'Its history and your changes are removed. The seed and start settings stay.',
        'Reset world',
      );
      if (!yes) return;
      await session.reset();
      onOpened();
    });

  return (
    <div className="page">
      <h1>Settings</h1>
      <p role="status" className="message">
        {message}
      </p>

      <section>
        <h2>Worlds</h2>
        <div className="actions start">
          <button type="button" className="primary" onClick={onNew}>
            New world
          </button>
          <label className="button">
            Import file
            <input type="file" accept=".json,application/json" onChange={importWorld} />
          </label>
        </div>
        {open && !open.handle && (
          <div className="actions start">
            <button type="button" onClick={() => exportWorld(null)}>
              Export the open world
            </button>
          </div>
        )}
        {worlds.length === 0 ? (
          <p>No saved worlds.</p>
        ) : (
          <ul className="worlds">
            {worlds.map((world) => (
              <li key={world.id}>
                <h3>
                  {world.name} {world.id === openId && <small>open</small>}
                </h3>
                <p>
                  Day {count(world.day)}, {world.size} cells per side, seed {world.seed}
                  <br />
                  Saved {when.format(new Date(world.updatedAt))}
                </p>
                <div className="actions start">
                  {world.id === openId ? (
                    <button type="button" onClick={reset}>
                      Reset
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        attempt(() =>
                          leaveWorld(async () => {
                            await session.open(world.id);
                            onOpened();
                          }),
                        )
                      }
                    >
                      Open
                    </button>
                  )}
                  <button type="button" onClick={() => setRenaming(world)}>
                    Rename
                  </button>
                  <button type="button" onClick={() => exportWorld(world.id)}>
                    Export
                  </button>
                  <button type="button" className="danger" onClick={() => remove(world)}>
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {use !== null && (
          <p className="hint">
            This site uses {(use / 1e6).toFixed(1)} MB in this browser. Clearing browser data
            deletes the worlds, so export the ones you want to keep.
          </p>
        )}
      </section>

      <section>
        <h2>Display</h2>
        <label className="check">
          <input
            type="checkbox"
            checked={still}
            onChange={(event) => onStill(event.target.checked)}
          />
          Reduced motion: animals jump from day to day
        </label>
      </section>

      <section>
        <h2>About the model</h2>
        <p>
          Every animal is simulated on its own: it ages, burns energy, looks for food, flees, breeds
          and dies. Each species has its own ground, food and breeding season. Some hunt in packs or
          keep to herds, frogs and bears sleep through winter, and storks leave. Plants grow with
          temperature and water. People farm, fish, hunt and build by fixed rules.
        </p>
        <p>
          The numbers are assumptions, tuned until all 21 species usually last five years on the
          default map. None is measured data. Do not use LIFE to predict a real place.
        </p>
        <ul>
          <li>Space is compressed: a real wolf needs far more land than this island has.</li>
          <li>Behaviour is a short list of rules, far simpler than a real animal.</li>
          <li>Some species last only because newcomers arrive from outside the island.</li>
          <li>There are no sexes or genes, and disease appears only as an epidemic.</li>
          <li>Rain falls evenly, and rivers do not exist.</li>
        </ul>
        {modelVersion && <p className="hint">Model version {modelVersion}</p>}
      </section>

      {renaming && (
        <Rename
          world={renaming}
          onClose={() => setRenaming(null)}
          onSave={(name) => {
            setRenaming(null);
            void attempt(() => session.rename(renaming.id, name));
          }}
        />
      )}
    </div>
  );
}

interface RenameProps {
  world: WorldRecord;
  onClose: () => void;
  onSave: (name: string) => void;
}

function Rename({ world, onClose, onSave }: RenameProps) {
  const [name, setName] = useState(world.name);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave(name.trim());
  };
  return (
    <Dialog title="Rename world" onClose={onClose}>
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
        <div className="actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary">
            Rename
          </button>
        </div>
      </form>
    </Dialog>
  );
}
