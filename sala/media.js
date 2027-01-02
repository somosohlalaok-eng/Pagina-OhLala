// Videos: preparar los que se suben, sacar cuadros y exportar el reel.
const FPS = 30, HZ = 48000, lienzo = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
let _mb; const mb = () => _mb ??= import('https://cdn.jsdelivr.net/npm/mediabunny@1.66.8/dist/bundles/mediabunny.min.mjs').catch(e => { _mb = null; throw new Error('No pude cargar el motor de video. Revisá internet.'); });
const blobDe = async u => { const r = await fetch(u); if (!r.ok) throw new Error('No encontré uno de los videos guardados.'); return r.blob(); };
const aURI = b => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); });

// Pasa cualquier video de celular a un MP4 liviano que abre en todos lados, y arma su tira de 10 cuadros.
async function preparar(file, avisar) {
  const M = await mb(), ent = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS }); let v; try { v = await ent.getPrimaryVideoTrack(); } catch { /* formato desconocido */ }
  if (!v) throw new Error('No es un video que pueda abrir.');
  if (!await v.canDecode()) throw new Error('Este navegador no puede leer ese formato. En el iPhone: Ajustes > Cámara > Formatos > "El más compatible". O mandámelo por el chat y lo cargo yo.');
  const ini = await v.getFirstTimestamp(), dur = await v.computeDuration() - ini, w0 = await v.getDisplayWidth(), h0 = await v.getDisplayHeight(); if (dur > 240) throw new Error('Dura más de 4 minutos. Cortalo antes de subirlo.');
  const k = Math.min(1, 1080 / Math.min(w0, h0)), w = Math.round(w0 * k / 2) * 2, h = Math.round(h0 * k / 2) * 2, cv = lienzo(w, h), g = cv.getContext('2d');
  const tira = lienzo(1350, 240), tg = tira.getContext('2d'); let hecho = 0;
  if (!await M.canEncodeVideo('avc', { width: w, height: h })) throw new Error('Este navegador no puede preparar videos. Probá con Chrome en la computadora.');
  const sal = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new M.BufferTarget() }), vs = new M.CanvasSource(cv, { codec: 'avc', bitrate: Math.min(9e6, 29 * 8e6 / dur - 2e5), keyFrameInterval: 0.5 }); sal.addVideoTrack(vs);
  const a = await ent.getPrimaryAudioTrack().catch(() => null), cod = a && await a.canDecode() && await M.getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: a.numberOfChannels, sampleRate: a.sampleRate }).catch(() => null), as = cod && new M.AudioBufferSource({ codec: cod, bitrate: 128e3 }); if (as) sal.addAudioTrack(as);
  await sal.start();
  const audio = as && (async () => { for await (const { buffer } of new M.AudioBufferSink(a).buffers()) await as.add(buffer); as.close(); })(); audio?.catch(() => {});
  let ult = -1;
  for await (const f of new M.VideoSampleSink(v).samples()) {
    const t = Math.max(0, f.timestamp - ini); if (t - ult < 1 / 31) { f.close(); continue; } // nunca más de 30 cuadros por segundo
    ult = t; f.draw(g, 0, 0, w, h); f.close(); while (hecho < 10 && t >= (hecho + 0.5) / 10 * dur - 0.02) celda(tg, cv, w, h, hecho++);
    await vs.add(t, 1 / 30); avisar(t / dur);
  }
  while (hecho < 10) celda(tg, cv, w, h, hecho++);
  vs.close(); await audio; await sal.finalize();
  return { video: new Blob([sal.target.buffer], { type: 'video/mp4' }), tira: await new Promise(r => tira.toBlob(r, 'image/jpeg', 0.8)), dur: Math.max(0.3, ult), w, h };
}
function celda(g, img, w, h, i) { const k = Math.max(135 / w, 240 / h); g.save(); g.beginPath(); g.rect(i * 135, 0, 135, 240); g.clip(); g.drawImage(img, i * 135 + (135 - w * k) / 2, (240 - h * k) / 2, w * k, h * k); g.restore(); }

