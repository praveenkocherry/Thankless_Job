/* Vaachak - listen to your documents. Everything runs on the phone, offline. */
const APP_VERSION = '2.7.0';
const $ = (s, r = document) => r.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const abs = p => new URL(p, location.href).href;
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (_) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

/* ---------------------------------------------------------------- icons */
const svg = (d, fill) => `<svg viewBox="0 0 24 24" ${fill ? 'class="fill"' : ''} aria-hidden="true">${d}</svg>`;
const IC = {
  play: svg('<path d="M8 5.5v13l11-6.5z"/>', 1),
  restart: svg('<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v5h5"/>'),
  pause: svg('<rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="5" width="4" height="14" rx="1"/>', 1),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  pencil: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  camera: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.6"/>'),
  file: svg('<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'),
  text: svg('<path d="M5 6h14M12 6v13M9 19h6"/>'),
  paste: svg('<rect x="6" y="5" width="12" height="16" rx="2"/><path d="M9 5V3.5h6V5M9 11h6M9 15h4"/>'),
  prev: svg('<path d="M6 5v14M19 5.5v13L9 12z"/>', 0),
  next: svg('<path d="M18 5v14M5 5.5v13L15 12z"/>', 0),
  sentBack: svg('<path d="M3 12l7-6v12zM12 12l7-6v12z"/>', 1),
  sentFwd: svg('<path d="M21 12l-7-6v12zM12 12l-7-6v12z"/>', 1),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.2 5.2l1.8 1.8M17 17l1.8 1.8M5.2 18.8L7 17M17 7l1.8-1.8"/>'),
  moon: svg('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
  voice: svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'),
  grip: svg('<circle cx="9" cy="6" r="1.4" fill="currentColor"/><circle cx="15" cy="6" r="1.4" fill="currentColor"/><circle cx="9" cy="12" r="1.4" fill="currentColor"/><circle cx="15" cy="12" r="1.4" fill="currentColor"/><circle cx="9" cy="18" r="1.4" fill="currentColor"/><circle cx="15" cy="18" r="1.4" fill="currentColor"/>'),
  folder: svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
  download: svg('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>')
};
const phDone = () => lsGet('vk_ph', '0') === '1';
const piperDone = () => lsGet('vk_setup', '0') === '2';
const setupDone = () => phDone() || piperDone();
const engId = () => (TTS.eng ? (TTS.eng === 'ph' ? 'ph' : 'female') : (phDone() ? 'ph' : 'female'));

/* ---------------------------------------------------------------- storage */
const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('vaachak', 2);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('containers')) d.createObjectStore('containers', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('docs')) d.createObjectStore('docs', { keyPath: 'id' }).createIndex('cid', 'cid');
        if (!d.objectStoreNames.contains('texts')) d.createObjectStore('texts', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('imgs')) d.createObjectStore('imgs', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('audio')) d.createObjectStore('audio', { keyPath: 'id' });
      };
      r.onsuccess = () => { this.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  req(store, mode, fn) {
    return new Promise((res, rej) => {
      const t = this.db.transaction(store, mode);
      const rq = fn(t);
      t.oncomplete = () => res(rq ? rq.result : undefined);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('Storage failed'));
    });
  },
  get: (s, k) => DB.req(s, 'readonly', t => t.objectStore(s).get(k)),
  all: s => DB.req(s, 'readonly', t => t.objectStore(s).getAll()),
  put: (s, v) => DB.req(s, 'readwrite', t => t.objectStore(s).put(v)),
  del: (s, k) => DB.req(s, 'readwrite', t => t.objectStore(s).delete(k)),
  byCid: cid => DB.req('docs', 'readonly', t => t.objectStore('docs').index('cid').getAll(cid)),
  imgsOf: id => DB.req('imgs', 'readonly', t => t.objectStore('imgs').getAll(IDBKeyRange.bound(id + ':', id + ':￿'))),
  async delDoc(id) {
    try { Prep.drop(id); } catch (_) {}
    await DB.req(['docs', 'texts', 'imgs', 'audio'], 'readwrite', t => {
      t.objectStore('audio').delete(IDBKeyRange.bound(id + ':', id + ':\uffff'));
      t.objectStore('docs').delete(id);
      t.objectStore('texts').delete(id);
      t.objectStore('imgs').delete(IDBKeyRange.bound(id + ':', id + ':￿'));
    });
  }
};

/* ---------------------------------------------------------------- text processing */
const ABBR = new Set(['mr', 'mrs', 'ms', 'dr', 'prof', 'sr', 'jr', 'st', 'vs', 'etc', 'inc', 'ltd', 'co', 'no', 'fig', 'eg', 'ie', 'approx', 'dept', 'est', 'vol', 'pp', 'al', 'mt', 'gen', 'col', 'lt', 'sgt', 'rev', 'hon']);
const MAXLEN = 200;

