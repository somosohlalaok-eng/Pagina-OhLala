{
const $ = i => document.getElementById(i), el = (t, p = {}, ...k) => { const n = Object.assign(document.createElement(t), p); n.append(...k.filter(x => x != null)); return n; }, bot = (t, f, c = '') => el('button', { type: 'button', textContent: t, onclick: f, className: c });
const seg = s => s.toFixed(1).replace('.', ',') + ' s', mmss = s => Math.floor(s / 60) + ':' + (s % 60).toFixed(1).padStart(4, '0').replace('.', ',');
let db, assets, sample, descargas, videos = {}, proyectos = {}, P = limpiarPlan({}, {}), pid = null, sel = null, hist = [], musica = null, musNombre = '', logos = {}, listo = false;
const url = v => v.archivo || '/_blob/' + v.asset, tira = v => v.tiraArchivo || '/_blob/' + v.tira, urls = () => Object.fromEntries(Object.entries(videos).map(([k, v]) => [k, url(v)]));
const fondo = (v, t) => `background-image:url("${tira(v)}");background-position:${Math.min(9, Math.max(0, Math.floor(t / v.dur * 10))) / 9 * 100}% 50%`;

/* ---------- avisos ---------- */
function dialogo(t, m, p, b = []) { $('dt').textContent = t; $('dm').textContent = m; $('dp').hidden = p === undefined; if (p !== undefined) $('dp').value = p; $('da').replaceChildren(...b); if (!$('dlg').open) $('dlg').showModal(); }
const cerrar = () => $('dlg').close(); $('dlg').oncancel = e => e.preventDefault();
const pregunta = (t, m, si) => new Promise(r => dialogo(t, m, undefined, [bot('Cancelar', () => { cerrar(); r(false); }), bot(si, () => { cerrar(); r(true); }, 'main')]));

/* ---------- guardado ---------- */
let gT, cola = Promise.resolve();
function guardar(ya) {
  clearTimeout(gT); if (!pid || !listo) return; $('estado').textContent = 'Guardando…';
  gT = setTimeout(() => { const id = pid, d = { ...JSON.parse(JSON.stringify(P)), cambiado: new Date().toISOString() }; proyectos[id] = d;
    cola = cola.then(async () => { if (!db) throw 0; await db.doc('proyectos/' + id).set(d); $('estado').textContent = 'Guardado ' + new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }); }).catch(e => { console.warn(e); $('estado').textContent = 'No se pudo guardar. Descargá antes de cerrar.'; }); }, ya ? 0 : 900);
}
$('guardar').onclick = () => guardar(true);
const foto = () => { hist.push(JSON.stringify(P)); if (hist.length > 60) hist.shift(); $('deshacer').disabled = false; };
function cambiar(f, conPanel = true) { foto(); f(); refrescar(conPanel); }
function refrescar(conPanel = true) { armarTiempos(); ultimo = null; ahora = Math.min(ahora, Math.max(0, DUR - 0.05)); if (tocando) parar(); escenas(); if (conPanel) panel(); manijas(); guardar(); }
$('deshacer').onclick = () => { if (!hist.length) return; P = limpiarPlan(JSON.parse(hist.pop()), videos); $('deshacer').disabled = !hist.length; if (!P.clips.some(c => c.id === sel)) sel = null; $('idea').value = P.idea; refrescar(); estante(); };

