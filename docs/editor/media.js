// Videos, audio, silueta y descarga.
import { Input, Output, BlobSource, BufferTarget, Mp4OutputFormat, ALL_FORMATS, VideoSampleSink, AudioBufferSink, CanvasSource, AudioBufferSource, getFirstEncodableAudioCodec, canEncodeVideo } from 'https://cdn.jsdelivr.net/npm/mediabunny@1.66.8/dist/bundles/mediabunny.min.mjs';
import { W, H, stretch, toSrc } from './core.js';
import { makeRenderer, prepare } from './render.js';
export const RATE = 48000, FPS = 30;

export async function readAudio(track) {
  const parts = []; let end = 0, rate = 0;
  for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers()) { parts.push([buffer, timestamp]); end = Math.max(end, timestamp + buffer.duration); rate = buffer.sampleRate; }
  if (!parts.length) return new Float32Array(0);
  const x = new Float32Array(Math.ceil(end * rate));
  for (const [b, ts] of parts) for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c), at = Math.round(ts * rate);
    for (let i = Math.max(0, -at); i < d.length && at + i < x.length; i++) x[at + i] += d[i] / b.numberOfChannels;
  }
  return resample(x, rate, RATE);
}
export async function resample(x, from, to) {
  if (from === to || !x.length) return x;
  const o = new OfflineAudioContext(1, Math.ceil(x.length * to / from), to), b = o.createBuffer(1, x.length, from), n = o.createBufferSource();
  b.copyToChannel(x, 0); n.buffer = b; n.connect(o.destination); n.start(); return (await o.startRendering()).getChannelData(0);
}
// Abre un video y avisa en palabras simples si no se puede usar.
export async function openVideo(blob, name) {
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  let v; try { v = await input.getPrimaryVideoTrack(); } catch { /* formato desconocido */ }
  if (!v) throw new Error(`"${name}" no es un video que pueda abrir.`);
  if (!await v.canDecode()) throw new Error(`Chrome no puede leer "${name}". En el iPhone, entrá a Ajustes > Cámara > Formatos y elegí "El más compatible", y volvé a grabar o a exportar el video.`);
  const a = await input.getPrimaryAudioTrack(), audio = a && await a.canDecode() ? await readAudio(a) : new Float32Array(0);
  return { w: await v.getDisplayWidth(), h: await v.getDisplayHeight(), dur: await v.computeDuration(), track: v, audio };
}