function cleanText(raw) {
  let t = String(raw).replace(/\r\n?/g, '\n').replace(/­/g, '').replace(/[   ]/g, ' ').replace(/\t/g, ' ').replace(/[ ]{2,}/g, ' ');
  t = t.replace(/(\w)-\n(\p{Ll})/gu, '$1$2');
  const lines = t.split('\n').map(l => l.trim());
  const lens = lines.filter(Boolean).map(l => l.length).sort((a, b) => a - b);
  const med = lens.length ? lens[Math.floor(lens.length * 0.6)] : 60;
  const out = [];
  let para = '';
  const flush = () => { if (para.trim()) out.push(para.trim()); para = ''; };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!l) { flush(); continue; }
    if (/^(page\s*)?\d{1,4}(\s*(of|\/)\s*\d{1,4})?$/i.test(l) || /^[-–—\s]*\d{1,4}[-–—\s]*$/.test(l)) { flush(); continue; }
    const next = lines[i + 1] || '';
    const prev = i > 0 ? lines[i - 1] : '';
    const shortHead = l.length < 60 && !/[.!?,;:\-–]$/.test(l) && /^[A-Z0-9“"(]/.test(l) && /^[A-Z0-9“"(]/.test(next);
    if (shortHead && (!para || /[.!?”"')]$/.test(prev))) { flush(); out.push(l + '.'); continue; }
    para += (para ? ' ' : '') + l;
    if (/[.!?:;”"')\]]$/.test(l) && l.length < med * 0.6) flush();
  }
  flush();
  return out.join('\n\n');
}

function breakLong(s) {
  const out = [];
  while (s.length > MAXLEN) {
    const cut = s.slice(0, MAXLEN);
    let idx = Math.max(cut.lastIndexOf(', '), cut.lastIndexOf('; '), cut.lastIndexOf(': '), cut.lastIndexOf(' — '), cut.lastIndexOf(' - '));
    if (idx < MAXLEN * 0.45) idx = cut.lastIndexOf(' ');
    if (idx < 20) idx = MAXLEN;
    out.push(s.slice(0, idx + 1).trim());
    s = s.slice(idx + 1).trim();
  }
  if (s) out.push(s);
  return out;
}

function splitPara(p) {
  const res = [];
  let start = 0, m;
  const re = /[.!?…]+["'”’)\]]*\s+/g;
  while ((m = re.exec(p))) {
    const end = m.index + m[0].length;
    const before = p.slice(start, m.index + 1);
    const lw = (before.match(/([A-Za-z]+)\.$/) || [])[1];
    if (lw && (ABBR.has(lw.toLowerCase()) || (lw.length === 1 && /[A-Z]/.test(lw)))) continue;
    const nc = p[end] || '';
    if (nc && /[a-z]/.test(nc) && !/[!?]/.test(m[0])) continue;
    res.push(p.slice(start, end).trim());
    start = end;
  }
  const rest = p.slice(start).trim();
  if (rest) res.push(rest);
  const out = [];
  for (const s of res) { if (s.length <= MAXLEN) out.push(s); else out.push(...breakLong(s)); }
  return out;
}

/* pages: array of cleaned text strings -> flat sentence list */
function buildSentences(pages) {
  const sents = [];
  pages.forEach((txt, pi) => {
    for (const para of String(txt).split(/\n{2,}/)) {
      const ss = splitPara(para.replace(/\s*\n\s*/g, ' ').trim());
      ss.forEach((t, i) => { if (t) sents.push({ t, p: pi, para: i === ss.length - 1 }); });
    }
  });
  return sents;
}
const speakable = t => t.replace(/https?:\/\/\S+/g, ' link ').replace(/[*#_~|<>^`]+/g, ' ').replace(/\s+/g, ' ').trim();
const countWords = pages => pages.reduce((n, t) => n + (String(t).match(/\S+/g) || []).length, 0);

/* ---------------------------------------------------------------- libraries (loaded when needed) */
const scriptP = {};
function loadScript(src) {
  if (!scriptP[src]) scriptP[src] = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = abs(src);
    s.onload = res;
    s.onerror = () => rej(new Error('Could not load ' + src));
    document.head.appendChild(s);
  });
  return scriptP[src];
}
let pdfjsP = null;
function getPdfjs() {
  if (!pdfjsP) pdfjsP = import(abs('lib/pdf/pdf.min.mjs')).then(m => { m.GlobalWorkerOptions.workerSrc = abs('lib/pdf/pdf.worker.min.mjs'); return m; });
  return pdfjsP;
}

/* ---------------------------------------------------------------- OCR */
let ocrP = null, ocrProgress = null;
function getOcr() {
  if (!ocrP) ocrP = (async () => {
    await loadScript('lib/ocr/tesseract.min.js');
    return Tesseract.createWorker('eng', 1, {
      workerPath: abs('lib/ocr/worker.min.js'),
      corePath: abs('lib/ocr/'),
      langPath: abs('lib/ocr/'),
      gzip: true,
      cacheMethod: 'none',
      workerBlobURL: false,
      logger: m => { if (m.status === 'recognizing text' && ocrProgress) ocrProgress(m.progress); }
    });
  })().catch(e => { ocrP = null; throw e; });
  return ocrP;
}
async function ocrCanvas(canvas, onp) {
  const w = await getOcr();
  ocrProgress = onp || null;
  const r = await w.recognize(canvas);
  ocrProgress = null;
  return r.data.text || '';
}

/* ---------------------------------------------------------------- scanning: crop, straighten, enhance */
async function bitmapCanvas(blob, maxSide) {
  const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  const sc = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * sc));
  c.height = Math.max(1, Math.round(bmp.height * sc));
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  if (bmp.close) bmp.close();
  return c;
}

function detectQuad(src) {
  const W = src.width, H = src.height;
  const sc = Math.min(1, 320 / Math.max(W, H));
  const w = Math.max(8, Math.round(W * sc)), h = Math.max(8, Math.round(H * sc));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.filter = 'blur(2px)';
  x.drawImage(src, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data;
  const g = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 151 + d[i * 4 + 2] * 28) >> 8;
  const hist = new Array(256).fill(0);
  for (let i = 0; i < g.length; i++) hist[g[i]]++;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let wB = 0, sB = 0, best = 0, thr = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = g.length - wB;
    if (!wF) break;
    sB += t * hist[t];
    const mB = sB / wB, mF = (sum - sB) / wF;
    const v = wB * wF * (mB - mF) * (mB - mF);
    if (v > best) { best = v; thr = t; }
  }
  let cs = 0, cn = 0, rs = 0, rn = 0;
  const bx = Math.round(w * 0.08), by = Math.round(h * 0.08);
  for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
    const v = g[yy * w + xx];
    if (xx > w * 0.3 && xx < w * 0.7 && yy > h * 0.3 && yy < h * 0.7) { cs += v; cn++; }
    else if (xx < bx || xx >= w - bx || yy < by || yy >= h - by) { rs += v; rn++; }
  }
  const bright = cs / Math.max(1, cn) >= rs / Math.max(1, rn);
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < g.length; i++) mask[i] = bright ? (g[i] > thr ? 1 : 0) : (g[i] <= thr ? 1 : 0);
  // largest connected component
  const seen = new Uint8Array(w * h);
  let bestComp = null;
  const stack = new Int32Array(w * h);
  for (let s0 = 0; s0 < mask.length; s0++) {
    if (!mask[s0] || seen[s0]) continue;
    let sp = 0, count = 0;
    stack[sp++] = s0; seen[s0] = 1;
    let tl = null, tr = null, br = null, bl = null, tlv = 1e9, trv = -1e9, brv = -1e9, blv = 1e9;
    while (sp) {
      const p = stack[--sp];
      const px = p % w, py = (p / w) | 0;
      count++;
      const a = px + py, b = px - py;
      if (a < tlv) { tlv = a; tl = [px, py]; }
      if (a > brv) { brv = a; br = [px, py]; }
      if (b > trv) { trv = b; tr = [px, py]; }
      if (b < blv) { blv = b; bl = [px, py]; }
      if (px > 0 && mask[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; stack[sp++] = p - 1; }
      if (px < w - 1 && mask[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; stack[sp++] = p + 1; }
      if (py > 0 && mask[p - w] && !seen[p - w]) { seen[p - w] = 1; stack[sp++] = p - w; }
      if (py < h - 1 && mask[p + w] && !seen[p + w]) { seen[p + w] = 1; stack[sp++] = p + w; }
    }
    if (!bestComp || count > bestComp.count) bestComp = { count, q: [tl, tr, br, bl] };
  }
  if (!bestComp) return null;
  const frac = bestComp.count / (w * h);
  if (frac < 0.2 || frac > 0.97) return null;
  const q = bestComp.q;
  const area = Math.abs(q[0][0] * q[1][1] - q[1][0] * q[0][1] + q[1][0] * q[2][1] - q[2][0] * q[1][1] + q[2][0] * q[3][1] - q[3][0] * q[2][1] + q[3][0] * q[0][1] - q[0][0] * q[3][1]) / 2;
  const ratio = area / bestComp.count;
  if (ratio < 0.85 || ratio > 1.7) return null;
  const cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, cy = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4;
  return q.map(([px, py]) => [(cx + (px - cx) * 0.985) / sc, (cy + (py - cy) * 0.985) / sc]);
}

function warpQuad(src, q, maxSide) {
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let ow = Math.max(dist(q[0], q[1]), dist(q[3], q[2])), oh = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
  const sc = Math.min(1, maxSide / Math.max(ow, oh));
  ow = Math.max(16, Math.round(ow * sc)); oh = Math.max(16, Math.round(oh * sc));
  const sctx = src.getContext('2d', { willReadFrequently: true });
  const sw = src.width, sh = src.height;
  const sd = sctx.getImageData(0, 0, sw, sh).data;
  const out = document.createElement('canvas');
  out.width = ow; out.height = oh;
  const octx = out.getContext('2d');
  const od = octx.createImageData(ow, oh), o = od.data;
  for (let y = 0; y < oh; y++) {
    const v = oh > 1 ? y / (oh - 1) : 0;
    const lx = q[0][0] + (q[3][0] - q[0][0]) * v, ly = q[0][1] + (q[3][1] - q[0][1]) * v;
    const rx = q[1][0] + (q[2][0] - q[1][0]) * v, ry = q[1][1] + (q[2][1] - q[1][1]) * v;
    for (let x = 0; x < ow; x++) {
      const u = ow > 1 ? x / (ow - 1) : 0;
      let fx = lx + (rx - lx) * u, fy = ly + (ry - ly) * u;
      if (fx < 0) fx = 0; else if (fx > sw - 1.001) fx = sw - 1.001;
      if (fy < 0) fy = 0; else if (fy > sh - 1.001) fy = sh - 1.001;
      const x0 = fx | 0, y0 = fy | 0, ax = fx - x0, ay = fy - y0;
      const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4;
      const oi = (y * ow + x) * 4;
      for (let k = 0; k < 3; k++) {
        const top = sd[i00 + k] + (sd[i10 + k] - sd[i00 + k]) * ax;
        const bot = sd[i01 + k] + (sd[i11 + k] - sd[i01 + k]) * ax;
        o[oi + k] = top + (bot - top) * ay;
      }
      o[oi + 3] = 255;
    }
  }
  octx.putImageData(od, 0, 0);
  return out;
}

/* scanner look: even out lighting, white paper, dark text */
function enhance(c) {
  const w = c.width, h = c.height;
  const x = c.getContext('2d', { willReadFrequently: true });
  const img = x.getImageData(0, 0, w, h), d = img.data;
  const sw = Math.max(8, Math.round(w / 16)), sh = Math.max(8, Math.round(h / 16));
  const sm = document.createElement('canvas');
  sm.width = sw; sm.height = sh;
  const sx = sm.getContext('2d');
  sx.filter = 'blur(2px)';
  sx.drawImage(c, 0, 0, sw, sh);
  const big = document.createElement('canvas');
  big.width = w; big.height = h;
  const bx = big.getContext('2d', { willReadFrequently: true });
  bx.imageSmoothingEnabled = true; bx.imageSmoothingQuality = 'high';
  bx.drawImage(sm, 0, 0, w, h);
  const il = bx.getImageData(0, 0, w, h).data;
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const g = (d[p] * 77 + d[p + 1] * 151 + d[p + 2] * 28) >> 8;
    const ill = ((il[p] * 77 + il[p + 1] * 151 + il[p + 2] * 28) >> 8) * 1.05 + 1;
    let n = (g / ill) * 255;
    n = (n - 105) / (232 - 105);
    n = n < 0 ? 0 : n > 1 ? 1 : n;
    const v = (n * n * (3 - 2 * n) * 0.55 + n * 0.45) * 255;
    d[p] = d[p + 1] = d[p + 2] = v;
  }
  x.putImageData(img, 0, 0);
  return c;
}

async function scanImage(blob, maxSide = 1900) {
  const raw = await bitmapCanvas(blob, 2600);
  let page = raw;
  try {
    const q = detectQuad(raw);
    if (q) page = warpQuad(raw, q, maxSide);
  } catch (_) { page = raw; }
  if (Math.max(page.width, page.height) > maxSide) {
    const sc = maxSide / Math.max(page.width, page.height);
    const c = document.createElement('canvas');
    c.width = Math.round(page.width * sc); c.height = Math.round(page.height * sc);
    c.getContext('2d').drawImage(page, 0, 0, c.width, c.height);
    page = c;
  }
  enhance(page);
  const out = await new Promise(r => page.toBlob(r, 'image/jpeg', 0.8));
  return { canvas: page, blob: out };
}

/* ---------------------------------------------------------------- reading all kinds of files */
function htmlToText(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,style,noscript,head').forEach(n => n.remove());
  doc.querySelectorAll('p,div,li,h1,h2,h3,h4,h5,h6,tr,section,article,blockquote,br').forEach(n => n.after(doc.createTextNode(n.tagName === 'BR' ? '\n' : '\n\n')));
  return (doc.body ? doc.body.textContent : '') || '';
}

async function decodeText(buf) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch (_) { return new TextDecoder('windows-1252').decode(buf); }
}

function stripRtf(s) {
  return s.replace(/\\par[d]?/g, '\n').replace(/\{\\\*[^{}]*\}/g, '').replace(/\\'([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\[a-z]+-?\d* ?/gi, '').replace(/[{}]/g, '').replace(/\n{3,}/g, '\n\n');
}

async function extractPdf(file, prog) {
  const pdfjs = await getPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data }).promise;
  const pages = [];
  const n = pdf.numPages;
  for (let i = 1; i <= n; i++) {
    prog.text(`Reading page ${i} of ${n}`);
    prog.pct((i - 1) / n);
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    let t = '';
    for (const it of tc.items) { t += it.str; if (it.hasEOL) t += '\n'; }
    if (t.replace(/\s+/g, '').length < 25) {
      prog.text(`Page ${i} of ${n} is a picture. Reading it by scanning`);
      const vp0 = page.getViewport({ scale: 1 });
      const scale = Math.min(3, Math.max(1, 1900 / Math.max(vp0.width, vp0.height)));
      const vp = page.getViewport({ scale });
      const cv = document.createElement('canvas');
      cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      const cx = cv.getContext('2d', { willReadFrequently: true });
      cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
      await page.render({ canvasContext: cx, viewport: vp, canvas: cv }).promise;
      enhance(cv);
      t = await ocrCanvas(cv, p => prog.pct((i - 1 + p) / n));
    }
    pages.push(t);
    if (page.cleanup) page.cleanup();
  }
  prog.pct(1);
  // drop repeated headers and footers
  if (n >= 4) {
    const key = l => l.replace(/\d+/g, '#').trim().toLowerCase();
    const cnt = new Map();
    const edges = pages.map(p => {
      const ls = p.split('\n').map(l => l.trim()).filter(Boolean);
      return [ls[0], ls[ls.length - 1]].filter(l => l && l.length < 80).map(key);
    });
    edges.forEach(e => new Set(e).forEach(k => cnt.set(k, (cnt.get(k) || 0) + 1)));
    const bad = new Set([...cnt].filter(([, c]) => c >= Math.ceil(n * 0.6)).map(([k]) => k));
    if (bad.size) {
      for (let i = 0; i < pages.length; i++) {
        const ls = pages[i].split('\n');
        const idxs = ls.map((l, j) => [l, j]).filter(([l]) => l.trim());
        if (idxs.length) {
          const first = idxs[0], last = idxs[idxs.length - 1];
          if (bad.has(key(first[0].trim()))) ls[first[1]] = '';
          if (bad.has(key(last[0].trim()))) ls[last[1]] = '';
        }
        pages[i] = ls.join('\n');
      }
    }
  }
  return { pages, imgs: [], kind: 'pdf' };
}

async function extractEpub(file, prog) {
  await loadScript('lib/pdf/jszip.min.js');
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const cont = await zip.file('META-INF/container.xml').async('string');
  const opfPath = new DOMParser().parseFromString(cont, 'text/xml').querySelector('rootfile').getAttribute('full-path');
  const opfDoc = new DOMParser().parseFromString(await zip.file(opfPath).async('string'), 'text/xml');
  const base = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
  const man = {};
  opfDoc.querySelectorAll('manifest > item').forEach(it => { man[it.getAttribute('id')] = it.getAttribute('href'); });
  const spine = [...opfDoc.querySelectorAll('spine > itemref')].map(r => man[r.getAttribute('idref')]).filter(Boolean);
  const pages = [];
  for (let i = 0; i < spine.length; i++) {
    prog.text(`Reading chapter ${i + 1} of ${spine.length}`); prog.pct(i / spine.length);
    const f = zip.file(decodeURIComponent(base + spine[i])) || zip.file(base + spine[i]);
    if (!f) continue;
    const t = htmlToText(await f.async('string'));
    if (t.trim()) pages.push(t);
  }
  return { pages, imgs: [], kind: 'epub' };
}

async function extractOdt(file) {
  await loadScript('lib/pdf/jszip.min.js');
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const xml = new DOMParser().parseFromString(await zip.file('content.xml').async('string'), 'text/xml');
  const parts = [...xml.querySelectorAll('p,h')].map(n => n.textContent);
  return { pages: [parts.join('\n\n')], imgs: [], kind: 'odt' };
}

