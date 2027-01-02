import * as C from './core.js';
import { prepare, makeRenderer } from './render.js';
import * as M from './media.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };
const media = {}; // id -> { w, h, dur, track, audio, blob, url }
let p = null, t = null, views = [], now = 0, playing = null, dirty = true, simple = localStorage.getItem('vista') !== 'completa', tab = 'Estilo', sel = {}, music = null, guides = false, boxes = [], hist = [], picked = [];

/* ---------- avisos ---------- */
let toastT; function toast(m) { const n = $('toast'); n.textContent = m; n.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => n.hidden = true, 6000); }
function dialog(title, msg, value, actions = []) { $('dt').textContent = title; $('dm').textContent = msg; $('dp').hidden = value === undefined; if (value === null) $('dp').removeAttribute('value'); else if (value !== undefined) $('dp').value = value; $('da').replaceChildren(...actions); if (!$('dlg').open) $('dlg').showModal(); }
$('dlg').addEventListener('cancel', e => e.preventDefault());
const close = () => $('dlg').close(), btn = (text, onclick, className = '') => el('button', { type: 'button', textContent: text, onclick, className });
const ask = (title, msg, yes) => new Promise(r => dialog(title, msg, undefined, [btn('Cancelar', () => { close(); r(false); }), btn(yes, () => { close(); r(true); }, 'main')]));

