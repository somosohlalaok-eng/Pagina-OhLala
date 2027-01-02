// El plan del reel: qué puede tener, cómo se limpia y cómo se le pide a Claude. Nada de pantalla.
const TIPOS = { '': 'Sin texto', gigante: 'Palabra gigante', editorial: 'Título elegante', tiza: 'Dibujo a mano', tarjetas: 'Tarjetas que caen', paso: 'Paso a paso', cierre: 'Cierre con logo' };
const azar = () => Math.random().toString(36).slice(2, 10), lim = (v, a, b, d) => Number.isFinite(+v) && v !== null && v !== '' ? Math.min(b, Math.max(a, +v)) : d;
const txt = (s, n = 90) => String(s ?? '').slice(0, n), col = c => /^#[0-9a-f]{6}$/i.test(c) ? c : undefined, punto = p => Array.isArray(p) ? [lim(p[0], 0, 1, 0.5), lim(p[1], 0, 1, 0.5)] : [0.5, 0.5];
const oscuro = c => !!col(c) && [1, 3, 5].reduce((a, i) => a + parseInt(c.slice(i, i + 2), 16), 0) < 330;
// Todo lo que llega de Claude o del guardado pasa por acá antes de dibujarse.
function limpiarEfecto(e, videos) {
  if (!e || !TIPOS[e.tipo]) return null; const o = { tipo: e.tipo };
  if (e.tipo === 'gigante' || e.tipo === 'tarjetas') {
    o.lineas = (Array.isArray(e.lineas) ? e.lineas : ['Tu título']).slice(0, 5).map(l => txt(l, 40)); o.grande = Math.round(lim(e.grande, 0, o.lineas.length - 1, Math.min(1, o.lineas.length - 1)));
    o.y = lim(e.y, 0.1, 0.7, e.tipo === 'tarjetas' ? 0.5 : 0.52); o.escala = lim(e.escala, 0.5, 1, 1); o.chico = lim(e.chico, 50, 130, 84); o.alinear = ['left', 'center', 'escalera'].includes(e.alinear) ? e.alinear : 'center'; o.velo = e.tipo === 'gigante' && (e.velo ?? !oscuro(e.color2 || e.color)); o.sombra = e.sombra !== false; o.color = col(e.color); o.color2 = col(e.color2);
    if (e.tipo === 'tarjetas') o.cuadros = (Array.isArray(e.cuadros) ? e.cuadros : []).map(String).filter(c => videos[c.split('@')[0]]).slice(0, 3);
  }
  if (e.tipo === 'editorial') Object.assign(o, { titulo: txt(e.titulo), bajada: txt(e.bajada, 120), y: lim(e.y, 0.1, 0.7, 0.5), size: lim(e.size, 80, 200, 150), color: col(e.color), alinear: e.alinear === 'center' ? 'center' : 'left', sombra: e.sombra !== false });
  if (e.tipo === 'paso') Object.assign(o, { etiqueta: txt(e.etiqueta, 40), texto: txt(e.texto, 70), y: lim(e.y, 0.1, 0.68, 0.64) });
  if (e.tipo === 'cierre') Object.assign(o, { claim: txt(e.claim, 60), llamado: txt(e.llamado, 50) });
  if (e.tipo === 'tiza') {
    o.color = col(e.color); o.trazos = (Array.isArray(e.trazos) ? e.trazos : []).slice(0, 4).map(t => ({ puntos: (Array.isArray(t?.puntos) ? t.puntos : []).slice(0, 12).map(punto), cerrar: !!t?.cerrar })).filter(t => t.puntos.length > 1);
    o.notas = (Array.isArray(e.notas) ? e.notas : []).slice(0, 3).map(n => ({ texto: txt(n?.texto, 60), en: punto(n?.en), size: lim(n?.size, 60, 170, 118), ...(Array.isArray(n?.flecha) && n.flecha.length === 3 && { flecha: n.flecha.map(punto) }) }));
  }
  return JSON.parse(JSON.stringify(o));
}
function limpiarClip(c, videos) {
  const v = videos[c?.video], efecto = [].concat(c?.efecto || []).map(e => limpiarEfecto(e, videos)).filter(Boolean).slice(0, 2); if (!v && !efecto.some(e => e.tipo === 'cierre')) return null;
  const inicio = v ? lim(c.inicio, 0, Math.max(0, v.dur - 0.3), 0) : 0, o = { id: txt(c.id || azar(), 12), inicio, dur: lim(c.dur, 0.3, v ? Math.max(0.3, v.dur - inicio) : 6, v ? Math.min(2.5, v.dur - inicio) : 2.4), congelar: lim(c.congelar, 0, 5, 0), zoom: lim(c.zoom, 1, 2.5, 1), foco: punto(c.foco), sonido: lim(c.sonido, 0, 1, 0), efecto };
  if (v) o.video = c.video; if (Number.isFinite(c.sat)) o.sat = lim(c.sat, 0, 1.6, 1); if (SONIDOS[c.fx]) o.fx = c.fx; return o;
}
function limpiarPlan(p, videos) {
  const marca = MARCAS[p?.marca] ? p.marca : 'ohlala', e = p?.estilo || {}, estilo = {}; for (const k of ['titulo', 'texto', 'mano']) if (FUENTES[e[k]]) estilo[k] = e[k];
  return { nombre: txt(p?.nombre || 'Reel sin nombre', 60), marca, estilo, idea: txt(p?.idea, 1500), texto: txt(p?.texto, 2200), volumenEfectos: lim(p?.volumenEfectos, 0, 1, 0.45), volumenMusica: lim(p?.volumenMusica, 0, 1, 0.3), clips: (Array.isArray(p?.clips) ? p.clips : []).slice(0, 30).map(c => limpiarClip(c, videos)).filter(Boolean) };
}
const NUEVO = { gigante: { lineas: ['Una frase', 'GRANDE', 'para frenar'], grande: 1 }, editorial: { titulo: 'Una pregunta *así*', bajada: 'Y una línea que la explica.' }, paso: { etiqueta: 'Paso 1', texto: 'Qué se hace acá.' }, cierre: {}, tarjetas: { lineas: ['De la obra', 'al detalle'], grande: 1 }, tiza: { notas: [{ texto: 'Mirá\nesto', en: [0.1, 0.16], flecha: [[0.4, 0.28], [0.6, 0.35], [0.55, 0.5]] }] } };
const largo = c => c.dur + (c.congelar || 0), entra = c => c.efecto[0]?.tipo === 'tiza' && c.congelar ? c.dur : 0;
const marcaDe = p => { const m = { ...MARCAS[p.marca], ...p.estilo }; m.peso = FUENTES[m.titulo]?.[0] || 400; return m; };