async function extractFile(file, prog) {
  const name = file.name || '';
  const ext = (name.split('.').pop() || '').toLowerCase();
  const type = file.type || '';
  if (type.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif', 'heic', 'avif'].includes(ext)) {
    prog.text('Enhancing the picture');
    const s = await scanImage(file);
    prog.text('Reading the text');
    const text = await ocrCanvas(s.canvas, p => prog.pct(p));
    return { pages: [text], imgs: [s.blob], kind: 'image' };
  }
  if (ext === 'pdf' || type === 'application/pdf') return extractPdf(file, prog);
  if (ext === 'docx' || type.includes('wordprocessingml')) {
    await loadScript('lib/pdf/mammoth.browser.min.js');
    prog.text('Reading the Word file');
    const r = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return { pages: [r.value], imgs: [], kind: 'docx' };
  }
  if (ext === 'epub') return extractEpub(file, prog);
  if (ext === 'odt') { prog.text('Reading the file'); return extractOdt(file); }
  if (ext === 'doc') throw new Error('Old .doc files are not supported. Please save it as .docx or PDF.');
  const buf = await file.arrayBuffer();
  const txt = await decodeText(buf);
  const bad = (txt.slice(0, 4000).match(/[\u0000-\u0008\u000e-\u001f�]/g) || []).length;
  if (bad > 40) throw new Error('This kind of file cannot be read.');
  if (ext === 'html' || ext === 'htm' || ext === 'xhtml') return { pages: [htmlToText(txt)], imgs: [], kind: 'html' };
  if (ext === 'rtf') return { pages: [stripRtf(txt)], imgs: [], kind: 'rtf' };
  return { pages: [txt], imgs: [], kind: 'text' };
}

async function saveDoc(cid, name, kind, rawPages, imgs) {
  const pages = rawPages.map(cleanText);
  if (!pages.some(p => p.trim())) throw new Error('No readable text was found in this document.');
  const sents = buildSentences(pages);
  const list = await DB.byCid(cid);
  const order = list.reduce((m, d) => Math.max(m, d.order), -1) + 1;
  const id = uid();
  const meta = { id, cid, name, kind, order, pageCount: pages.length, words: countWords(pages), sent: sents.length, pos: 0, created: Date.now() };
  await DB.put('texts', { id, pages });
  for (let i = 0; i < imgs.length; i++) if (imgs[i]) await DB.put('imgs', { id: id + ':' + i, blob: imgs[i] });
  await DB.put('docs', meta);
  SC.delete(id);
  setTimeout(() => Prep.enqueue([id]), 0);
  return meta;
}

/* ---------------------------------------------------------------- sentence cache */
const SC = new Map();
async function docData(id) {
  if (SC.has(id)) return SC.get(id);
  const t = await DB.get('texts', id);
  const pages = t ? t.pages : [];
  const d = { pages, sents: buildSentences(pages) };
  SC.set(id, d);
  if (SC.size > 4) SC.delete(SC.keys().next().value);
  return d;
}

/* ---------------------------------------------------------------- voice engine client */
const PH_VOICE = { name: 'Hadley', url: 'https://huggingface.co/gradium/phonon-voices/resolve/main/voices/bXwrkHhURL1VFJdG.safetensors' };
async function phVoiceBytes() {
  const c = await caches.open('vaachak-ph');
  let r = await c.match(PH_VOICE.url);
  if (!r) {
    const f = await fetch(PH_VOICE.url);
    if (!f.ok) throw new Error('The voice file could not be downloaded.');
    await c.put(PH_VOICE.url, f.clone());
    r = f;
  }
  return new Uint8Array(await r.arrayBuffer());
}
function trimPcm(x, sr) {
  let a = 0, b = x.length - 1;
  while (a < b && Math.abs(x[a]) < 0.01) a++;
  while (b > a && Math.abs(x[b]) < 0.01) b--;
  const pad = Math.round(sr * 0.04);
  a = Math.max(0, a - pad); b = Math.min(x.length - 1, b + pad);
  const o = x.slice(a, b + 1), f = Math.round(sr * 0.012);
  for (let i = 0; i < f && i < o.length; i++) { const g = i / f; o[i] *= g; o[o.length - 1 - i] *= g; }
  return o;
}
const TTS = {
  w: null, ph: null, eng: null, readyP: null, onProgress: null, pend: new Map(), aborts: new Set(), nid: 1, ready: false,
  start(download) {
    if (this.readyP) return this.readyP;
    this.readyP = (async () => {
      let err = null;
      if (phDone() || download) {
        try { await this.phStart(download); this.eng = 'ph'; this.ready = true; if (this.w) { try { this.w.terminate(); } catch (_) {} this.w = null; } return; }
        catch (e) { err = e; console.warn('Phonon failed', e); try { this.ph && this.ph.dispose(); } catch (_) {} this.ph = null; }
      }
      if (!download && piperDone()) { await this.piperStart(); this.eng = 'pi'; this.ready = true; return; }
      throw err || new Error('The voice is not downloaded yet.');
    })();
    this.readyP.catch(() => { this.readyP = null; this.ready = false; this.eng = null; });
    return this.readyP;
  },
  async phStart(download) {
    const mod = await import('./lib/phonon/index.js');
    let spec = null;
    if (!download) { try { spec = JSON.parse(lsGet('vk_phspec', '')); } catch (_) {} }
    if (!spec) {
      const hub = await import('./lib/phonon/hub.js');
      spec = await hub.resolveHubModel(mod.DEFAULT_MODEL);
      lsSet('vk_phspec', JSON.stringify(spec));
    }
    const files = new Map();
    const tts = await mod.PhononTTS.load({
      lang: 'en', quant: 'q8', model: spec,
      onProgress: p => {
        if (!p || !p.total) return;
        files.set(p.file, { l: p.loaded, t: p.total });
        let L = 0, T = 0; files.forEach(f => { L += f.l; T += f.t; });
        this.onProgress && this.onProgress({ loaded: L, total: T });
      }
    });
    this.ph = tts;
    await tts.addVoice(PH_VOICE.name, await phVoiceBytes());
    await tts.synth('Ready.', { voice: PH_VOICE.name });
  },
  piperStart() {
    return new Promise((res, rej) => {
      let w;
      try { w = this.w = new Worker('tts-worker.js', { type: 'module' }); } catch (e) { rej(e); return; }
      w.onmessage = e => {
        const m = e.data;
        if (m.type === 'ready') res();
        else if (m.type === 'error') rej(new Error(m.error));
        else if (m.type === 'audio') { const p = this.pend.get(m.id); if (p) { this.pend.delete(m.id); p.res(m); } }
        else if (m.type === 'audioError') { const p = this.pend.get(m.id); if (p) { this.pend.delete(m.id); p.rej(new Error(m.error)); } }
        else if (m.type === 'cleared') { const p = this.pend.get(m.id); if (p) { this.pend.delete(m.id); p.rej(new Error('cleared')); } }
      };
      w.onerror = () => rej(new Error('The voice engine could not start.'));
      w.postMessage({ cmd: 'start', voice: 'female' });
    });
  },
  async gen(text) {
    if (this.eng === 'ph') {
      const ac = new AbortController(); this.aborts.add(ac);
      try {
        const t0 = performance.now();
        const pcm = await this.ph.synth(text, { voice: PH_VOICE.name, signal: ac.signal });
        if (ac.signal.aborted) throw new Error('cleared');
        const ms = performance.now() - t0;
        return { samples: trimPcm(pcm, 24000), sr: 24000, ms: { phon: 0, run: ms, audio: pcm.length / 24 } };
      } finally { this.aborts.delete(ac); }
    }
    return new Promise((res, rej) => {
      const id = this.nid++;
      this.pend.set(id, { res, rej });
      this.w.postMessage({ cmd: 'gen', id, text, voice: 'female' });
    });
  },
  clear() {
    this.aborts.forEach(a => { try { a.abort(); } catch (_) {} });
    if (this.w) this.w.postMessage({ cmd: 'clear' });
  }
};

/* ---------------------------------------------------------------- audio preparation (pre-rendered speech) */
const f2i = f => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) { const s = Math.max(-1, Math.min(1, f[i])); o[i] = s < 0 ? s * 32768 : s * 32767; } return o; };
const i2f = a => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] / 32768; return o; };
const hasLetters = t => /[A-Za-z0-9\u00c0-\u024f]/.test(t);
const akey = (id, v, i) => id + ':' + v + ':' + i;
const Prep = {
  q: [], busy: false, cur: null, total: 0, done: 0, sI: 0, sN: 0, name: '', waits: new Map(), dropped: new Set(),
  want: () => engId(),
  has(d) { return !!(d.aud && d.aud[engId()]); },
  pending(id) { return this.cur === id || this.q.includes(id); },
  enqueue(ids, front) {
    if (!setupDone()) return;
    for (const id of ids) {
      this.dropped.delete(id);
      if (this.cur === id) continue;
      if (this.q.includes(id)) { if (front) { this.q = this.q.filter(x => x !== id); this.q.unshift(id); } continue; }
      front ? this.q.unshift(id) : this.q.push(id); this.total++;
    }
    this.run();
  },
  enqueueMissing(docs) { const ids = docs.filter(d => !this.has(d)).map(d => d.id); if (ids.length) this.enqueue(ids); },
  drop(id) {
    this.dropped.add(id); this.q = this.q.filter(x => x !== id);
    const w = this.waits.get(id); if (w) { this.waits.delete(id); w.forEach(f => f()); }
  },
  async ensure(id, v) {
    const m = await DB.get('docs', id);
    if (!m || (m.aud && m.aud[v]) || !setupDone()) return;
    await new Promise(res => { if (!this.waits.has(id)) this.waits.set(id, []); this.waits.get(id).push(res); this.enqueue([id], true); });
  },
  async run() {
    if (this.busy) return;
    this.busy = true;
    try {
      while (this.q.length) {
        const id = this.q.shift(); this.cur = id;
        this.ui(true);
        try { await this.doc(id); }
        catch (e) { if (e && e.quota) { toast('The phone is out of storage, so audio could not be prepared.', 6000); this.q = []; } }
        this.cur = null; this.done++;
        const w = this.waits.get(id); if (w) { this.waits.delete(id); w.forEach(f => f()); }
      }
    } finally {
      this.busy = false; this.cur = null; this.total = 0; this.done = 0;
      this.waits.forEach(ws => ws.forEach(f => f())); this.waits.clear();
      this.ui(true);
    }
  },
  async doc(id) {
    const m = await DB.get('docs', id);
    if (!m) return;
    await TTS.start(false);
    const v = engId();
    if (m.aud && m.aud[v]) return;
    const data = await docData(id);
    const idxs = [];
    data.sents.forEach((s, i) => { if (hasLetters(speakable(s.t))) idxs.push(i); });
    this.name = m.name; this.sN = idxs.length; this.sI = 0; this.paint();
    const t0 = performance.now();
    const have = new Set(await DB.req('audio', 'readonly', t => t.objectStore('audio').getAllKeys(IDBKeyRange.bound(id + ':' + v + ':', id + ':' + v + ':\uffff'))));
    let miss = 0, wr = null;
    for (const i of idxs) {
      if (this.dropped.has(id)) return;
      if (have.has(akey(id, v, i))) { this.sI++; continue; }
      while (P.running && !P.paused && P.ctx && P.nextStart - P.ctx.currentTime < 8) await sleep(150);
      if (await DB.req('audio', 'readonly', t => t.objectStore('audio').count(akey(id, v, i)))) { this.sI++; continue; }
      const text = speakable(data.sents[i].t);
      let out = null, errs = 0;
      for (;;) {
        try {
          const t0 = performance.now();
          out = await Promise.race([TTS.gen(text, v), new Promise((_, rj) => setTimeout(() => rj(new Error('slow')), 60000))]);
          this.gs = (this.gs || 0) + (performance.now() - t0) / 1000; this.as = (this.as || 0) + out.samples.length / (out.sr || 22050);
          lsSet('vk_prepx', (this.as / Math.max(0.001, this.gs)).toFixed(1));
          break;
        }
        catch (e) { if (e.message === 'cleared') { await sleep(250); if (this.dropped.has(id)) return; continue; } if (++errs > 2) break; }
      }
      if (this.dropped.has(id)) return;
      if (out && out.samples) {
        try { if (wr) await wr; wr = DB.put('audio', { id: akey(id, v, i), pcm: f2i(out.samples), sr: out.sr || 22050, t: text }); }
        catch (e) { if (e && e.name === 'QuotaExceededError') { e.quota = true; } throw e; }
      } else miss++;
      this.sI++;
      this.paint();
    }
    try { if (wr) await wr; } catch (e) { if (e && e.name === 'QuotaExceededError') e.quota = true; throw e; }
    if (this.dropped.has(id)) return;
    const m2 = await DB.get('docs', id);
    if (!m2) return;
    m2.aud = Object.assign({}, m2.aud, { [v]: { ms: Math.round(performance.now() - t0), n: idxs.length, miss } });
    await DB.put('docs', m2);
    const row = S.docs.find(d => d.id === id); if (row) row.aud = m2.aud;
    this.ui(false);
  },
  pct() { return this.sN ? Math.min(100, Math.round(this.sI / this.sN * 100)) : 0; },
  paint() {
    const r = this.cur && document.querySelector('.ring[data-ring="' + this.cur + '"]');
    if (r) { r.style.setProperty('--p', this.pct()); r.firstElementChild.textContent = this.pct() + '%'; }
    if (P.waitPrep && P.running) setStatus('Preparing audio ' + this.pct() + '%');
  },
  ui(full) {
    if (document.querySelector('.doc.dragging')) return;
    if (S.view === 'container') render(); else if (full && S.view === 'home') render();
  }
};
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (_) {}