/* ---------- reproductor ---------- */
const vs = [...document.querySelectorAll('#marco>.v')], marco = $('marco'); let tiempos = [], DUR = 0, ahora = 0, tocando = null, ultimo = null, ac;
function armarTiempos() { let t = 0; tiempos = P.clips.map(c => { const a = t; t += largo(c); return { c, a, b: t }; }); DUR = t; $('pos').max = DUR || 1; $('vacio').hidden = !!P.clips.length; $('vacio').textContent = Object.keys(videos).length ? 'Escribí tu idea y tocá "Armar el reel", o agregá videos a mano.' : 'Subí tus videos para empezar.'; $('play').disabled = $('bajar').disabled = !P.clips.length; }
const en = t => tiempos.find(x => t < x.b - 1e-4) || tiempos.at(-1);
function poner(v, x) { const d = videos[x.c.video]; if (v.dataset.v !== x.c.video) { v.src = url(d); v.dataset.v = x.c.video; } v.dataset.c = x.c.id; return v; }
function mostrarVideo(x) {
  if (!x?.c.video || !videos[x.c.video]) { vs.forEach(v => { v.style.opacity = 0; v.pause(); }); return; }
  const c = x.c, q = ahora - x.a, v = vs.find(v => v.dataset.c === c.id) || poner(vs.find(v => v.dataset.v === c.video) || vs[0], x), o = vs.find(z => z !== v), meta = c.inicio + Math.min(Math.max(0, q), c.dur - 0.03), m = marcaDe(P);
  v.style.cssText = `opacity:1;transform-origin:${c.foco[0] * 100}% ${c.foco[1] * 100}%;transform:scale(${c.zoom});filter:saturate(${c.sat ?? m.sat}) contrast(1.02)`; o.style.opacity = 0; v.muted = !(tocando && c.sonido > 0); v.volume = c.sonido;
  if (tocando && q < c.dur) { if (v.paused) v.play().catch(() => {}); if (Math.abs(v.currentTime - meta) > 0.22 && !v.seeking) v.currentTime = meta; } else { if (!v.paused) v.pause(); if (Math.abs(v.currentTime - meta) > 0.02 && !v.seeking) v.currentTime = meta; }
  const s = tiempos[tiempos.indexOf(x) + 1]; if (s?.c.video && videos[s.c.video] && o.dataset.c !== s.c.id) { o.pause(); poner(o, s); const ir = () => { o.currentTime = s.c.inicio; }; o.readyState ? ir() : o.addEventListener('loadedmetadata', ir, { once: true }); }
}
// las tarjetas necesitan cuadros y el cierre el logo: se resuelven antes de dibujar
const cuadros = {}; function conImagenes(e) {
  if (e.tipo === 'cierre') { const m = MARCAS[P.marca]; return { ...e, logo: logos[P.marca] || '', claim: e.claim || m.claim, llamado: e.llamado || m.llamado }; }
  if (e.tipo !== 'tarjetas') return e; const ids = Object.keys(videos), cs = e.cuadros?.length ? e.cuadros : ids.slice(0, 3).map(i => i + '@1');
  return { ...e, imagenes: cs.map(k => { if (!(k in cuadros)) { cuadros[k] = ''; const [v, t] = k.split('@'); cuadro(url(videos[v]), +t || 0).then(c => { cuadros[k] = c.toDataURL('image/jpeg', 0.85); ultimo = null; }).catch(console.warn); } return cuadros[k]; }).filter(Boolean) };
}
function pintar(c, q, fuerza) { const t = q - entra(c), k = t < -1e-4 || !c.efecto.length ? '' : c.id + ':' + Math.min(Math.round(t * 60), Math.ceil(fin(c.efecto) * 60)); if (k === ultimo && !fuerza) return k; ultimo = k; if (k) dibujar(c.efecto.map(conImagenes), Math.max(0, t), marcaDe(P)); else $('r').innerHTML = ''; return k; }
const escala = () => marco.clientWidth / 1080; new ResizeObserver(() => { $('capa').style.transform = `scale(${escala()})`; manijas(); }).observe(marco);
let marcada = null; function bucle() {
  requestAnimationFrame(bucle); if (exportando) return; if (tocando) { ahora = tocando.t + (performance.now() - tocando.p) / 1000; if (ahora >= DUR) { ahora = DUR - 0.05; parar(); } }
  const x = en(ahora); if (!$('fuente').hidden) return; mostrarVideo(x); if (x) pintar(x.c, ahora - x.a); else $('r').innerHTML = ''; $('pos').value = ahora; $('reloj').textContent = mmss(ahora) + ' / ' + mmss(DUR);
  if (x?.c.id !== marcada) { marcada = x?.c.id; document.querySelectorAll('.esc').forEach(n => n.classList.toggle('aca', n.dataset.id === marcada)); if (tocando) document.querySelector('.esc.aca')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
}
const audio = async () => { ac ??= new AudioContext({ sampleRate: HZ }); await ac.resume(); return ac; };
async function tocar() { if (!DUR) return; verReel(); await audio(); if (ahora > DUR - 0.2) ahora = 0; $('manijas').replaceChildren(); tocando = { t: ahora, p: performance.now(), n: sonar(ac, ac.destination, P, musica, ahora, ac.currentTime + 0.01) }; $('play').textContent = 'Pausa'; }
function parar() { tocando?.n.forEach(n => { try { n.stop(); } catch { /* ya terminó */ } }); tocando = null; $('play').textContent = 'Reproducir'; manijas(); }
$('play').onclick = () => tocando ? parar() : tocar(); $('pos').oninput = e => { parar(); verReel(); ahora = +e.target.value; manijas(); };
function irA(c) { parar(); verReel(); const x = tiempos.find(x => x.c.id === c.id); if (x) ahora = Math.min(x.b - 0.05, x.a + entra(c) + (c.efecto.length ? fin(c.efecto) : 0.05)); manijas(); }

/* ---------- mis videos ---------- */
let viendo = null;
function verFuente(id) { parar(); viendo = id; const f = $('fuente'); f.src = url(videos[id]); f.hidden = false; document.body.classList.add('viendo'); $('barra').hidden = true; $('barraF').hidden = false; $('manijas').replaceChildren(); f.play().catch(() => {}); estante(); }
function verReel() { if ($('fuente').hidden) return; $('fuente').pause(); $('fuente').hidden = true; viendo = null; document.body.classList.remove('viendo'); $('barra').hidden = false; $('barraF').hidden = true; estante(); manijas(); }
$('volver').onclick = verReel; $('agregar').onclick = () => { const t = $('fuente').currentTime, id = viendo; verReel(); agregar(id, t >= videos[id].dur - 0.5 ? 0 : t); };
function agregar(id, inicio = 0) { cambiar(() => { const c = limpiarClip({ video: id, inicio, dur: Math.min(3, videos[id].dur - inicio) }, videos), i = P.clips.findIndex(x => x.id === sel), f = P.clips.at(-1)?.efecto[0]?.tipo === 'cierre' ? P.clips.length - 1 : P.clips.length; P.clips.splice(i < 0 ? f : i + 1, 0, c); sel = c.id; }); irA(P.clips.find(c => c.id === sel)); estante(); }
const subiendo = {}; function estante() {
  const ids = Object.keys(videos).sort((a, b) => (videos[b].creado || '').localeCompare(videos[a].creado || '')), usados = new Map(); P.clips.forEach((c, i) => c.video && usados.set(c.video, [...(usados.get(c.video) || []), i + 1]));
  $('ayudaV').textContent = ids.length ? (matchMedia('(hover:hover)').matches ? 'Pasá el mouse para recorrerlo. ' : '') + 'Tocalo para verlo entero.' : 'Todavía no hay videos. Subilos desde acá o soltalos en cualquier parte de la página.';
  $('estante').replaceChildren(...Object.entries(subiendo).map(([k, s]) => { const m = el('div', { className: 'mini' }, el('span', { textContent: s.txt })), u = el('u'); u.style.width = s.p * 100 + '%'; m.append(u); return el('div', { className: 'vid' }, m, el('small', { textContent: s.nombre })); }),
    ...ids.map(id => { const v = videos[id], m = el('button', { type: 'button', className: 'mini' + (viendo === id ? ' sel' : ''), ariaLabel: `Ver ${v.nombre}`, onclick: () => verFuente(id), draggable: true, ondragstart: e => e.dataTransfer.setData('text/video', id) }, el('span', { textContent: seg(v.dur) }), usados.has(id) ? el('i', { textContent: 'Escena ' + usados.get(id).join(', ') }) : null); m.style.cssText = fondo(v, v.dur * 0.35);
      m.onpointermove = e => { if (e.pointerType === 'mouse') m.style.cssText = fondo(v, v.dur * Math.min(0.99, e.offsetX / m.clientWidth)); }; m.onpointerleave = () => m.style.cssText = fondo(v, v.dur * 0.35);
      const b = bot('Borrar', () => borrarVideo(id), 'mas'), a = bot('Agregar', () => agregar(id), 'mas'); return el('div', { className: 'vid' }, m, el('small', { textContent: v.nombre, title: v.nombre }), el('div', { className: 'fila' }, a, b)); }));
}
async function borrarVideo(id) {
  const n = P.clips.filter(c => c.video === id).length; if (!await pregunta('¿Borrar este video?', (n ? `Está en ${n} escena${n > 1 ? 's' : ''} de este reel y también se van a borrar. ` : '') + 'No se puede recuperar. En tu teléfono no se toca.', 'Borrar')) return;
  const v = videos[id]; if (viendo === id) verReel(); delete videos[id]; if (n) { P.clips = P.clips.filter(c => c.video !== id); sel = null; } hist = []; $('deshacer').disabled = true; refrescar(); estante();
  try { await db?.doc('material/' + id).delete(); for (const a of [v.asset, v.tira]) if (a) await assets?.delete(a); } catch (e) { console.warn(e); }
}
async function subir(files) {
  files = [...files].filter(f => f.type.startsWith('video/') || /\.(mov|mp4|m4v|webm)$/i.test(f.name)); if (!files.length) return; if (!assets || !db) return dialogo('No se puede subir desde acá', 'Abrí la sala desde claude.ai con tu cuenta, o mandame los videos por el chat y los cargo yo.', undefined, [bot('Entendido', cerrar, 'main')]);
  const errores = []; for (const f of files) { const k = azar(); subiendo[k] = { nombre: f.name, p: 0, txt: 'Preparando' }; } const ks = Object.keys(subiendo).slice(-files.length); estante(); let pv = 0;
  for (const [i, f] of files.entries()) { const s = subiendo[ks[i]]; try {
    const r = await preparar(f, p => { s.p = p * 0.8; if (performance.now() - pv > 250) { pv = performance.now(); estante(); } }); s.txt = 'Subiendo'; s.p = 0.85; estante(); const a = await assets.upload(r.video, { type: 'video/mp4' }), t = await assets.upload(r.tira, { type: 'image/jpeg' });
    const d = { nombre: f.name.replace(/\.\w+$/, '').slice(0, 60), asset: a.id, tira: t.id, dur: +r.dur.toFixed(2), creado: new Date().toISOString() }, id = ks[i]; await db.doc('material/' + id).set(d); videos[id] = d;
  } catch (e) { console.error(e); errores.push(`${f.name}: ${e.code === 'quota_or_state' ? 'no queda espacio, borrá videos viejos.' : e.message || 'no se pudo subir.'}`); } delete subiendo[ks[i]]; estante(); armarTiempos(); }
  if (errores.length) dialogo('Algunos videos no se subieron', errores.join('\n'), undefined, [bot('Entendido', cerrar, 'main')]);
}
$('archivos').onchange = e => { subir(e.target.files); e.target.value = ''; }; let sobre = 0;
addEventListener('dragenter', e => { if (e.dataTransfer?.types.includes('Files')) { sobre++; $('soltar').hidden = false; } }); addEventListener('dragleave', e => { if (e.dataTransfer?.types.includes('Files') && --sobre <= 0) $('soltar').hidden = true; }); addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); sobre = 0; $('soltar').hidden = true; if (e.dataTransfer.files.length) subir(e.dataTransfer.files); });