/* ---------- silueta ---------- */
let seg;
export async function loadSegmenter() {
  const base = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0';
  const { ImageSegmenter, FilesetResolver } = await import(base + '/vision_bundle.mjs');
  seg = await ImageSegmenter.createFromOptions(await FilesetResolver.forVisionTasks(base + '/wasm'), {
    baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite', delegate: 'CPU' },
    runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
}
const maskCanvas = document.createElement('canvas'), mx = maskCanvas.getContext('2d');
function rawMask(img) {
  const r = seg.segment(img), m = r.confidenceMasks.at(-1), d = m.getAsFloat32Array().slice(), w = m.width, h = m.height; r.close(); return { d, w, h };
}
export function segment(img) {
  if (!seg) return null;
  const { d, w, h } = rawMask(img); maskCanvas.width = w; maskCanvas.height = h;
  const o = mx.createImageData(w, h); for (let i = 0; i < d.length; i++) o.data[i * 4 + 3] = Math.min(1, Math.max(0, (d[i] - 0.25) * 2)) * 255;
  mx.putImageData(o, 0, 0); return maskCanvas;
}
// Dónde está la cabeza, en fracciones del video original
function findHead(img) {
  if (!seg) return null;
  const { d, w, h } = rawMask(img), rows = [];
  for (let y = 0; y < h; y++) { let a = -1, b = -1; for (let x = 0; x < w; x++) if (d[y * w + x] > 0.5) { if (a < 0) a = x; b = x; } rows.push([a, b]); }
  const top = rows.findIndex(([a, b], i) => a >= 0 && b - a > w * 0.06 && rows.slice(i, i + 6).every(r => r[0] >= 0)); if (top < 0) return null;
  const band = rows.slice(top, top + Math.round(h * 0.13)).filter(r => r[0] >= 0), n = band.length;
  const wide = Math.max(...band.map(r => r[1] - r[0])); if (wide < w * 0.08) return null;
  return { x: band.reduce((s, r) => s + r[0] + r[1], 0) / 2 / n / w, top: top / h, w: wide / w };
}
export async function headsFor(clips, media) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d', { willReadFrequently: true });
  for (const clip of clips) {
    const s = await new VideoSampleSink(media[clip.src].track).getSample((clip.in + clip.out) / 2); if (!s) continue;
    s.draw(g, 0, 0, 256, 256); s.close(); clip.head = findHead(c);
  }
}

/* ---------- audio: mismo armado para escuchar y para bajar ---------- */
const stretched = new WeakMap();
function voice(ctx, x, speed) {
  let s = stretched.get(x); if (!s || s.speed !== speed) stretched.set(x, s = { speed, y: stretch(x, RATE, speed) });
  const b = ctx.createBuffer(1, Math.max(1, s.y.length), RATE); b.copyToChannel(s.y, 0); return b;
}
export function playAudio(ctx, t, media, music, from = 0, when = 0) {
  const nodes = [], cache = {}, { p } = t;
  for (const s of t.spans) {
    if (s.t1 <= from || !media[s.clip.src].audio.length) continue;
    const a = Math.max(s.t0, from), at = when + a - from, d = s.t1 - a, n = ctx.createBufferSource(), g = ctx.createGain(), f = Math.min(0.008, d / 3);
    n.buffer = cache[s.clip.src] ??= voice(ctx, media[s.clip.src].audio, p.speed);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(p.vol, at + f); g.gain.setValueAtTime(p.vol, at + d - f); g.gain.linearRampToValueAtTime(0, at + d);
    n.connect(g).connect(ctx.destination); n.start(at, s.clip.in / p.speed + a - s.t0, d); nodes.push(n);
  }
  if (music && p.music) {
    const n = ctx.createBufferSource(), g = ctx.createGain(), d = t.dur - from; n.buffer = music; n.loop = true;
    g.gain.setValueAtTime(p.music.vol, when); g.gain.setValueAtTime(p.music.vol, when + Math.max(0, d - 0.8)); g.gain.linearRampToValueAtTime(0, when + d);
    n.connect(g).connect(ctx.destination); n.start(when, from % music.duration, d); nodes.push(n);
  }
  return nodes;
}

export async function exportMp4(p, media, music, onProgress, signal) {
  const t = prepare(p), cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), draw = makeRenderer(cv, segment);
  if (!await canEncodeVideo('avc', { width: W, height: H })) throw new Error('Este navegador no puede crear MP4. Abrí el editor en Chrome actualizado.');
  const ac = await getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: 2, sampleRate: RATE });
  const off = new OfflineAudioContext(2, Math.ceil(t.dur * RATE), RATE); playAudio(off, t, media, music); const sound = await off.startRendering();
  const out = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const vs = new CanvasSource(cv, { codec: 'avc', bitrate: 12e6, keyFrameInterval: 2 }), as = ac && new AudioBufferSource({ codec: ac, bitrate: 192e3 });
  out.addVideoTrack(vs, { frameRate: FPS }); if (as) out.addAudioTrack(as);
  let it;
  try {
    await out.start(); const sent = as?.add(sound).then(() => as.close()); sent?.catch(() => {});
    const n = Math.max(1, Math.round(t.dur * FPS)); let i = 0;
    for (const [si, s] of t.spans.entries()) {
      const end = si === t.spans.length - 1 ? n : Math.min(n, Math.ceil(s.t1 * FPS - 1e-6)), times = []; for (let j = i; j < end; j++) times.push(toSrc(s, j / FPS, p.speed));
      it = new VideoSampleSink(media[s.clip.src].track).samplesAtTimestamps(times);
      for (; i < end; i++) {
        if (signal.aborted) throw new DOMException('', 'AbortError');
        const { value: f } = await it.next();
        draw(t, i / FPS, f ? { w: f.displayWidth, h: f.displayHeight, img: upright(f) } : null); f?.close();
        await vs.add(i / FPS, 1 / FPS); onProgress((i + 1) / n);
      }
      await it.return(); it = null;
    }
    vs.close(); await sent; await out.finalize();
  } catch (e) { await it?.return().catch(() => {}); await out.cancel().catch(() => {}); throw e; }
  return { blob: new Blob([out.target.buffer], { type: 'video/mp4' }), audio: ac };
}
// Los videos de celular suelen venir acostados con una marca de giro: acá se enderezan.
const rc = document.createElement('canvas'), rx = rc.getContext('2d');
function upright(f) { if (rc.width !== f.displayWidth || rc.height !== f.displayHeight) { rc.width = f.displayWidth; rc.height = f.displayHeight; } f.draw(rx, 0, 0, rc.width, rc.height); return rc; }
export async function thumbnail(track, at) {
  const s = await new VideoSampleSink(track).getSample(at); if (!s) return '';
  const c = document.createElement('canvas'); c.height = 132; c.width = Math.round(132 * s.displayWidth / s.displayHeight); s.draw(c.getContext('2d'), 0, 0, c.width, c.height); s.close(); return c.toDataURL('image/jpeg', 0.7);
}
