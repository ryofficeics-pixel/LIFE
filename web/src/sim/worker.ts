import init, { Sim } from '../wasm/life_wasm.js';
import { daysDue } from './clock';
import type { Envelope, Message, Request } from './protocol';

const TIMER_MS = 16;
const MAX_SPEED_BUDGET_MS = 12;

let sim: Sim | null = null;
let daysPerSecond = 0;
let carry = 0;
let last = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

const post = (message: Message) => self.postMessage(message);

function postFrame() {
  if (sim) post({ type: 'frame', frame: { day: sim.day() } });
}

function tick() {
  if (!sim || daysPerSecond === 0) return;
  const now = performance.now();
  let stepped = 0;
  if (daysPerSecond === Infinity) {
    do {
      sim.step(1);
      stepped++;
    } while (performance.now() - now < MAX_SPEED_BUDGET_MS);
  } else {
    const due = daysDue(now - last, daysPerSecond, carry);
    carry = due.carry;
    stepped = due.days;
    sim.step(stepped);
  }
  last = now;
  if (stepped > 0) postFrame();
  timer = setTimeout(tick, TIMER_MS);
}

function pause() {
  daysPerSecond = 0;
  carry = 0;
  clearTimeout(timer);
}

function replace(next: Sim) {
  pause();
  sim?.free();
  sim = next;
  postFrame();
}

function handle(request: Request): string | null {
  if (request.type === 'create') {
    replace(Sim.create(JSON.stringify(request.config)));
    return null;
  }
  if (request.type === 'load') {
    replace(Sim.load(request.state));
    return null;
  }
  if (!sim) throw new Error('No world is open');
  switch (request.type) {
    case 'step':
      sim.step(1);
      postFrame();
      return null;
    case 'run':
      pause();
      daysPerSecond = request.daysPerSecond;
      last = performance.now();
      tick();
      return null;
    case 'pause':
      pause();
      return null;
    case 'save':
      return sim.save();
  }
}

self.onmessage = ({ data }: MessageEvent<Envelope>) => {
  try {
    post({ type: 'reply', id: data.id, ok: true, value: handle(data.request) });
  } catch (error) {
    // A trap leaves the engine in an unknown state, so the client must replace the worker.
    if (error instanceof WebAssembly.RuntimeError) post({ type: 'fatal', message: error.message });
    else post({ type: 'reply', id: data.id, ok: false, message: (error as Error).message });
  }
};

init().then(
  () => post({ type: 'ready' }),
  (error: Error) => post({ type: 'fatal', message: error.message }),
);
