export interface Prefs {
  /** Index into SPEEDS. */
  speed: number;
  lastWorld: string | null;
  reducedMotion: boolean;
}

const KEY = 'life.ui';
const DEFAULTS: Prefs = { speed: 1, lastWorld: null, reducedMotion: false };

export function readPrefs(): Prefs {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    // Blocked or damaged storage only costs the user their preferences.
    return DEFAULTS;
  }
}

export function writePrefs(change: Partial<Prefs>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readPrefs(), ...change }));
  } catch {}
}
