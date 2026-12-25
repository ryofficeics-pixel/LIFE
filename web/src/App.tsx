import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { leaveWorld, messageOf } from './app/actions';
import { session, useSession, useSim } from './app/instance';
import { readPrefs, writePrefs } from './app/prefs';
import { Data } from './screens/Data';
import { Events } from './screens/Events';
import { NewWorld } from './screens/NewWorld';
import { Settings } from './screens/Settings';
import { World } from './screens/World';
import { ConfirmDialog } from './ui/dialog';

const SCREENS = ['World', 'Data', 'Events', 'Settings'] as const;
type Screen = (typeof SCREENS)[number];

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

function useSystemCalm() {
  const [matches, setMatches] = useState(calm.matches);
  useEffect(() => {
    const update = () => setMatches(calm.matches);
    calm.addEventListener('change', update);
    return () => calm.removeEventListener('change', update);
  }, []);
  return matches;
}

export function App() {
  const [screen, setScreen] = useState<Screen>('World');
  const [creating, setCreating] = useState(false);
  const [still, setStill] = useState(() => readPrefs().reducedMotion);
  const systemCalm = useSystemCalm();
  const failure = useSim((s) => s.failure);
  const notice = useSession((s) => s.notice);

  return (
    <div className="app">
      <nav aria-label="Screens">
        {SCREENS.map((name) => (
          <button
            key={name}
            type="button"
            aria-current={screen === name ? 'page' : undefined}
            onClick={() => setScreen(name)}
          >
            {name}
          </button>
        ))}
      </nav>
      <main>
        {failure && <Failure reason={failure} />}
        <Update />
        {notice && (
          <div className="notice" role="status">
            <p>{notice}</p>
            <button type="button" onClick={session.dismiss}>
              Dismiss
            </button>
          </div>
        )}
        {/* Stays mounted, so the camera and the tool survive a visit to another screen. */}
        <div className="screen" hidden={screen !== 'World'}>
          <World still={still || systemCalm} onCreate={() => setCreating(true)} />
        </div>
        {screen === 'Data' && <Data />}
        {screen === 'Events' && <Events />}
        {screen === 'Settings' && (
          <Settings
            still={still}
            onStill={(next) => {
              setStill(next);
              writePrefs({ reducedMotion: next });
            }}
            onNew={() => setCreating(true)}
            onOpened={() => setScreen('World')}
          />
        )}
      </main>
      {creating && (
        <NewWorld
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            setScreen('World');
          }}
        />
      )}
      <ConfirmDialog />
    </div>
  );
}

function Update() {
  const {
    needRefresh: [waiting],
    updateServiceWorker,
  } = useRegisterSW();
  if (!waiting) return null;
  const update = async () => {
    await leaveWorld(() => updateServiceWorker(true));
  };
  return (
    <div className="notice" role="status">
      <p>A new version is ready.</p>
      <button type="button" onClick={update}>
        Save and update
      </button>
    </div>
  );
}

function Failure({ reason }: { reason: string }) {
  const [error, setError] = useState('');
  const saved = useSession((s) => Boolean(s.open?.handle));
  return (
    <div className="notice" role="alert">
      <p>
        The engine stopped: {error || reason}.{' '}
        {saved ? 'The last save is safe.' : 'This world was not saved.'}
      </p>
      <button
        type="button"
        onClick={() => session.recover().catch((e) => setError(messageOf(e)))}
      >
        {saved ? 'Reload last save' : 'Restart the engine'}
      </button>
    </div>
  );
}