/* ---------- guardado en esta computadora ---------- */
const db = new Promise((ok, no) => { const r = indexedDB.open('editor-reels', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function kv(mode, f) { const tx = (await db).transaction('kv', mode), r = f(tx.objectStore('kv')); return new Promise((ok, no) => { tx.oncomplete = () => ok(r?.result); tx.onerror = tx.onabort = () => no(tx.error); }); }
const stored = new Set(); let saveT;
async function save() {
  clearTimeout(saveT); if (!p) return;
  try {
    for (const s of p.sources) if (!stored.has(s.id)) { await kv('readwrite', o => o.put(media[s.id].blob, 'f:' + s.id)); stored.add(s.id); }
    await kv('readwrite', o => o.put(structuredClone(p), 'project'));
    $('saved').textContent = 'Guardado ' + new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  } catch (e) { console.error(e); $('saved').textContent = 'Sin guardar'; toast('No pude guardar en esta computadora. Puede faltar espacio: descargá el reel antes de cerrar.'); }
}
const later = () => { $('saved').textContent = 'Guardando…'; clearTimeout(saveT); saveT = setTimeout(save, 600); };
const memory = () => { try { return JSON.parse(localStorage.getItem('correcciones')) || {}; } catch { return {}; } };

/* ---------- cambios ---------- */
const snap = () => { hist.push(JSON.stringify(p)); if (hist.length > 80) hist.shift(); $('undo').disabled = false; };
function refresh(panel = true) { t = views[0].t = prepare(p); now = C.clamp(now, 0, Math.max(0, t.dur - 0.01)); for (const v of vids) v._i = -1; if (playing) play(true); dirty = true; timeline(); if (panel) body(); later(); }
function change(f, panel) { snap(); f(); refresh(panel); }
$('undo').onclick = undo; function undo() { if (!hist.length) return; p = JSON.parse(hist.pop()); $('undo').disabled = !hist.length; loadMusic().then(() => refresh()); }

/* ---------- reproductor: el audio manda, el video lo sigue ---------- */
const vids = [0, 1].map(() => { const v = el('video', { muted: true, playsInline: true, preload: 'auto' }); v._i = -1; v.onseeked = v.onloadeddata = () => dirty = true; return v; });
let ac;
function cue(v, i) { const s = t.spans[i], m = media[s.clip.src]; if (v._src !== s.clip.src) { v.src = m.url; v._src = s.clip.src; } v._i = i; v.pause(); return v; }
function currentVideo() {
  const s = C.spanAt(t.spans, now); if (!s) return null;
  const i = t.spans.indexOf(s), want = C.toSrc(s, now, p.speed), v = vids.find(v => v._i === i) || cue(vids.find(v => v._src === s.clip.src) || vids[0], i), o = vids.find(x => x !== v);
  if (playing) {
    v.playbackRate = p.speed; if (v.paused) v.play().catch(() => {});
    if (Math.abs(v.currentTime - want) > 0.18 && !v.seeking) v.currentTime = want;
    if (t.spans[i + 1] && o._i !== i + 1) { cue(o, i + 1); o.currentTime = t.spans[i + 1].clip.in; }
  } else { if (!v.paused) v.pause(); if (Math.abs(v.currentTime - want) > 0.005 && !v.seeking) v.currentTime = want; }
  return v.readyState >= 2 && !v.seeking ? { img: v, w: v.videoWidth, h: v.videoHeight } : null;
}
function stop() { if (!playing) return; for (const n of playing.nodes) try { n.stop(); } catch { /* ya terminó */ } playing = null; vids.forEach(v => v.pause()); $('play').textContent = 'Reproducir'; dirty = true; }
function play(keep) {
  stop(); ac ??= new AudioContext({ sampleRate: M.RATE }); ac.resume(); if (!keep && now >= t.dur - 0.1) now = 0;
  const at = ac.currentTime + 0.06; playing = { from: now, at, nodes: M.playAudio(ac, t, media, music, now, at) }; $('play').textContent = 'Pausa';
}
function seek(x) { const was = playing; stop(); now = C.clamp(x, 0, Math.max(0, t.dur - 0.01)); dirty = true; if (was) play(true); }
const mmss = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
function loop() {
  requestAnimationFrame(loop); if (!views.length || $('dlg').open && !playing && !dirty) return;
  if (playing) { now = playing.from + Math.max(0, ac.currentTime - playing.at); if (now >= t.dur) { now = Math.max(0, t.dur - 0.01); const pick = !$('pick').hidden; stop(); if (pick) { now = 0; play(); } } dirty = true; }
  if (!dirty) return; dirty = false;
  try { const f = currentVideo(); for (const v of views) boxes = v.draw(v.t, now, f, guides && v === views[0] && !$('edit').hidden); } catch (e) { console.error(e); }
  if ($('edit').hidden) return;
  $('clock').textContent = `${mmss(now)} / ${mmss(t.dur)}`; const h = $('head'); if (h) h.style.left = now * pps + 'px';
  if (playing && h) { const tl = $('tl'), x = now * pps; if (x < tl.scrollLeft || x > tl.scrollLeft + tl.clientWidth - 80) tl.scrollLeft = x - 60; }
  if (simple || tab === 'Subtítulos') { const w = t.words.findLast(w => w.s <= now)?.it; for (const n of document.querySelectorAll('#words input')) n.classList.toggle('now', n._w === w); }
}

/* ---------- inicio ---------- */
function addFiles(list) { for (const f of list) if (f.type.startsWith('video/') || /\.(mov|mp4|m4v|webm|mkv)$/i.test(f.name)) picked.push(f); else toast(`"${f.name}" no es un video.`); files(); }
function files() {
  $('go').disabled = !picked.length;
  $('files').replaceChildren(...picked.map((f, i) => el('li', {}, el('span', { textContent: `${i + 1}. ${f.name}` }),
    Object.assign(btn('Subir', () => { picked.splice(i - 1, 0, picked.splice(i, 1)[0]); files(); }), { disabled: !i, ariaLabel: `Poner antes ${f.name}` }), Object.assign(btn('Quitar', () => { picked.splice(i, 1); files(); }), { ariaLabel: `Quitar ${f.name}` }))));
}
$('file').onchange = e => { addFiles(e.target.files); e.target.value = ''; };
$('drop').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('file').click(); } };
document.addEventListener('dragover', e => { e.preventDefault(); $('drop').classList.add('over'); });
document.addEventListener('dragleave', () => $('drop').classList.remove('over'));
document.addEventListener('drop', e => { e.preventDefault(); $('drop').classList.remove('over'); if (!$('start').hidden) addFiles(e.dataTransfer.files); });

let worker;
function listen(audio, note) {
  return new Promise((ok, no) => {
    worker ??= new Worker(new URL('worker.js', import.meta.url), { type: 'module' });
    const fail = m => { worker.terminate(); worker = null; no(new Error(m)); };
    worker.onerror = e => fail(e.message || 'No se pudo cargar el reconocimiento de voz');
    worker.onmessage = ({ data: d }) => { if (d.load) note(`Bajando el reconocimiento de voz (solo la primera vez): ${Math.round(d.load / 1e6)} de ${Math.round(d.of / 1e6)} MB`, d.load / d.of); else if (d.listening) note('Escuchando y escribiendo los subtítulos…', null); else if (d.done) ok(d.done); else if (d.error) fail(d.error); };
    worker.postMessage({ audio });
  });
}
async function transcribe(sources, note) {
  const words = [];
  for (const s of sources) {
    const a = media[s.id].audio; let peak = 0; for (let i = 0; i < a.length; i += 7) peak = Math.max(peak, Math.abs(a[i])); if (peak < 0.005) continue;
    for (const c of await listen(await M.resample(a, M.RATE, 16000).then(x => x.slice()), note)) { const [b, e] = c.timestamp, w = c.text.trim(); if (C.norm(w) && b < s.dur) words.push({ src: s.id, s: b, e: Math.min(Math.max(e ?? 0, b + 0.08), s.dur), t: w }); }
  }
  return words;
}
async function addSource(blob, name, id = C.uid()) {
  const m = await M.openVideo(blob, name); media[id] = { ...m, blob, url: URL.createObjectURL(blob) };
  return { id, name, w: m.w, h: m.h, dur: m.dur };
}
let segReady; const needSeg = () => segReady ??= M.loadSegmenter().catch(e => { console.error(e); segReady = null; toast('No pude cargar el recorte de la silueta: el título va a ir delante de la persona.'); });
const fontsReady = () => Promise.all(Object.entries(C.FONTS).map(([f, w]) => document.fonts.load(`${w} 40px "${f}"`, 'Áaéñ¿').catch(() => {})));
const regionsOf = (s, trim) => (trim && media[s.id].audio.length ? C.findSpeech(media[s.id].audio, M.RATE) : [{ s: 0, e: s.dur }]).map(r => ({ src: s.id, s: r.s, e: Math.min(r.e, s.dur) })).filter(r => r.e > r.s);

$('form').onsubmit = async e => {
  e.preventDefault(); const note = (m, v = null) => dialog('Armando tu reel', m, v);
  try {
    note('Abriendo los videos…'); const sources = []; for (const f of picked) sources.push(await addSource(f, f.name));
    const script = C.tokens($('script').value), talk = sources.filter(s => media[s.id].audio.length); let words = [];
    if ($('listen').checked && talk.length) try { words = await transcribe(talk, note); } catch (err) { console.error(err); toast(script.length ? 'No pude escuchar el video. Repartí tu guion según los silencios: revisá los tiempos.' : 'No pude escuchar el video. Pegá el guion en Subtítulos y lo acomodo.'); }
    words = C.applyMemory(words, memory());
    if (script.length) words = words.length ? C.alignScript(words, script) : C.spreadScript(script, (talk.length ? talk : sources).flatMap(s => regionsOf(s, true)));
    note('Preparando encuadres y silueta…'); await Promise.all([needSeg(), fontsReady()]);
    const clips = sources.flatMap(s => C.autoClips(s.id, C.keepWords(regionsOf(s, $('trim').checked), words.filter(w => w.src === s.id)), words)); await M.headsFor(clips, media);
    const first = C.phrases(C.project(words, C.layout(clips)), 7)[0];
    const base = { v: 1, sources, clips, words, hook: $('hook').value.trim() || (first || []).map(w => C.clean(w.it.t)).join(' '), cta: $('cta').value.trim(), speed: 1, vol: 1, bright: 1, contrast: 1, sat: 1, cardLook: 'papel', music: null };
    close(); choose(base);
  } catch (err) { console.error(err); dialog('No pude armar el reel', err.message, undefined, [btn('Entendido', close, 'main')]); }
};
function show(id) { for (const s of ['start', 'pick', 'edit']) $(s).hidden = s !== id; for (const b of ['undo', 'save', 'download']) $(b).hidden = id !== 'edit'; $('new').hidden = id === 'start'; }
function choose(base) {
  show('pick'); hist = []; now = 0;
  views = Object.entries(C.STYLES).map(([k, s]) => { const q = C.applyStyle(base, k), c = el('canvas', { width: 540, height: 960 }); return { q, c, s, t: prepare(q), draw: makeRenderer(c, M.segment) }; });
  p = views[0].q; t = views[0].t; for (const v of vids) v._i = -1;
  $('versions').replaceChildren(...views.map(v => el('button', { type: 'button', onclick: () => { stop(); p = v.q; openEditor(); navigator.storage?.persist?.(); } }, v.c, el('b', { textContent: v.s.name }), el('small', { textContent: v.s.about }))));
  play();
}
function openEditor() {
  show('edit'); hist = []; $('undo').disabled = true; sel = {}; now = 0; views = [{ t: prepare(p), draw: editorDraw ??= makeRenderer($('cv'), M.segment) }]; refresh();
}
let editorDraw;
$('new').onclick = async () => {
  stop(); if (!await ask('¿Empezar un reel nuevo?', 'El reel actual se borra de esta computadora. Si lo querés conservar, descargalo antes.', 'Empezar de nuevo')) return;
  await kv('readwrite', o => o.clear()).catch(() => {}); location.reload();
};
$('save').onclick = save;

/* ---------- línea de tiempo ---------- */
let pps = 40; const thumbs = {};
async function thumb(clip) {
  const key = clip.src + Math.round(clip.in * 2); if (thumbs[key] !== undefined) return thumbs[key]; thumbs[key] = '';
  try { thumbs[key] = await M.thumbnail(media[clip.src].track, (clip.in + 0.1)); timeline(); } catch (e) { console.error(e); }
}
function block(cls, s, e, text, on, pick) { const b = btn(text, ev => { ev.stopPropagation(); pick(); }, 'bl ' + cls + (on ? ' on' : '')); b.style.cssText = `left:${s * pps}px;width:${Math.max(6, (e - s) * pps - 2)}px`; return b; }
function timeline() {
  pps = C.clamp(($('tl').clientWidth - 60) / Math.max(1, t.dur), 44, 160); const tr = $('track'); tr.style.width = t.dur * pps + 30 + 'px'; const kids = [];
  for (let s = 0; s <= t.dur; s += pps < 60 ? 2 : 1) { const k = el('span', { className: 'tk', textContent: s + ' s' }); k.style.left = s * pps + 'px'; kids.push(k); }
  t.spans.forEach((s, i) => {
    const on = sel.clip === s.clip.id, b = block('clip', s.t0, s.t1, '', on, () => { sel = { clip: s.clip.id }; tab = 'Clips'; $('body').scrollTop = 0; if (now < s.t0 || now >= s.t1) seek(s.t0 + 0.01); timeline(); body(); });
    b.ariaLabel = `Clip ${i + 1}`; thumb(s.clip); const url = thumbs[s.clip.src + Math.round(s.clip.in * 2)]; if (url) b.style.backgroundImage = `url(${url})`;
    if (on) for (const side of ['in', 'out']) { const u = el('u', { title: 'Arrastrá para recortar o alargar' }); u.onpointerdown = ev => trimDrag(ev, s.clip, side); u.onclick = ev => ev.stopPropagation(); b.append(u); }
    kids.push(b);
  });
  for (const x of p.texts) { const [a, b] = C.textSpan(x, t.dur); kids.push(block('tx', a, Math.min(b, t.dur), x.lines.join(' ') || 'Texto', sel.text === x.id, () => { sel = { text: x.id }; tab = 'Textos'; if (now < a || now >= b) seek(a + 0.4); timeline(); body(); })); }
  for (const c of t.cards) kids.push(block('cd', c.s, c.e, c.it.t, sel.card === c.it.id, () => { sel = { card: c.it.id }; tab = 'Placas'; seek(c.e - 0.05); timeline(); body(); }));
  for (const g of t.phrases) kids.push(block('ph', g[0].s, g.at(-1).e, g.map(w => w.it.t).join(' '), false, () => { sel = {}; tab = 'Subtítulos'; seek(g[0].s + 0.01); timeline(); body(); [...document.querySelectorAll('#words input')].find(n => n._w === g[0].it)?.focus(); }));
  const h = el('div', { id: 'head' }); h.style.left = now * pps + 'px'; kids.push(h); tr.replaceChildren(...kids);
}
function trimDrag(ev, clip, side) {
  ev.preventDefault(); ev.stopPropagation(); stop(); const x0 = ev.clientX, v0 = clip[side], dur = media[clip.src].dur, k = pps, id = clip.id; snap();
  const move = e => { const c = p.clips.find(c => c.id === id), v = v0 + (e.clientX - x0) / k * p.speed; c[side] = side === 'in' ? C.clamp(v, 0, c.out - 0.2) : C.clamp(v, c.in + 0.2, dur); const s = (t = views[0].t = prepare(p)).spans.find(s => s.clip.id === id); now = side === 'in' ? s.t0 : s.t1 - 0.02; for (const v of vids) v._i = -1; dirty = true; timeline(); };
  const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); refresh(); };
  addEventListener('pointermove', move); addEventListener('pointerup', up);
}
$('track').onpointerdown = e => { if (e.target !== $('track')) return; const go = e => seek((e.clientX - $('track').getBoundingClientRect().left) / pps); go(e); const up = () => { removeEventListener('pointermove', go); removeEventListener('pointerup', up); }; addEventListener('pointermove', go); addEventListener('pointerup', up); };
$('play').onclick = () => playing ? stop() : play();
$('split').onclick = () => {
  const s = C.spanAt(t.spans, now), at = C.toSrc(s, now, p.speed); if (at - s.clip.in < 0.15 || s.clip.out - at < 0.15) return toast('Poné la línea en el medio del clip para cortarlo.');
  change(() => { const i = p.clips.indexOf(s.clip), b = { ...structuredClone(s.clip), id: C.uid(), in: at }; p.clips[i].out = at; p.clips.splice(i + 1, 0, b); sel = { clip: b.id }; tab = 'Clips'; });
};
$('guides').onclick = () => { guides = !guides; $('guides').ariaPressed = guides; dirty = true; };
document.addEventListener('keydown', e => {
  if ($('edit').hidden || $('dlg').open || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('play').click(); }
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo(); }
  if (e.key === 'Delete' || e.key === 'Backspace') remove();
});
function remove() {
  if (sel.clip) { if (p.clips.length < 2) return toast('Tiene que quedar al menos un clip.'); change(() => { p.clips = p.clips.filter(c => c.id !== sel.clip); sel = {}; }); }
  else if (sel.text) change(() => { p.texts = p.texts.filter(x => x.id !== sel.text); sel = {}; });
  else if (sel.card) change(() => { p.cards = p.cards.filter(x => x.id !== sel.card); sel = {}; });
}
// mover textos y subtítulos directo sobre el video
const cv = $('cv');
cv.onpointerdown = e => {
  const r = cv.getBoundingClientRect(), k = Math.min(r.width / C.W, r.height / C.H), ox = r.left + (r.width - C.W * k) / 2, oy = r.top + (r.height - C.H * k) / 2, X = e => (e.clientX - ox) / k, Y = e => (e.clientY - oy) / k;
  const b = boxes.findLast(b => b.kind !== 'card' && X(e) > b.x - 30 && X(e) < b.x + b.w + 30 && Y(e) > b.y - 30 && Y(e) < b.y + b.h + 30); if (!b) return;
  stop(); const x0 = X(e), y0 = Y(e), cx = b.x + b.w / 2, cy = b.y + b.h / 2; let moved = false;
  sel = b.kind === 'text' ? { text: b.id } : {}; tab = b.kind === 'text' ? 'Textos' : 'Subtítulos'; timeline(); body();
  const move = e => { if (!moved && Math.hypot(X(e) - x0, Y(e) - y0) < 8) return; if (!moved) { snap(); moved = true; } const o = b.kind === 'text' ? p.texts.find(x => x.id === b.id) : p.sub; if (o === p.sub) o.auto = false; o.x = C.clamp((cx + X(e) - x0) / C.W, 0.02, 0.98); o.y = C.clamp((cy + Y(e) - y0) / C.H, 0.03, 0.97); dirty = true; };
  const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); if (moved) refresh(); }; addEventListener('pointermove', move); addEventListener('pointerup', up);
};