/* ---------- escenas ---------- */
const frase = c => { const e = c.efecto[0]; return !e ? '' : e.tipo === 'cierre' ? 'Logo' : (e.lineas?.join(' ') || e.titulo || e.texto || e.notas?.map(n => n.texto.replace(/\n/g, ' ')).join(' · ') || TIPOS[e.tipo]).replace(/\*/g, ''); };
function mover(id, i) { cambiar(() => { const a = P.clips.findIndex(c => c.id === id), [c] = P.clips.splice(a, 1); P.clips.splice(i > a ? i - 1 : i, 0, c); }); estante(); }
function escenas() {
  const k = P.clips.map((c, i) => { const v = videos[c.video], b = bot('', () => { sel = c.id; irA(c); escenas(); panel(); }, 'esc'); b.dataset.id = c.id; b.ariaPressed = sel === c.id; b.ariaLabel = `Escena ${i + 1}: ${frase(c) || 'sin texto'}`; if (v) b.style.cssText = fondo(v, c.inicio + c.dur * 0.6); b.append(el('b', { textContent: `${i + 1} · ${seg(largo(c))}` }), el('p', { textContent: frase(c) }));
    b.draggable = true; b.ondragstart = e => e.dataTransfer.setData('text/escena', c.id); b.ondrop = e => { const d = e.offsetX > 56 ? i + 1 : i, m = e.dataTransfer.getData('text/escena'), n = e.dataTransfer.getData('text/video'); if (m) mover(m, d); else if (n) { sel = P.clips[d - 1]?.id || null; agregar(n); } }; return b; });
  const h = el('div', { className: 'hueco', textContent: P.clips.length ? 'Arrastrá un video o una escena para ordenarla' : 'Acá van las escenas del reel, en orden' }); h.ondrop = e => { const m = e.dataTransfer.getData('text/escena'), n = e.dataTransfer.getData('text/video'); if (m) mover(m, P.clips.length); else if (n) { sel = null; agregar(n); } }; $('escenas').replaceChildren(...k, h);
}

