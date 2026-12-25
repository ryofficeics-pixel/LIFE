import { appendEvents, appendMetrics, type HistoryRow } from './history';
import type {
  Command,
  Config,
  EventRow,
  Frame,
  Land,
  Message,
  Opened,
  Replies,
  Request,
  ToWorker,
} from './protocol';

export interface SimState {
  opened: Opened | null;
  land: Land | null;
  frame: Frame | null;
  metrics: HistoryRow[];
  events: EventRow[];
  running: boolean;
  /** Set when the engine stopped; every later request fails. */
  failure: string | null;
}

interface Pending {
  resolve(value: Replies[Request['type']]): void;
  reject(error: Error): void;
}

const EMPTY = { opened: null, land: null, frame: null, metrics: [], events: [], running: false };

const spawn = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
const nextFrame = (callback: () => void) =>
  'requestAnimationFrame' in globalThis ? requestAnimationFrame(callback) : setTimeout(callback);

export class SimClient {
  private state: SimState = { ...EMPTY, failure: null };
  private listeners = new Set<() => void>();
  private pending = new Map<number, Pending>();
  private queue: ToWorker[] | null = [];
  private nextId = 1;
  private worker: Worker;

  constructor(private createWorker: () => Worker = spawn) {
    this.worker = this.connect();
  }

  /** Replaces a worker that failed. The world has to be opened again. */
  restart() {
    this.worker.terminate();
    this.queue = [];
    this.worker = this.connect();
    this.update({ ...EMPTY, failure: null });
  }

  private connect() {
    const worker = this.createWorker();
    worker.onmessage = ({ data }: MessageEvent<Message>) => this.receive(data);
    worker.onerror = (event) => {
      event.preventDefault();
      this.fail(event.message || 'The engine stopped');
    };
    return worker;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = () => this.state;

  request<R extends Request>(request: R): Promise<Replies[R['type']]> {
    if (this.state.failure) return Promise.reject(new Error(this.state.failure));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as Pending['resolve'], reject });
      if (this.queue) this.queue.push({ id, request });
      else this.worker.postMessage({ id, request });
    });
  }

  async create(config: Config) {
    const opened = await this.request({ type: 'create', config });
    this.update({ ...EMPTY, opened });
  }

  async load(state: string, metrics: HistoryRow[], events: EventRow[]) {
    const opened = await this.request({ type: 'load', state });
    this.update({ ...EMPTY, opened, metrics, events });
  }

  async run(daysPerSecond: number) {
    await this.request({ type: 'run', daysPerSecond });
    this.update({ running: true });
  }

  async pause() {
    await this.request({ type: 'pause' });
    this.update({ running: false });
  }

  async close() {
    if (this.state.opened) await this.pause();
    this.update(EMPTY);
  }

  step = () => this.request({ type: 'step' });
  command = (command: Command) => this.request({ type: 'command', command });
  inspect = (cell: number) => this.request({ type: 'inspect', cell });
  save = () => this.request({ type: 'save' });

  private receive(message: Message) {
    switch (message.type) {
      case 'ready': {
        const queued = this.queue ?? [];
        this.queue = null;
        for (const item of queued) this.worker.postMessage(item);
        break;
      }
      case 'fatal':
        this.fail(message.message);
        break;
      case 'frame':
        nextFrame(() => this.worker.postMessage({ drawn: true } satisfies ToWorker));
        // A frame of a world that is being replaced may still arrive.
        if (!this.state.opened) break;
        this.update({
          frame: message.frame,
          land: message.land ?? this.state.land,
          metrics: appendMetrics(this.state.metrics, message.metrics),
          events: appendEvents(this.state.events, message.events),
        });
        break;
      case 'reply': {
        const pending = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.ok) pending?.resolve(message.value);
        else pending?.reject(new Error(message.message));
      }
    }
  }

  private fail(reason: string) {
    this.worker.terminate();
    this.update({ failure: reason, running: false });
    for (const { reject } of this.pending.values()) reject(new Error(reason));
    this.pending.clear();
  }

  private update(change: Partial<SimState>) {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }
}