/* ---------- panel ---------- */
const live = f => { let on = false; return { oninput: e => { if (!on) { snap(); on = true; } f(e.target); t = views[0].t = prepare(p); dirty = true; }, onchange: () => { on = false; refresh(false); } }; };
const range = (name, o, key, min, max, step, show = v => v) => { const b = el('span', { textContent: show(o[key]) }); return el('label', {}, el('span', {}, name + ' · ', b), el('input', { type: 'range', min, max, step, value: o[key], ariaLabel: name, ...live(n => { o[key] = +n.value; b.textContent = show(+n.value); }) })); };
const pct = v => Math.round(v * 100) + ' %', secs = v => (+v).toFixed(1).replace('.', ',') + ' s';
const select = (name, o, key, opts, after) => el('label', {}, name, el('select', { onchange: e => change(() => { o[key] = typeof o[key] === 'number' ? +e.target.value : e.target.value; after?.(); }) }, ...opts.map(([v, l]) => { const n = el('option', { value: v, textContent: l, selected: o[key] === v }); if (key === 'font') n.style.fontFamily = v; return n; })));
const check = (name, o, key) => el('label', { className: 'chk' }, el('input', { type: 'checkbox', checked: o[key], onchange: e => change(() => o[key] = e.target.checked) }), name);
const color = (name, o, key) => el('div', { role: 'group', ariaLabel: name }, el('p', { className: 'hint', textContent: name }), el('div', { className: 'sw' }, ...Object.entries(C.COLORS).map(([n, c]) => { const b = Object.assign(btn('', () => change(() => o[key] = c)), { title: n, ariaLabel: n, ariaPressed: o[key] === c }); b.style.background = c; return b; }), el('input', { type: 'color', value: o[key], ariaLabel: 'Otro color', title: 'Otro color', ...live(n => o[key] = n.value) })));
const font = o => select('Letra', o, 'font', Object.keys(C.FONTS).map(f => [f, f])), h2 = s => el('h2', { textContent: s }), hint = s => el('p', { className: 'hint', textContent: s });

