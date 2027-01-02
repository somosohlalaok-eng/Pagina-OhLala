// node --test tests/sala.test.cjs
const test = require('node:test'), a = require('node:assert/strict'), fs = require('fs');
Object.assign(globalThis, require('../sala/marcas.js'), require('../.claude/skills/editar-reel/sonidos.js'));
globalThis.FUENTES = new Function(fs.readFileSync(__dirname + '/../.claude/skills/editar-reel/efectos.js', 'utf8').split('const urlFuentes')[0] + 'return FUENTES')();
const s = require('../sala/plan.js'), V = { a: { nombre: 'A', dur: 4 } };
test('lo que devuelve Claude nunca se sale del video ni trae estilos raros', () => {
  const p = s.limpiarPlan({ marca: 'nada', estilo: { titulo: 'x;}' }, clips: [{ video: 'a', inicio: 99, dur: 50, zoom: 9, efecto: { tipo: 'gigante', lineas: ['uno'], grande: 7, color: 'red;background:url(x)' } }, { video: 'z', dur: 3 }, { dur: 2, efecto: { tipo: 'cierre' } }, null] }, V);
  a.equal(p.marca, 'ohlala'); a.deepEqual(p.estilo, {}); a.equal(p.clips.length, 2); const c = p.clips[0];
  a.ok(c.inicio + c.dur <= 4 + 1e-9 && c.dur >= 0.3); a.equal(c.zoom, 2.5); a.equal(c.efecto[0].grande, 0); a.equal(c.efecto[0].color, undefined);
});
test('un texto oscuro no lleva velo oscuro detrás', () => { const e = o => s.limpiarEfecto({ tipo: 'gigante', lineas: ['a', 'b'], ...o }, V).velo; a.equal(e({ color2: '#2B2A29' }), false); a.equal(e({}), true); });
test('limpiar dos veces da lo mismo', () => { const p = s.limpiarPlan({ clips: [{ video: 'a', dur: 1, congelar: 2, efecto: { tipo: 'tiza', trazos: [{ puntos: [[0, 2], [0.5, 'x']] }], notas: [{ texto: 'hola', en: [0.1, 0.2] }] } }] }, V); a.deepEqual(s.limpiarPlan(JSON.parse(JSON.stringify(p)), V), p); a.equal(s.entra(p.clips[0]), 1); });