const GUIA = `Sos editora de reels de Instagram, con criterio de directora creativa. Armás el plan de edición de un reel vertical de 9:16 con los videos que se ven en las imágenes. Cada imagen es una tira de 10 cuadros de un video, de izquierda a derecha, repartidos parejo en su duración.

Criterio:
- Contá UNA historia con la idea que te dan: gancho, desarrollo, resultado, cierre. Entre 12 y 25 segundos en total, escenas de 1 a 3,5 segundos. No hace falta usar todos los videos; podés usar dos partes de uno.
- Elegí de cada video el tramo donde pasa algo. "inicio" y "dur" en segundos, sin pasarte de la duración del video.
- La primera escena lleva el gancho: la toma con más acción y una frase corta que se entiende sin sonido. Nada de saludos.
- Escribí en español rioplatense, de vos, claro y corto. Sin emojis, sin promesas, sin inventar datos, precios, medidas ni nombres que no te dieron. Describí solo lo que se ve o lo que dice la idea.
- Textos visibles entre el 13 % y el 78 % de la altura. No tapes caras ni la acción principal.
- Un solo estilo protagonista por reel; no mezcles más de tres tipos.
- Si se ve la cara de alguien que trabaja y no es quien habla, preferí otra toma o acercá el encuadre.

Tipos de "efecto":
- gigante: {"tipo":"gigante","lineas":["Así fue instalar","pisos SPC","en Miabi"],"grande":1,"y":0.52} 2 a 4 renglones cortos y uno enorme ("grande" es su posición desde 0). y = altura donde empieza (0 arriba, 1 abajo). Detrás va un velo oscuro; sobre una zona lisa y clara sacalo con "velo":false,"sombra":false,"color":"#2B2A29","color2":"#2B2A29".
- editorial: {"tipo":"editorial","titulo":"¿Cómo lo *hiciste?*","bajada":"Una línea chica","y":0.5} Los asteriscos destacan una palabra.
- tiza: {"tipo":"tiza","color":"#2B2A29","trazos":[{"puntos":[[0.2,0.5],[0.8,0.55]],"cerrar":false}],"notas":[{"texto":"Se prueba\\nla esquina","en":[0.08,0.15],"flecha":[[0.4,0.28],[0.6,0.36],[0.55,0.48]]}]} Dibujo a mano sobre la imagen detenida: usalo con "congelar" entre 1.6 y 2.2. Posiciones [x,y] de 0 a 1. flecha = salida, curva, punta. Color oscuro sobre fondos claros, "#FFFFFF" sobre oscuros. Nota de 1 a 4 palabras, en una zona vacía. Ideal para obras, productos y procesos.
- tarjetas: {"tipo":"tarjetas","cuadros":["ID@1.5","ID@0.5","ID@2"],"lineas":["De la obra","al detalle"],"grande":1} Tres cuadros de los videos (ID@segundo) que caen arriba y un título abajo.
- paso: {"tipo":"paso","etiqueta":"01 · Ajuste","texto":"Se corrige a mano."}
- cierre: {"tipo":"cierre","claim":"…","llamado":"Escribinos por WhatsApp →"} Pantalla con el logo, sin "video", dur 2.4. Siempre la última, una sola.

Cada escena: {"video":"ID","inicio":0,"dur":2.5,"congelar":0,"zoom":1,"foco":[0.5,0.5],"sonido":0,"efecto":{…}}. zoom de 1 a 1.6; foco es hacia dónde se acerca. sonido de 0 a 1 es el audio original: dejalo en 0 salvo que sea una herramienta o un ambiente claro. "fx" opcional: aire, lapiz, golpe, pop, clic, brillo o no.

Respondé solo con JSON: {"mensaje":"una o dos frases contándole a la dueña qué armaste o cambiaste","plan":{"texto":"texto para publicar en Instagram, con un cierre que invite a escribir","clips":[…]}}`;
function pedir(p, videos, orden, cambio) {
  const lista = orden.map((id, i) => `Imagen ${i + 1}: video ${id}, "${videos[id].nombre}", dura ${videos[id].dur.toFixed(1)} s`).join('\n'), m = MARCAS[p.marca];
  return `${GUIA}\n\nMarca: ${m.nombre}. ${m.voz}\n\nVideos:\n${lista}\n\n` + (cambio ? `Plan actual:\n${JSON.stringify({ texto: p.texto, clips: p.clips })}\n\nPedido de cambio: """${cambio}"""\nDevolvé el plan completo con ese cambio y dejá igual todo lo demás, incluidos los "id".` : `Idea: """${p.idea || 'Sin idea escrita: proponé la mejor historia que cuenten estas tomas.'}"""`);
}
if (typeof module !== 'undefined') module.exports = { limpiarPlan, limpiarClip, limpiarEfecto, pedir, largo, entra, TIPOS };