function wordBox() {
  const box = el('div', { id: 'words' });
  t.phrases.forEach(g => { for (const { it, s } of g) box.append(Object.assign(el('input', { type: 'text', value: it.t, size: Math.max(2, it.t.length), ariaLabel: 'Palabra ' + it.t, onfocus: () => { if (!playing) seek(s + 0.01); }, onchange: e => fixWord(it, e.target), onkeydown: e => { if (e.key === 'Enter') { const n = e.target.nextElementSibling; (n?.tagName === 'INPUT' ? n : n?.nextElementSibling)?.focus(); } } }), { _w: it })); box.append(el('i')); });
  return box;
}
// Vista simple: lo que más se cambia, todo junto
function easy() {
  const c = p.clips.find(c => c.id === sel.clip), ti = p.texts.find(x => x.kind === 'Título') || C.STYLES[p.style].title, look = { font: ti.font, color: p.sub.color };
  const line = (name, kind) => el('label', {}, name, el('input', { type: 'text', value: p.texts.find(x => x.kind === kind)?.lines.join(' ') || '', maxLength: 90, onchange: e => change(() => C.retitle(p, kind, e.target.value)) }));
  // letra y color se aplican juntos a títulos y subtítulos, para que todo combine
  const fontSel = el('label', {}, 'Letra', el('select', { onchange: e => change(() => { for (const x of [...p.texts, p.sub]) x.font = e.target.value; }) }, ...Object.keys(C.FONTS).map(f => { const n = el('option', { value: f, textContent: f, selected: f === look.font }); n.style.fontFamily = f; return n; })));
  const accent = el('div', { role: 'group', ariaLabel: 'Color' }, hint('Color'), el('div', { className: 'sw' }, ...Object.entries(C.COLORS).map(([n, v]) => { const b = Object.assign(btn('', () => change(() => { for (const x of p.texts) x.color2 = v; p.sub[p.sub.mode === 'frase' ? 'color2' : 'color'] = v; })), { title: n, ariaLabel: n, ariaPressed: (p.sub.mode === 'frase' ? p.sub.color2 : p.sub.color) === v }); b.style.background = v; return b; })));
  return [
    c ? el('div', { className: 'item' }, h2(`Clip ${p.clips.indexOf(c) + 1}`), range('Encuadre', c, 'zoom', 1, 2.5, 0.01, pct), el('div', { className: 'row' }, btn('Borrar clip', remove), btn('Listo', () => { sel = {}; timeline(); body(); }))) : null,
    h2('Estilo'), el('div', { className: 'row' }, ...styleButtons()),
    line('Título', 'Título'), line('Cómo termina', 'Cierre'), fontSel, accent, range('Tamaño de los subtítulos', p.sub, 'size', 36, 180, 2),
    h2('Subtítulos'), hint(t.words.length ? 'Tocá una palabra y escribí encima.' : 'Todavía no hay subtítulos.'), wordBox(), t.words.length ? null : btn('Escuchar y escribir', relisten)];
}
const styleButtons = () => Object.entries(C.STYLES).map(([k, s]) => Object.assign(btn(s.name, () => change(() => p = C.applyStyle(p, k))), { ariaPressed: p.style === k }));
$('mode').onclick = () => { simple = !simple; localStorage.setItem('vista', simple ? 'simple' : 'completa'); body(); timeline(); };