/* ---------------------------------------------------------------- playback speed (pitch-preserving time stretch) */
const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];
const fmtSpeed = s => (s === 1 ? '1' : String(s)) + '×';
function stretch(x, sr, rate) {
  const n = x.length;
  if (Math.abs(rate - 1) < 0.01 || n < 64) return x;
  const win = Math.round(sr * 0.032) & ~1, hs = win >> 1, ha = hs * rate, tol = Math.round(sr * 0.006);
  const outLen = Math.ceil(n / rate) + win;
  const out = new Float32Array(outLen), norm = new Float32Array(outLen);
  const hann = new Float32Array(win);
  for (let i = 0; i < win; i++) hann[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / win);
  let prev = 0, pos = 0;
  for (let k = 0; ; k++) {
    const nominal = Math.round(k * ha);
    if (nominal >= n) break;
    let best = nominal;
    if (k > 0) {
      const target = prev + hs;
      if (target + win <= n) {
        let bc = -Infinity;
        for (let d = -tol; d <= tol; d += 2) {
          const s = nominal + d;
          if (s < 0 || s + win > n) continue;
          let c = 0, e = 1e-9;
          for (let i = 0; i < win; i += 2) { const v = x[s + i]; c += v * x[target + i]; e += v * v; }
          c /= Math.sqrt(e);
          if (c > bc) { bc = c; best = s; }
        }
      }
    }
    for (let i = 0; i < win; i++) {
      const j = pos + i; if (j >= outLen) break;
      const v = best + i < n ? x[best + i] : 0;
      out[j] += v * hann[i]; norm[j] += hann[i];
    }
    pos += hs; prev = best;
  }
  const len = Math.min(outLen, Math.round(n / rate));
  const res = new Float32Array(len);
  for (let i = 0; i < len; i++) res[i] = norm[i] > 1e-3 ? out[i] / norm[i] : 0;
  return res;
}

/* ---------------------------------------------------------------- player */
const P = {
  ctx: null, dest: null, el: null, token: 0, plan: [], gen: null, items: [], nextStart: 0,
  running: false, paused: false, genDone: false, pumping: false, cur: null, status: '', timer: null,
  planKey: null, saveT: null, speed: (() => { const s = parseFloat(lsGet('vk_speed', '1')); return SPEEDS.includes(s) ? s : 1; })()
};

function ensureAudio() {
  if (P.ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  P.ctx = new AC({ latencyHint: 'playback' });
  P.dest = P.ctx.createMediaStreamDestination();
  P.el = new Audio();
  P.el.srcObject = P.dest.stream;
  P.el.setAttribute('playsinline', '');
  if ('mediaSession' in navigator) {
    const ms = navigator.mediaSession;
    const set = (a, f) => { try { ms.setActionHandler(a, f); } catch (_) {} };
    set('play', () => Player.toggle(true));
    set('pause', () => Player.toggle(false));
    set('previoustrack', () => Player.prevDoc());
    set('nexttrack', () => Player.nextDoc());
    set('seekbackward', () => Player.back());
    set('seekforward', () => Player.fwd());
  }
}

const Player = {
  async start(plan, di, si, key) {
    if (!TTS.ready) {
      if (!setupDone()) { toast('First download the voice on the home screen.'); return; }
      toast('Starting the voice. Please wait…');
      try { await TTS.start(false); } catch (e) { lsSet('vk_ph', '0'); lsSet('vk_setup', '0'); toast('The voice needs to be downloaded again. Use the button on the home screen.', 6000); render(); return; }
    }
    ensureAudio();
    this.hardStop(false);
    P.plan = plan; P.planKey = key || null;
    P.gen = { d: di, s: si };
    P.fresh = true;
    P.running = true; P.paused = false; P.genDone = false;
    P.cur = null;
    P.nextStart = 0;
    try { await P.ctx.resume(); } catch (_) {}
    try { await P.el.play(); } catch (_) {}
    if (!P.timer) P.timer = setInterval(tick, 200);
    setStatus('Preparing…');
    updatePlayerUI();
    pump();
  },
  hardStop(hide) {
    P.token++; P.ensId = null; P.waitPrep = false;
    P.pumping = false;
    for (const it of P.items) { try { it.src.stop(); } catch (_) {} }
    P.items = [];
    TTS.clear();
    P.nextStart = 0;
    if (hide) {
      P.running = false; P.paused = false; P.cur = null; P.planKey = null;
      if (P.timer) { clearInterval(P.timer); P.timer = null; }
      if (P.el) P.el.pause();
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'none';
    }
  },
  stop() { savePosNow(); this.hardStop(true); updatePlayerUI(); markNow(); refreshRows(); },
  async seek(ref) {
    P.token++;
    for (const it of P.items) { try { it.src.stop(); } catch (_) {} }
    P.items = []; TTS.clear();
    P.waitPrep = false;
    P.nextStart = 0; P.gen = { d: ref.d, s: ref.s }; P.fresh = true; P.genDone = false; P.pumping = false;
    P.running = true;
    if (P.paused) { P.paused = false; try { await P.ctx.resume(); } catch (_) {} }
    setStatus('Preparing…');
    updatePlayerUI();
    pump();
  },
  async toggle(play) {
    if (!P.running) return;
    const want = play === undefined ? P.paused : play;
    if (want && P.paused) { P.paused = false; try { await P.ctx.resume(); } catch (_) {} try { await P.el.play(); } catch (_) {} }
    else if (!want && !P.paused) { P.paused = true; try { await P.ctx.suspend(); } catch (_) {} savePosNow(); }
    updatePlayerUI(); refreshRows();
  },
  async fwd() {
    if (!P.running || !P.cur) return;
    const r = P.cur.ref, d = await docData(P.plan[r.d].id);
    if (r.s + 1 < d.sents.length) this.seek({ d: r.d, s: r.s + 1 });
    else if (r.d + 1 < P.plan.length) this.seek({ d: r.d + 1, s: 0 });
  },
  async back() {
    if (!P.running || !P.cur) return;
    const r = P.cur.ref;
    if (r.s > 0) this.seek({ d: r.d, s: r.s - 1 });
    else if (r.d > 0) { const d = await docData(P.plan[r.d - 1].id); this.seek({ d: r.d - 1, s: Math.max(0, d.sents.length - 1) }); }
    else this.seek({ d: 0, s: 0 });
  },
  nextDoc() {
    if (!P.running || !P.cur) return;
    if (P.cur.ref.d + 1 < P.plan.length) this.seek({ d: P.cur.ref.d + 1, s: 0 });
    else toast('This is the last document.');
  },
  prevDoc() {
    if (!P.running || !P.cur) return;
    const r = P.cur.ref;
    if (r.s > 4 || r.d === 0) this.seek({ d: r.d, s: 0 });
    else this.seek({ d: r.d - 1, s: 0 });
  }
};

/* Only the very first sentence of a play session may be split, so the first words start sooner.
   Everything after that is spoken as whole sentences, which keeps the voice smooth. */
function chunkFirst(t) {
  if (t.length <= 120) return [t];
  const mid = t.length / 2;
  let best = -1, bd = 1e9;
  for (const m of t.matchAll(/[,;:\u2014]\s/g)) {
    const i = m.index + 1, d = Math.abs(i - mid);
    if (i > t.length * 0.3 && i < t.length * 0.75 && d < bd) { bd = d; best = i; }
  }
  if (best < 0) return [t];
  return [t.slice(0, best).trim(), t.slice(best).trim()];
}

async function pump() {
  if (P.pumping) return;
  P.pumping = true;
  const tk = P.token;
  try {
    while (tk === P.token && P.running) {
      const now = P.ctx.currentTime;
      if (P.items.length >= 1 && P.nextStart - now > 22) { await sleep(300); continue; }
      const ref = P.gen;
      const dd = P.plan[ref.d];
      if (!dd) { P.genDone = true; break; }
      const data = await docData(dd.id);
      if (tk !== P.token) return;
      if (ref.s >= data.sents.length) {
        if (ref.d + 1 < P.plan.length) { P.gen = { d: ref.d + 1, s: P.plan[ref.d + 1].start || 0 }; continue; }
        P.genDone = true; break;
      }
      const sent = data.sents[ref.s];
      const text = speakable(sent.t);
      if (!/[A-Za-z0-9À-ɏ]/.test(text)) { P.gen = { d: ref.d, s: ref.s + 1 }; continue; }
      {
        const rec = await DB.get('audio', akey(dd.id, engId(), ref.s));
        if (tk !== P.token) return;
        if (rec && rec.t === text) {
          P.fresh = false;
          schedule(ref, sent, { samples: i2f(rec.pcm), sr: rec.sr }, true);
          P.gen = { d: ref.d, s: ref.s + 1 };
          continue;
        }
      }
      const chunks = P.fresh ? chunkFirst(text) : [text];
      P.fresh = false;
      for (let ci = 0; ci < chunks.length; ci++) {
        let out;
        try { out = await TTS.gen(chunks[ci]); }
        catch (e) {
          if (tk !== P.token || e.message === 'cleared') return;
          continue;
        }
        if (tk !== P.token) return;
        if (chunks.length === 1 && out.samples) DB.put('audio', { id: akey(dd.id, engId(), ref.s), pcm: f2i(out.samples), sr: out.sr || 22050, t: text }).catch(() => {});
        schedule(ref, sent, out, ci === chunks.length - 1);
      }
      P.gen = { d: ref.d, s: ref.s + 1 };
    }
  } finally { if (tk === P.token) P.pumping = false; }
}

function schedule(ref, sent, out, last) {
  const sr0 = out.sr || 24000;
  const smp = P.speed === 1 ? out.samples : stretch(out.samples, sr0, P.speed);
  const buf = P.ctx.createBuffer(1, smp.length, sr0);
  buf.copyToChannel(smp, 0);
  const src = P.ctx.createBufferSource();
  src.buffer = buf;
  src.connect(P.dest);
  const now = P.ctx.currentTime;
  const start = Math.max(P.nextStart, now + 0.08);
  src.start(start);
  const end = start + buf.duration;
  P.nextStart = end + (!last ? 0.04 : sent.para ? 0.45 : 0.14) / P.speed;
  P.items.push({ ref, start, end, src, sent });
}

function tick() {
  if (!P.running) return;
  const now = P.ctx.currentTime;
  let cur = null;
  for (const it of P.items) { if (now >= it.start - 0.02 && now < it.end + 0.4) cur = it; }
  if (cur && (!P.cur || P.cur.ref.d !== cur.ref.d || P.cur.ref.s !== cur.ref.s)) setCurrent(cur);
  P.items = P.items.filter(it => it.end > now - 3);
  if (!P.paused) {
    const waiting = !cur && !P.genDone && now > P.nextStart;
    setStatus(waiting ? 'Preparing…' : '');
  }
  if (P.genDone && !P.pumping && now > P.nextStart + 0.2 && P.items.every(it => it.end < now)) finishPlan();
}

function setStatus(s) { if (P.status !== s) { P.status = s; updatePlayerUI(); } }

function setCurrent(it) {
  P.cur = it;
  const dd = P.plan[it.ref.d];
  if (dd) { dd.pos = it.ref.s; saveSoon(dd.id, it.ref.s); }
  if (dd && P.planKey && P.planKey.startsWith('c:')) saveContainerLast(P.planKey.slice(2), dd.id);
  updatePlayerUI(); markNow(); refreshRows();
  if ('mediaSession' in navigator && dd) {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: dd.name, artist: 'Vaachak', artwork: [{ src: abs('icons/icon-512.png'), sizes: '512x512', type: 'image/png' }] });
      navigator.mediaSession.playbackState = 'playing';
    } catch (_) {}
  }
}

