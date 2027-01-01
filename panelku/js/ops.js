// Operasi piksel: menghapus teks, menambal latar, dan merapikan kotak hasil deteksi.
export const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
export const ctx2d = (c) => c.getContext('2d', { willReadFrequently: true });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function crop(source, x, y, w, h, scale = 1) {
  const c = canvas(w * scale, h * scale), g = ctx2d(c);
  g.drawImage(source, x, y, w, h, 0, 0, c.width, c.height);
  return g.getImageData(0, 0, c.width, c.height);
}
export const hexRgb = (h) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(h || '');
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
export const rgbHex = (r, g, b) => '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
const dist = (d, i, c) => Math.max(Math.abs(d[i] - c[0]), Math.abs(d[i + 1] - c[1]), Math.abs(d[i + 2] - c[2]));

/** Warna yang paling sering muncul di dalam mask, dan porsinya. */
export function dominant(img, mask) {
  const d = img.data, bins = new Uint32Array(4096);
  let total = 0;
  for (let i = 0, p = 0; p < mask.length; i += 4, p++) if (mask[p]) {
    bins[((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4)]++;
    total++;
  }
  let best = 0;
  for (let i = 1; i < 4096; i++) if (bins[i] > bins[best]) best = i;
  const mid = [(best >> 8) * 16 + 8, ((best >> 4) & 15) * 16 + 8, (best & 15) * 16 + 8];
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0, p = 0; p < mask.length; i += 4, p++) if (mask[p] && dist(d, i, mid) <= 18) {
    r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
  }
  return n ? { color: [r / n, g / n, b / n].map(Math.round), share: n / total } : { color: mid, share: 0 };
}

/** Komponen terhubung (8 arah). → {label, boxes:[{x0,y0,x1,y1,n}]} (label mulai dari 1) */
export function components(mask, w, h) {
  const label = new Int32Array(w * h), boxes = [null], stack = [];
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || label[s]) continue;
    const id = boxes.length, b = { x0: w, y0: h, x1: 0, y1: 0, n: 0 };
    label[s] = id;
    stack.push(s);
    while (stack.length) {
      const p = stack.pop(), x = p % w, y = (p / w) | 0;
      b.n++;
      if (x < b.x0) b.x0 = x;
      if (x > b.x1) b.x1 = x;
      if (y < b.y0) b.y0 = y;
      if (y > b.y1) b.y1 = y;
      for (let yy = Math.max(0, y - 1); yy <= Math.min(h - 1, y + 1); yy++)
        for (let xx = Math.max(0, x - 1); xx <= Math.min(w - 1, x + 1); xx++) {
          const q = yy * w + xx;
          if (mask[q] && !label[q]) { label[q] = id; stack.push(q); }
        }
    }
    boxes.push(b);
  }
  return { label, boxes };
}

export function dilate(mask, w, h, r) {
  let src = mask;
  for (const horizontal of [true, false]) {
    const out = new Uint8Array(w * h);
    const [outer, inner, so, si] = horizontal ? [h, w, w, 1] : [w, h, 1, w];
    for (let o = 0; o < outer; o++) {
      let last = -1e9;
      for (let i = 0; i < inner; i++) { const p = o * so + i * si; if (src[p]) last = i; if (i - last <= r) out[p] = 1; }
      last = 1e9;
      for (let i = inner - 1; i >= 0; i--) { const p = o * so + i * si; if (src[p]) last = i; if (last - i <= r) out[p] = 1; }
    }
    src = out;
  }
  return src;
}

