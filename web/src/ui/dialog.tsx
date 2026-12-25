import { type ReactNode, useEffect, useId, useRef, useSyncExternalStore } from 'react';

interface DialogProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export function Dialog({ title, onClose, children }: DialogProps) {
  const element = useRef<HTMLDialogElement>(null);
  const label = useId();
  useEffect(() => {
    const dialog = element.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={element}
      aria-labelledby={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id={label}>{title}</h2>
      {children}
    </dialog>
  );
}

interface Question {
  title: string;
  body: string;
  action: string;
  answer: (yes: boolean) => void;
}

let question: Question | null = null;
const listeners = new Set<() => void>();
const set = (next: Question | null) => {
  question = next;
  for (const listener of listeners) listener();
};

/** Resolves to true when the user chooses `action`. */
export const confirm = (title: string, body: string, action: string) =>
  new Promise<boolean>((resolve) => {
    set({
      title,
      body,
      action,
      answer(yes) {
        set(null);
        resolve(yes);
      },
    });
  });

export function ConfirmDialog() {
  const open = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => question,
  );
  if (!open) return null;
  return (
    <Dialog title={open.title} onClose={() => open.answer(false)}>
      <p>{open.body}</p>
      <div className="actions">
        <button type="button" onClick={() => open.answer(false)}>
          Cancel
        </button>
        <button type="button" className="danger" onClick={() => open.answer(true)}>
          {open.action}
        </button>
      </div>
    </Dialog>
  );
}