/* ---------- arrastrar textos sobre el video ---------- */
function manijas() {
  const caja = $('manijas'); caja.replaceChildren(); if (tocando || !$('fuente').hidden) return; const x = en(ahora); if (!x || x.c.id !== sel || ahora - x.a < entra(x.c)) return; const s = escala(), m = marco.getBoundingClientRect();
  const arrastra = (n, alMover) => { n.tabIndex = -1; n.onpointerdown = ev => { ev.preventDefault(); foto(); let px = ev.clientX, py = ev.clientY; const mv = e => { alMover((e.clientX - px) / m.width, (e.clientY - py) / m.height); px = e.clientX; py = e.clientY; ultimo = null; pintar(x.c, ahora - x.a, true); ubicar(); }, up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); refrescar(); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); }; caja.append(n); return n; };
  const puestos = [], ubicar = () => puestos.forEach(f => f()), corre = (p, dx, dy) => { p[0] = lim(p[0] + dx, 0, 1, 0); p[1] = lim(p[1] + dy, 0, 1, 0); }; pintar(x.c, ahora - x.a, true);
  x.c.efecto.forEach(e => {
    if (e.tipo === 'tiza') { e.notas.forEach((n, i) => { const d = arrastra(el('div', { className: 'man', title: 'Arrastrá la nota' }), (dx, dy) => { corre(n.en, dx, dy); if (n.flecha) { corre(n.flecha[0], dx, dy); } }); puestos.push(() => { const r = document.querySelectorAll('#r .nota')[i]?.getBoundingClientRect(); if (r) d.style.cssText = `left:${r.left - m.left}px;top:${r.top - m.top}px;width:${r.width}px;height:${r.height}px`; }); if (n.flecha) { const p = arrastra(el('div', { className: 'man punta', title: 'Arrastrá la punta de la flecha' }), (dx, dy) => { corre(n.flecha[2], dx, dy); corre(n.flecha[1], dx / 2, dy / 2); }); puestos.push(() => p.style.cssText = `left:${n.flecha[2][0] * m.width}px;top:${n.flecha[2][1] * m.height}px`); } }); }
    else if ('y' in e) { const d = arrastra(el('div', { className: 'man', title: 'Arrastrá el texto hacia arriba o abajo' }), (dx, dy) => e.y = lim(e.y + dy, 0.08, 0.72, 0.5)); puestos.push(() => { const r = (document.querySelector('#r .fit') || document.querySelector('#r .abs'))?.getBoundingClientRect(); if (r) d.style.cssText = `left:${r.left - m.left}px;top:${r.top - m.top}px;width:${r.width}px;height:${r.height}px`; }); }
  }); ubicar();
}