const PANELS = {
  Estilo: () => [
    h2('Estilo completo'), el('div', { className: 'row' }, ...styleButtons()), hint('Cambiar de estilo rehace títulos, placas y encuadres. Con Deshacer volvés atrás.'),
    h2('Video'), range('Velocidad', p, 'speed', 0.8, 1.6, 0.05, v => v.toFixed(2).replace('.', ',') + ' x'), range('Brillo', p, 'bright', 0.6, 1.5, 0.02, pct), range('Contraste', p, 'contrast', 0.6, 1.5, 0.02, pct), range('Color', p, 'sat', 0, 1.8, 0.02, pct),
    h2('Sonido'), range('Volumen de la voz', p, 'vol', 0, 2, 0.05, pct),
    p.music ? range('Volumen de la música', p.music, 'vol', 0, 1, 0.01, pct) : null,
    el('div', { className: 'row' }, el('label', { className: 'btn' }, p.music ? 'Cambiar música' : 'Agregar música', el('input', { type: 'file', accept: 'audio/*', hidden: true, onchange: e => addMusic(e.target.files[0]) })), p.music ? btn('Quitar música', () => change(() => { p.music = null; music = null; })) : null),
    hint('Las canciones de Instagram se agregan al publicar. Acá podés usar un audio tuyo.')],
  Clips: () => {
    const c = p.clips.find(c => c.id === sel.clip), i = p.clips.indexOf(c), mv = d => change(() => p.clips.splice(i + d, 0, p.clips.splice(i, 1)[0]));
    return [h2(c ? `Clip ${i + 1} de ${p.clips.length}` : 'Clips'), ...(c ? [
      range('Encuadre', c, 'zoom', 1, 2.5, 0.01, pct), range('Mover a los costados', c, 'px', -0.6, 0.6, 0.01, pct), range('Mover arriba o abajo', c, 'py', -0.6, 0.6, 0.01, pct),
      el('div', { className: 'row' }, Object.assign(btn('Poner antes', () => mv(-1)), { disabled: !i }), Object.assign(btn('Poner después', () => mv(1)), { disabled: i === p.clips.length - 1 })), btn('Borrar clip', remove),
      hint('Arrastrá los bordes violetas en la línea de tiempo para recortar o recuperar video.')] : [hint('Tocá un clip en la línea de tiempo para ajustarlo.')]),
    el('label', { className: 'btn' }, 'Agregar otro video', el('input', { type: 'file', accept: 'video/*,.mov', hidden: true, onchange: e => addClip(e.target.files[0]) }))];
  },
  Textos: () => {
    const x = p.texts.find(x => x.id === sel.text), out = [btn('Agregar texto', () => change(() => { const s = C.STYLES[p.style].title, n = { id: C.uid(), kind: 'Texto', ...s, behind: false, size: 120, lines: ['Tu texto'], big: 0, x: 0.5, y: 0.5, s: now, e: Math.min(now + 3, t.dur) }; p.texts.push(n); sel = { text: n.id }; }), 'main')];
    if (!x) return [h2('Textos'), ...out, ...p.texts.map(x => btn(`${x.kind}: ${x.lines.join(' ')}`.slice(0, 44), () => { sel = { text: x.id }; seek(C.textSpan(x, t.dur)[0] + 0.4); timeline(); body(); }))];
    return [h2(x.kind), el('label', {}, 'Texto (cada renglón es una línea)', el('textarea', { value: x.lines.join('\n'), ...live(n => { x.lines = n.value.split('\n'); }) })),
      select('Línea grande', x, 'big', [[-1, 'Todas iguales'], ...x.lines.map((l, i) => [i, l || `Línea ${i + 1}`])]), el('div', { className: 'two' }, font(x), select('Animación', x, 'anim', [['aparecer', 'Aparecer'], ['subir', 'Subir'], ['rebote', 'Rebote'], ['no', 'Sin animación']])),
      range('Tamaño', x, 'size', 40, 320, 2), color('Color', x, 'color'), color('Color de la línea grande', x, 'color2'), select('Acomodo', x, 'align', [['escalera', 'En escalera'], ['izquierda', 'A la izquierda'], ['centro', 'Centrado']]), check('Detrás de la persona', x, 'behind'),
      ...(x.end ? [range('Segundos finales', x, 'e', 0.5, 8, 0.1, secs)] : [range('Aparece', x, 's', 0, Math.max(0.1, t.dur), 0.1, secs), range('Se va', x, 'e', 0.1, Math.max(0.2, t.dur), 0.1, secs)]), hint('También podés arrastrarlo sobre el video.'), el('div', { className: 'row' }, btn('Borrar texto', remove), btn('Ver todos', () => { sel = {}; timeline(); body(); }))];
  },
  'Subtítulos': () => {
    const s = p.sub, used = new Set(t.words.map(w => w.it)), box = wordBox(), sc = el('textarea', { placeholder: 'Pegá el guion', ariaLabel: 'Guion' });
    return [h2('Corregí las palabras'), used.size ? hint('Tocá una palabra y escribí encima. Si la dejás vacía, no se muestra. El tiempo no cambia.') : hint('Todavía no hay subtítulos.'), box,
      el('details', {}, el('summary', { textContent: 'Corregir todo con el guion' }), sc, btn('Aplicar guion', () => useScript(sc.value))), btn(used.size ? 'Volver a escuchar el video' : 'Escuchar y escribir', relisten),
      h2('Cómo se ven'), select('Muestra', s, 'mode', [['palabra', 'Una palabra a la vez'], ['frase', 'Una frase'], ['no', 'Sin subtítulos']]), check('Que se muevan alrededor de la cara', s, 'auto'), check('Empezar las frases en minúscula', s, 'lower'), font(s), range('Tamaño', s, 'size', 36, 180, 2), color('Color', s, 'color'), s.mode === 'frase' ? color('Color de la palabra que se dice', s, 'color2') : null, hint('Arrastralos sobre el video para dejarlos fijos en un lugar.')];
  },
  Placas: () => [h2('Placas'), btn('Agregar placa acá', () => { const sp = C.spanAt(t.spans, now), s = C.toSrc(sp, now, p.speed); change(() => { const c = { id: C.uid(), src: sp.clip.src, s: Math.min(s, sp.clip.out - 0.3), e: s + 1.5, t: 'tu frase' }; p.cards.push(c); sel = { card: c.id }; }); }, 'main'), select('Fondo', p, 'cardLook', [['papel', 'Papel cuadriculado'], ['tinta', 'Oscuro']]),
    ...p.cards.map(c => { const q = { d: c.e - c.s }, r = range('Duración', q, 'd', 0.5, 6, 0.1, secs); r.querySelector('input').oninput = (o => function (e) { o.call(this, e); c.e = c.s + q.d; t = views[0].t = prepare(p); dirty = true; })(r.querySelector('input').oninput);
      return el('div', { className: 'item' }, el('label', {}, 'Frase', el('input', { type: 'text', value: c.t, ...live(n => c.t = n.value) })), r, el('div', { className: 'row' }, btn('Ver', () => { const x = t.cards.find(x => x.it === c); if (!x) return toast('Esta placa quedó en una parte que cortaste.'); sel = { card: c.id }; seek(x.e - 0.05); timeline(); }), btn('Borrar', () => { sel = { card: c.id }; remove(); }))); }), hint('Tapan el video mientras tu voz sigue.')],
};
function body() {
  $('tabs').replaceChildren(...Object.keys(PANELS).map(k => { const b = btn(k, () => { tab = k; body(); }); b.role = 'tab'; b.ariaSelected = k === tab; return b; }));
  $('edit').classList.toggle('simple', simple); $('mode').textContent = simple ? 'Más ajustes' : 'Volver a la vista simple';
  const at = simple ? 'simple' : tab, b = $('body'), y = b.dataset.tab === at ? b.scrollTop : 0; b.dataset.tab = at; b.replaceChildren(...(simple ? easy() : PANELS[tab]()).filter(Boolean)); b.scrollTop = y; dirty = true;
}
function fixWord(it, input) {
  const from = C.norm(it.t), to = input.value.trim(); if (to === it.t) return; snap(); it.t = to; refresh(false); // sin redibujar el panel, para no perder el lugar
  if (from.length > 3 && C.norm(to) && from !== C.norm(to)) { const m = memory(); m[from] = C.clean(to); delete m[C.norm(to)]; // si vuelve atrás una corrección, se olvida la anterior
    try { localStorage.setItem('correcciones', JSON.stringify(m)); toast(`La próxima vez lo escribo así: ${C.clean(to)}`); } catch { /* sin lugar: solo no lo recuerda */ } }
}
function useScript(text) {
  const s = C.tokens(text); if (!s.length) return toast('Pegá el guion primero.');
  change(() => p.words = p.words.length ? C.alignScript(p.words, s) : C.spreadScript(s, p.sources.flatMap(x => regionsOf(x, true)))); toast('Listo. Dales una mirada a las palabras.');
}
async function relisten() {
  stop(); const note = (m, v = null) => dialog('Subtítulos', m, v);
  try { note('Preparando…'); const w = C.applyMemory(await transcribe(p.sources, note), memory()); close(); if (!w.length) return toast('No encontré voz en el video.'); change(() => p.words = w); }
  catch (e) { console.error(e); dialog('No pude escuchar el video', 'Revisá que tengas internet y probá otra vez. Mientras tanto, podés pegar el guion.', undefined, [btn('Entendido', close, 'main')]); }
}
async function addClip(f) {
  if (!f) return; stop(); dialog('Agregando video', f.name, null);
  try { const s = await addSource(f, f.name), clips = C.autoClips(s.id, [{ s: 0, e: s.dur }], []); await M.headsFor(clips, media); close(); change(() => { const i = p.clips.findIndex(c => c.id === sel.clip); p.sources.push(s); p.clips.splice(i < 0 ? p.clips.length : i + 1, 0, ...clips); sel = { clip: clips[0].id }; }); toast('Video agregado. Si habla, en Subtítulos tocá "Volver a escuchar el video".'); }
  catch (e) { console.error(e); dialog('No pude agregarlo', e.message, undefined, [btn('Entendido', close, 'main')]); }
}
async function addMusic(f) {
  if (!f) return; const id = 'f:m' + C.uid();
  try { await new OfflineAudioContext(2, 1, M.RATE).decodeAudioData(await f.arrayBuffer()); await kv('readwrite', o => o.put(f, id)); } catch (e) { console.error(e); return toast(`No pude usar "${f.name}". Probá con un MP3.`); }
  snap(); p.music = { id, name: f.name, vol: 0.12 }; await loadMusic(); refresh();
}
async function loadMusic() { music = null; if (!p.music) return; try { const f = await kv('readonly', o => o.get(p.music.id)); music = await new OfflineAudioContext(2, 1, M.RATE).decodeAudioData(await f.arrayBuffer()); } catch (e) { console.error(e); toast('No encontré la música guardada. Volvé a agregarla.'); } }