async function saveSoon(id, pos) {
  clearTimeout(P.saveT);
  P.saveT = setTimeout(() => savePos(id, pos), 1200);
  P.saveArgs = [id, pos];
}
function savePosNow() { clearTimeout(P.saveT); if (P.saveArgs) { savePos(...P.saveArgs); P.saveArgs = null; } }
async function savePos(id, pos) {
  try { const m = await DB.get('docs', id); if (m) { m.pos = pos; await DB.put('docs', m); const row = S.docs.find(d => d.id === id); if (row) row.pos = pos; } } catch (_) {}
}
async function saveContainerLast(cid, did) {
  const c = S.containers.find(x => x.id === cid);
  if (c && c.last !== did) { c.last = did; try { await DB.put('containers', c); } catch (_) {} }
}

async function finishPlan() {
  const plan = P.plan, key = P.planKey;
  for (const dd of plan) { try { const m = await DB.get('docs', dd.id); if (m) { m.pos = 0; await DB.put('docs', m); } } catch (_) {} }
  if (key && key.startsWith('c:')) { const c = S.containers.find(x => x.id === key.slice(2)); if (c) { delete c.last; try { await DB.put('containers', c); } catch (_) {} } }
  Player.hardStop(true);
  toast('Finished reading.');
  await loadData();
  updatePlayerUI(); markNow(); render();
}

/* ---------------------------------------------------------------- UI state */
const S = { view: 'home', cid: null, did: null, containers: [], docs: [], counts: {}, deferred: null, setup: { running: false, pct: 0, text: '', error: '' }, imgUrls: [] };
const view = $('#view'), app = $('#app');

function toast(msg, ms = 2800) {
  document.querySelectorAll('.toast').forEach(t => t.remove());
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

function sheet(html, dismissable = true) {
  const sc = document.createElement('div');
  sc.className = 'scrim';
  sc.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(sc);
  const api = { el: sc.firstElementChild, close: () => sc.remove() };
  if (dismissable) sc.addEventListener('click', e => { if (e.target === sc) api.close(); });
  return api;
}

function askText({ title, label, value = '', ok = 'Save', multiline = false, extra = '' }) {
  return new Promise(res => {
    const sh = sheet(`<h3>${esc(title)}</h3><label for="askf">${esc(label)}</label>${multiline
      ? `<textarea class="field" id="askf">${esc(value)}</textarea>` : `<input class="field" id="askf" value="${esc(value)}" autocomplete="off">`}${extra}
      <div class="acts"><button class="btn" data-x="cancel">Cancel</button><button class="btn primary" data-x="ok">${esc(ok)}</button></div>`);
    const f = $('#askf', sh.el);
    setTimeout(() => { f.focus(); if (!multiline) f.select(); }, 60);
    sh.el.addEventListener('click', e => {
      const b = e.target.closest('[data-x]'); if (!b) return;
      if (b.dataset.x === 'ok') { const v = f.value.trim(); if (!v) { f.focus(); return; } sh.close(); res(v); }
      else { sh.close(); res(null); }
    });
    sh.el.parentElement.addEventListener('click', e => { if (e.target === sh.el.parentElement) res(null); });
  });
}
function confirmBox({ title, msg, ok = 'Delete' }) {
  return new Promise(res => {
    const sh = sheet(`<h3>${esc(title)}</h3><p>${esc(msg)}</p><div class="acts"><button class="btn" data-x="no">Cancel</button><button class="btn danger" data-x="yes">${esc(ok)}</button></div>`);
    sh.el.addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (!b) return; sh.close(); res(b.dataset.x === 'yes'); });
    sh.el.parentElement.addEventListener('click', e => { if (e.target === sh.el.parentElement) res(false); });
  });
}
function busy(text) {
  const sh = sheet(`<h3 id="bT">${esc(text)}</h3><div class="prog"><i id="bP"></i></div><p class="muted small-t" id="bN">Please keep the app open.</p>`, false);
  return {
    text: t => { $('#bT', sh.el).textContent = t; },
    pct: p => { $('#bP', sh.el).style.width = Math.round(Math.max(0, Math.min(1, p)) * 100) + '%'; },
    note: t => { $('#bN', sh.el).textContent = t; },
    close: () => sh.close()
  };
}

/* ---------------------------------------------------------------- data */
async function loadData() {
  S.containers = (await DB.all('containers')).sort((a, b) => a.order - b.order);
  S.counts = {};
  const docs = await DB.all('docs');
  for (const d of docs) S.counts[d.cid] = (S.counts[d.cid] || 0) + 1;
  if (S.cid) {
    S.docs = (await DB.byCid(S.cid)).sort((a, b) => a.order - b.order);
    const dr = await DB.get('texts', 'draft:' + S.cid);
    S.draftN = dr && dr.pages ? dr.pages.length : 0;
    if (S.view === 'container') Prep.enqueueMissing(S.docs);
  }
}

/* ---------------------------------------------------------------- rendering */
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const playingDocId = () => (P.running && P.cur && P.plan[P.cur.ref.d]) ? P.plan[P.cur.ref.d].id : null;