/* ---------- panel de ajustes ---------- */
const vivo = f => { let on = false; return { oninput: e => { if (!on) { foto(); on = true; } f(e.target); armarTiempos(); ultimo = null; guardar(); }, onchange: () => { on = false; escenas(); manijas(); } }; };
const campo = (n, o, k, filas) => el('label', {}, n, el(filas ? 'textarea' : 'input', { ...(filas ? { rows: filas } : { type: 'text' }), value: Array.isArray(o[k]) ? o[k].join('\n') : o[k] ?? '', onfocus: () => { const c = P.clips.find(c => c.id === sel); if (c) irA(c); }, ...vivo(t => o[k] = Array.isArray(o[k]) ? t.value.split('\n').slice(0, 5) : t.value) }));
const rango = (n, o, k, a, b, s, d, ver = v => Math.round(v * 100) + ' %') => { const x = el('b', { textContent: ver(o[k] ?? d) }); return el('label', {}, el('span', {}, n + ' · ', x), el('input', { type: 'range', min: a, max: b, step: s, value: o[k] ?? d, ariaLabel: n, ...vivo(t => { o[k] = +t.value; x.textContent = ver(o[k]); }) })); };
const color = (n, o, k, d) => el('label', {}, n, el('input', { type: 'color', value: o[k] || d, ...vivo(t => o[k] = t.value) }));
const elegir = (n, ops, v, f) => el('label', {}, n, el('select', { onchange: e => cambiar(() => f(e.target.value)) }, ...ops.map(([k, t, letra]) => { const o = el('option', { value: k, textContent: t, selected: k === v }); if (letra) o.style.fontFamily = `"${letra}"`; return o; })));
const LETRAS_DE = { titulo: ['Instrument Serif', 'Playfair Display', 'DM Serif Display', 'Fraunces', 'Alata', 'Anton', 'Bebas Neue', 'Archivo Black', 'Bricolage Grotesque', 'Poppins', 'Montserrat', 'Inter Tight', 'DM Sans'], texto: ['Instrument Sans', 'DM Sans', 'Inter Tight', 'Poppins', 'Montserrat', 'Bricolage Grotesque', 'Roboto Condensed'], mano: ['Caveat Brush', 'Caveat', 'Permanent Marker', 'Rock Salt', 'Gochi Hand', 'Covered By Your Grace'] };
function panel() {
  const c = P.clips.find(c => c.id === sel), m = marcaDe(P); $('ejemplos').hidden = !!c; const at = $('ajustes').scrollTop;
  if (!c) $('panel').replaceChildren(
    el('h2', { textContent: 'Todo el reel' }), el('label', {}, 'Nombre', el('input', { type: 'text', value: P.nombre, maxLength: 60, ...vivo(t => P.nombre = t.value), onblur: lista })), elegir('Marca', Object.entries(MARCAS).map(([k, v]) => [k, v.nombre]), P.marca, v => { P.marca = v; P.estilo = {}; }),
    ...[['Letra de los títulos', 'titulo'], ['Letra de los textos chicos', 'texto'], ['Letra a mano', 'mano']].map(([n, k]) => elegir(n, LETRAS_DE[k].map(f => [f, f, f]), m[k], v => P.estilo[k] = v)),
    el('h2', { textContent: 'Sonido' }), rango('Efectos', P, 'volumenEfectos', 0, 1, 0.01, 0.45), rango('Música', P, 'volumenMusica', 0, 1, 0.01, 0.3), el('label', { className: 'btn' }, musNombre ? 'Cambiar música: ' + musNombre : 'Agregar música', el('input', { type: 'file', accept: 'audio/*', onchange: e => ponerMusica(e.target.files[0]) })), el('p', { className: 'nota', textContent: 'Las canciones de Instagram se agregan al publicar. La música que elijas acá hay que volver a cargarla si cerrás la página.' }),
    el('h2', { textContent: 'Texto para publicar' }), el('label', {}, el('span', { className: 'oculto', textContent: 'Texto para publicar' }), el('textarea', { rows: 4, value: P.texto, placeholder: 'Se escribe solo cuando armás el reel.', ...vivo(t => P.texto = t.value) })), bot('Copiar texto', async e => { try { await navigator.clipboard.writeText(P.texto); e.target.textContent = 'Copiado'; } catch { e.target.textContent = 'Seleccionalo y copialo a mano'; } }), bot('Agregar cierre con logo', () => { cambiar(() => { const n = limpiarClip({ dur: 2.4, efecto: { tipo: 'cierre' } }, videos); P.clips.push(n); sel = n.id; }); irA(P.clips.at(-1)); }), bot('Borrar este reel', borrarReel));
  else {
    const i = P.clips.indexOf(c), v = videos[c.video], e = c.efecto[0], out = [el('h2', {}, `Escena ${i + 1}`, bot('Ver todo el reel', () => { sel = null; escenas(); panel(); manijas(); })), el('div', { className: 'fila' }, Object.assign(bot('← Antes', () => mover(c.id, i - 1)), { disabled: !i }), Object.assign(bot('Después →', () => mover(c.id, i + 2)), { disabled: i === P.clips.length - 1 }), bot('Borrar', () => { cambiar(() => { P.clips.splice(i, 1); sel = null; }); estante(); }))];
    if (v) out.push(el('p', { className: 'nota', textContent: 'Qué parte del video se usa: arrastrá los bordes.' }), recortar(c, v)); else out.push(rango('Duración', c, 'dur', 1, 6, 0.1, 2.4, seg));
    out.push(elegir('Texto en pantalla', Object.entries(TIPOS).filter(([k]) => k !== 'cierre' || !v), e?.tipo || '', k => { const viejo = frase(c); c.efecto = k ? [limpiarEfecto({ tipo: k, ...NUEVO[k], ...(viejo && k === 'editorial' && { titulo: viejo, bajada: '' }) }, videos)] : []; if (k === 'tiza' && !c.congelar) c.congelar = 1.8; if (k !== 'tiza') c.congelar = 0; delete c.fx; setTimeout(() => irA(c)); }));
    if (e?.lineas) out.push(campo('Texto (un renglón por línea)', e, 'lineas', 3), elegir('Renglón gigante', e.lineas.map((l, j) => [String(j), l || `Renglón ${j + 1}`]), String(e.grande), k => e.grande = +k), rango('Tamaño', e, 'escala', 0.5, 1, 0.01, 1), ...(e.tipo === 'gigante' ? [elegir('Fondo detrás del texto', [['si', 'Oscurecido'], ['no', 'Sin oscurecer']], e.velo ? 'si' : 'no', k => e.velo = e.sombra = k === 'si')] : []), el('div', { className: 'dos' }, color('Color del gigante', e, 'color', m.acento), color('Color del resto', e, 'color2', m.claro)));
    if (e?.tipo === 'editorial') out.push(campo('Título', e, 'titulo', 2), campo('Texto chico', e, 'bajada'), rango('Tamaño', e, 'size', 80, 200, 2, 150, x => x), color('Color', e, 'color', m.claro)); if (e?.tipo === 'paso') out.push(campo('Etiqueta', e, 'etiqueta'), campo('Texto', e, 'texto')); if (e?.tipo === 'cierre') out.push(campo('Frase', e, 'claim'), campo('Llamado', e, 'llamado'), el('p', { className: 'nota', textContent: 'Si los dejás vacíos, van los de la marca.' }));
    if (e?.tipo === 'tiza') { e.notas.forEach((n, j) => out.push(campo(e.notas.length > 1 ? `Nota ${j + 1}` : 'Nota', n, 'texto', 2), rango('Tamaño de la nota', n, 'size', 60, 170, 2, 118, x => x))); out.push(color('Color', e, 'color', '#ffffff'), rango('Segundos con la imagen quieta', c, 'congelar', 0, 4, 0.1, 1.8, seg)); if (e.trazos.length) out.push(bot('Borrar contornos', () => cambiar(() => e.trazos = []))); }
    if (e && e.tipo !== 'cierre') out.push(el('p', { className: 'nota', textContent: 'También podés arrastrar el texto sobre el video.' }));
    if (v) out.push(el('h2', { textContent: 'Encuadre' }), rango('Acercar', c, 'zoom', 1, 2.5, 0.01, 1), el('div', { className: 'dos' }, pos('Costados', c, 0), pos('Arriba y abajo', c, 1)), rango('Color', c, 'sat', 0, 1.6, 0.02, m.sat), rango('Sonido original', c, 'sonido', 0, 1, 0.01, 0));
    const s = elegir('Sonido al aparecer', Object.entries(SONIDOS), efectoDe(c), k => { c.fx = k; audio().then(a => k !== 'no' && suena(a, a.destination, sonido(k), 0, P.volumenEfectos)); }); out.push(s); $('panel').replaceChildren(...out);
  }
  $('ajustes').scrollTop = at;
}
const pos = (n, c, i) => el('label', {}, n, el('input', { type: 'range', min: 0, max: 1, step: 0.01, value: c.foco[i], ...vivo(t => c.foco[i] = +t.value) }));
function recortar(c, v) {
  const r = el('div', { className: 'recorte' }), w = el('div', { className: 'marco' }), d = el('div'), a = el('button', { type: 'button', ariaLabel: 'Inicio' }), b = el('button', { type: 'button', ariaLabel: 'Final' }), t = el('p', { className: 'nota' }); r.style.backgroundImage = `url("${tira(v)}")`; r.style.backgroundSize = '100% 100%'; w.append(d); r.append(w, a, b);
  const ver = () => { const x = c.inicio / v.dur * 100, y = (c.inicio + c.dur) / v.dur * 100; d.style.left = a.style.left = x + '%'; b.style.left = y + '%'; d.style.width = y - x + '%'; t.textContent = `De ${seg(c.inicio)} a ${seg(c.inicio + c.dur)} · dura ${seg(c.dur)}`; };
  const mueve = (ds, q) => { const f = c.inicio + c.dur; if (q === 'a') { c.inicio = lim(c.inicio + ds, 0, f - 0.3, 0); c.dur = f - c.inicio; } else if (q === 'b') c.dur = lim(c.dur + ds, 0.3, v.dur - c.inicio, 1); else c.inicio = lim(c.inicio + ds, 0, v.dur - c.dur, 0); armarTiempos(); const x = tiempos.find(x => x.c === c); ahora = q === 'b' ? x.a + c.dur - 0.04 : x.a; ultimo = null; ver(); };
  for (const [n, q] of [[a, 'a'], [b, 'b'], [d, 'd']]) { n.onpointerdown = ev => { ev.preventDefault(); ev.stopPropagation(); parar(); verReel(); foto(); let px = ev.clientX; const mv = e => { mueve((e.clientX - px) / r.clientWidth * v.dur, q); px = e.clientX; }, up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); refrescar(false); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); }; n.onkeydown = e => { const s = { ArrowLeft: -0.1, ArrowRight: 0.1 }[e.key]; if (s && q !== 'd') { e.preventDefault(); foto(); mueve(s, q); escenas(); guardar(); } }; }
  ver(); return el('div', {}, r, t);
}
async function ponerMusica(f) { if (!f) return; try { musica = await new OfflineAudioContext(2, 1, HZ).decodeAudioData(await f.arrayBuffer()); musNombre = f.name; parar(); panel(); } catch { dialogo('No pude abrir ese audio', 'Probá con un MP3.', undefined, [bot('Entendido', cerrar, 'main')]); } }