/* ---------- descarga ---------- */
$('download').onclick = async () => {
  stop(); const ctl = new AbortController(), t0 = performance.now(), cancel = btn('Cancelar', () => ctl.abort());
  dialog('Creando tu reel', 'Podés seguir en otra pestaña, sin cerrar esta.', 0, [cancel]);
  try {
    await fontsReady(); if (p.texts.some(x => x.behind)) await needSeg();
    const { blob, audio } = await M.exportMp4(p, media, music, v => { const left = (performance.now() - t0) / v * (1 - v) / 1000; $('dp').value = v; if (v > 0.05) $('dm').textContent = `${Math.round(v * 100)} % · faltan ${left < 60 ? Math.ceil(left) + ' segundos' : Math.ceil(left / 60) + ' minutos'}`; }, ctl.signal);
    const url = URL.createObjectURL(blob), a = el('a', { href: url, download: `reel-oh-lala-${new Date().toLocaleDateString('sv')}.mp4`, className: 'btn main', textContent: 'Guardar MP4' });
    dialog('Tu reel está listo', `${(blob.size / 1e6).toFixed(1).replace('.', ',')} MB, 1080 × 1920, sin marca de agua.` + (audio === 'opus' ? ' Ojo: este navegador no pudo crear el audio que prefiere Instagram. Si no se escucha, descargalo desde Chrome en Windows o Mac.' : ''), undefined, [btn('Seguir editando', () => { close(); setTimeout(() => URL.revokeObjectURL(url), 60000); }), a]); a.click();
  } catch (e) { if (e.name === 'AbortError') return close(); console.error(e); dialog('No pude crear el video', e.message, undefined, [btn('Entendido', close, 'main')]); }
};

/* ---------- arranque: retoma lo último ---------- */
loop();
try {
  const old = await kv('readonly', o => o.get('project'));
  if (old) {
    dialog('Abriendo tu último reel', 'Un momento…', null);
    for (const s of old.sources) { const f = await kv('readonly', o => o.get('f:' + s.id)); if (!f) throw new Error('falta ' + s.name); await addSource(f, s.name, s.id); stored.add(s.id); }
    p = old; await Promise.all([loadMusic(), fontsReady(), needSeg()]); close(); openEditor();
  }
} catch (e) { console.error(e); p = null; if ($('dlg').open) close(); show('start'); toast('No pude abrir el reel anterior. Podés empezar uno nuevo.'); }
addEventListener('beforeunload', e => { if ($('saved').textContent === 'Guardando…') { save(); e.preventDefault(); } });
addEventListener('resize', () => { if (!$('edit').hidden) timeline(); });