// Un cuadro suelto de un video, para las tarjetas y para mostrárselo a Claude con una grilla.
async function cuadro(url, t, ancho = 540) {
  const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', src: url });
  await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('No pude leer un cuadro del video.')); v.load(); }); await new Promise(ok => { v.onseeked = ok; v.currentTime = Math.max(0.01, Math.min(t, v.duration - 0.05)); });
  const c = lienzo(ancho, Math.round(ancho * v.videoHeight / v.videoWidth)); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); v.removeAttribute('src'); v.load(); return c;
}
function recorte(c, w, h) { const k = Math.max(1080 / w, 1920 / h) * c.zoom, dw = w * k, dh = h * k, base = Math.max(1080 / w, 1920 / h); // primero cubre el cuadro, después acerca hacia el foco
  const x0 = (1080 - w * base) / 2, y0 = (1920 - h * base) / 2, fx = c.foco[0] * 1080, fy = c.foco[1] * 1920; return [fx + (x0 - fx) * c.zoom, fy + (y0 - fy) * c.zoom, dw, dh]; }
async function conGrilla(url, c, t) {
  const f = await cuadro(url, t, 720), o = lienzo(540, 960), g = o.getContext('2d'); g.scale(0.5, 0.5); g.drawImage(f, ...recorte(c, f.width, f.height)); g.font = '700 34px sans-serif'; g.textBaseline = 'top';
  for (let i = 1; i < 10; i++) { g.fillStyle = 'rgba(255,0,80,.75)'; g.fillRect(i * 108 - 1.5, 0, 3, 1920); g.fillRect(0, i * 192 - 1.5, 1080, 3); g.fillStyle = '#fff'; g.fillRect(i * 108 + 3, 3, 56, 38); g.fillRect(3, i * 192 + 3, 56, 38); g.fillStyle = '#c00040'; g.fillText('.' + i, i * 108 + 12, 5); g.fillText('.' + i, 12, i * 192 + 5); }
  return new Promise(r => o.toBlob(r, 'image/jpeg', 0.85));
}

/* ---------- sonido: lo mismo para escuchar y para descargar ---------- */
const efectoDe = c => c.fx ?? SONIDO_DE[c.efecto[0]?.tipo] ?? 'no';
function suena(ctx, dest, x, a, vol) { const b = ctx.createBuffer(1, x.length, HZ); b.copyToChannel(x, 0); const n = ctx.createBufferSource(), g = ctx.createGain(); n.buffer = b; g.gain.value = vol; n.connect(g).connect(dest); n.start(a); return n; }
function sonar(ctx, dest, plan, musica, desde, cuando) {
  const ns = []; let t = 0; for (const c of plan.clips) { const n = efectoDe(c), a = t + entra(c) - desde; if (n !== 'no' && a > -0.05) ns.push(suena(ctx, dest, sonido(n), cuando + Math.max(0, a), plan.volumenEfectos)); t += largo(c); }
  if (musica && t > desde) { const n = ctx.createBufferSource(), g = ctx.createGain(), q = t - desde; n.buffer = musica; n.loop = true; g.gain.setValueAtTime(plan.volumenMusica, cuando); g.gain.setValueAtTime(plan.volumenMusica, cuando + Math.max(0, q - 1)); g.gain.linearRampToValueAtTime(0, cuando + q); n.connect(g).connect(dest); n.start(cuando, desde % musica.duration, q); ns.push(n); }
  return ns;
}