/** Menambal piksel ber-mask dari warna sekitarnya (piramida pull-push + penghalusan). Mengubah img. */
export function inpaint(img, mask) {
  const { width: w, height: h, data } = img;
  const levels = [];
  let W = w, H = h, c = new Float32Array(w * h * 4);
  for (let p = 0; p < mask.length; p++) if (!mask[p]) {
    for (let k = 0; k < 3; k++) c[p * 4 + k] = data[p * 4 + k];
    c[p * 4 + 3] = 1;
  }
  levels.push({ W, H, c });
  while (W > 1 || H > 1) {
    const nW = Math.max(1, (W + 1) >> 1), nH = Math.max(1, (H + 1) >> 1), n = new Float32Array(nW * nH * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const s = (y * W + x) * 4, t = ((y >> 1) * nW + (x >> 1)) * 4, a = c[s + 3];
      if (a) { n[t] += c[s] * a; n[t + 1] += c[s + 1] * a; n[t + 2] += c[s + 2] * a; n[t + 3] += a; }
    }
    for (let t = 0; t < n.length; t += 4) if (n[t + 3]) {
      n[t] /= n[t + 3]; n[t + 1] /= n[t + 3]; n[t + 2] /= n[t + 3]; n[t + 3] = 1;
    }
    levels.push({ W: nW, H: nH, c: n });
    W = nW; H = nH; c = n;
  }
  for (let l = levels.length - 2; l >= 0; l--) {
    const hi = levels[l], lo = levels[l + 1];
    for (let y = 0; y < hi.H; y++) for (let x = 0; x < hi.W; x++) {
      const t = (y * hi.W + x) * 4;
      if (hi.c[t + 3]) continue;
      const fx = clamp(x / 2 - 0.25, 0, lo.W - 1), fy = clamp(y / 2 - 0.25, 0, lo.H - 1);
      const x0 = fx | 0, y0 = fy | 0, x1 = Math.min(lo.W - 1, x0 + 1), y1 = Math.min(lo.H - 1, y0 + 1), ax = fx - x0, ay = fy - y0;
      for (let k = 0; k < 3; k++)
        hi.c[t + k] = (lo.c[(y0 * lo.W + x0) * 4 + k] * (1 - ax) + lo.c[(y0 * lo.W + x1) * 4 + k] * ax) * (1 - ay)
          + (lo.c[(y1 * lo.W + x0) * 4 + k] * (1 - ax) + lo.c[(y1 * lo.W + x1) * 4 + k] * ax) * ay;
    }
    for (let t = 3; t < hi.c.length; t += 4) hi.c[t] = 1;
  }
  const f = levels[0].c, todo = [];
  for (let p = 0; p < mask.length; p++) if (mask[p]) todo.push(p);
  for (let it = 0; it < 24; it++) for (const p of todo) {
    const x = p % w, y = (p / w) | 0;
    const l = x ? p - 1 : p, r = x < w - 1 ? p + 1 : p, u = y ? p - w : p, d = y < h - 1 ? p + w : p;
    for (let k = 0; k < 3; k++) f[p * 4 + k] = (f[l * 4 + k] + f[r * 4 + k] + f[u * 4 + k] + f[d * 4 + k]) / 4;
  }
  for (const p of todo) { for (let k = 0; k < 3; k++) data[p * 4 + k] = f[p * 4 + k]; data[p * 4 + 3] = 255; }
}

/** Mask huruf di dalam `inside` pada latar rata: semua yang beda dari latar, kecuali garis balon. */
function inkOnFlat(img, inside, bg, box) {
  const { width: w, height: h, data } = img, ink = new Uint8Array(w * h);
  for (let p = 0; p < ink.length; p++) if (dist(data, p * 4, bg) > 42) ink[p] = 1;
  const { label, boxes } = components(ink, w, h);
  const bw = box.x1 - box.x0, bh = box.y1 - box.y0, hits = new Uint32Array(boxes.length);
  for (let p = 0; p < ink.length; p++) if (inside[p]) hits[label[p]]++;
  const keep = boxes.map((b, i) => i && hits[i] > 0
    && b.x0 > 0 && b.y0 > 0 && b.x1 < w - 1 && b.y1 < h - 1
    && !(b.x1 - b.x0 >= bw * 0.97 && b.y1 - b.y0 >= bh * 0.97)
    && hits[i] / b.n > 0.25);
  const out = new Uint8Array(w * h);
  for (let p = 0; p < out.length; p++) if (keep[label[p]]) out[p] = 1;
  return out;
}