function themeInit() {
  const m = lsGet('vk_mode', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  setMode(m);
}
function setMode(m) {
  document.documentElement.dataset.mode = m;
  lsSet('vk_mode', m);
  $('#modeBtn').innerHTML = m === 'dark' ? IC.sun : IC.moon;
  $('#themeColor').content = m === 'dark' ? '#000000' : '#F5F5F7';
}

function setupCardHTML() {
  if (phDone()) return '';
  const st = S.setup;
  if (st.running) {
    return `<div class="card gb" id="setupCard"><b>Downloading the voice</b>
      <div class="prog"><i id="suBar" style="width:${Math.round(st.pct * 100)}%"></i></div>
      <div class="muted small-t" id="suTxt"><span class="spin"></span>${esc(st.text)}</div></div>`;
  }
  return `<div class="card gb" id="setupCard"><b>${piperDone() ? 'Get the new faster voice' : 'Download the voice'}</b>
    <p class="hint">One time only, about 80 MB. Please use Wi-Fi. After this, Vaachak reads to you fully offline, and prepares audio much faster.</p>
    ${st.error ? `<p style="color:var(--danger);font-weight:700">${esc(st.error)}</p>` : ''}
    <button class="btn gold block" data-act="setup">${IC.download} Download voice</button></div>`;
}

function verText() {
  const eng = TTS.eng === 'ph' ? 'fast voice' : TTS.eng === 'pi' ? 'standard voice' : (phDone() ? 'fast voice' : 'no voice yet');
  const x = lsGet('vk_prepx', '');
  return `Vaachak (VAA-CHAK) v${APP_VERSION} · ${eng}${x ? ' · ' + x + '× real time' : ''}`;
}
function updateVer() { const e = document.getElementById('verLine'); if (e) e.textContent = verText(); }

async function flushOld() {
  if (!phDone()) return;
  try {
    for (const d of await DB.all('docs')) {
      await DB.req('audio', 'readwrite', t => t.objectStore('audio').delete(IDBKeyRange.bound(d.id + ':female:', d.id + ':female:\uffff')));
      if (d.aud && d.aud.female) { delete d.aud.female; await DB.put('docs', d); }
    }
  } catch (_) {}
}

function homeHTML() {
  let h = '';
  if (!isStandalone()) {
    h += `<div class="card gb install"><div class="t"><b>Install Vaachak</b>Add it to your phone like an app.</div><button class="btn primary" data-act="install">Install</button></div>`;
  }
  h += setupCardHTML();
  if (!S.containers.length) {
    h += `<div class="empty">${IC.folder}<p><b>No containers yet</b></p><p>Tap the round plus button to make your first container.</p></div>`;
  } else {
    for (const c of S.containers) {
      const n = S.counts[c.id] || 0;
      const on = P.running && P.planKey === 'c:' + c.id && !P.paused;
      h += `<div class="card gb cont" data-cid="${c.id}">
        <button class="main" data-act="open" data-cid="${c.id}" aria-label="Open ${esc(c.name)}"><div class="name">${esc(c.name)}</div><div class="meta">${n} ${n === 1 ? 'document' : 'documents'}</div></button>
        <button class="play-c ${on ? 'on' : ''}" data-act="playc" data-cid="${c.id}" aria-label="${on ? 'Pause' : 'Play all in'} ${esc(c.name)}">${on ? IC.pause : IC.play}</button>
        ${c.last ? `<button class="mini" data-act="restartc" data-cid="${c.id}" aria-label="Start ${esc(c.name)} over from the first document">${IC.restart}</button>` : ''}
        <button class="mini" data-act="renc" data-cid="${c.id}" aria-label="Rename ${esc(c.name)}">${IC.pencil}</button>
        <button class="mini" data-act="delc" data-cid="${c.id}" aria-label="Delete ${esc(c.name)}">${IC.trash}</button></div>`;
    }
  }
  h += `<div class="ver" id="verLine">${verText()}</div>`;
  return h;
}

function docRowHTML(d) {
  const pct = d.sent ? Math.min(100, Math.round((d.pos / d.sent) * 100)) : 0;
  const isCur = playingDocId() === d.id;
  const on = isCur && !P.paused;
  const au = Prep.has(d) ? ` · Ready (${(d.aud[engId()].ms / 1000).toFixed(1)} s)` : '';
  const ring = Prep.pending(d.id) ? (Prep.cur === d.id ? `<span class="ringw"><small>Prep</small><span class="ring" data-ring="${d.id}" style="--p:${Prep.pct()}"><b>${Prep.pct()}%</b></span></span>` : `<span class="ringw"><small>Prep</small><span class="ring wait" data-ring="${d.id}" style="--p:0"><b>…</b></span></span>`) : '';
  const meta = `${d.pageCount} ${d.pageCount === 1 ? 'page' : 'pages'} · ${d.words.toLocaleString('en-IN')} words${au}`;
  return `<div class="doc gb ${isCur ? 'playing' : ''}" data-did="${d.id}">
    <span class="grip" aria-hidden="true">${IC.grip}</span>
    <button class="info" data-act="opend" data-did="${d.id}" aria-label="Open ${esc(d.name)}"><div class="dname">${esc(d.name)}</div><div class="dmeta">${meta}${pct ? ' · ' + pct + '% read' : ''}</div>${pct ? `<div class="bar"><i style="width:${pct}%"></i></div>` : ''}</button>
    ${ring}<button class="play-c ${on ? 'on' : ''}" data-act="playd" data-did="${d.id}" aria-label="${on ? 'Pause' : 'Play'} ${esc(d.name)}">${on ? IC.pause : IC.play}</button>
    ${pct ? `<button class="mini" data-act="restartd" data-did="${d.id}" aria-label="Start ${esc(d.name)} from the beginning">${IC.restart}</button>` : ''}
    <button class="mini" data-act="rend" data-did="${d.id}" aria-label="Rename ${esc(d.name)}">${IC.pencil}</button>
    <button class="mini" data-act="deld" data-did="${d.id}" aria-label="Delete ${esc(d.name)}">${IC.trash}</button></div>`;
}

function containerHTML() {
  const c = S.containers.find(x => x.id === S.cid);
  if (!c) return '';
  const on = P.running && P.planKey === 'c:' + c.id && !P.paused;
  let h = `<div class="backrow"><button class="icon-btn" data-act="home" aria-label="Back to containers">${IC.back}</button><div class="ttl">${esc(c.name)}</div>
    <button class="icon-btn" data-act="renc" data-cid="${c.id}" aria-label="Rename container">${IC.pencil}</button></div>
    <button class="btn gold block" data-act="playc" data-cid="${c.id}" ${S.docs.length ? '' : 'disabled'}>${on ? IC.pause + ' Pause' : IC.play + (c.last ? ' Continue playing all' : ' Play all')}</button>
    ${S.docs.length ? `<button class="btn block" data-act="restartc" data-cid="${c.id}">${IC.restart} Start over from the first document</button>` : ''}
    <div class="addgrid">
      <button class="tile gb" data-act="addfiles">${IC.file}Files</button>
      <button class="tile gb" data-act="addtext">${IC.text}Type text</button>
      <button class="tile gb" data-act="addpaste">${IC.paste}Paste</button>
      <button class="tile gb" data-act="scan">${IC.camera}Scan</button></div>`;
  if (S.draftN) h += `<div class="card gb install"><div class="t"><b>Unfinished scan</b>${S.draftN} ${S.draftN === 1 ? 'page is' : 'pages are'} saved.</div><button class="btn primary" data-act="draftgo">Continue</button><button class="mini" data-act="draftx" aria-label="Discard unfinished scan">${IC.trash}</button></div>`;
  if (!S.docs.length) h += `<div class="empty">${IC.file}<p><b>This container is empty</b></p><p>Add files, type or paste text, or scan a page.</p></div>`;
  else h += `<p class="hint">Press and hold a document, then move it to change the order.</p><div id="docList">${S.docs.map(docRowHTML).join('')}</div>`;
  return h;
}

async function docViewHTML() {
  const m = await DB.get('docs', S.did);
  if (!m) return '';
  const data = await docData(m.id);
  const imgs = m.kind === 'image' || m.kind === 'scan' ? await DB.imgsOf(m.id) : [];
  S.imgUrls.forEach(u => URL.revokeObjectURL(u)); S.imgUrls = [];
  const byPage = {};
  imgs.forEach(r => { const u = URL.createObjectURL(r.blob); S.imgUrls.push(u); byPage[+r.id.split(':')[1]] = u; });
  const isCur = playingDocId() === m.id;
  const on = isCur && !P.paused;
  let h = `<div class="backrow"><button class="icon-btn" data-act="backc" aria-label="Back">${IC.back}</button><div class="ttl">${esc(m.name)}</div>
    <button class="icon-btn" data-act="rend" data-did="${m.id}" aria-label="Rename">${IC.pencil}</button>
    <button class="icon-btn" data-act="deld" data-did="${m.id}" data-back="1" aria-label="Delete">${IC.trash}</button></div>
    <button class="btn gold block" data-act="playd" data-did="${m.id}">${on ? IC.pause + ' Pause' : IC.play + (m.pos > 0 && m.pos < m.sent - 1 ? ' Continue' : ' Play')}</button>
    ${m.pos > 0 ? `<button class="btn block" data-act="restartd" data-did="${m.id}">${IC.restart} Start from the beginning</button>` : ''}
    <p class="hint">Tap any sentence to start reading from there.</p><div class="reader" id="reader">`;
  let idx = 0, curPage = -1, open = false;
  const sents = data.sents;
  const pages = data.pages.length;
  for (let i = 0; i < sents.length; i++) {
    const s = sents[i];
    if (s.p !== curPage) {
      if (open) h += '</p>';
      curPage = s.p;
      if (pages > 1) h += `<div class="pg">Page ${curPage + 1}</div>`;
      if (byPage[curPage]) h += `<img class="thumb" src="${byPage[curPage]}" alt="Scanned page ${curPage + 1}">`;
      h += '<p>'; open = true;
    }
    h += `<span class="s" data-s="${i}">${esc(s.t)}</span> `;
    if (s.para) { h += '</p>'; open = false; if (i + 1 < sents.length && sents[i + 1].p === curPage) { h += '<p>'; open = true; } }
    idx++;
  }
  if (open) h += '</p>';
  h += '</div>';
  return h;
}

async function render() {
  const keep = view.scrollTop;
  app.classList.toggle('has-player', P.running);
  view.classList.toggle('with-player', P.running);
  $('#fab').hidden = S.view !== 'home';
  $('#fab').innerHTML = IC.plus;
  if (S.view === 'home') view.innerHTML = homeHTML();
  else if (S.view === 'container') view.innerHTML = containerHTML();
  else if (S.view === 'doc') view.innerHTML = await docViewHTML();
  if (S.view === 'container') attachDrag();
  view.scrollTop = S.view === 'doc' ? view.scrollTop : keep;
  markNow(true);
}

function refreshRows() {
  if (S.view === 'container') {
    const list = $('#docList');
    if (list && !dragState) {
      const cur = playingDocId();
      list.querySelectorAll('.doc').forEach(row => {
        const d = S.docs.find(x => x.id === row.dataset.did);
        if (d) row.outerHTML = docRowHTML(d);
      });
    }
    const pb = view.querySelector('.btn.gold[data-act="playc"]');
    if (pb) { const c = S.containers.find(x => x.id === S.cid); const on = P.running && P.planKey === 'c:' + S.cid && !P.paused; pb.innerHTML = on ? IC.pause + ' Pause' : IC.play + (c && c.last ? ' Continue playing all' : ' Play all'); }
  } else if (S.view === 'home') {
    if (!$('#setupCard') || !S.setup.running) { const sc = view.scrollTop; view.innerHTML = homeHTML(); view.scrollTop = sc; }
  } else if (S.view === 'doc') {
    const pb = view.querySelector('.btn.gold[data-act="playd"]');
    if (pb) { const on = playingDocId() === S.did && !P.paused; pb.innerHTML = on ? IC.pause + ' Pause' : IC.play + ' Play'; }
  }
}

let lastMarked = null;
function markNow(noScroll) {
  if (S.view !== 'doc') return;
  const r = $('#reader'); if (!r) return;
  const cur = P.running && P.cur && P.plan[P.cur.ref.d] && P.plan[P.cur.ref.d].id === S.did ? P.cur.ref.s : null;
  const old = r.querySelector('.s.now');
  if (old && (cur === null || +old.dataset.s !== cur)) old.classList.remove('now');
  if (cur !== null) {
    const el = r.querySelector(`.s[data-s="${cur}"]`);
    if (el && !el.classList.contains('now')) { el.classList.add('now'); if (!noScroll || lastMarked !== cur) el.scrollIntoView({ block: 'center', behavior: noScroll ? 'auto' : 'smooth' }); }
    lastMarked = cur;
  }
}

function updatePlayerUI() {
  const pl = $('#player');
  pl.hidden = !P.running;
  app.classList.toggle('has-player', P.running);
  view.classList.toggle('with-player', P.running);
  if (!P.running) return;
  const dd = P.cur ? P.plan[P.cur.ref.d] : P.plan[P.gen ? P.gen.d : 0];
  $('#pName').textContent = dd ? dd.name : '';
  const total = P.plan.length;
  const di = P.cur ? P.cur.ref.d : 0;
  $('#pSub').textContent = P.status || (P.paused ? 'Paused' : (total > 1 ? `Document ${di + 1} of ${total}` : 'Reading'));
  $('#pPlay').innerHTML = P.paused ? IC.play : IC.pause;
  $('#pPlay').setAttribute('aria-label', P.paused ? 'Play' : 'Pause');
  $('#pPrevDoc').innerHTML = IC.prev; $('#pNextDoc').innerHTML = IC.next;
  $('#pBack').innerHTML = IC.sentBack; $('#pFwd').innerHTML = IC.sentFwd;
  $('#pClose').innerHTML = IC.close;
  $('#spdBtn').textContent = fmtSpeed(P.speed);
  $('#spdBtn').setAttribute('aria-label', 'Playback speed ' + fmtSpeed(P.speed) + '. Tap to change.');
  if ('mediaSession' in navigator) { try { navigator.mediaSession.playbackState = P.paused ? 'paused' : 'playing'; } catch (_) {} }
}

/* ---------------------------------------------------------------- navigation */
function go(v, params = {}, push = true) {
  S.view = v;
  if ('cid' in params) S.cid = params.cid;
  if ('did' in params) S.did = params.did;
  if (v === 'home') S.cid = null;
  if (push) history.pushState({ v, cid: S.cid, did: S.did }, '');
  return loadData().then(render);
}
window.addEventListener('popstate', e => {
  const st = e.state || { v: 'home' };
  S.view = st.v || 'home'; S.cid = st.cid || null; S.did = st.did || null;
  loadData().then(render);
});

/* ---------------------------------------------------------------- actions */
async function newContainer() {
  const name = await askText({ title: 'New container', label: 'Name', value: '', ok: 'Create' });
  if (!name) return;
  const order = S.containers.reduce((m, c) => Math.max(m, c.order), -1) + 1;
  await DB.put('containers', { id: uid(), name, order, created: Date.now() });
  await loadData(); render();
}
async function renameContainer(id) {
  const c = S.containers.find(x => x.id === id); if (!c) return;
  const name = await askText({ title: 'Rename container', label: 'Name', value: c.name });
  if (!name) return;
  c.name = name; await DB.put('containers', c); await loadData(); render();
}
async function deleteContainer(id) {
  const c = S.containers.find(x => x.id === id); if (!c) return;
  const n = S.counts[id] || 0;
  if (!await confirmBox({ title: 'Delete container?', msg: `"${c.name}" and its ${n} ${n === 1 ? 'document' : 'documents'} will be deleted for good.` })) return;
  const docs = await DB.byCid(id);
  if (P.running && P.plan.some(p => docs.some(d => d.id === p.id))) Player.stop();
  for (const d of docs) await DB.delDoc(d.id);
  await DB.del('containers', id);
  if (S.view !== 'home') { S.view = 'home'; S.cid = null; history.replaceState({ v: 'home' }, ''); }
  await loadData(); render();
}
async function renameDoc(id) {
  const m = await DB.get('docs', id); if (!m) return;
  const name = await askText({ title: 'Rename document', label: 'Name', value: m.name });
  if (!name) return;
  m.name = name; await DB.put('docs', m);
  P.plan.forEach(p => { if (p.id === id) p.name = name; });
  await loadData(); render(); updatePlayerUI();
}
async function deleteDoc(id, back) {
  const m = await DB.get('docs', id); if (!m) return;
  if (!await confirmBox({ title: 'Delete document?', msg: `"${m.name}" will be deleted for good.` })) return;
  if (P.running && P.plan.some(p => p.id === id)) Player.stop();
  await DB.delDoc(id);
  if (back) { S.view = 'container'; history.back(); return; }
  await loadData(); render();
}

async function planFor(docs) {
  return docs.map(d => ({ id: d.id, name: d.name, start: d.pos >= d.sent - 1 ? 0 : d.pos, pos: d.pos }));
}
async function playContainer(cid) {
  if (P.running && P.planKey === 'c:' + cid) { Player.toggle(); refreshRows(); render(); return; }
  const docs = (await DB.byCid(cid)).sort((a, b) => a.order - b.order);
  if (!docs.length) { toast('Add a document first.'); return; }
  const c = S.containers.find(x => x.id === cid);
  const plan = await planFor(docs);
  let di = c && c.last ? docs.findIndex(d => d.id === c.last) : 0;
  if (di < 0) di = 0;
  await Player.start(plan, di, plan[di].start, 'c:' + cid);
}
async function playDoc(did) {
  if (P.running && P.planKey === 'd:' + did) { Player.toggle(); refreshRows(); return; }
  if (P.running && P.planKey && P.planKey.startsWith('c:') && playingDocId() === did) { Player.toggle(); refreshRows(); return; }
  const m = await DB.get('docs', did); if (!m) return;
  const plan = await planFor([m]);
  await Player.start(plan, 0, plan[0].start, 'd:' + did);
}
async function restartDoc(did) {
  if (P.running) Player.stop();
  const m = await DB.get('docs', did); if (!m) return;
  m.pos = 0; await DB.put('docs', m);
  await loadData(); render();
  const plan = await planFor([m]);
  await Player.start(plan, 0, 0, 'd:' + did);
}
async function restartContainer(cid) {
  if (P.running) Player.stop();
  const docs = (await DB.byCid(cid)).sort((a, b) => a.order - b.order);
  if (!docs.length) return;
  for (const d of docs) { d.pos = 0; await DB.put('docs', d); }
  const c = S.containers.find(x => x.id === cid);
  if (c) { c.last = null; await DB.put('containers', c); }
  await loadData(); render();
  const plan = await planFor(docs);
  await Player.start(plan, 0, 0, 'c:' + cid);
}
async function playFrom(did, s) {
  const m = await DB.get('docs', did); if (!m) return;
  const plan = await planFor([m]);
  await Player.start(plan, 0, s, 'd:' + did);
}

/* ---------------------------------------------------------------- adding documents */
async function importFiles(files) {
  if (!files.length) return;
  const b = busy('Adding documents');
  let ok = 0; const errs = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const label = files.length > 1 ? `(${i + 1} of ${files.length}) ` : '';
    const prog = { text: t => b.text(label + t), pct: p => b.pct((i + p) / files.length) };
    b.text(label + (f.name || 'file')); b.pct(i / files.length);
    try {
      const r = await extractFile(f, prog);
      const name = (f.name || 'Document').replace(/\.[^.]+$/, '') || 'Document';
      await saveDoc(S.cid, name, r.kind, r.pages, r.imgs);
      ok++;
    } catch (e) { errs.push(`${f.name || 'file'}: ${e.message || e}`); }
  }
  b.close();
  await loadData(); render();
  if (errs.length) {
    const sh = sheet(`<h3>${ok ? 'Some files could not be added' : 'Could not add'}</h3><p>${errs.map(esc).join('<br><br>')}</p><div class="acts"><button class="btn primary" data-x="1">OK</button></div>`);
    sh.el.addEventListener('click', e => { if (e.target.closest('[data-x]')) sh.close(); });
  } else toast(ok === 1 ? 'Document added.' : `${ok} documents added.`);
}

