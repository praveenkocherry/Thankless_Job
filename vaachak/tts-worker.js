/* Vaachak voice engine worker: runs the Kokoro voice model fully on the phone. */
import { KokoroTTS, env } from './lib/tts/kokoro.web.js';

env.wasmPaths = new URL('./lib/tts/', self.location.href).href;

const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';
let tts = null;
let jobs = [];
let busy = false;

function post(msg, transfer) { self.postMessage(msg, transfer || []); }

async function load(voices) {
  const files = new Map();
  const report = (p) => {
    if (!p || !p.file) return;
    if (p.status === 'progress' || p.status === 'download' || p.status === 'done') {
      const f = files.get(p.file) || { loaded: 0, total: 0 };
      if (typeof p.total === 'number' && p.total > 0) f.total = p.total;
      if (p.status === 'done') f.loaded = f.total || f.loaded;
      else if (typeof p.loaded === 'number') f.loaded = p.loaded;
      files.set(p.file, f);
      let loaded = 0, total = 0;
      for (const v of files.values()) { loaded += v.loaded; total += v.total; }
      post({ type: 'progress', loaded, total, file: p.file });
    }
  };
  tts = await KokoroTTS.from_pretrained(MODEL, { dtype: 'q8', device: 'wasm', progress_callback: report });
  // Warm up each voice: this also downloads the small voice file so it works offline later.
  for (const v of voices) {
    post({ type: 'status', text: 'Preparing voice' });
    await tts.generate('Hello.', { voice: v });
  }
  post({ type: 'ready' });
}

async function pump() {
  if (busy) return;
  busy = true;
  while (jobs.length) {
    const j = jobs.shift();
    try {
      const out = await tts.generate(j.text, { voice: j.voice, speed: 1 });
      const samples = out.audio instanceof Float32Array ? out.audio : new Float32Array(out.audio);
      post({ type: 'audio', id: j.id, samples, sr: out.sampling_rate || 24000 }, [samples.buffer]);
    } catch (err) {
      post({ type: 'audioError', id: j.id, error: String(err && err.message || err) });
    }
  }
  busy = false;
}

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.cmd === 'load') await load(m.voices || ['af_heart']);
    else if (m.cmd === 'gen') { jobs.push(m); pump(); }
    else if (m.cmd === 'clear') { for (const j of jobs) post({ type: 'cleared', id: j.id }); jobs = []; }
  } catch (err) {
    post({ type: 'error', error: String(err && err.message || err) });
  }
};
