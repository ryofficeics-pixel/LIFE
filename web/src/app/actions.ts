import { confirm } from '../ui/dialog';
import { session } from './instance';

/** Runs `action` once the open world is safe, or the user accepts losing its unsaved days. */
export async function leaveWorld(action: () => Promise<void>) {
  const safe = await session.settle();
  const leave =
    safe ||
    (await confirm(
      'Leave this world?',
      'Its newest days are not saved. Export it first if you want to keep them.',
      'Leave anyway',
    ));
  if (leave) await action();
}

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Safari still reads the URL after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