function nowName(prefix) {
  return prefix + ' ' + new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
}

const fmtSize = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';

/* Add files: choose files as many times as you like, they all collect in a list, then add them together */
function addFilesFlow() {
  const picked = [];
  const fi = $('#fileIn');
  const sh = sheet('', true);
  const paint = () => {
    sh.el.innerHTML = `<h3>Add files</h3>
      <p class="hint">Tap <b>Choose files</b>. To pick many at once, touch and hold one file, then tap the others. You can also tap Choose again and again. Every file you pick collects in the list below.</p>
      <button class="btn primary block" data-x="choose">${IC.file} ${picked.length ? 'Choose more files' : 'Choose files'}</button>
      ${picked.length ? `<div class="tray">${picked.map((f, i) => `<div class="trow"><span>${esc(f.name)}<small>${fmtSize(f.size)}</small></span><button class="mini" data-x="rm" data-i="${i}" aria-label="Remove ${esc(f.name)}">${IC.close}</button></div>`).join('')}</div>` : ''}
      <div class="acts"><button class="btn" data-x="cancel">Cancel</button>${picked.length ? `<button class="btn primary" data-x="go">Add ${picked.length} ${picked.length === 1 ? 'file' : 'files'}</button>` : ''}</div>`;
  };
  fi.onchange = () => {
    for (const f of fi.files) if (!picked.some(p => p.name === f.name && p.size === f.size && p.lastModified === f.lastModified)) picked.push(f);
    fi.value = '';
    paint();
  };
  sh.el.addEventListener('click', e => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    const x = b.dataset.x;
    if (x === 'choose') { fi.value = ''; fi.click(); }
    else if (x === 'rm') { picked.splice(+b.dataset.i, 1); paint(); }
    else if (x === 'cancel') { fi.onchange = null; sh.close(); }
    else if (x === 'go') { const list = picked.slice(); fi.onchange = null; sh.close(); importFiles(list); }
  });
  paint();
}

async function addTextDoc(initial) {
  const pasteBtn = `<button class="btn block" style="margin-top:.6rem" id="pasteNow">${IC.paste} Paste copied text</button>`;
  const sh = sheet(`<h3>Add text</h3><label for="tName">Name</label><input class="field" id="tName" value="${esc(nowName('Text'))}" autocomplete="off">
    <label for="tBody">Text</label><textarea class="field" id="tBody" placeholder="Type or paste here"></textarea>${pasteBtn}
    <div class="acts"><button class="btn" data-x="cancel">Cancel</button><button class="btn primary" data-x="ok">Save</button></div>`);
  const body = $('#tBody', sh.el);
  if (initial) body.value = initial;
  $('#pasteNow', sh.el).onclick = async () => {
    try { const t = await navigator.clipboard.readText(); if (t) body.value = (body.value ? body.value + '\n\n' : '') + t; else toast('Nothing copied yet.'); }
    catch (_) { toast('Please touch and hold in the box, then choose Paste.'); body.focus(); }
  };
  sh.el.addEventListener('click', async e => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    if (b.dataset.x === 'cancel') { sh.close(); return; }
    const txt = body.value.trim();
    if (!txt) { toast('Please add some text.'); return; }
    const name = $('#tName', sh.el).value.trim() || nowName('Text');
    sh.close();
    try { await saveDoc(S.cid, name, 'text', [txt], []); toast('Text added.'); } catch (err) { toast(err.message); }
    await loadData(); render();
  });
}

async function pasteDirect() {
  let t = '';
  try { t = await navigator.clipboard.readText(); } catch (_) { t = ''; }
  if (t && t.trim()) {
    try { await saveDoc(S.cid, nowName('Pasted'), 'text', [t], []); toast('Pasted text added.'); } catch (e) { toast(e.message); }
    await loadData(); render();
  } else addTextDoc();
}

async function saveDraft(cid, pages) {
  const id = 'draft:' + cid;
  await DB.req(['texts', 'imgs'], 'readwrite', t => {
    t.objectStore('imgs').delete(IDBKeyRange.bound(id + ':', id + ':￿'));
    t.objectStore('texts').put({ id, cid, pages: pages.map(p => p.text) });
    pages.forEach((p, i) => t.objectStore('imgs').put({ id: id + ':' + i, blob: p.blob }));
  });
}
async function clearDraft(cid) {
  const id = 'draft:' + cid;
  await DB.req(['texts', 'imgs'], 'readwrite', t => {
    t.objectStore('imgs').delete(IDBKeyRange.bound(id + ':', id + ':￿'));
    t.objectStore('texts').delete(id);
  });
}
async function loadDraft(cid) {
  const t = await DB.get('texts', 'draft:' + cid);
  if (!t || !t.pages.length) return null;
  const imgs = await DB.imgsOf('draft:' + cid);
  imgs.sort((a, b) => +a.id.split(':').pop() - +b.id.split(':').pop());
  return t.pages.map((text, i) => ({ text, blob: imgs[i] && imgs[i].blob }));
}

/* Scan a document of any number of pages. Pages are kept safely as you go. */
function scanFlow(initial) {
  const cid = S.cid;
  const pages = initial ? initial.slice() : [];
  const cam = $('#camIn'), gal = $('#galIn');
  const sh = sheet('', true);
  const urls = [];
  const paint = () => {
    urls.forEach(u => URL.revokeObjectURL(u)); urls.length = 0;
    const n = pages.length;
    const thumbs = pages.map((p, i) => { const u = URL.createObjectURL(p.blob); urls.push(u); return `<figure><img src="${u}" alt="Page ${i + 1}"><figcaption>Page ${i + 1}</figcaption></figure>`; }).join('');
    sh.el.innerHTML = `<h3>Scan document${n ? `: ${n} ${n === 1 ? 'page' : 'pages'}` : ''}</h3>
      ${n ? `<div class="thumbs">${thumbs}</div>` : ''}
      <p class="hint">${n ? 'Scan the next page, or tap Done when the whole document is scanned.' : 'Take a photo of page 1. Vaachak straightens it, cleans it and reads the text. Then you can add as many more pages as you need.'}</p>
      <button class="btn primary block" data-x="cam">${IC.camera} ${n ? `Scan page ${n + 1}` : 'Take a photo'}</button>
      <button class="btn block" style="margin-top:.6rem" data-x="gal">${IC.file} Choose photos from gallery (many at once)</button>
      ${n ? `<button class="btn primary block" style="margin-top:.8rem" data-x="done">Done: save ${n} ${n === 1 ? 'page' : 'pages'}</button>` : ''}
      <div class="acts">${n ? '<button class="btn" data-x="undo">Remove last page</button>' : ''}<button class="btn" data-x="cancel">${n ? 'Close, keep for later' : 'Cancel'}</button></div>`;
  };
  const handle = async files => {
    if (!files.length) return;
    const b = busy('Scanning');
    try {
      for (const f of files) {
        const n = pages.length + 1;
        b.text(`Straightening and cleaning page ${n}`); b.pct(0.05);
        const s = await scanImage(f);
        b.text(`Reading the text on page ${n}`);
        const text = await ocrCanvas(s.canvas, p => b.pct(0.1 + p * 0.9));
        pages.push({ blob: s.blob, text });
        await saveDraft(cid, pages);
      }
    } catch (e) { toast('Could not scan: ' + (e.message || e), 4500); }
    b.close(); paint();
  };
  const cleanup = () => { urls.forEach(u => URL.revokeObjectURL(u)); cam.onchange = null; gal.onchange = null; };
  sh.el.addEventListener('click', async e => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    const x = b.dataset.x;
    if (x === 'cancel') { cleanup(); sh.close(); if (pages.length) { toast('Your scanned pages are kept. Continue from this container later.', 4500); await loadData(); render(); } return; }
    if (x === 'cam') { cam.value = ''; cam.onchange = () => handle([...cam.files]); cam.click(); }
    if (x === 'gal') { gal.value = ''; gal.onchange = () => handle([...gal.files]); gal.click(); }
    if (x === 'undo') { pages.pop(); await (pages.length ? saveDraft(cid, pages) : clearDraft(cid)); paint(); }
    if (x === 'done') {
      const name = await askText({ title: 'Name this scan', label: 'Name', value: nowName('Scan'), ok: 'Save' });
      if (!name) return;
      cleanup(); sh.close();
      try { await saveDoc(cid, name, 'scan', pages.map(p => p.text), pages.map(p => p.blob)); await clearDraft(cid); toast('Scan saved.'); } catch (err) { toast(err.message, 4500); }
      await loadData(); render();
    }
  });
  paint();
}

