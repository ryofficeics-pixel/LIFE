import type { Config, Envelope, Frame, Message, Request } from './protocol';

export interface SimState {
  frame: Frame | null;
  running: boolean;
  /** Set when the engine stopped; every later request fails. */
  failure: string | null;
}

interface Pending {
  resolve(value: string | null): void;
  reject(error: Error): void;
}

const spawn = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });

export class SimClient {
  private state: SimState = { frame: null, running: false, failure: null };
  private listeners = new Set<() => void>();
  private pending = new Map<number, Pending>();
  private queue: Envelope[] | null = [];
  private nextId = 1;
  private worker: Worker;

  constructor(createWorker: () => Worker = spawn) {
    this.worker = createWorker();
    this.worker.onmessage = ({ data }: MessageEvent<Message>) => this.receive(data);
    this.worker.onerror = (event) => {
      event.preventDefault();
      this.fail(event.message || 'The engine stopped');
    };
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getState = () => this.state;

  request(request: Request): Promise<string | null> {
    if (this.state.failure) return Promise.reject(new Error(this.state.failure));
    const envelope = { id: this.nextId++, request };
    return new Promise((resolve, reject) => {
      this.pending.set(envelope.id, { resolve, reject });
      if (this.queue) this.queue.push(envelope);
      else this.worker.postMessage(envelope);
    });
  }

  create = (config: Config) => this.replaceWorld({ type: 'create', config });
  load = (state: string) => this.replaceWorld({ type: 'load', state });

  async run(daysPerSecond: number) {
    await this.request({ type: 'run', daysPerSecond });
    this.update({ running: true });
  }

  async pause() {
    await this.request({ type: 'pause' });
    this.update({ running: false });
  }

  async step() {
    await this.request({ type: 'step' });
  }

  private async replaceWorld(request: Request) {
    await this.request(request);
    this.update({ running: false });
  }

  private receive(message: Message) {
    switch (message.type) {
      case 'ready': {
        const queued = this.queue ?? [];
        this.queue = null;
        for (const envelope of queued) this.worker.postMessage(envelope);
        break;
      }
      case 'fatal':
        this.fail(message.message);
        break;
      case 'frame':
        this.update({ frame: message.frame });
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
