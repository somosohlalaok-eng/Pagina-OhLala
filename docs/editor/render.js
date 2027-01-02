// Dibuja un cuadro del reel. Lo usan la vista previa y la descarga.
import { W, H, FONTS, view, headBox, phrases, project, layout, total, spanAt, textSpan, clean, clamp } from './core.js';
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const ease = x => 1 - (1 - clamp(x, 0, 1)) ** 3;

// Lo que se calcula una vez por cambio y no por cuadro
export function prepare(p) {
  const spans = layout(p.clips, p.speed), dur = total(spans), words = project(p.words.filter(w => w.t.trim()), spans, p.speed);
  // en minúsculas solo el comienzo de oración: los nombres propios conservan su mayúscula
  words.forEach((w, i) => w.first = !i || /[.?!…]$/.test(words[i - 1].it.t));
  return { p, spans, dur, phrases: phrases(words, p.sub.mode === 'frase' ? 5 : 4), cards: project(p.cards, spans, p.speed), words };
}

export function makeRenderer(out, segment) {
  const k = out.width / W, ctx = out.getContext('2d'), base = canvas(out.width, out.height), cut = canvas(out.width, out.height), small = canvas(256, 256);
  const bx = base.getContext('2d'), cx = cut.getContext('2d'), sx = small.getContext('2d', { willReadFrequently: true });
  bx.scale(k, k); ctx.scale(k, k);
  let hasFrame = false;

  function lines(g, o, at) {
    const big = o.big ?? -1, sizes = o.lines.map((_, i) => o.lines.length > 1 && big >= 0 && i !== big ? o.size * (o.ratio ?? 0.6) : o.size);
    const setFont = i => { g.font = `${FONTS[o.font] ?? 700} ${sizes[i]}px "${o.font}", sans-serif`; g.letterSpacing = `${-0.045 * sizes[i]}px`; };
    const measure = () => o.lines.map((l, i) => { setFont(i); return g.measureText(l).width; });
    let w = measure(); const max = o.max ?? 920, f = Math.min(1, max / Math.max(...w, 1));
    if (f < 1) { sizes.forEach((s, i) => sizes[i] = s * f); w = measure(); }
    const bw = Math.max(...w), bh = sizes.reduce((a, s) => a + s, 0), cxp = clamp(o.x * W, bw / 2 + 50, W - bw / 2 - 50), left = cxp - bw / 2, top = o.y * H - bh / 2;
    const pr = ease(at / 0.3);
    g.save(); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    if (o.anim === 'aparecer') g.globalAlpha = pr;
    if (o.anim === 'subir') { g.globalAlpha = pr; g.translate(0, (1 - pr) * 70); }
    if (o.anim === 'rebote') { const s = 0.7 + 0.3 * pr + Math.sin(Math.min(at / 0.3, 1) * Math.PI) * 0.1; g.translate(cxp, o.y * H); g.scale(s, s); g.translate(-cxp, -o.y * H); }
    if (o.hard) { g.shadowColor = o.hard; g.shadowOffsetX = g.shadowOffsetY = 7 * k; }
    else if (o.shadow !== false) { g.shadowColor = 'rgba(18,17,22,.6)'; g.shadowBlur = 22 * k; g.shadowOffsetY = 3 * k; }
    let y = top;
    o.lines.forEach((l, i) => {
      setFont(i); g.fillStyle = i === big && o.color2 ? o.color2 : o.color;
      const x = o.align === 'centro' || !o.align ? cxp - w[i] / 2 : o.align === 'izquierda' ? left : i === 0 || i === big ? left : left + bw - w[i];
      g.fillText(l, x, y + sizes[i] * 0.8); y += sizes[i];
    });
    g.restore();
    return { x: left, y: top, w: bw, h: bh };
  }

  function card(c, t) {
    const paper = t.p.cardLook !== 'tinta';
    ctx.fillStyle = paper ? '#F4F3F6' : '#121116'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = paper ? 'rgba(107,104,115,.38)' : 'rgba(184,154,242,.2)'; ctx.lineWidth = 2.5; ctx.beginPath();
    for (let x = 40; x < W; x += 162) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = 60; y < H; y += 162) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
    // las palabras entran de a una, con la voz
    const all = c.it.t.split(/\s+/), said = t.words.filter(w => w.s >= c.s - 0.05 && w.s < c.e), at = t.now - c.s;
    const shown = said.length >= all.length ? said.slice(0, all.length).filter(w => w.s <= t.now + 0.03).length : Math.ceil((at + 0.01) / Math.min(0.9, (c.e - c.s) * 0.6) * all.length);
    const rows = []; for (const w of all) { const l = rows.at(-1); if (l && (l.join(' ') + w).length < 11) l.push(w); else rows.push([w]); }
    const size = Math.min(170, 1000 / Math.max(...rows.map(r => r.join(' ').length)) * 1.75), g = { ...t.p.sub, size, max: 2000 };
    let n = 0, box = { x: 90, y: H * 0.4 - rows.length * size / 2, w: 900, h: rows.length * size };
    rows.forEach((r, i) => {
      const vis = r.slice(0, clamp(Math.max(shown, 1) - n, 0, r.length)); n += r.length; if (!vis.length) return;
      ctx.font = `${FONTS[g.font] ?? 700} ${size}px "${g.font}", sans-serif`; ctx.letterSpacing = `${-0.045 * size}px`;
      const full = ctx.measureText(r.join(' ')).width, vw = ctx.measureText(vis.join(' ')).width, x0 = clamp(110 + (i % 3) * 110, 60, Math.max(60, W - 60 - full));
      lines(ctx, { ...g, lines: [vis.join(' ')], big: -1, color: paper ? '#6B36A8' : '#B89AF2', hard: paper ? '#C5D7FF' : '#3D3BE8', x: (x0 + vw / 2) / W, y: (box.y + (i + 0.5) * size) / H }, 9);
    });
    ctx.letterSpacing = '0px';
    return { ...box, kind: 'card', id: c.it.id };
  }

  function subtitle(t, span, boxes) {
    const { p, now } = t, s = p.sub; if (s.mode === 'no') return;
    const pi = t.phrases.findLastIndex(g => g[0].s <= now), g = t.phrases[pi]; if (!g) return;
    const next = t.phrases[pi + 1]?.[0].s ?? Infinity; if (now > Math.min(g.at(-1).e + 0.35, next)) return;
    const wi = g.findLastIndex(w => w.s <= now), show = w => { const c = clean(w.it.t); return s.lower && w.first ? c.toLowerCase() : c; };
    let { x, y } = s, size = s.size, max = 920;
    if (s.auto) {
      // alterna costados y pecho alrededor de la cara
      const src = p.sources.find(q => q.id === span.clip.src), h = headBox(span.clip, src) || { x: W / 2, top: H * 0.24, w: 380 };
      ctx.font = `${FONTS[s.font] ?? 700} ${size}px "${s.font}", sans-serif`; ctx.letterSpacing = `${-0.045 * size}px`;
      const ww = Math.max(...g.map(w => ctx.measureText(show(w)).width)), L = h.x - h.w * 0.58 - 40, R = h.x + h.w * 0.58 + 40, cheek = (h.top + h.w * 0.95) / H, chest = clamp((h.top + h.w * 2) / H, 0.45, 0.74);
      const spots = [W - 50 - R >= ww && { x: (R + ww / 2) / W, y: cheek }, { x: clamp(h.x / W, 0.3, 0.7), y: chest }, L - 50 >= ww && { x: (L - ww / 2) / W, y: cheek }].filter(Boolean);
      ({ x, y } = spots[pi % spots.length]); y = clamp(y, 0.16, 0.76);
    }
    for (const b of boxes) if (Math.abs(y * H - (b.y + b.h / 2)) < (b.h + size) / 2 + 10) y = (b.y + b.h + size * 0.8) / H;
    if (y > 0.82 && boxes.length) return; // no hay lugar libre: manda el título
    if (s.mode === 'palabra') {
      const b = lines(ctx, { ...s, max, lines: [show(g[wi])], big: -1, x, y, anim: 'rebote' }, (now - g[wi].s) * 2.5);
      boxes.push({ ...b, kind: 'sub' }); return;
    }
    // frase completa con la palabra actual resaltada, en hasta dos renglones
    ctx.save(); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.shadowColor = 'rgba(18,17,22,.6)'; ctx.shadowBlur = 22 * k;
    const txt = g.map(show), set = z => { ctx.font = `${FONTS[s.font] ?? 700} ${z}px "${s.font}", sans-serif`; ctx.letterSpacing = `${-0.03 * z}px`; };
    set(size); let rows = [[]]; const wide = a => ctx.measureText(a.map(i => txt[i]).join(' ')).width;
    txt.forEach((_, i) => { const r = rows.at(-1); if (r.length && wide([...r, i]) > 800) rows.push([i]); else r.push(i); });
    const over = Math.max(...rows.map(wide)) / 920; if (over > 1) set(size /= over);
    const bh = rows.length * size * 1.12; let yy = y * H - bh / 2, minx = W, maxw = 0;
    for (const r of rows) {
      const rw = wide(r); let xx = clamp(x * W, rw / 2 + 20, W - rw / 2 - 20) - rw / 2; minx = Math.min(minx, xx); maxw = Math.max(maxw, rw);
      for (const i of r) { ctx.fillStyle = i === wi ? s.color2 : s.color; ctx.fillText(txt[i], xx, yy + size * 0.85); xx += ctx.measureText(txt[i] + ' ').width; }
      yy += size * 1.12;
    }
    ctx.restore(); boxes.push({ x: minx, y: y * H - bh / 2, w: maxw, h: bh, kind: 'sub' });
  }

  // frame: { img, w, h } o null para repetir el último
  return function draw(t, now, frame, guides) {
    t.now = now; const { p } = t, span = spanAt(t.spans, now), boxes = [];
    ctx.letterSpacing = '0px';
    if (!span) { ctx.fillStyle = '#121116'; ctx.fillRect(0, 0, W, H); return boxes; }
    const c = t.cards.findLast(c => c.s <= now && now < c.e);
    if (c) boxes.push(card(c, t));
    else {
      if (frame) {
        const v = view(span.clip, frame.w, frame.h);
        bx.filter = p.bright === 1 && p.contrast === 1 && p.sat === 1 ? 'none' : `brightness(${p.bright}) contrast(${p.contrast}) saturate(${p.sat})`;
        bx.drawImage(frame.img, v.dx, v.dy, v.dw, v.dh); hasFrame = true;
      }
      if (hasFrame) ctx.drawImage(base, 0, 0, W, H); else { ctx.fillStyle = '#121116'; ctx.fillRect(0, 0, W, H); }
      const live = p.texts.filter(x => x.lines.join('').trim() && textSpan(x, t.dur)[0] <= now && now < textSpan(x, t.dur)[1]);
      const put = x => boxes.push({ ...lines(ctx, x, now - textSpan(x, t.dur)[0]), kind: 'text', id: x.id });
      const back = live.filter(x => x.behind); back.forEach(put);
      if (back.length && hasFrame && segment) {
        sx.drawImage(base, 0, 0, 256, 256); const mask = segment(small);
        if (mask) {
          cx.globalCompositeOperation = 'copy'; cx.filter = `blur(${2 * k}px)`; cx.imageSmoothingQuality = 'high'; cx.drawImage(mask, 0, 0, cut.width, cut.height);
          cx.filter = 'none'; cx.globalCompositeOperation = 'source-in'; cx.drawImage(base, 0, 0); ctx.drawImage(cut, 0, 0, W, H);
        }
      }
      live.filter(x => !x.behind).forEach(put);
      subtitle(t, span, boxes);
    }
    if (guides) {
      ctx.fillStyle = 'rgba(61,59,232,.22)'; ctx.fillRect(0, 0, W, 250); ctx.fillRect(0, H - 420, W, 420); ctx.fillRect(W - 130, 900, 130, 600);
    }
    return boxes;
  };
}
