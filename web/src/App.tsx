import { useState, useSyncExternalStore } from 'react';
import { SimClient } from './sim/client';
import { DEFAULT_CONFIG } from './sim/protocol';

export function App() {
  const [client] = useState(() => new SimClient());
  const { frame, failure } = useSyncExternalStore(client.subscribe, client.getState);
  if (failure) return <main role="alert">The engine stopped: {failure}</main>;
  return (
    <main>
      <h1>LIFE</h1>
      {frame ? (
        <>
          <p>Day {frame.day}</p>
          <button type="button" onClick={() => client.step()}>
            Step
          </button>
        </>
      ) : (
        <button type="button" onClick={() => client.create({ ...DEFAULT_CONFIG, seed: 'life' })}>
          Create world
        </button>
      )}
    </main>
  );
}
