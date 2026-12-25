import init, { Sim } from '../wasm/life_wasm.js';
import { daysDue } from './clock';
import type { Land, Message, Opened, Replies, Request, ToWorker } from './protocol';

const TIMER_MS = 16;
const MAX_SPEED_BUDGET_MS = 24;

let sim: Sim | null = null;
let size = 0;
let sentTerrain = -1;
let daysPerSecond = 0;
let carry = 0;
let last = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
/** The page has not drawn the last frame yet, so newer ones wait. */
let drawing = false;
let stale = false;

const post = (message: Message, transfer: Transferable[] = []) =>
  self.postMessage(message, { transfer });

function land(world: Sim): Land | null {
  if (world.terrainVersion() === sentTerrain) return null;
  sentTerrain = world.terrainVersion();
  return {
    size,
    terrain: world.terrain(),
    elevation: world.elevation(),
    tempLapse: world.tempLapse(),
  };
}

function postFrame() {
  if (!sim) return;
  const frame = {
    day: sim.day(),
    temperature: sim.temperature(),
    tempOffset: sim.tempOffset(),
    rainMult: sim.rainMult(),
    grass: sim.grass(),
    animalCells: sim.animalCells(),
    animalSpecies: sim.animalSpecies(),
    animalIds: sim.animalIds(),
  };
  drawing = true;
  stale = false;
  post(
    {
      type: 'frame',
      frame,
      land: land(sim),
      metrics: JSON.parse(sim.drainMetrics()),
      events: JSON.parse(sim.drainEvents()),
    },
    [
      frame.grass.buffer,
      frame.animalCells.buffer,
      frame.animalSpecies.buffer,
      frame.animalIds.buffer,
    ],
  );
}

function showSoon() {
  if (drawing) stale = true;
  else postFrame();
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
    // One day at a time, so a slow device lowers the speed instead of freezing.
    while (stepped < due.days && performance.now() - now < MAX_SPEED_BUDGET_MS) {
      sim.step(1);
      stepped++;
    }
  }
  last = now;
  if (stepped > 0) showSoon();
  timer = setTimeout(tick, TIMER_MS);
}

function pause() {
  daysPerSecond = 0;
  carry = 0;
  clearTimeout(timer);
}

const describe = (world: Sim): Opened => ({
  config: JSON.parse(world.configJson()),
  day: world.day(),
});

function open(next: Sim): Opened {
  pause();
  sim?.free();
  sim = next;
  sentTerrain = -1;
  const opened = describe(next);
  size = opened.config.size;
  return opened;
}

function handle(request: Request): Replies[Request['type']] {
  switch (request.type) {
    case 'create':
      return open(Sim.create(JSON.stringify(request.config)));
    case 'load':
      return open(Sim.load(request.state));
    case 'check': {
      const candidate = Sim.load(request.state);
      const opened = describe(candidate);
      candidate.free();
      return opened;
    }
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
      postFrame();
      return null;
    case 'save':
      // The page stores its metrics beside this state, so it must have every row up to now.
      postFrame();
      return sim.save();
    case 'command':
      sim.command(JSON.stringify(request.command));
      postFrame();
      return null;
    case 'inspect': {
      const report = sim.inspect(request.cell);
      return report === undefined ? null : JSON.parse(report);
    }
  }
}

self.onmessage = ({ data }: MessageEvent<ToWorker>) => {
  if ('drawn' in data) {
    drawing = false;
    if (stale) postFrame();
    return;
  }
  const { id, request } = data;
  try {
    const value = handle(request);
    post({ type: 'reply', id, ok: true, value });
    // After the reply, so the page has cleared the previous world before the first frame.
    if (request.type === 'create' || request.type === 'load') postFrame();
  } catch (error) {
    // A trap leaves the engine in an unknown state, so the page must replace the worker.
    if (error instanceof WebAssembly.RuntimeError) post({ type: 'fatal', message: error.message });
    else post({ type: 'reply', id, ok: false, message: (error as Error).message });
  }
};

init().then(
  () => post({ type: 'ready' }),
  (error: Error) => post({ type: 'fatal', message: error.message }),
);
