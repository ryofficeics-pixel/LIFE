import type { SimClient } from '../sim/client';
import { type Command, type Config, type EventRow, SPEEDS } from '../sim/protocol';
import type { Content } from '../storage/checksum';
import { exportFile, fileName, readFile } from '../storage/file';
import type { Handle, Store, WorldRecord } from '../storage/store';
import { readPrefs, writePrefs } from './prefs';

export type Engine = Pick<
  SimClient,
  | 'getState'
  | 'subscribe'
  | 'create'
  | 'load'
  | 'save'
  | 'run'
  | 'pause'
  | 'command'
  | 'close'
  | 'restart'
>;

export type SaveStatus =
  | { kind: 'saving' }
  | { kind: 'saved'; day: number; at: Date }
  | { kind: 'failed'; reason: string }
  | { kind: 'off' };

export interface SessionState {
  /** False until the last world is open again or there is none. */
  ready: boolean;
  open: { name: string; handle: Handle | null } | null;
  status: SaveStatus;
  /** Days or changes since the last save. */
  dirty: boolean;
  worlds: WorldRecord[];
  notice: string | null;
}

const AUTOSAVE_MS = 30_000;

function explain(error: unknown): string {
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return 'The storage is full. Export this world or delete another one.';
  }
  return error instanceof Error ? error.message : String(error);
}

/** Joins the running engine and the stored worlds. The only code that saves. */
export class Session {
  private state: SessionState = {
    ready: false,
    open: null,
    status: { kind: 'off' },
    dirty: false,
    worlds: [],
    notice: null,
  };
  private listeners = new Set<() => void>();
  private store: Store | null = null;
  private saved: { day: number | undefined; event: EventRow | undefined } | null = null;
  private saving: Promise<void> | null = null;
  private again = false;
  private resume = false;
  private timer: ReturnType<typeof setInterval> | undefined;
  private unsubscribe: () => void;