/** Tambalan untuk satu balon. `drawShape(ctx)` mengisi bentuk balon dalam koordinat halaman. */
export function erasePatch(source, pw, ph, aabb, drawShape, { mode, color, stroke, feather = 0 }) {
  const pad = Math.max(10, Math.round(Math.min(aabb.w, aabb.h) * 0.12)) + feather;
  const x = Math.max(0, Math.floor(aabb.x - pad)), y = Math.max(0, Math.floor(aabb.y - pad));
  const w = Math.min(pw, Math.ceil(aabb.x + aabb.w + pad)) - x, h = Math.min(ph, Math.ceil(aabb.y + aabb.h + pad)) - y;
  if (w < 2 || h < 2) return null;
  const img = crop(source, x, y, w, h);
  const m = canvas(w, h), mg = ctx2d(m);
  mg.translate(-x, -y);
  drawShape(mg);
  const md = mg.getImageData(0, 0, w, h).data, inside = new Uint8Array(w * h);
  for (let p = 0; p < inside.length; p++) inside[p] = md[p * 4 + 3] > 127 ? 1 : 0;
  let mask = inside;
  if (mode === 'smart') {
    const { color: bg, share } = dominant(img, inside);
    const r = clamp(Math.round(Math.min(aabb.w, aabb.h) * 0.012), 2, 5);
    if (share > 0.5) {
      const box = { x0: aabb.x - x, y0: aabb.y - y, x1: aabb.x + aabb.w - x, y1: aabb.y + aabb.h - y };
      const ink = inkOnFlat(img, inside, bg, box), near = dilate(ink, w, h, r * 3);
      mask = dilate(ink, w, h, r);
      // sisa bayangan kompresi JPG di sekitar huruf
      for (let p = 0; p < mask.length; p++) if (near[p] && !mask[p]) { const e = dist(img.data, p * 4, bg); if (e > 6 && e <= 42) mask[p] = 1; }
    } else if (color) {
      const ink = new Uint8Array(w * h), c = hexRgb(color);
      let n = 0, all = 0;
      for (let p = 0; p < ink.length; p++) if (dist(img.data, p * 4, c) < 70) ink[p] = 1;
      // huruf yang sedikit keluar kotak tetap ikut; bidang besar di luar kotak (rambut, garis panel) tidak
      const { label, boxes } = components(ink, w, h), hits = new Uint32Array(boxes.length);
      for (let p = 0; p < ink.length; p++) if (inside[p]) hits[label[p]]++;
      for (let p = 0; p < ink.length; p++) {
        const l = label[p];
        if (l && hits[l] / boxes[l].n < 0.35) ink[p] = 0;
        n += ink[p]; all += inside[p];
      }
      // warna huruf terlalu mirip latar → tambal seluruh kotak
      if (n > all * 0.01 && n < all * 0.6) mask = dilate(ink, w, h, stroke ? r * 2 + 2 : r + 1);
    }
  }
  inpaint(img, mask);
  const out = canvas(w, h), g = ctx2d(out);
  if (feather > 0 && mode === 'full') {
    g.putImageData(img, 0, 0);
    const soft = canvas(w, h), sg = ctx2d(soft);
    sg.filter = `blur(${feather / 2}px)`;
    sg.drawImage(m, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(soft, 0, 0);
  } else {
    for (let p = 0; p < mask.length; p++) if (!mask[p]) img.data[p * 4 + 3] = 0;
    g.putImageData(img, 0, 0);
  }
  return { canvas: out, x, y };
}

/**
 * Kotak dari AI hanya perkiraan. Cari huruf sebenarnya di sekitarnya, lalu, jika teks berada
 * di balon berlatar rata, lebarkan kotak sampai mengisi balon supaya terjemahan punya ruang.
 */
export function refineBox(source, pw, ph, box) {
  const grow = 1.1, mx = Math.max(box.w * grow, box.h * 0.6, 30), my = Math.max(box.h * 0.6, box.w * 0.4, 30);
  const x = Math.max(0, box.x - mx), y = Math.max(0, box.y - my);
  const w = Math.min(pw, box.x + box.w + mx) - x, h = Math.min(ph, box.y + box.h + my) - y;
  const s = Math.min(1, 520 / Math.max(w, h));
  const img = crop(source, x, y, w, h, s), W = img.width, H = img.height;
  const b = { x0: clamp(Math.floor((box.x - x) * s), 0, W - 1), y0: clamp(Math.floor((box.y - y) * s), 0, H - 1), x1: clamp(Math.ceil((box.x + box.w - x) * s), 1, W), y1: clamp(Math.ceil((box.y + box.h - y) * s), 1, H) };
  const inside = new Uint8Array(W * H);
  for (let yy = b.y0; yy < b.y1; yy++) inside.fill(1, yy * W + b.x0, yy * W + b.x1);
  const { color: bg, share } = dominant(img, inside);
  if (share < 0.45) return { text: box, box, flat: false };

  const light = new Uint8Array(W * H), ink = new Uint8Array(W * H);
  for (let p = 0; p < ink.length; p++) (dist(img.data, p * 4, bg) > 60 ? ink : light)[p] = 1;

  // 1. rapikan ke huruf
  const { boxes } = components(ink, W, H);
  const area = (b.x1 - b.x0) * (b.y1 - b.y0);
  const glyphs = boxes.filter((g) => g && g.x0 > 0 && g.y0 > 0 && g.x1 < W - 1 && g.y1 < H - 1
    && (g.x1 - g.x0 + 1) * (g.y1 - g.y0 + 1) < area * 0.5 && g.x1 - g.x0 < Math.max(b.x1 - b.x0, 12) && g.y1 - g.y0 < Math.max(b.y1 - b.y0, 12));
  const cur = { x0: 1e9, y0: 1e9, x1: -1, y1: -1 }, rest = [];
  const add = (g) => { cur.x0 = Math.min(cur.x0, g.x0); cur.y0 = Math.min(cur.y0, g.y0); cur.x1 = Math.max(cur.x1, g.x1 + 1); cur.y1 = Math.max(cur.y1, g.y1 + 1); };
  for (const g of glyphs) {
    const cx = (g.x0 + g.x1) / 2, cy = (g.y0 + g.y1) / 2;
    if (cx >= b.x0 && cx <= b.x1 && cy >= b.y0 && cy <= b.y1) add(g); else rest.push(g);
  }
  let text = b;
  if (cur.x1 > 0) {
    const sizes = glyphs.map((g) => Math.max(g.x1 - g.x0, g.y1 - g.y0)).sort((p, q) => p - q);
    const gap = Math.max(3, sizes[(sizes.length * 0.7) | 0] * 0.9);
    for (let changed = true; changed;) {
      changed = false;
      for (let i = rest.length - 1; i >= 0; i--) {
        const g = rest[i];
        if (g.x0 <= cur.x1 + gap && g.x1 >= cur.x0 - gap && g.y0 <= cur.y1 + gap && g.y1 >= cur.y0 - gap) { add(g); rest.splice(i, 1); changed = true; }
      }
    }
    const ratio = ((cur.x1 - cur.x0) * (cur.y1 - cur.y0)) / area;
    if (ratio > 0.25 && ratio < 3.5) text = cur;
  }

  // 2. lebarkan di dalam balon: isi banjir dari latar di area teks
  const region = new Uint8Array(W * H), stack = [];
  for (let yy = text.y0; yy < text.y1; yy++) for (let xx = text.x0; xx < text.x1; xx++) {
    const p = yy * W + xx;
    if (light[p]) { region[p] = 1; stack.push(p); }
  }
  while (stack.length) {
    const p = stack.pop(), xx = p % W;
    for (const q of [xx ? p - 1 : -1, xx < W - 1 ? p + 1 : -1, p - W, p + W])
      if (q >= 0 && q < region.length && light[q] && !region[q]) { region[q] = 1; stack.push(q); }
  }
  for (let yy = text.y0; yy < text.y1; yy++) region.fill(1, yy * W + text.x0, yy * W + text.x1);
  const full = (x0, y0, x1, y1) => {
    if (x0 < 0 || y0 < 0 || x1 > W || y1 > H) return false;
    let n = 0;
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) n += region[yy * W + xx];
    return n >= (x1 - x0) * (y1 - y0) * 0.985;
  };
  const step = Math.max(1, Math.round(Math.min(W, H) / 120));
  const maxW = Math.max((text.x1 - text.x0) * 2.6, (text.y1 - text.y0) * 1.1), maxH = Math.max((text.y1 - text.y0) * 1.5, (text.x1 - text.x0) * 0.8);
  // Coba tiga urutan pelebaran dan pakai yang paling luas (balon bulat butuh kompromi lebar dan tinggi).
  const expand = (wide, high) => {
    const r = { ...text };
    for (let moved = true; moved;) {
      moved = false;
      for (let i = 0; i < wide && r.x1 - r.x0 < maxW; i++) {
        const l = full(r.x0 - step, r.y0, r.x0, r.y1), q = full(r.x1, r.y0, r.x1 + step, r.y1);
        if (l) r.x0 -= step;
        if (q) r.x1 += step;
        if (l || q) moved = true; else break;
      }
      for (let i = 0; i < high && r.y1 - r.y0 < maxH; i++) {
        const t = full(r.x0, r.y0 - step, r.x1, r.y0), d = full(r.x0, r.y1, r.x1, r.y1 + step);
        if (t) r.y0 -= step;
        if (d) r.y1 += step;
        if (t || d) moved = true; else break;
      }
    }
    return r;
  };
  const size = (q) => (q.x1 - q.x0) * (q.y1 - q.y0);
  const r = [expand(1, 1), expand(1, 4), expand(4, 1), expand(1, 99)].reduce((p, q) => (size(q) > size(p) * 1.03 ? q : p));
  const back = (q, m) => ({ x: x + (q.x0 + m) / s, y: y + (q.y0 + m) / s, w: (q.x1 - q.x0 - 2 * m) / s, h: (q.y1 - q.y0 - 2 * m) / s });
  const grown = r.x1 - r.x0 > text.x1 - text.x0 || r.y1 - r.y0 > text.y1 - text.y0;
  return { text: back(text, 0), box: back(r, grown ? Math.min(step, 2) : -1), flat: true };
}
