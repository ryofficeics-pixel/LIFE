import type { HistoryRow } from '../sim/history';
import type { EventRow } from '../sim/protocol';

export interface Content {
  /** Engine snapshot, never parsed in JavaScript. */
  state: string;
  metrics: HistoryRow[];
  events: EventRow[];
}

export async function checksum({ state, metrics, events }: Content): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify([state, metrics, events]));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
