import { expect, test, vi } from 'vitest';
import { SimClient } from './client';
import type { Envelope, Message } from './protocol';

class FakeWorker {
  onmessage: ((event: { data: Message }) => void) | null = null;
  onerror: ((event: { message: string; preventDefault(): void }) => void) | null = null;
  sent: Envelope[] = [];
  terminate = vi.fn();
  postMessage(envelope: Envelope) {
    this.sent.push(envelope);
  }
  emit(data: Message) {
    this.onmessage?.({ data });
  }
}

function setup() {
  const worker = new FakeWorker();
  const client = new SimClient(() => worker as unknown as Worker);
  return { worker, client };
}

test('requests wait until the engine is ready, then resolve by id', async () => {
  const { worker, client } = setup();
  const saved = client.request({ type: 'save' });
  expect(worker.sent).toHaveLength(0);
  worker.emit({ type: 'ready' });
  await vi.waitFor(() => expect(worker.sent).toHaveLength(1));
  worker.emit({ type: 'reply', id: worker.sent[0]!.id, ok: true, value: 'state' });
  await expect(saved).resolves.toBe('state');
});

test('an engine error rejects the matching request', async () => {
  const { worker, client } = setup();
  worker.emit({ type: 'ready' });
  const step = client.request({ type: 'step' });
  await vi.waitFor(() => expect(worker.sent).toHaveLength(1));
  worker.emit({ type: 'reply', id: worker.sent[0]!.id, ok: false, message: 'No world is open' });
  await expect(step).rejects.toThrow('No world is open');
});

test('a crash rejects open requests and reports the failure', async () => {
  const { worker, client } = setup();
  worker.emit({ type: 'ready' });
  const step = client.request({ type: 'step' });
  await vi.waitFor(() => expect(worker.sent).toHaveLength(1));
  worker.onerror?.({ message: 'unreachable', preventDefault() {} });
  await expect(step).rejects.toThrow('unreachable');
  expect(client.getState().failure).toBe('unreachable');
  expect(worker.terminate).toHaveBeenCalled();
});