async function exportar({ plan, urls, musica, dibujo, avisar, frenado }) {
  const M = await mb(), marca = marcaDe(plan); if (!await M.canEncodeVideo('avc', { width: 1080, height: 1920 })) throw new Error('Este navegador no puede crear MP4. Abrí la sala en Chrome, en la computadora.');
  const cv = lienzo(1080, 1920), g = cv.getContext('2d'), total = plan.clips.reduce((a, c) => a + largo(c), 0), N = Math.round(total * FPS), pistas = {};
  const oc = new OfflineAudioContext(2, Math.ceil(total * HZ), HZ), lim_ = oc.createDynamicsCompressor(); lim_.threshold.value = -3; lim_.ratio.value = 20; lim_.attack.value = 0.002; lim_.connect(oc.destination); sonar(oc, lim_, plan, musica, 0, 0);
  let t0 = 0; for (const c of plan.clips) {
    if (c.video && !pistas[c.video]) { const b = await blobDe(urls[c.video]); pistas[c.video] = { b, v: await new M.Input({ source: new M.BlobSource(b), formats: M.ALL_FORMATS }).getPrimaryVideoTrack() }; }
    if (c.video && c.sonido > 0) try { const p = pistas[c.video], a = p.a ??= await oc.decodeAudioData(await p.b.arrayBuffer()), n = oc.createBufferSource(), ga = oc.createGain(); n.buffer = a; ga.gain.setValueAtTime(c.sonido, t0); ga.gain.setValueAtTime(c.sonido, t0 + Math.max(0, c.dur - 0.25)); ga.gain.linearRampToValueAtTime(0, t0 + c.dur); n.connect(ga).connect(lim_); n.start(t0, c.inicio, c.dur); } catch (e) { console.warn('video sin sonido', e); }
    t0 += largo(c);
  }
  const son = await oc.startRendering(), cod = await M.getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: 2, sampleRate: HZ });
  const out = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new M.BufferTarget() }), vs = new M.CanvasSource(cv, { codec: 'avc', bitrate: 12e6, keyFrameInterval: 2 }), as = new M.AudioBufferSource({ codec: cod, bitrate: 192e3 }); out.addVideoTrack(vs, { frameRate: FPS }); out.addAudioTrack(as);
  let it; try {
    await out.start(); const mand = as.add(son).then(() => as.close()); mand.catch(() => {}); let i = 0, fin_ = 0;
    for (const [ci, c] of plan.clips.entries()) {
      const ini = fin_; fin_ += largo(c); const hasta = ci === plan.clips.length - 1 ? N : Math.round(fin_ * FPS), fondo = lienzo(1080, 1920), fg = fondo.getContext('2d'); let previo = null, capa = null;
      const ts = []; for (let j = i; j < hasta && j / FPS - ini < c.dur; j++) ts.push(c.inicio + j / FPS - ini + 0.001); it = c.video && new M.VideoSampleSink(pistas[c.video].v).samplesAtTimestamps(ts); let quedan = ts.length;
      fg.fillStyle = marca.oscuro; fg.fillRect(0, 0, 1080, 1920); fg.filter = `saturate(${c.sat ?? marca.sat}) contrast(1.02)`;
      for (; i < hasta; i++) {
        if (frenado()) throw new DOMException('', 'AbortError');
        if (it && quedan-- > 0) { const { value: f } = await it.next(); if (f) { f.draw(fg, ...recorte(c, f.displayWidth, f.displayHeight)); f.close(); } }
        g.drawImage(fondo, 0, 0); const d = await dibujo(c, i / FPS - ini, previo); if (d !== previo) { previo = d; capa = null; if (d) { const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(d); await im.decode(); capa = lienzo(1080, 1920); capa.getContext('2d').drawImage(im, 0, 0); } }
        if (capa) g.drawImage(capa, 0, 0); await vs.add(i / FPS, 1 / FPS); avisar((i + 1) / N);
      }
      await it?.return(); it = null;
    }
    vs.close(); await mand; await out.finalize();
  } catch (e) { await it?.return().catch(() => {}); await out.cancel().catch(() => {}); throw e; }
  return { blob: new Blob([out.target.buffer], { type: 'video/mp4' }), cod };
}