/* ---------- pedirle a Claude ---------- */
let ctl; const EJ = { cero: [], cambio: ['Que sea más corto', 'Otro gancho', 'Letra más gruesa', 'Más dibujos a mano'] };
function pedido() { const c = P.clips.length > 0; $('armar').textContent = c ? 'Cambiar el reel' : 'Armar el reel'; $('idea').placeholder = c ? 'Ej.: sacá la escena 3 y que el título diga "Así quedó"' : 'Ej.: así fue instalar pisos SPC en Miabi, que se vea el antes y el después'; $('ejemplos').replaceChildren(...(c ? EJ.cambio.map(t => bot(t, () => { $('idea').value = t; $('pedido').requestSubmit(); })) : []), ...(c ? [bot('Armar de cero', () => armar(false))] : [])); }
$('pedido').onsubmit = e => { e.preventDefault(); armar(P.clips.length > 0); }; $('parar').onclick = () => ctl?.abort();
const ERR = { not_granted: 'Para que lo arme yo, tenés que permitir que la página use Claude. Recargala y aceptá el permiso.', rate_limited: 'Llegaste al límite de uso por ahora. Probá en un rato, o pedímelo por el chat.', cancelled: 'Frenado. No cambié nada.', invalid_json: 'Me enredé con la respuesta. Tocá de nuevo el botón.' };
async function armar(cambio) {
  const dicho = $('idea').value.trim(), ids = Object.keys(videos); if (!ids.length) return $('respuesta').textContent = 'Primero subí al menos un video.'; if (cambio && !dicho) return $('respuesta').textContent = 'Contame qué querés cambiar.'; if (!sample) return $('respuesta').textContent = 'Desde acá no puedo armarlo solo. Abrí la sala en claude.ai con tu cuenta, o pedímelo por el chat.';
  parar(); ctl = new AbortController(); $('armar').disabled = true; $('parar').hidden = false; const di = t => $('respuesta').textContent = t;
  try {
    di('Mirando tus videos…'); const tope = (await sample.limits().catch(() => null))?.images?.maxCount || 0, orden = [...new Set([...P.clips.map(c => c.video).filter(Boolean), ...ids.sort((a, b) => (videos[b].creado || '').localeCompare(videos[a].creado || ''))])].slice(0, tope || 20), imgs = tope ? await Promise.all(orden.map(i => blobDe(tira(videos[i])))) : [];
    if (!cambio && dicho) P.idea = dicho; di('Armando la edición. Puede tardar un minuto…'); let r = await sample.json(pedir(P, videos, orden, cambio && dicho), { ...(imgs.length && { images: imgs }), signal: ctl.signal, cache: false, modelTier: 'complex' });
    const plan = limpiarPlan({ ...P, texto: r?.plan?.texto ?? P.texto, clips: r?.plan?.clips }, videos); if (!plan.clips.length) throw { code: 'invalid_json' };
    // los dibujos necesitan puntería: segunda mirada, con una grilla sobre el cuadro exacto
    const viejos = new Map(P.clips.map(c => [c.id, JSON.stringify(c)])), ti = tope ? plan.clips.filter(c => c.video && c.efecto[0]?.tipo === 'tiza' && viejos.get(c.id) !== JSON.stringify(c)).slice(0, tope) : [];
    if (ti.length) { di('Ubicando los dibujos sobre la imagen…'); try { const g = await Promise.all(ti.map(c => conGrilla(url(videos[c.video]), c, c.inicio + c.dur - 0.05))), a = await sample.json(`Cada imagen es el cuadro exacto de una escena, con una grilla de 0 a 1 (los números rojos marcan .1 a .9 en x arriba y en y a la izquierda). Corregí las posiciones de estos dibujos para que los trazos sigan el objeto que nombra la nota, la punta de la flecha lo toque y la nota quede en una zona lisa sin tapar lo importante ni salirse (ancho de la nota: unos 0.06 por letra). Si un contorno no se puede ubicar bien, dejá "trazos" vacío. Elegí "color" "#2B2A29" si el fondo es claro o "#FFFFFF" si es oscuro.\n\n${ti.map((c, i) => `Imagen ${i + 1}: ${JSON.stringify(c.efecto[0])}`).join('\n')}\n\nRespondé solo con un array JSON con un efecto por imagen, en el mismo orden y con la misma forma.`, { images: g, signal: ctl.signal, cache: false, modelTier: 'complex' }); if (Array.isArray(a)) ti.forEach((c, i) => { const e = limpiarEfecto({ ...a[i], tipo: 'tiza' }, videos); if (e?.notas.length) c.efecto = [e]; }); } catch (e) { if (e.code === 'cancelled') throw e; console.warn(e); } }
    foto(); P = plan; sel = null; $('idea').value = ''; refrescar(); estante(); di(txt(r.mensaje, 400) || 'Listo.'); ahora = 0; tocar().catch(() => {});
  } catch (e) { console.warn(e); di(ERR[e.code] || 'No pude armarlo esta vez. Probá de nuevo, o pedímelo por el chat.'); } finally { $('armar').disabled = false; $('parar').hidden = true; pedido(); }
}