  constructor(
    private engine: Engine,
    private connect: () => Promise<Store>,
  ) {
    this.unsubscribe = engine.subscribe(() => this.compare());
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = () => this.state;

  async start() {
    try {
      this.store = await this.connect();
      await this.refresh();
    } catch {
      this.update({ notice: 'This browser does not allow storage. Worlds are lost on closing.' });
    }
    const last = readPrefs().lastWorld;
    if (this.state.worlds.some((w) => w.id === last)) {
      await this.open(last!).catch((error) => this.update({ notice: explain(error) }));
    }
    this.update({ ready: true });
  }

  stop() {
    this.unsubscribe();
    clearInterval(this.timer);
  }

  async create(name: string, config: Config) {
    await this.engine.create(config);
    await this.adopt(name);
  }

  async open(id: string) {
    const { world, saves } = await this.stored().load(id);
    let reason = '';
    for (const save of saves) {
      try {
        await this.engine.load(save.state, save.metrics, save.events);
      } catch (error) {
        reason = ` ${explain(error)}`;
        continue;
      }
      const { day } = this.engine.getState().opened!;
      this.opened(world.name, { world, base: save.generation });
      if (save.generation !== world.generation) {
        this.update({ notice: `The newest save was damaged. Restored day ${day}.` });
      }
      return;
    }
    throw new Error(`The saves of "${world.name}" could not be opened. Nothing was deleted.${reason}`);
  }

  async reset() {
    const { opened } = this.engine.getState();
    if (!opened) return;
    await this.engine.create(opened.config);
    await this.save();
  }

  async run(speed = readPrefs().speed) {
    writePrefs({ speed });
    await this.engine.run(SPEEDS[speed] ?? 1);
    clearInterval(this.timer);
    this.timer = setInterval(() => this.autosave(), AUTOSAVE_MS);
  }

  async pause() {
    clearInterval(this.timer);
    this.resume = false;
    await this.engine.pause();
    await this.autosave();
  }

  async command(command: Command) {
    await this.engine.command(command);
    await this.autosave();
  }

  /** Stops a hidden page, so it does not come back a hundred years later. */
  async hide() {
    const { running, opened } = this.engine.getState();
    if (!opened) return;
    await this.pause();
    this.resume = running;
  }

  async show() {
    if (this.resume) await this.run();
    this.resume = false;
  }

  save(): Promise<void> {
    this.again = true;
    this.saving ??= this.saveAll().finally(() => {
      this.saving = null;
    });
    return this.saving;
  }

  /** Pauses and saves. False when leaving the open world would lose something. */
  async settle(): Promise<boolean> {
    if (!this.state.open || this.engine.getState().failure) return true;
    await this.pause();
    return !this.state.dirty && this.state.status.kind === 'saved';
  }

  async rename(id: string, name: string) {
    await this.stored().rename(id, name);
    const { open } = this.state;
    if (open?.handle?.world.id === id) this.update({ open: { ...open, name } });
    await this.refresh();
  }

  async remove(id: string) {
    if (this.state.open?.handle?.world.id === id) {
      clearInterval(this.timer);
      await this.saving;
      await this.engine.close();
      this.saved = null;
      writePrefs({ lastWorld: null });
      this.update({ open: null, dirty: false });
    }
    await this.stored().remove(id);
    await this.refresh();
  }

  /** The stored world, or the open one when `id` is null. */
  async exportWorld(id: string | null): Promise<{ name: string; text: string }> {
    if (id === null) {
      const { opened } = this.engine.getState();
      if (!opened || !this.state.open) throw new Error('No world is open.');
      const { name } = this.state.open;
      const { day, content } = await this.snapshot();
      return {
        name: fileName(name, day),
        text: await exportFile(name, opened.modelVersion, content),
      };
    }
    const { world, saves } = await this.stored().load(id);
    const save = saves[0];
    if (!save) throw new Error(`The saves of "${world.name}" are damaged.`);
    const { state, metrics, events } = save;
    return {
      name: fileName(world.name, world.day),
      text: await exportFile(world.name, world.modelVersion, { state, metrics, events }),
    };
  }

  async importWorld(file: Blob) {
    const { name, content } = await readFile(file);
    await this.engine.load(content.state, content.metrics, content.events);
    await this.adopt(name);
  }

  /** Replaces a dead engine and opens the last save. */
  async recover() {
    const id = this.state.open?.handle?.world.id;
    this.engine.restart();
    this.saved = null;
    this.update({ open: null, dirty: false });
    if (id) await this.open(id);
  }

  dismiss = () => this.update({ notice: null });

  private stored(): Store {
    if (!this.store) throw new Error('This browser does not allow storage.');
    return this.store;
  }

  /** Stores the engine's new world as a new record. */
  private async adopt(name: string) {
    this.opened(name, null);
    if (!this.store) return;
    this.update({ status: { kind: 'saving' } });
    try {
      const { opened } = this.engine.getState();
      const { day, content, mark } = await this.snapshot();
      const handle = await this.store.create(name, { ...opened!, day }, content);
      // Asks the browser not to evict worlds when the disk fills up. It may say no.
      void navigator.storage?.persist?.().catch(() => {});
      this.saved = mark;
      this.opened(name, handle);
      await this.refresh();
    } catch (error) {
      this.update({ status: { kind: 'failed', reason: explain(error) } });
    }
  }

  private opened(name: string, handle: Handle | null) {
    clearInterval(this.timer);
    this.resume = false;
    this.saved = handle ? this.mark() : null;
    this.update({
      open: { name, handle },
      dirty: !handle,
      notice: null,
      status: handle
        ? { kind: 'saved', day: this.day(), at: new Date(handle.world.updatedAt) }
        : { kind: 'off' },
    });
    writePrefs({ lastWorld: handle?.world.id ?? null });
  }

  private async autosave() {
    if (this.state.dirty && this.store) await this.save();
  }

  private async saveAll() {
    while (this.again) {
      this.again = false;
      await this.saveOnce();
    }
  }

  private async saveOnce() {
    const { open } = this.state;
    if (!open || !this.store) return;
    if (!open.handle) return this.adopt(open.name);
    this.update({ status: { kind: 'saving' } });
    try {
      const { day, content, mark } = await this.snapshot();
      const handle = await this.store.save(open.handle, day, content);
      this.saved = mark;
      this.update({
        open: { ...this.state.open!, handle },
        status: { kind: 'saved', day, at: new Date(handle.world.updatedAt) },
      });
      this.compare();
      await this.refresh();
    } catch (error) {
      this.update({ status: { kind: 'failed', reason: explain(error) } });
    }
  }

  private async snapshot(): Promise<{ day: number; content: Content; mark: Session['saved'] }> {
    const state = await this.engine.save();
    // The worker sent every row up to this state before its reply.
    const { metrics, events } = this.engine.getState();
    return { day: this.day(), content: { state, metrics, events }, mark: this.mark() };
  }

  private day() {
    const { frame, opened } = this.engine.getState();
    return frame?.day ?? opened?.day ?? 0;
  }

  private mark() {
    return { day: this.day(), event: this.engine.getState().events.at(-1) };
  }

  private compare() {
    if (!this.saved) return;
    const now = this.mark();
    const dirty = now.day !== this.saved.day || now.event !== this.saved.event;
    if (dirty !== this.state.dirty) this.update({ dirty });
  }

  private async refresh() {
    if (this.store) this.update({ worlds: await this.store.list() });
  }

  private update(change: Partial<SessionState>) {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }
}
