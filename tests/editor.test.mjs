// node --test tests/editor.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../docs/editor/core.js';
const W = (str, d = 0.4) => str.split(' ').map((t, i) => ({ src: 'a', s: i * d, e: i * d + d, t }));
const text = w => w.map(x => x.t).join(' ');

test('detecta los silencios', () => {
  const r = 16000, x = new Float32Array(r * 4);
  for (let i = 0; i < x.length; i++) { const t = i / r; x[i] = (t > 0.5 && t < 1.5) || (t > 2.5 && t < 3.5) ? Math.sin(i * 0.1) * 0.5 : 0.001; }
  const s = c.findSpeech(x, r);
  assert.equal(s.length, 2); assert.ok(Math.abs(s[0].s - 0.38) < 0.05 && Math.abs(s[1].e - 3.62) < 0.05);
  assert.deepEqual(c.findSpeech(new Float32Array(r), r), [{ s: 0, e: 1 }]);
});
test('el guion corrige sin inventar ni borrar lo improvisado', () => {
  const out = c.alignScript(W('ola somos olala bueno y ordenamos tu empreza'), c.tokens('Hola, somos Oh Lalá y ordenamos siempre tu empresa.'));
  assert.equal(text(out), 'Hola, somos Oh Lalá bueno y ordenamos tu empresa.');
  assert.equal(out[2].s, 0.8);
});
test('el guion solo se reparte donde hay voz', () => {
  const reg = [{ src: 'a', s: 1, e: 2 }, { src: 'b', s: 5, e: 7 }], out = c.spreadScript('uno dos tres cuatro cinco seis'.split(' '), reg);
  assert.equal(out.length, 6);
  for (const w of out) { const r = reg.find(r => r.src === w.src); assert.ok(w.s >= r.s && w.e <= r.e + 1e-9 && w.e > w.s); }
});
test('cortar y reordenar mantiene las palabras en su lugar', () => {
  const words = W('uno dos tres cuatro'), clips = [{ src: 'a', in: 0.8, out: 1.6 }, { src: 'a', in: 0, out: 0.4 }];
  const p = c.project(words, c.layout(clips, 2), 2);
  assert.deepEqual(p.map(x => x.it.t), ['tres', 'cuatro', 'uno']); assert.ok(Math.abs(p[2].s - 0.4) < 1e-9);
  const cut = c.project([{ src: 'a', s: 0, e: 1 }], c.layout([{ src: 'a', in: 0, out: 0.5 }, { src: 'a', in: 0.5, out: 1 }]));
  assert.equal(cut.length, 1);
});
test('el título queda en tres líneas con la clave en grande', () => {
  assert.deepEqual(c.splitTitle('3 cambios para ser creadora nivel fácil'), { lines: ['3 cambios para ser', 'creadora', 'nivel fácil'], big: 1 });
  assert.deepEqual(c.splitTitle('Hola'), { lines: ['Hola'], big: 0 });
});
test('cambia la velocidad sin cambiar el tono', () => {
  const r = 48000, x = Float32Array.from({ length: r }, (_, i) => Math.sin(2 * Math.PI * 220 * i / r)), y = c.stretch(x, r, 1.25);
  assert.equal(y.length, Math.ceil(r / 1.25));
  let z = 0; for (let i = 1; i < y.length; i++) z += y[i - 1] < 0 && y[i] >= 0;
  assert.ok(Math.abs(z / 0.8 - 220) < 6, 'tono ' + z / 0.8);
});
test('las tres versiones salen completas y la imagen siempre cubre', () => {
  const words = W('todo pasa por vos y eso cansa. ordenamos procesos pesados con ayuda inteligente para que puedas descansar tranquila este verano. escribinos ahora mismo para empezar juntas', 0.45);
  const base = { speed: 1, hook: 'todo pasa por vos', cta: 'Escribinos ORDEN', words, sources: [{ id: 'a', w: 1080, h: 1920 }], clips: c.autoClips('a', [{ s: 0, e: 11 }], words) };
  base.clips[0].head = { x: 0.5, top: 0.3, w: 0.3 };
  for (const k in c.STYLES) { const p = c.applyStyle(base, k); assert.equal(p.texts.length, 2); assert.equal(p.cards.length > 0, k !== 'limpia', k); }
  assert.equal(c.applyStyle(base, 'creadora').texts[0].behind, true);
  const v = c.view({ zoom: 1.2, px: 5, py: -5 }, 1920, 1080); assert.ok(v.dx <= 0 && v.dy <= 0 && v.dx + v.dw >= 1080 - 1e-6 && v.dy + v.dh >= 1920 - 1e-6);
});
test('recuerda correcciones', () => assert.equal(text(c.applyMemory(W('con olala, constructor'), { olala: 'Oh Lalá' })), 'con Oh Lalá, constructor'));
test('no corta palabras dichas bajito', () => assert.deepEqual(c.keepWords([{ src: 'a', s: 0, e: 1 }, { src: 'a', s: 3, e: 4 }], [{ src: 'a', s: 1.05, e: 1.5 }, { src: 'a', s: 2, e: 2.4 }]), [{ src: 'a', s: 0, e: 1.5 }, { src: 'a', s: 1.95, e: 2.4 }, { src: 'a', s: 3, e: 4 }]));
test('cambiar el título conserva letra y color', () => {
  const p = c.applyStyle({ speed: 1, hook: 'uno dos tres', cta: '', words: [], sources: [{ id: 'a', w: 1080, h: 1920 }], clips: c.autoClips('a', [{ s: 0, e: 9 }], []) }, 'limpia');
  p.texts[0].font = 'Anton'; c.retitle(p, 'Título', 'Ordenar tu empresa'); c.retitle(p, 'Cierre', 'Escribinos');
  assert.deepEqual(p.texts.map(x => [x.lines.join(' '), x.font]), [['Ordenar tu empresa', 'Anton'], ['Escribinos', 'Alata']]);
  c.retitle(p, 'Título', ''); assert.equal(p.texts.length, 1);
});
