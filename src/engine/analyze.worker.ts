import { analyze } from './analyze';

self.onmessage = (e: MessageEvent<{ id: number; job: { name: string; channels: Float32Array[]; sampleRate: number } }>) => {
  const { id, job } = e.data;
  try {
    self.postMessage({ id, result: analyze(job.name, job.channels, job.sampleRate) });
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
};