/* ---------- reels ---------- */
function lista() { const ids = Object.keys(proyectos).sort((a, b) => (proyectos[b].cambiado || '').localeCompare(proyectos[a].cambiado || '')); $('proyectos').replaceChildren(...ids.map(i => el('option', { value: i, textContent: (i === pid ? P : proyectos[i]).nombre, selected: i === pid }))); }
function abrir(id) { parar(); verReel(); pid = id; P = limpiarPlan(proyectos[id], videos); hist = []; $('deshacer').disabled = true; sel = null; ahora = P.clips[0]?.efecto.length ? Math.min(largo(P.clips[0]) - 0.05, entra(P.clips[0]) + fin(P.clips[0].efecto)) : 0; /* que se vea el gancho ya puesto */ ultimo = null; $('idea').value = P.clips.length ? '' : P.idea; $('respuesta').textContent = ''; armarTiempos(); lista(); escenas(); estante(); panel(); pedido(); manijas(); try { localStorage.setItem('sala:ultimo', id); } catch { /* sin memoria local */ } }
$('proyectos').onchange = e => { guardarYa(); abrir(e.target.value); }; function guardarYa() { if (pid) { clearTimeout(gT); const id = pid, d = { ...JSON.parse(JSON.stringify(P)), cambiado: proyectos[id]?.cambiado || new Date().toISOString() }; proyectos[id] = d; cola = cola.then(() => db?.doc('proyectos/' + id).set(d)).catch(console.warn); } }
function crear() { const id = azar() + azar(); proyectos[id] = { nombre: 'Reel del ' + new Date().toLocaleDateString('es-AR', { day: 'numeric', month: 'long' }), marca: P.marca, cambiado: new Date().toISOString(), clips: [] }; abrir(id); guardar(true); } $('nuevo').onclick = () => { guardarYa(); crear(); $('idea').focus(); };
async function borrarReel() { if (!await pregunta('¿Borrar este reel?', `Se borra "${P.nombre}". Tus videos quedan guardados.`, 'Borrar')) return; clearTimeout(gT); const id = pid; delete proyectos[id]; pid = null; cola = cola.then(() => db?.doc('proyectos/' + id).delete()).catch(console.warn); const o = Object.keys(proyectos)[0]; o ? abrir(o) : crear(); }

