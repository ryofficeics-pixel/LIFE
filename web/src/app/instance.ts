import { useSyncExternalStore } from 'react';
import { SimClient, type SimState } from '../sim/client';
import { openStore } from '../storage/store';
import { Session, type SessionState } from './session';

export const client = new SimClient();
export const session = new Session(client, openStore);

/** `select` must return a stored value, not a new object. */
export const useSim = <T>(select: (state: SimState) => T): T =>
  useSyncExternalStore(client.subscribe, () => select(client.getState()));

export const useSession = <T>(select: (state: SessionState) => T): T =>
  useSyncExternalStore(session.subscribe, () => select(session.getState()));

export function startApp() {
  void session.start();
  document.addEventListener('visibilitychange', () => {
    void (document.hidden ? session.hide() : session.show()).catch(() => {});
  });
}
