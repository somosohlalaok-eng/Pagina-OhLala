#!/usr/bin/env node
// node reel.cjs plan.json [--guia | --retocar]   Arma el reel del plan.
// --guia: solo una hoja con grilla para ubicar trazos. --retocar: una página para cambiar letras, textos y sonidos.
// --retocar --web: lo mismo en una carpeta con archivos separados, para publicarla como artifact privado.
const { chromium } = require('playwright'), { execFile } = require('child_process'), fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const { SONIDO_DE, sonido } = require('./sonidos.js');
const plan = JSON.parse(fs.readFileSync(process.argv[2])), dir = path.dirname(path.resolve(process.argv[2])), guia = process.argv.includes('--guia'), at = f => path.resolve(dir, f);
const m = { ...JSON.parse(fs.readFileSync(path.join(__dirname, 'marcas.json')))[plan.marca], ...plan.estilo }, tmp = path.join(dir, '.trabajo'); fs.mkdirSync(tmp, { recursive: true });
const run = (bin, a) => new Promise((ok, no) => execFile(bin, a, { maxBuffer: 1e8 }, (e, o, err) => e ? no(new Error(err.slice(-1500) || e)) : ok(o.trim()))), ff = (...a) => run('ffmpeg', ['-y', '-v', 'error', ...a.map(String)]);
const pool = async (list, n, f) => { const q = [...list.entries()]; await Promise.all(Array.from({ length: n }, async () => { for (let x; x = q.shift();) await f(x[1], x[0]); })); };
// cada parte se guarda con la huella de su receta: al cambiar un texto solo se rehace ese clip
const motor = ['efectos.html', 'efectos.js', 'reel.cjs'].map(f => fs.readFileSync(path.join(__dirname, f))).join(''), huella = (...x) => require('crypto').createHash('sha1').update(motor + JSON.stringify(x)).digest('hex').slice(0, 12);
const base = c => c.video && path.join(tmp, `b${huella(at(c.video), fs.statSync(at(c.video)).mtimeMs, c.inicio, c.dur, c.congelar, c.zoom, c.foco, c.sat ?? m.sat)}.mp4`);
// Una sola página con el video limpio adentro: los textos se dibujan encima y se pueden cambiar.
async function retocar(C, aud, t) {
  const limpio = path.join(tmp, 'limpio.mp4'), f = C.map((c, i) => `[${i}:v]setsar=1,fps=30[v${i}]`); f.push(C.map((_, i) => `[v${i}]`).join('') + `concat=n=${C.length}[v]`, `anullsrc=r=48000:cl=stereo,atrim=0:${t}[z]`);
  aud.forEach(([c, s], i) => f.push(`[${C.length + i}:a:0]atrim=0:${c.dur},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,volume=${c.sonido},afade=t=out:st=${Math.max(0, c.dur - 0.5)}:d=0.5,adelay=${Math.round(s * 1000)}:all=1[a${i}]`));
  f.push(`[z]${aud.map((_, i) => `[a${i}]`).join('')}amix=inputs=${1 + aud.length}:duration=first:normalize=0[s]`);
  await ff(...C.flatMap(c => c.video ? ['-i', base(c)] : ['-f', 'lavfi', '-t', c.dur, '-i', `color=${m.oscuro.replace('#', '0x')}:s=1080x1920:r=30`]), ...aud.flatMap(([c]) => ['-ss', c.inicio || 0, '-i', at(c.video)]), '-filter_complex', f.join(';'), '-map', '[v]', '-map', '[s]', '-t', t, '-c:v', 'libx264', '-crf', 19, '-maxrate', '9M', '-bufsize', '14M', '-g', 15, '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', limpio);
  const uri = f => `data:${{ '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4' }[path.extname(f).toLowerCase()]};base64,${fs.readFileSync(f).toString('base64')}`, leer = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
  const clips = C.map(c => ({ dur: c.dur + (c.congelar || 0), desde: c.desde || 0, fx: c.fx, efecto: [].concat(c.efecto || []).map(e => ({ ...e, ...(e.logo && { logo: uri(require('url').fileURLToPath(e.logo)) }), ...(e.imagenes && { imagenes: e.imagenes.map(u => uri(require('url').fileURLToPath(u))) }) })) }));
  const datos = JSON.stringify({ id: path.basename(plan.salida, '.mp4'), marca: m, volumenEfectos: plan.volumenEfectos ?? 0.45, clips }).replace(/</g, '\\u003c'), out = at(plan.salida.replace(/\.mp4$/, '-retocar.html'));
  // cada letra con sus archivos adentro (solo el alfabeto latino), así la página no depende de pedirlas a otro sitio
  const fuentes = new Function(leer('efectos.js').split('const deMarca')[0] + 'return{FUENTES,urlFuentes}')(), curl = (...a) => run('curl', ['-sfL', '--retry', '2', ...a]), letras = {};
  await pool(Object.keys(fuentes.FUENTES), 6, async n => {
    const c = path.join(require('os').tmpdir(), 'letra-' + n.replace(/ /g, '') + '.css'); if (fs.existsSync(c)) return letras[n] = fs.readFileSync(c, 'utf8');
    const css = await curl('-A', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', fuentes.urlFuentes([n])); let out = '';
    for (const x of css.split('@font-face').slice(1)) { const b = x.slice(0, x.indexOf('}') + 1); if (!b.includes('U+0000-00FF')) continue; const u = /https:[^)]+/.exec(b)[0], f = c + '.woff2'; await curl('-o', f, u); out += '@font-face' + b.replace(u, 'data:font/woff2;base64,' + fs.readFileSync(f).toString('base64')); }
    if (!out) throw new Error('No pude bajar la letra ' + n); fs.writeFileSync(c, out); letras[n] = out;
  });
  const guion = 'const LETRAS=' + JSON.stringify(letras) + ';', web = process.argv.includes('--web');
  const partes = { '<!--LETRAS-->': web ? '<script src="letras.js"></script>' : `<script>${guion}</script>`, '/*EFECTOS*/': leer('efectos.js'), '/*SONIDOS*/': leer('sonidos.js'), '/*DATOS*/': `const PLAN=${datos};`, 'VIDEO_LIMPIO': web ? 'video.mp4' : uri(limpio) }, pagina = leer('retocar.html').replace(/\/\*(EFECTOS|SONIDOS|DATOS)\*\/|VIDEO_LIMPIO|<!--LETRAS-->/g, k => partes[k]);
  if (web) { const d = out.replace(/\.html$/, ''); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(d + '/index.html', pagina); fs.writeFileSync(d + '/letras.js', guion); fs.copyFileSync(limpio, d + '/video.mp4'); return console.log(d, fs.readdirSync(d).map(f => f + ' ' + (fs.statSync(d + '/' + f).size / 1e6).toFixed(1) + ' MB').join(', ')); }
  fs.writeFileSync(out, pagina); console.log(`${out} · ${(fs.statSync(out).size / 1e6).toFixed(0)} MB`);
}
const X264 = ['-c:v', 'libx264', '-crf', 15, '-preset', 'veryfast', '-pix_fmt', 'yuv420p'];
async function clip(c) {
  const out = base(c), dur = c.dur + (c.congelar || 0); if (!out || fs.existsSync(out)) return;
  const [cc, tr] = (await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=color_transfer', '-of', 'default=nw=1:nk=1', at(c.video)])).split('\n').concat('');
  // el iPhone graba en HDR: sin esta conversión los colores salen lavados
  const hdr = /arib-std-b67|smpte2084/.test(cc + tr) ? 'zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=mobius:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p,' : '', z = c.zoom || 1, [x, y] = c.foco || [0.5, 0.5];
  await ff('-threads', 2, '-ss', c.inicio || 0, '-t', c.dur, '-i', at(c.video), '-an', '-vf', `fps=30,${hdr}scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920,crop=iw/${z}:ih/${z}:(iw-ow)*${x}:(ih-oh)*${y},scale=1080:1920:flags=lanczos,eq=saturation=${c.sat ?? m.sat}:contrast=1.02,setsar=1,tpad=stop_mode=clone:stop_duration=${c.congelar || 0}`, '-t', dur, ...X264, out + '.tmp.mp4'); fs.renameSync(out + '.tmp.mp4', out);
}
(async () => {
  const C = plan.clips, t0 = Date.now(); await pool(C, 3, clip);
  if (guia) { const v = C.map(base).filter(Boolean); await ff(...v.flatMap(f => ['-sseof', -0.1, '-i', f]), '-filter_complex', v.map((_, i) => `[${i}]trim=end_frame=1,drawgrid=w=108:h=192:t=3:c=white@0.6,drawgrid=w=540:h=960:t=6:c=red@0.8,scale=480:-1[g${i}]`).join(';') + ';' + v.map((_, i) => `[g${i}]`).join('') + `hstack=${v.length}`.replace('hstack=1', 'copy'), '-frames:v', 1, path.join(dir, 'guia.png')); return console.log('guia.png'); }
  // las tarjetas pueden pedir un cuadro de un video: "video.mov@1.5"
  for (const c of C) for (const f of [].concat(c.efecto || [])) { if (f.logo) f.logo = pathToFileURL(at(f.logo)).href; if (f.imagenes) f.imagenes = await Promise.all(f.imagenes.map(async (u, j) => { const [v, s] = u.split('@'); if (!s) return pathToFileURL(at(u)).href; const o = path.join(tmp, `t${C.indexOf(c)}-${j}.jpg`); await ff('-ss', s, '-i', at(v), '-frames:v', 1, '-vf', 'scale=800:-2', o); return pathToFileURL(o).href; })); }
  const soloPagina = process.argv.includes('--retocar');
  const listos = C.map(c => path.join(tmp, `f${huella(c, m, base(c))}.mp4`)), b = await chromium.launch();
  if (!soloPagina) await pool(C, 3, async (c, i) => {
    const n = Math.round((c.dur + (c.congelar || 0)) * 30), src = base(c), out = listos[i], d = path.join(tmp, `fx${i}`); fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d); if (fs.existsSync(out)) return;
    const p = await b.newPage({ viewport: { width: 1080, height: 1920 } }); await p.goto(pathToFileURL(path.join(__dirname, 'efectos.html')).href);
    await p.evaluate(m => cargarFuentes(deMarca(m)), m); const fx = c.efecto || [], ini = Math.round((c.desde || 0) * 30), k = Math.min(n - ini, Math.ceil(await p.evaluate(f => fin(f), fx) * 30) + 1);
    let list = 'ffconcat version 1.0\n'; for (let j = 0; j < Math.max(1, k); j++) { await p.evaluate(async ([f, t, m]) => { dibujar(f, t, m); await Promise.all([...document.images].map(i => i.decode())); }, [fx, j / 30, m]); await p.screenshot({ path: `${d}/${j}.png`, omitBackground: true }); list += `file ${j}.png\nduration ${1 / 30}\n`; }
    fs.writeFileSync(`${d}/l.txt`, list); await p.close();
    await ff(...(c.video ? ['-i', src] : ['-f', 'lavfi', '-i', `color=${m.oscuro.replace('#', '0x')}:s=1080x1920:r=30`]), '-itsoffset', ini / 30, '-f', 'concat', '-i', `${d}/l.txt`, '-filter_complex', '[1]format=rgba[o];[0][o]overlay=format=auto:eof_action=repeat,setsar=1,format=yuv420p', '-frames:v', n, '-r', 30, ...X264, out + '.tmp.mp4'); fs.renameSync(out + '.tmp.mp4', out);
  }); await b.close();
  // efecto de sonido de cada clip: el que pida el plan ("fx") o el que va con su efecto visual
  const sfx = []; let tt = 0; for (const c of C) { const n = c.fx ?? SONIDO_DE[[].concat(c.efecto || [])[0]?.tipo]; if (n && n !== 'no') sfx.push([n, tt + (c.desde || 0)]); tt += c.dur + (c.congelar || 0); }
  const wav = n => { const o = path.join(tmp, n + '.f32'); fs.writeFileSync(o, Buffer.from(sonido(n).buffer)); return o; };
  // sonido: cada clip con "sonido" (0 a 1) conserva el suyo; el resto va en silencio
  let t = 0; const aud = []; C.forEach((c, i) => { if (c.sonido) aud.push([c, t]); t += c.dur + (c.congelar || 0); });
  if (process.argv.includes('--retocar')) return retocar(C, aud, t);
  const N = C.length, mus = plan.musica ? [['-stream_loop', -1, '-i', at(plan.musica.archivo)]] : [], f = [C.map((_, i) => `[${i}:v]`).join('') + `concat=n=${N}[v]`, `anullsrc=r=48000:cl=stereo,atrim=0:${t}[z]`];
  aud.forEach(([c, s], i) => f.push(`[${N + i}:a:0]atrim=0:${c.dur},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,volume=${c.sonido},afade=t=out:st=${Math.max(0, c.dur - 0.5)}:d=0.5,adelay=${Math.round(s * 1000)}:all=1[a${i}]`)); if (mus.length) f.push(`[${N + aud.length}:a:0]aresample=48000,aformat=channel_layouts=stereo,volume=${plan.musica.volumen ?? 0.3},atrim=0:${t},afade=t=out:st=${t - 1}:d=1[mu]`);
  const q = N + aud.length + mus.length; sfx.forEach(([, s], i) => f.push(`[${q + i}:a]aformat=channel_layouts=stereo,volume=${plan.volumenEfectos ?? 0.45},adelay=${Math.round(s * 1000)}:all=1[x${i}]`));
  f.push(`[z]${aud.map((_, i) => `[a${i}]`).join('')}${mus.length ? '[mu]' : ''}${sfx.map((_, i) => `[x${i}]`).join('')}amix=inputs=${1 + aud.length + mus.length + sfx.length}:duration=first:normalize=0,alimiter=limit=0.9[s]`);
  const out = at(plan.salida); await ff(...listos.flatMap(f => ['-i', f]), ...aud.flatMap(([c]) => ['-ss', c.inicio || 0, '-i', at(c.video)]), ...mus.flat(), ...sfx.flatMap(([n]) => ['-f', 'f32le', '-ar', 48000, '-ac', 1, '-i', wav(n)]), '-filter_complex', f.join(';'), '-map', '[v]', '-map', '[s]', '-t', t, '-c:v', 'libx264', '-crf', 18, '-maxrate', '14M', '-bufsize', '20M', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out);
  // hoja para revisar: el final de la animación y el último cuadro de cada clip
  let s = 0; const ts = C.flatMap(c => { const d = c.dur + (c.congelar || 0), r = [s + Math.min(0.5, d / 3), s + d - 0.1]; s += d; return r; });
  await ff('-i', out, '-vf', `select='${ts.map(x => `eq(n,${Math.round(x * 30)})`).join('+')}',scale=360:-1,tile=${Math.ceil(ts.length / 2)}x2`, '-fps_mode', 'vfr', '-frames:v', 1, path.join(dir, 'revision.png'));
  console.log(`${out} · ${t.toFixed(1)} s · armado en ${Math.round((Date.now() - t0) / 1000)} s`);
})().catch(e => { console.error(e.message || e); process.exit(1); });
