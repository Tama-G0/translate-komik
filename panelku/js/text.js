// Tata letak dan penggambaran teks serta bentuk balon.
export const FONTS = [
  ['Comic Neue', 'Dialog'], ['Comic Relief', 'Dialog'], ['Patrick Hand', 'Dialog'], ['Mali', 'Dialog'],
  ['Kalam', 'Tulisan tangan'], ['Gochi Hand', 'Tulisan tangan'], ['Permanent Marker', 'Tulisan tangan'],
  ['Bangers', 'Teriakan dan SFX'], ['Luckiest Guy', 'Teriakan dan SFX'], ['Anton', 'Teriakan dan SFX'], ['Creepster', 'Teriakan dan SFX'],
  ['Inter', 'Narasi'],
];
const measure = document.createElement('canvas').getContext('2d');
let widths = new Map();
export const clearMeasure = () => { widths = new Map(); };

const fontCss = (b, size) => `${b.italic ? 'italic ' : ''}${b.bold ? 700 : 400} ${size}px "${b.font}", "Comic Neue", "Yu Gothic", "Noto Sans CJK JP", sans-serif`;
const CJK = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/;

export function shownText(b) {
  const t = b.tr || '';
  return b.case === 'upper' ? t.toLocaleUpperCase('id') : b.case === 'lower' ? t.toLocaleLowerCase('id') : t;
}
function wordWidth(b, word) { // pada ukuran 100px
  const key = fontCss(b, 100) + '|' + word;
  let w = widths.get(key);
  if (w === undefined) {
    measure.font = fontCss(b, 100);
    widths.set(key, (w = measure.measureText(word).width));
  }
  return w;
}
function wrap(b, text, size, maxW) {
  const lines = [], width = (s) => (wordWidth(b, s) * size) / 100 + b.ls * [...s].length;
  for (const para of text.split('\n')) {
    const tokens = CJK.test(para) ? para.match(/[\x21-\x7e]+|\s+|./gu) || [''] : para.split(/( +)/);
    let line = '', w = 0;
    for (const t of tokens) {
      const tw = width(t);
      if (line.trim() && t.trim() && w + tw > maxW) { lines.push(line.trimEnd()); line = ''; w = 0; }
      if (!line && !t.trim()) continue;
      line += t; w += tw;
    }
    lines.push(line.trimEnd());
  }
  return { lines, width: Math.max(...lines.map(width)) };
}
/** → {size, lines, lineH, width} dalam piksel halaman, sebelum skala horizontal. */
export function layout(b) {
  const text = shownText(b), round = b.shape === 'ellipse' || b.shape === 'cloud' || b.shape === 'burst';
  const inset = round ? 0.8 : 0.96;
  const maxW = Math.max(4, (b.textW || b.w * inset) / b.sx), maxH = Math.max(4, b.h * inset);
  const at = (size, W = maxW) => {
    const r = wrap(b, text, size, W);
    return { size, ...r, lineH: size * 1.12 * b.lh };
  };
  if (b.size) return at(b.size);
  let lo = 5, hi = Math.max(6, Math.min(b.cap || 400, 400));
  const fits = (l) => l.width <= maxW && l.lines.length * l.lineH <= maxH;
  let best = at(hi);
  if (!fits(best)) {
    best = at(lo);
    for (let i = 0; i < 11; i++) { const mid = (lo + hi) / 2, l = at(mid); if (fits(l)) { lo = mid; best = l; } else hi = mid; }
  }
  if (b.align === 'center' && best.lines.length > 1) { // baris seimbang: lebar tersempit dengan jumlah baris sama
    let a = maxW * 0.45, z = maxW;
    for (let i = 0; i < 7; i++) { const mid = (a + z) / 2, l = at(best.size, mid); if (l.lines.length === best.lines.length && l.width <= maxW) { z = mid; best = l; } else a = mid; }
  }
  return best;
}

export function shapePath(g, b) { // koordinat lokal, pusat di 0,0
  const w = b.w, h = b.h, x = -w / 2, y = -h / 2;
  g.beginPath();
  if (b.shape === 'poly' && b.poly) {
    b.poly.forEach(([px, py], i) => g[i ? 'lineTo' : 'moveTo'](px * w, py * h));
    g.closePath();
  } else if (b.shape === 'ellipse') g.ellipse(0, 0, w / 2, h / 2, 0, 0, 7);
  else if (b.shape === 'cloud') {
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * 2 * Math.PI, a1 = ((i + 1) / n) * 2 * Math.PI, am = (a0 + a1) / 2;
      const p = (a, k) => [Math.cos(a) * w / 2 * k, Math.sin(a) * h / 2 * k];
      if (!i) g.moveTo(...p(a0, 0.88));
      g.quadraticCurveTo(...p(am, 1.2), ...p(a1, 0.88));
    }
    g.closePath();
  } else if (b.shape === 'burst') {
    const n = 32;
    for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI, k = i % 2 ? 0.82 : 1; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * w / 2 * k, Math.sin(a) * h / 2 * k); }
    g.closePath();
  } else g.roundRect(x, y, w, h, (Math.min(w, h) / 2) * (b.radius / 100));
}
const place = (g, b) => { g.translate(b.x + b.w / 2, b.y + b.h / 2); g.rotate((b.rot * Math.PI) / 180); };

export function fillShape(g, b, style = '#000') {
  g.save(); place(g, b); shapePath(g, b); g.fillStyle = style; g.fill(); g.restore();
}
export function drawShape(g, b, pxScale) {
  if (b.erase !== 'solid' && !b.outlineW) return;
  g.save(); place(g, b); shapePath(g, b);
  if (b.erase === 'solid') {
    if (b.feather) g.filter = `blur(${(b.feather / 2) * pxScale}px)`;
    g.fillStyle = b.fill; g.fill(); g.filter = 'none';
  }
  if (b.outlineW) { g.lineWidth = b.outlineW; g.strokeStyle = b.outline; g.lineJoin = 'round'; g.stroke(); }
  g.restore();
}
export function drawText(g, b, pxScale) {
  if (!b.tr?.trim()) return;
  const l = (b._l ??= layout(b));
  g.save();
  place(g, b);
  g.translate(b.tx, b.ty);
  g.scale(b.sx, 1);
  g.font = fontCss(b, l.size);
  g.textBaseline = 'alphabetic';
  g.textAlign = b.align;
  if ('letterSpacing' in g) g.letterSpacing = b.ls + 'px';
  g.lineJoin = 'round';
  const W = (b.textW || b.w) / b.sx, x = b.align === 'left' ? -W / 2 : b.align === 'right' ? W / 2 : b.ls / 2;
  const top = (-l.lines.length * l.lineH) / 2 + l.lineH / 2 + l.size * 0.33;
  const each = (fn) => l.lines.forEach((t, i) => g[fn](t, x, top + i * l.lineH));
  const shade = b.shx || b.shy || b.shb;
  const shadowOn = () => { if (shade) { g.shadowColor = b.shadow; g.shadowOffsetX = b.shx * pxScale; g.shadowOffsetY = b.shy * pxScale; g.shadowBlur = b.shb * pxScale; } };
  shadowOn();
  if (b.strokeW) { g.lineWidth = b.strokeW * 2; g.strokeStyle = b.stroke; each('strokeText'); g.shadowColor = 'transparent'; }
  g.fillStyle = b.color;
  each('fillText');
  g.restore();
}
