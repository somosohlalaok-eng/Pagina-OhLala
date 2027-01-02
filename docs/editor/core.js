// Reglas del editor, sin nada de pantalla. Tiempos en segundos.
export const W = 1080, H = 1920;
export const FONTS = { 'DM Sans': 700, 'Alata': 400, 'Roboto Condensed': 700, 'Inter Tight': 700, 'Poppins': 700, 'Anton': 400, 'Playfair Display': 700, 'Caveat': 700 };
export const COLORS = { Humo: '#F4F3F6', Lavanda: '#B89AF2', 'Azul hielo': '#C5D7FF', 'Agua claro': '#BDEFE9', Violeta: '#6B36A8', Azul: '#3D3BE8', 'Verde agua': '#2EC4B6', Tinta: '#121116' };
const STOP = new Set('a al ante con de del e el en es la las lo los me mi más muy ni no o para pero por que qué se ser si sí sin su sus te tu tus un una y ya yo como cuando'.split(' '));
export const uid = () => Math.random().toString(36).slice(2, 9);
export const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
export const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
export const tokens = s => s.trim().split(/\s+/).filter(w => norm(w));

/* ---------- línea de tiempo ---------- */
export function layout(clips, speed = 1) {
  let t = 0;
  return clips.map(clip => { const t0 = t; t += (clip.out - clip.in) / speed; return { clip, t0, t1: t }; });
}
export const total = spans => spans.length ? spans.at(-1).t1 : 0;
export const spanAt = (spans, t) => spans.find(s => t < s.t1) || spans.at(-1);
export const toSrc = (span, t, speed = 1) => clamp(span.clip.in + (t - span.t0) * speed, span.clip.in, span.clip.out);
// Palabras y placas pasan de tiempo de video a tiempo de reel; lo que quedó cortado desaparece.
export function project(items, spans, speed = 1) {
  const out = [];
  for (const sp of spans) for (const it of items) {
    if (it.src !== sp.clip.src) continue;
    const s = Math.max(it.s, sp.clip.in), e = Math.min(it.e, sp.clip.out);
    if (e - s < Math.min(0.05, (it.e - it.s) / 2) || e <= s) continue;
    const a = sp.t0 + (s - sp.clip.in) / speed, b = sp.t0 + (e - sp.clip.in) / speed, last = out.at(-1);
    // un mismo ítem partido por un corte sigue siendo uno solo
    if (last && last.it === it && a - last.e < 0.01) last.e = b; else out.push({ it, s: a, e: b });
  }
  return out.sort((a, b) => a.s - b.s);
}

/* ---------- voz y silencios ---------- */
export function findSpeech(x, rate, gap = 0.45, pad = 0.12) {
  const n = Math.round(rate * 0.02), rms = [];
  for (let i = 0; i + n <= x.length; i += n) { let s = 0; for (let j = i; j < i + n; j++) s += x[j] * x[j]; rms.push(Math.sqrt(s / n)); }
  const dur = x.length / rate, whole = [{ s: 0, e: dur }];
  if (!rms.length) return whole;
  const sorted = [...rms].sort((a, b) => a - b), q = p => sorted[Math.floor(p * (sorted.length - 1))];
  const peak = q(0.95); if (peak < 0.002) return whole;
  const thr = clamp(q(0.1) * 3, peak * 0.06, peak * 0.3), reg = [];
  rms.forEach((v, i) => {
    if (v < thr) return;
    const s = i * 0.02, e = s + 0.02, l = reg.at(-1);
    if (l && s - l.e < gap) l.e = e; else reg.push({ s, e });
  });
  const ok = reg.filter(r => r.e - r.s > 0.12).map(r => ({ s: Math.max(0, r.s - pad), e: Math.min(dur, r.e + pad) }));
  return ok.length ? ok : whole;
}
// Une los tramos con voz y las palabras escuchadas: lo dicho bajito no se corta.
export function keepWords(regions, words) {
  const all = [...regions, ...words.map(w => ({ src: w.src, s: Math.max(0, w.s - 0.05), e: w.e }))].sort((a, b) => a.s - b.s), out = [];
  for (const r of all) { const l = out.at(-1); if (l && r.s <= l.e + 0.1) l.e = Math.max(l.e, r.e); else out.push({ ...r }); }
  return out;
}
// Acelera o frena sin cambiar el tono de la voz (WSOLA).
export function stretch(x, rate, speed) {
  if (speed === 1) return x;
  const N = Math.round(rate * 0.04) & ~1, hop = N / 2, look = Math.round(rate * 0.012);
  const out = new Float32Array(Math.ceil(x.length / speed) + N), win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
  let prev = -hop;
  for (let k = 0; k * hop + N <= out.length; k++) {
    const want = Math.round(k * hop * speed), next = prev + hop; let best = want, score = -Infinity;
    if (k) for (let p = Math.max(0, want - look); p <= want + look; p += 6) {
      let c = 0; for (let j = 0; j < hop; j += 4) c += (x[p + j] || 0) * (x[next + j] || 0);
      if (c > score) { score = c; best = p; }
    }
    for (let j = 0; j < N; j++) out[k * hop + j] += (x[best + j] || 0) * (k || j >= hop ? win[j] : 1);
    prev = best;
  }
  return out.subarray(0, Math.ceil(x.length / speed));
}

