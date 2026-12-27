import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3';

env.allowLocalModels = false;
env.useBrowserCache = true;

let transcriber = null;

async function ensureModel(modelId = 'onnx-community/whisper-base.en') {
  if (transcriber) return transcriber;

  let device = 'wasm';
  try {
    if ('gpu' in navigator && (await navigator.gpu.requestAdapter())) {
      device = 'webgpu';
    }
  } catch {
    device = 'wasm';
  }

  transcriber = await pipeline('automatic-speech-recognition', modelId, {
    device,
    progress_callback: (info) => {
      if (info?.progress != null) {
        self.postMessage({ type: 'progress', progress: Math.round(info.progress), device });
      }
    },
  });

  self.postMessage({ type: 'ready', device, modelId });
  return transcriber;
}

self.addEventListener('message', async (event) => {
  const { type, pcm, modelId, id } = event.data || {};
  try {
    if (type === 'warmup') {
      await ensureModel(modelId);
      return;
    }
    if (type === 'transcribe') {
      const model = await ensureModel(modelId);
      const output = await model(pcm, { chunk_length_s: 30, stride_length_s: 5 });
      self.postMessage({ type: 'result', id, text: (output?.text ?? '').trim() });
    }
  } catch (err) {
    self.postMessage({ type: 'error', id, message: err?.message ?? String(err) });
  }
});