/* ---------------------------------------------------------------- reordering by press and hold */
let dragState = null;
function attachDrag() {
  const list = $('#docList');
  if (!list) return;
  list.addEventListener('contextmenu', e => e.preventDefault());
  list.addEventListener('pointerdown', e => {
    const row = e.target.closest('.doc');
    if (!row || e.target.closest('button.play-c, button.mini') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const st = { row, id: e.pointerId, x0: e.clientX, y0: e.clientY, y: e.clientY, active: false, grab: 0 };
    st.timer = setTimeout(() => {
      st.active = true;
      const r = row.getBoundingClientRect();
      st.grab = st.y - r.top;
      row.classList.add('dragging');
      try { list.setPointerCapture(st.id); } catch (_) {}
      if (navigator.vibrate) navigator.vibrate(25);
      autoScroll();
    }, 380);
    dragState = st;
  });
  list.addEventListener('pointermove', e => {
    const st = dragState; if (!st || e.pointerId !== st.id) return;
    if (!st.active) { if (Math.hypot(e.clientX - st.x0, e.clientY - st.y0) > 10) { clearTimeout(st.timer); dragState = null; } return; }
    st.y = e.clientY;
    e.preventDefault();
    dragMove();
  });
  const end = async e => {
    const st = dragState; if (!st || (e && e.pointerId !== st.id)) return;
    clearTimeout(st.timer);
    dragState = null;
    if (!st.active) return;
    st.row.classList.remove('dragging'); st.row.style.transform = '';
    const ids = [...list.querySelectorAll('.doc')].map(r => r.dataset.did);
    const changed = ids.some((id, i) => S.docs[i] && S.docs[i].id !== id);
    if (changed) {
      const map = new Map(S.docs.map(d => [d.id, d]));
      for (let i = 0; i < ids.length; i++) { const d = map.get(ids[i]); if (d) { d.order = i; await DB.put('docs', d); } }
      S.docs = ids.map(id => map.get(id)).filter(Boolean);
    }
  };
  list.addEventListener('pointerup', end);
  list.addEventListener('pointercancel', end);
}
document.addEventListener('touchmove', e => { if (dragState && dragState.active) e.preventDefault(); }, { passive: false });

function dragMove() {
  const st = dragState; if (!st || !st.active) return;
  const list = st.row.parentElement;
  const rows = [...list.querySelectorAll('.doc')].filter(r => r !== st.row);
  st.row.style.transform = 'none';
  let before = null;
  for (const r of rows) { const b = r.getBoundingClientRect(); if (st.y < b.top + b.height / 2) { before = r; break; } }
  if (before) { if (st.row.nextElementSibling !== before) list.insertBefore(st.row, before); }
  else if (list.lastElementChild !== st.row) list.appendChild(st.row);
  const r = st.row.getBoundingClientRect();
  st.row.style.transform = `translateY(${st.y - st.grab - r.top}px)`;
}
function autoScroll() {
  const st = dragState; if (!st || !st.active) return;
  const vb = view.getBoundingClientRect();
  if (st.y < vb.top + 70) view.scrollTop -= 12;
  else if (st.y > vb.bottom - 150) view.scrollTop += 12;
  dragMove();
  requestAnimationFrame(autoScroll);
}

/* ---------------------------------------------------------------- one-time setup (voices and tools) */
async function runSetup() {
  const st = S.setup;
  if (st.running) return;
  st.running = true; st.error = ''; st.pct = 0; st.text = 'Starting';
  const paint = () => {
    const bar = $('#suBar'), txt = $('#suTxt');
    if (!bar) { if (S.view === 'home') { view.innerHTML = homeHTML(); } return; }
    bar.style.width = Math.round(st.pct * 100) + '%';
    txt.innerHTML = `<span class="spin"></span>${esc(st.text)}`;
  };
  render();
  try {
    try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (_) {}
    st.text = 'Saving the app for offline use'; paint();
    const files = ['lib/pdf/pdf.min.mjs', 'lib/pdf/pdf.worker.min.mjs', 'lib/pdf/mammoth.browser.min.js', 'lib/pdf/jszip.min.js', 'lib/ocr/tesseract.min.js', 'lib/ocr/worker.min.js'];
    for (let i = 0; i < files.length; i++) { const r = await fetch(abs(files[i])); await r.arrayBuffer(); st.pct = 0.04 * ((i + 1) / files.length); paint(); }
    st.text = 'Preparing the scanner'; paint();
    const c = document.createElement('canvas'); c.width = 200; c.height = 60;
    const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, 200, 60); cx.fillStyle = '#000'; cx.font = '32px sans-serif'; cx.fillText('Hello', 20, 42);
    await ocrCanvas(c);
    st.pct = 0.1; paint();
    st.text = 'Downloading the voice'; paint();
    TTS.onProgress = m => {
      if (m.status && !m.total) { st.text = m.status; }
      if (m.total) {
        const mb = x => (x / 1048576).toFixed(0);
        st.pct = 0.1 + 0.9 * Math.min(1, m.loaded / m.total);
        st.text = `Downloading the voice: ${mb(m.loaded)} of ${mb(m.total)} MB`;
      }
      paint();
    };
    try { if (TTS.readyP) await TTS.readyP; } catch (_) {}
    if (TTS.eng !== 'ph') { TTS.readyP = null; TTS.ready = false; TTS.eng = null; try { TTS.ph && TTS.ph.dispose(); } catch (_) {} }
    await TTS.start(true);
    lsSet('vk_ph', '1');
    st.running = false; TTS.onProgress = null;
    toast('The voice is ready. Vaachak now works offline.', 4500);
    if (S.view === 'container') Prep.enqueueMissing(S.docs);
    render();
  } catch (e) {
    st.running = false; TTS.onProgress = null;
    st.error = 'Download did not finish: ' + (e.message || e) + ' Please check the internet and try again.';
    render();
  }
}

/* ---------------------------------------------------------------- events */
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-act]');
  if (e.target.closest('#modeBtn')) { setMode(document.documentElement.dataset.mode === 'dark' ? 'light' : 'dark'); return; }
  if (e.target.closest('#fab')) { newContainer(); return; }
  if (e.target.closest('#pPlay')) { Player.toggle(); return; }
  if (e.target.closest('#pBack')) { Player.back(); return; }
  if (e.target.closest('#pFwd')) { Player.fwd(); return; }
  if (e.target.closest('#pPrevDoc')) { Player.prevDoc(); return; }
  if (e.target.closest('#pNextDoc')) { Player.nextDoc(); return; }
  if (e.target.closest('#pClose')) { Player.stop(); return; }
  if (e.target.closest('#spdBtn')) {
    P.speed = SPEEDS[(SPEEDS.indexOf(P.speed) + 1) % SPEEDS.length]; lsSet('vk_speed', String(P.speed));
    updatePlayerUI(); toast('Speed ' + fmtSpeed(P.speed), 1200);
    if (P.running) Player.seek(P.cur ? P.cur.ref : P.gen);
    return;
  }
  const sEl = e.target.closest('#reader .s');
  if (sEl) { playFrom(S.did, +sEl.dataset.s); return; }
  if (!t) return;
  const a = t.dataset.act;
  if (a === 'install') {
    if (S.deferred) { S.deferred.prompt(); try { await S.deferred.userChoice; } catch (_) {} S.deferred = null; render(); }
    else { const sh = sheet(`<h3>Install Vaachak</h3><p>Open the Chrome menu (the three dots at the top right) and tap <b>Install app</b>, or <b>Add to Home screen</b>.</p><div class="acts"><button class="btn primary" data-x="1">OK</button></div>`); sh.el.addEventListener('click', ev => { if (ev.target.closest('[data-x]')) sh.close(); }); }
  }
  else if (a === 'setup') runSetup();
  else if (a === 'open') go('container', { cid: t.dataset.cid });
  else if (a === 'home') history.back();
  else if (a === 'backc') history.back();
  else if (a === 'playc') playContainer(t.dataset.cid);
  else if (a === 'renc') renameContainer(t.dataset.cid);
  else if (a === 'delc') deleteContainer(t.dataset.cid);
  else if (a === 'opend') go('doc', { did: t.dataset.did });
  else if (a === 'playd') playDoc(t.dataset.did);
  else if (a === 'restartd') restartDoc(t.dataset.did);
  else if (a === 'restartc') restartContainer(t.dataset.cid);
  else if (a === 'rend') renameDoc(t.dataset.did);
  else if (a === 'deld') deleteDoc(t.dataset.did, !!t.dataset.back);
  else if (a === 'addfiles') addFilesFlow();
  else if (a === 'addtext') addTextDoc();
  else if (a === 'addpaste') pasteDirect();
  else if (a === 'scan') scanFlow();
  else if (a === 'draftgo') { const pgs = await loadDraft(S.cid); if (pgs) scanFlow(pgs); }
  else if (a === 'draftx') { if (await confirmBox({ title: 'Discard scanned pages?', msg: 'The unfinished scan will be deleted.', ok: 'Discard' })) { await clearDraft(S.cid); await loadData(); render(); } }
});

window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); S.deferred = e; if (S.view === 'home' && !S.setup.running) render(); });
window.addEventListener('appinstalled', () => { S.deferred = null; toast('Vaachak is installed.'); render(); });
window.addEventListener('pagehide', savePosNow);

/* ---------------------------------------------------------------- start */
async function init() {
  themeInit();
  $('#pPrevDoc').innerHTML = IC.prev;
  try { await DB.open(); } catch (e) { view.innerHTML = '<div class="empty"><p><b>Storage is not available.</b></p><p>Please open Vaachak in Chrome, not in private mode.</p></div>'; return; }
  history.replaceState({ v: 'home' }, '');
  await loadData();
  render();
  await flushOld();
  if (S.view === 'container') await loadData();
  if (!phDone() && navigator.onLine !== false) {
    const cn = navigator.connection;
    if (!(cn && (cn.saveData || cn.type === 'cellular'))) setTimeout(() => { if (!S.setup.running && !phDone()) { toast('Downloading the faster voice in the background.', 4000); runSetup(); } }, 2500);
  }
  if (setupDone()) setTimeout(() => { TTS.start(false).then(() => { updateVer(); if (S.view === 'container') Prep.enqueueMissing(S.docs); }).catch(() => { toast('The voice could not start.'); }); }, 800);
  try { if (window.caches) for (const k of await caches.keys()) if (k === 'transformers-cache') await caches.delete(k); } catch (_) {}
  if ('serviceWorker' in navigator) {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!had && !self.crossOriginIsolated && !sessionStorage.getItem('vk_iso')) { sessionStorage.setItem('vk_iso', '1'); location.reload(); }
      else if (had) toast('Vaachak was updated. Close and open it again to use the new version.', 6000);
    });
  }
}
init();
