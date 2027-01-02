import { generate } from './engine';
import type { Line } from './engine';
import type { WorkerRequest, WorkerResponse } from './types';

const scope = self as unknown as Worker;
let iterator: ReturnType<typeof generate> | null = null;
let paused = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let total = 0;
let generated = 0;
let lastQuality = 0;

function post(message: WorkerResponse) {
  scope.postMessage(message);
}

function showError(error: unknown) {
  post({ type: 'error', message: error instanceof Error ? error.message : 'Não foi possível gerar o desenho.' });
}

function pump() {
  if (!iterator) return;
  if (paused) {
    timer = setTimeout(pump, 60);
    return;
  }

  const batch: Line[] = [];
  let finished = false;
  try {
    const deadline = performance.now() + 70;
    for (let i = 0; i < 256 && performance.now() < deadline; i += 1) {
      const result = iterator.next();
      if (result.done) {
        finished = true;
        break;
      }
      batch.push(result.value);
    }
  } catch (error) {
    showError(error);
    iterator = null;
    return;
  }

  if (batch.length > 0) {
    post({ type: 'lines', lines: batch });
    generated += batch.length;
  }

  if (finished) {
    // O algoritmo pode parar antes do objetivo quando já não há densidade útil.
    post({ type: 'progress', done: total, total, generated, complete: true });
    iterator = null;
    return;
  }

  post({ type: 'progress', done: generated, total, generated, complete: false });
  timer = setTimeout(pump, 0);
}

self.onmessage = (event: MessageEvent) => {
  const message = event.data as WorkerRequest;
  if (message.type === 'pause') {
    paused = true;
    return;
  }
  if (message.type === 'resume') {
    paused = false;
    return;
  }
  if (message.type !== 'start') return;

  if (timer) clearTimeout(timer);
  paused = false;
  generated = 0;
  total = Math.min(85000, message.params.totalLines ?? ((message.params.linesPerLayer ?? 1) * message.params.layers.length));
  try {
    iterator = generate(message.data, message.size, message.params, quality => {if(generated===0 || performance.now()-lastQuality>800){lastQuality=performance.now();post({type: 'quality', quality});}} );
    post({ type: 'progress', done: 0, total, generated: 0, complete: false });
    timer = setTimeout(pump, 0);
  } catch (error) {
    showError(error);
  }
};
