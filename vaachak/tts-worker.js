/* Vaachak voice engine worker (Piper voices, run fully on the phone).
   Fast neural voices: text -> phonemes (espeak-ng) -> VITS model -> audio. */
import * as ort from './lib/ort/ort.wasm.min.mjs';
import { createPiperPhonemize } from './lib/piper/phonemize.js';

const BASE = new URL('./', self.location.href).href;
ort.env.wasm.wasmPaths = BASE + 'lib/ort/';
const THREADS = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1)) : 1;
ort.env.wasm.numThreads = THREADS;

const VOICE_FILES = { female: 'voices/female', male: 'voices/male' };
const cfgs = {};
let session = null, sessionVoice = null;
let phon = null, phonLines = null;
let jobs = [];
let busy = false;

const post = (msg, tr) => self.postMessage(msg, tr || []);

/* download a file with progress; the service worker keeps it for offline use */
async function fetchWithProgress(url, onBytes) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('Could not download ' + url.split('/').pop());
  const total = +(r.headers.get('Content-Length') || 0);
  const reader = r.body.getReader();
  const chunks = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); loaded += value.length;
    onBytes(value.length, total);
  }
  const buf = new Uint8Array(loaded);
  let o = 0;
  for (const c of chunks) { buf.set(c, o); o += c.length; }
  return buf.buffer;
}

async function getCfg(v) {
  if (!cfgs[v]) cfgs[v] = await (await fetch(BASE + VOICE_FILES[v] + '.json')).json();
  return cfgs[v];
}

async function loadSession(v, report) {
  if (session && sessionVoice === v) return;
  if (session) { try { await session.release(); } catch (_) {} session = null; sessionVoice = null; }
  const buf = report ? await fetchWithProgress(BASE + VOICE_FILES[v] + '.onnx', report) : await (await fetch(BASE + VOICE_FILES[v] + '.onnx')).arrayBuffer();
  session = await ort.InferenceSession.create(buf, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  sessionVoice = v;
}

async function getPhonemizer() {
  if (phon) return phon;
  phon = await createPiperPhonemize({
    print: l => { try { phonLines && phonLines.push(JSON.parse(l)); } catch (_) {} },
    printErr: () => {},
    noInitialRun: true,
    locateFile: f => f.endsWith('.wasm') ? BASE + 'lib/piper/piper_phonemize.wasm' : f.endsWith('.data') ? BASE + 'lib/piper/piper_phonemize.data' : f
  });
  return phon;
}

async function phonemize(text, espeakVoice) {
  const m = await getPhonemizer();
  phonLines = [];
  try { m.callMain(['-l', espeakVoice, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']); }
  catch (e) { if (!phonLines.length) { phon = null; throw e; } }
  const out = phonLines; phonLines = null;
  const ids = [];
  for (const l of out) if (l && l.phoneme_ids) for (const id of l.phoneme_ids) ids.push(id);
  return ids;
}

function trim(a, sr) {
  // cut the long silence at both ends, keep a short natural lead, and fade the very edges so joins never click
  const th = 0.004, keep = Math.round(sr * 0.05);
  let s = 0, e = a.length - 1;
  while (s < e && Math.abs(a[s]) < th) s++;
  while (e > s && Math.abs(a[e]) < th) e--;
  s = Math.max(0, s - keep); e = Math.min(a.length, e + keep);
  const o = a.slice(s, e);
  const f = Math.min(Math.round(sr * 0.012), o.length >> 2);
  for (let i = 0; i < f; i++) { const g = i / f; o[i] *= g; o[o.length - 1 - i] *= g; }
  return o;
}

async function synth(text, v) {
  const t0 = performance.now();
  const cfg = await getCfg(v);
  await loadSession(v);
  const ids = await phonemize(text, cfg.espeak.voice);
  if (!ids.length) throw new Error('nothing to say');
  const t1 = performance.now();
  const feeds = {
    input: new ort.Tensor('int64', BigInt64Array.from(ids, x => BigInt(x)), [1, ids.length]),
    input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
    scales: new ort.Tensor('float32', Float32Array.from([cfg.inference.noise_scale, cfg.inference.length_scale, cfg.inference.noise_w]), [3])
  };
  if (cfg.num_speakers > 1) feeds.sid = new ort.Tensor('int64', BigInt64Array.from([0n]), [1]);
  const res = await session.run(feeds);
  const data = res[Object.keys(res)[0]].data;
  const sr = cfg.audio.sample_rate;
  const samples = trim(new Float32Array(data), sr);
  return { samples, sr, ms: { phon: Math.round(t1 - t0), run: Math.round(performance.now() - t1), audio: Math.round(samples.length / sr * 1000) } };
}

async function pump() {
  if (busy) return;
  busy = true;
  while (jobs.length) {
    const j = jobs.shift();
    try {
      const o = await synth(j.text, j.voice);
      post({ type: 'audio', id: j.id, samples: o.samples, sr: o.sr, ms: o.ms }, [o.samples.buffer]);
    } catch (err) { post({ type: 'audioError', id: j.id, error: String(err && err.message || err) }); }
  }
  busy = false;
}

async function load(voices, first) {
  const files = [];
  for (const v of voices) { files.push(VOICE_FILES[v] + '.json', VOICE_FILES[v] + '.onnx'); }
  files.push('lib/piper/piper_phonemize.wasm', 'lib/piper/piper_phonemize.data', 'lib/ort/ort-wasm-simd-threaded.wasm');
  let loaded = 0, total = 0;
  // sizes (bytes) are known up front so the progress bar is smooth
  const sizes = {};
  for (const f of files) {
    try { const h = await fetch(BASE + f, { method: 'HEAD' }); sizes[f] = +(h.headers.get('Content-Length') || 0); } catch (_) { sizes[f] = 0; }
    total += sizes[f];
  }
  const rep = n => { loaded += n; post({ type: 'progress', loaded, total }); };
  for (const f of files) {
    if (f === VOICE_FILES[first] + '.onnx') continue; // loaded below straight into the engine
    await fetchWithProgress(BASE + f, rep);
  }
  post({ type: 'status', text: 'Starting the voice' });
  await loadSession(first, (n, t) => rep(n));
  await getCfg(first);
  await synth('Hello.', first); // warm up
  post({ type: 'ready' });
}

self.onmessage = async e => {
  const m = e.data;
  try {
    if (m.cmd === 'load') await load(m.voices || ['female'], m.first || 'female');
    else if (m.cmd === 'start') { await loadSession(m.voice || 'female'); await getCfg(m.voice || 'female'); await synth('Hello.', m.voice || 'female'); post({ type: 'ready' }); }
    else if (m.cmd === 'gen') { jobs.push(m); pump(); }
    else if (m.cmd === 'clear') { for (const j of jobs) post({ type: 'cleared', id: j.id }); jobs = []; }
  } catch (err) { post({ type: 'error', error: String(err && err.message || err) }); }
};