/* ---------- texto ---------- */
function sim(a, b) {
  a = norm(a); b = norm(b); if (a === b) return 1; if (!a || !b) return 0;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const r = [i]; for (let j = 1; j <= b.length; j++) r[j] = Math.min(r[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    row = r;
  }
  return 1 - row[b.length] / Math.max(a.length, b.length);
}
// Corrige lo escuchado con el guion. Lo improvisado queda; lo que está en el guion y no se dijo, no aparece.
export function alignScript(words, script) {
  const n = words.length, m = script.length, C = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(Infinity)), B = C.map(() => []);
  C[0][0] = 0;
  const put = (i, j, c, op) => { if (c < C[i][j]) { C[i][j] = c; B[i][j] = op; } };
  const cost = (a, b) => { const s = sim(a, b); return s >= 0.45 ? 1 - s : Infinity; };
  // unir dos palabras solo vale si se parece más que cada una por separado
  const join = (a, b, x, y) => cost(a, b) < Math.min(cost(...x), cost(...y)) ? cost(a, b) + 0.1 : Infinity;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const c = C[i][j];
    if (i < n) put(i + 1, j, c + 0.8, [1, 0]);
    if (j < m) put(i, j + 1, c + 0.8, [0, 1]);
    if (i < n && j < m) put(i + 1, j + 1, c + cost(words[i].t, script[j]), [1, 1]);
    if (i < n && j + 1 < m) put(i + 1, j + 2, c + join(words[i].t, script[j] + script[j + 1], [words[i].t, script[j]], [words[i].t, script[j + 1]]), [1, 2]);
    if (i + 1 < n && j < m && words[i].src === words[i + 1].src) put(i + 2, j + 1, c + join(words[i].t + words[i + 1].t, script[j], [words[i].t, script[j]], [words[i + 1].t, script[j]]), [2, 1]);
  }
  const out = [];
  for (let i = n, j = m; i || j;) {
    const [a, b] = B[i][j]; i -= a; j -= b;
    if (a && b) out.push({ ...words[i], e: words[i + a - 1].e, t: script.slice(j, j + b).join(' ') });
    else if (a) out.push(words[i]);
  }
  return out.reverse();
}
// Sin transcripción: reparte el guion sobre los tramos donde hay voz, según el largo de cada palabra.
export function spreadScript(script, regions) {
  const len = regions.reduce((a, r) => a + r.e - r.s, 0), weight = script.map(w => w.length + 2), sum = weight.reduce((a, b) => a + b, 0), out = [];
  let acc = 0, k = 0, before = 0;
  script.forEach((t, i) => {
    let at = acc / sum * len; const d = weight[i] / sum * len; acc += weight[i];
    while (k < regions.length - 1 && at >= before + regions[k].e - regions[k].s - 1e-6) { before += regions[k].e - regions[k].s; k++; }
    const r = regions[k], s = r.s + at - before; out.push({ src: r.src, s, e: Math.min(s + d, r.e), t });
  });
  return out;
}
export const applyMemory = (words, mem) => words.map(w => Object.hasOwn(mem, norm(w.t)) ? { ...w, t: mem[norm(w.t)] + (/[.,!?…]+$/.exec(w.t)?.[0] || '') } : w);
// items: lo que devuelve project()
export function phrases(items, max) {
  const out = [];
  for (const w of items) {
    const g = out.at(-1), l = g?.at(-1);
    if (!l || g.length >= max || w.s - l.e > 0.5 || /[.?!,:;…]$/.test(l.it.t)) out.push([w]); else g.push(w);
  }
  return out;
}
export const clean = s => s.replace(/^[¡¿"«(]*(?=\S)/, m => m.replace(/["«(]/g, '')).replace(/[.,:;…"»)]+$/, '');
// Parte el título en tres líneas y marca cuál va grande.
// tail=false deja la línea grande al final.
export function splitTitle(text, tail = true) {
  const w = tokens(text); if (w.length < 3) return { lines: [w.join(' ')], big: 0 };
  const wrap = p => p.reduce((o, x) => { if (o.length && (o.at(-1) + ' ' + x).length <= 26) o[o.length - 1] += ' ' + x; else o.push(x); return o; }, []);
  let best = [0, 1, -1];
  for (let i = 0; i < w.length; i++) for (let n = 1; n <= 2 && i + n <= w.length; n++) {
    if (!tail && i + n < w.length) continue;
    const part = w.slice(i, i + n), key = part.filter(x => !STOP.has(x.toLowerCase())), len = part.join(' ').length;
    const s = key.join('').length * (n > 1 ? 0.6 : 1) - (STOP.has(part.at(-1).toLowerCase()) ? 6 : 0) - Math.max(0, len - 14) * 2 + (i && i + n < w.length ? 2 : 0);
    if (s > best[2]) best = [i, n, s];
  }
  const [i, n] = best, pre = wrap(w.slice(0, i));
  return { lines: [...pre, w.slice(i, i + n).join(' '), ...wrap(w.slice(i + n))], big: pre.length };
}

/* ---------- armado automático ---------- */
// Un clip por tramo de voz; los largos se parten al empezar una frase para poder cambiar el encuadre.
export function autoClips(src, regions, words, beat = 4) {
  const out = [];
  for (const r of regions) {
    let a = r.s;
    const starts = phrases(words.filter(w => w.src === src).map(it => ({ it, s: it.s, e: it.e })), 99).map(g => Math.max(0, g[0].s - 0.04));
    for (const s of starts) if (s - a >= beat * 0.6 && r.e - s >= 1) { out.push([a, s]); a = s; }
    out.push([a, r.e]);
  }
  return out.map(([i, o]) => ({ id: uid(), src, in: i, out: o, zoom: 1, px: 0, py: 0 }));
}
export function pickCards(words, spans, every, from = 3.2, speed = 1) {
  const end = total(spans) - 2.8, groups = phrases(project(words, spans, speed), 4).map(g => g.slice(0, g.findLastIndex(w => !STOP.has(clean(w.it.t).toLowerCase())) + 1)).filter(g => g.length > 1 && g[0].s >= from && g.at(-1).e <= end && g[0].it.src === g.at(-1).it.src && g[0].it.s < g.at(-1).it.e);
  const score = g => g.reduce((a, w) => a + (STOP.has(w.it.t.toLowerCase()) ? 0 : norm(w.it.t).length), 0), out = [];
  for (let t = from; t < end; t += every) {
    const g = groups.filter(g => g[0].s >= t && g[0].s < t + every * 0.6).sort((a, b) => score(b) - score(a))[0];
    if (g) out.push({ id: uid(), src: g[0].it.src, s: g[0].it.s, e: Math.max(g.at(-1).it.e + 0.25, g[0].it.s + 1), t: g.map(w => clean(w.it.t)).join(' ') });
  }
  return out;
}
const C = COLORS;
export const STYLES = {
  creadora: { name: 'Creadora', about: 'Título detrás de tu cabeza y una palabra a la vez.', zooms: [1, 1.18, 1.06, 1.25], cards: 14,
    title: { font: 'DM Sans', size: 176, color: C.Humo, color2: C.Lavanda, align: 'escalera', behind: true, anim: 'aparecer' },
    sub: { mode: 'palabra', auto: true, x: 0.5, y: 0.6, font: 'DM Sans', size: 92, color: C['Azul hielo'], color2: C.Humo, lower: true } },
  limpia: { name: 'Limpia', about: 'Título arriba y subtítulos de una frase.', zooms: [1], cards: 0,
    title: { font: 'Alata', size: 150, color: C.Humo, color2: C['Azul hielo'], align: 'centro', behind: false, anim: 'subir' },
    sub: { mode: 'frase', auto: false, x: 0.5, y: 0.7, font: 'DM Sans', size: 64, color: C.Humo, color2: C.Lavanda, lower: false } },
  placas: { name: 'Placas', about: 'Más cortes, con papel cuadriculado y frases grandes.', zooms: [1, 1.15], cards: 6,
    title: { font: 'Alata', size: 160, color: C.Humo, color2: C['Azul hielo'], align: 'escalera', behind: false, anim: 'aparecer' },
    sub: { mode: 'palabra', auto: false, x: 0.5, y: 0.66, font: 'Alata', size: 92, color: C['Azul hielo'], color2: C.Humo, lower: false } },
};
// Dónde va la imagen en el lienzo: siempre cubre todo.
export function view(clip, vw, vh) {
  const k = Math.max(W / vw, H / vh) * clip.zoom, dw = vw * k, dh = vh * k;
  return { dw, dh, dx: clamp((W - dw) * 0.5 + clip.px * W, W - dw, 0), dy: clamp((H - dh) * 0.38 + clip.py * H, H - dh, 0) };
}
export function headBox(clip, src) {
  if (!clip.head) return null;
  const v = view(clip, src.w, src.h), h = clip.head;
  return { x: v.dx + h.x * v.dw, top: v.dy + h.top * v.dh, w: h.w * v.dw };
}
export function applyStyle(base, key) {
  const st = STYLES[key], p = structuredClone(base); p.style = key; p.sub = { ...st.sub };
  p.clips.forEach((c, i) => c.zoom = st.zooms[i % st.zooms.length]);
  const spans = layout(p.clips, p.speed);
  p.texts = [];
  const headOf = c => c && headBox(c, p.sources.find(s => s.id === c.src));
  const chin = (head, h) => clamp(head.top + head.w * 1.55 + h / 2, H * 0.5, 1500 - h / 2) / H;
  if (p.hook) {
    const head = headOf(p.clips[0]);
    const ti = { id: uid(), kind: 'Título', ...st.title, ...splitTitle(p.hook), x: 0.5, y: 0.22, s: 0, e: Math.min(3, total(spans)) };
    const tall = () => ti.size * (1 + (ti.ratio ?? 0.6) * (ti.lines.length - 1)), TOP = 190, small = 100;
    if (ti.behind) {
      // la línea grande ocupa todo el ancho y la cabeza le tapa la parte de abajo; la última va del lado con lugar
      const fit = () => Math.min(250, 900 / (ti.lines[ti.big].length * 0.31), (head.top - TOP - ti.big * small) / 0.4);
      if (head) {
        const tail = ti.lines.slice(ti.big + 1).reduce((a, b) => b.length > a.length ? b : a, ''), left = head.x - head.w / 2 - 90, right = W - head.x - head.w / 2 - 90;
        if (tail && Math.max(left, right) < tail.length * small * 0.36) Object.assign(ti, splitTitle(p.hook, false));
        else if (tail && left > right) ti.align = 'izquierda';
      }
      if (head && fit() >= 110) {
        ti.size = Math.round(fit()); ti.ratio = small / ti.size;
        // un título angosto va corrido, para que la cabeza no lo tape entero
        const wide = Math.max(...ti.lines.map((l, i) => l.length * (i === ti.big ? ti.size : small) * 0.34)), side = head.x > W / 2 ? 1 : -1;
        if (wide < 800) ti.x = side > 0 ? (80 + wide / 2) / W : 1 - (80 + wide / 2) / W;
        ti.y = (Math.max(TOP, head.top - ti.big * small - ti.size * 0.55) + tall() / 2) / H;
      } else ti.behind = false;
    }
    // adelante: arriba si hay aire; si no, debajo del mentón para no tapar la cara
    if (!ti.behind && head && head.top < 250 + tall()) ti.y = chin(head, tall());
    p.texts.push(ti);
  }
  const last = headOf(p.clips.at(-1)), end = splitTitle(p.cta || '');
  if (p.cta) p.texts.push({ id: uid(), kind: 'Cierre', ...st.title, behind: false, size: 130, ...end, x: 0.5, y: last ? chin(last, 130 * (0.4 + 0.6 * end.lines.length)) : 0.6, end: true, s: 0, e: 2.5 });
  p.cards = st.cards ? pickCards(p.words, spans, st.cards, 3.2, p.speed) : [];
  return p;
}
export const textSpan = (x, dur) => x.end ? [Math.max(0, dur - x.e), dur + 1] : [x.s, x.e];
// Cambia el texto del título o del cierre y lo vuelve a acomodar, sin perder letra ni colores elegidos.
export function retitle(p, kind, text) {
  const key = kind === 'Título' ? 'hook' : 'cta'; p[key] = text.trim();
  const at = p.texts.findIndex(x => x.kind === kind), old = p.texts[at], neu = applyStyle(p, p.style).texts.find(x => x.kind === kind);
  if (old && neu) Object.assign(neu, { id: old.id, font: old.font, color: old.color, color2: old.color2, anim: old.anim, s: old.s, e: old.e });
  p.texts.splice(at < 0 ? p.texts.length : at, at < 0 ? 0 : 1, ...(neu ? [neu] : []));
}
