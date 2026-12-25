import factory from '../../vendor/signalsmith-stretch-core.js';
import { renderLoop, type StretchJob } from './stretch';

const ready = factory().then(m => (m._main(), m));

self.onmessage = async (e: MessageEvent<{ id: number; job: StretchJob }>) => {
  const { id, job } = e.data;
  try {
    const channels = renderLoop(await ready, job);
    (self as unknown as Worker).postMessage({ id, result: channels }, channels.map(c => c.buffer as ArrayBuffer));
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
};