/* ---------- descarga ---------- */
let exportando = false; $('bajar').onclick = async () => {
  parar(); verReel(); let fuera = false; exportando = true; const t0 = performance.now(); dialogo('Creando tu reel', 'Preparando…', 0, [bot('Cancelar', () => fuera = true)]);
  try {
    for (const c of P.clips) c.efecto.forEach(conImagenes); for (let i = 0; i < 40 && Object.values(cuadros).includes(''); i++) await new Promise(r => setTimeout(r, 100));
    const m = marcaDe(P), css = deMarca(m).map(f => LETRAS[f] || '').join('') + $('base').textContent, ser = new XMLSerializer(); ultimo = null; let llave = null, texto = null;
    const dibujo = async (c, q) => { const k = pintar(c, q); if (k !== llave) { llave = k; texto = k ? `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920"><foreignObject width="1080" height="1920"><style xmlns="http://www.w3.org/1999/xhtml">${css}</style>${ser.serializeToString($('r'))}</foreignObject></svg>` : null; } return texto; };
    const { blob, cod } = await exportar({ plan: P, urls: urls(), musica, dibujo, frenado: () => fuera, avisar: p => { $('dp').value = p; if (p > 0.04) $('dm').textContent = `${Math.round(p * 100)} % · faltan ${Math.ceil((performance.now() - t0) / p * (1 - p) / 1000)} segundos`; } });
    const nombre = (P.nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'reel') + '.mp4', nota = `1080 × 1920, sin marca de agua.${cod === 'opus' ? ' Ojo: este navegador no pudo crear el audio que prefiere Instagram. Si no se escucha, descargalo desde Chrome en Windows o Mac.' : ''}`;
    const g = bot('Guardar MP4', async () => { try { if (descargas) { await descargas.save({ filename: nombre, data: blob }); $('dm').textContent = 'Listo, quedó en tus descargas.'; } else { const a = el('a', { href: URL.createObjectURL(blob), download: nombre }); a.click(); } } catch (e) { $('dm').textContent = e.code === 'host_unavailable' ? 'Esta app no puede guardar videos. Abrí la sala en Chrome, en la computadora.' : 'No se guardó. Tocá "Guardar MP4" otra vez y aceptá la descarga.'; } }, 'main'); dialogo('Tu reel está listo', nota, undefined, [bot('Seguir editando', cerrar), g]);
  } catch (e) { if (e.name === 'AbortError') cerrar(); else { console.error(e); dialogo('No pude crear el video', e.message, undefined, [bot('Entendido', cerrar, 'main')]); } } exportando = false; ultimo = null;
};

/* ---------- arranque ---------- */
document.querySelectorAll('#solapas button').forEach(b => b.onclick = () => { document.body.dataset.s = b.dataset.s; document.querySelectorAll('#solapas button').forEach(x => x.ariaCurrent = x === b); scrollTo(0, 0); }); document.body.dataset.s = 'reel';
addEventListener('keydown', e => { if (/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName) || $('dlg').open) return; if (e.key === ' ') { e.preventDefault(); $('play').click(); } if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); $('deshacer').click(); } });
document.head.append(el('style', { textContent: Object.values(LETRAS).join('') })); bucle(); armarTiempos(); estante(); escenas(); panel(); pedido();
(async () => {
  $('estado').textContent = 'Abriendo…'; for (const [k, m] of Object.entries(MARCAS)) blobDe(m.logo).then(aURI).then(u => { logos[k] = u; ultimo = null; }).catch(console.warn); Promise.all([...document.fonts].map(f => f.load())).then(() => ultimo = null).catch(() => {});
  const usa = n => Promise.resolve(window.claude?.use?.(n)).catch(() => null); [db, assets, sample, descargas] = await Promise.all(['db', 'assets', 'sample', 'downloads'].map(usa));
  try { if (!db) throw 0; const [m, p] = await Promise.all([db.collection('material').get(), db.collection('proyectos').get()]); m.docs.forEach(d => videos[d.id] = { ...d.data() }); p.docs.forEach(d => proyectos[d.id] = { ...d.data() }); listo = true; $('estado').textContent = ''; } catch (e) { console.warn(e); $('estado').textContent = 'No pude abrir lo guardado. Recargá la página.'; }
  let u; try { u = localStorage.getItem('sala:ultimo'); } catch { /* sin memoria local */ } const ids = Object.keys(proyectos).sort((a, b) => (proyectos[b].cambiado || '').localeCompare(proyectos[a].cambiado || '')); if (!listo) return; ids.length ? abrir(proyectos[u] ? u : ids[0]) : crear();
})();
}
