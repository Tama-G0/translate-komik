import { canvas, ctx2d, dilate, erasePatch, inpaint, refineBox, rgbHex } from './ops.js';
import { FONTS, clearMeasure, drawShape, drawText, fillShape, shapePath } from './text.js';
import { aiFatal, aiMessage, aiReady, detect, initAI, nativeAI, readBox, translate } from './ai.js';
import { readZip, writeZip } from './zip.js';
import * as store from './store.js';
import { icon, putIcons } from './icons.js';
import { demoText, drawDemo } from './demo.js';

const $ = (id) => document.getElementById(id);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------- keadaan ----------
const LANGS = { Indonesia: 'Indonesian (Bahasa Indonesia)', Inggris: 'English', Melayu: 'Malay', Jawa: 'Javanese', Sunda: 'Sundanese', Jepang: 'Japanese', Korea: 'Korean', Mandarin: 'Simplified Chinese', Thailand: 'Thai', Vietnam: 'Vietnamese', Filipina: 'Filipino', Spanyol: 'Spanish', Portugis: 'Brazilian Portuguese', Prancis: 'French', Jerman: 'German', Rusia: 'Russian' };
const STYLE = { font: 'Comic Neue', size: 0, bold: true, italic: false, case: 'upper', align: 'center', lh: 1, ls: 0, sx: 1, color: '#000000', stroke: '#ffffff', strokeW: 0, shadow: '#000000', shx: 0, shy: 0, shb: 0 };
const PRESETS = [STYLE, { ...STYLE, bold: false, italic: true }, { ...STYLE, font: 'Mali', case: 'none' }, { ...STYLE, font: 'Bangers', bold: false, ls: 1 }, { ...STYLE, font: 'Luckiest Guy', bold: false, strokeW: 3 }];
const PRESET_NAMES = ['Dialog', 'Pikiran', 'Narasi', 'Teriakan', 'Efek suara'];
const KIND_PRESET = { speech: 0, thought: 1, narration: 2, sign: 2, sfx: 4 };
const readLS = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return d; } };
const writeLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* penyimpanan penuh atau diblokir */ } };

const cfg = readLS('panelku.cfg', { source: 'auto', target: 'Indonesia', rtl: true, notes: '', gloss: '', view: innerWidth > 820 ? 'ab' : 'b' });
const presets = Object.values(readLS('panelku.presets', { ...PRESETS }));
let pages = [], cur = 0, sel = [], tool = 'select', allPages = false, busy = null, picking = null, activePreset = 0;
let fonts = []; // huruf milik pengguna: {name, blob}
const view = { z: 1, x: 0, y: 0 };
const page = () => pages[cur];
const chosen = () => (page() ? page().bubbles.filter((b) => sel.includes(b.id)) : []);
const main = () => chosen().at(-1);

function bubble(p, o) {
  const id = Math.max(0, ...p.bubbles.map((b) => b.id)) + 1;
  return { id, x: 0, y: 0, w: 100, h: 60, rot: 0, src: '', tr: '', kind: 'speech', ...presets[0], textW: 0, tx: 0, ty: 0, shape: 'rect', radius: 0, erase: 'smart', fill: '#ffffff', outline: '#000000', outlineW: 0, feather: 0, cap: Math.round(p.w * 0.032), inkColor: null, inkStroke: null, hidden: false, locked: false, ...o };
}
const plain = (b) => Object.fromEntries(Object.entries(b).filter(([k]) => k[0] !== '_'));

// ---------- halaman ----------
const toBlob = (c, type = 'image/png', q) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Gambar terlalu besar untuk diproses browser ini.'))), type, q));
async function load(p) { // gambar dimuat saat dibutuhkan; hanya beberapa yang disimpan di memori
  p.used = performance.now();
  if (!p.img) {
    const img = await createImageBitmap(p.blob);
    if (p.img) img.close(); else p.img = img;
    const old = pages.filter((q) => q.img && q !== p && q !== page()).sort((a, b) => b.used - a.used).slice(3);
    for (const q of old) { q.img.close(); q.img = null; for (const b of q.bubbles) b._p = b._pk = null; }
  }
  return p;
}
async function addImage(blob, name) {
  let img;
  try { img = await createImageBitmap(blob); } catch { throw new Error(`"${name}" bukan gambar yang bisa dibuka.`); }
  const { width: w, height: h } = img, MAX = 12000;
  const made = [];
  for (let y = 0, i = 1; y < h; y += MAX, i++) { // strip webtoon ekstrem dipecah
    const hh = Math.min(MAX, h - y);
    let b = blob, im = img;
    if (h > MAX) { const c = canvas(w, hh); ctx2d(c).drawImage(img, 0, y, w, hh, 0, 0, w, hh); b = await toBlob(c); im = await createImageBitmap(b); }
    const p = { id: uid(), name: h > MAX ? `${name} (${i})` : name, blob: b, w, h: hh, bubbles: [], img: im, paint: null, used: performance.now() };
    thumb(p);
    pages.push(p); made.push(p);
    await store.put('img:' + p.id, b).catch(storeFail);
    if (pages.length > 4 && p !== page()) { im.close(); p.img = null; }
  }
  return made;
}
function thumb(p) {
  const c = (p.thumb ??= canvas(84, 116)), g = c.getContext('2d'), s = Math.max(84 / p.w, 116 / p.h);
  g.save(); g.clearRect(0, 0, 84, 116); g.translate((84 - p.w * s) / 2, 0); g.scale(s, s);
  composeBase(g, p, s); for (const b of p.bubbles) if (!b.hidden) drawText(g, b, s);
  g.restore();
}
async function importFiles(files) {
  const list = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const first = pages.length, isImg = (n) => /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(n);
  const errors = [];
  startBusy('Mengimpor halaman...');
  try {
    for (const f of list) try {
      if (/\.(zip|cbz)$/i.test(f.name)) {
        const z = await readZip(f);
        if (z.some((e) => e.name === 'panelku.json')) { await openProject(z); continue; }
        const imgs = z.filter((e) => isImg(e.name) && !e.name.startsWith('__MACOSX')).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
        if (!imgs.length) throw new Error(`"${f.name}" tidak berisi gambar.`);
        for (const [i, e] of imgs.entries()) { stepBusy(`Mengimpor ${i + 1} dari ${imgs.length}...`, i / imgs.length); await addImage(await e.blob(), e.name.split('/').pop()); }
      } else await addImage(f, f.name || 'Tempelan.png');
    } catch (e) { errors.push(e.message); }
  } finally { endBusy(); }
  if (pages.length > first) await go(first); else refresh();
  changed();
  say(errors.length ? errors.join(' ') : `${pages.length - first} halaman ditambahkan.`, errors.length > 0);
}
async function go(i) {
  if (!pages.length) { cur = 0; sel = []; refresh(); return; }
  cur = clamp(i, 0, pages.length - 1); sel = []; penPts = [];
  const p = page();
  await load(p);
  if (p !== page()) return;
  fit(); refresh(); changed();
}

// ---------- komposisi ----------
function aabb(b) {
  const a = (b.rot * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), w = b.w * c + b.h * s, h = b.w * s + b.h * c;
  return { x: b.x + b.w / 2 - w / 2, y: b.y + b.h / 2 - h / 2, w, h };
}
function patchOf(p, b) {
  if (b.erase !== 'smart' && b.erase !== 'full') return null;
  const key = [b.x, b.y, b.w, b.h, b.rot, b.shape, b.radius, b.erase, b.erase === 'full' ? b.feather : 0, b.inkColor, b.inkStroke, b.shape === 'poly' ? JSON.stringify(b.poly) : ''].join();
  if (b._pk !== key && p.img && !(drag && b._p)) {
    b._p = erasePatch(p.img, p.w, p.h, aabb(b), (g) => fillShape(g, b), { mode: b.erase, color: b.inkColor, stroke: b.inkStroke, feather: b.feather });
    b._pk = key;
  }
  return b._p;
}
function composeBase(g, p, px, shapes = true) {
  if (p.img) g.drawImage(p.img, 0, 0, p.w, p.h);
  for (const b of p.bubbles) if (!b.hidden) { const q = patchOf(p, b); if (q) g.drawImage(q.canvas, q.x, q.y); }
  if (shapes) for (const b of p.bubbles) if (!b.hidden) drawShape(g, b, px);
  if (p.paint) g.drawImage(p.paint, 0, 0);
}
async function renderPage(p) {
  await load(p);
  const c = canvas(p.w, p.h), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, p.w, p.h);
  composeBase(g, p, 1);
  for (const b of p.bubbles) if (!b.hidden) drawText(g, b, 1);
  return c;
}

const cvs = { a: $('cvA'), b: $('cvB') };
let dirty = false;
function draw() { if (!dirty) { dirty = true; requestAnimationFrame(paintAll); } }
function paintAll() {
  dirty = false;
  const dpr = window.devicePixelRatio || 1, p = page();
  for (const [k, c] of Object.entries(cvs)) {
    const w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) continue;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d'), px = view.z * dpr;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
    if (!p?.img) continue;
    g.setTransform(px, 0, 0, px, view.x * dpr, view.y * dpr);
    g.imageSmoothingEnabled = px < 3; g.imageSmoothingQuality = 'high';
    if (k === 'a') g.drawImage(p.img, 0, 0, p.w, p.h);
    else {
      composeBase(g, p, px);
      if (stroke?.preview) g.drawImage(stroke.preview, 0, 0);
      for (const b of p.bubbles) if (!b.hidden) drawText(g, b, px);
    }
    for (const b of p.bubbles) if (!b.hidden) {
      const on = sel.includes(b.id);
      if (on || k === 'a') outline(g, b, on, k === 'a' || on);
    }
    if (penPts.length) {
      g.beginPath(); penPts.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...q)); if (hover) g.lineTo(hover.x, hover.y);
      g.lineWidth = 2 / view.z; g.strokeStyle = '#1ec8e6'; g.stroke();
      for (const q of penPts) knob(g, ...q);
    }
    if (drag?.kind === 'new') { const r = drag.rect; g.lineWidth = 1.5 / view.z; g.strokeStyle = '#1ec8e6'; g.strokeRect(r.x, r.y, r.w, r.h); }
    if (hover && isBrush() && !picking) {
      g.lineWidth = 1.5 / view.z; g.strokeStyle = '#1ec8e6'; g.beginPath(); g.arc(hover.x, hover.y, brush.size / 2, 0, 7); g.stroke();
      if (tool === 'stamp' && brush.from) { const o = brush.off || { x: 0, y: 0 }, q = brush.off ? { x: hover.x + o.x, y: hover.y + o.y } : brush.from; g.strokeStyle = '#ff5b73'; g.beginPath(); g.arc(q.x, q.y, brush.size / 2, 0, 7); g.stroke(); }
    }
  }
}
function knob(g, x, y) { const r = 4 / view.z; g.fillStyle = '#fff'; g.strokeStyle = '#1ec8e6'; g.lineWidth = 1.5 / view.z; g.beginPath(); g.rect(x - r, y - r, 2 * r, 2 * r); g.fill(); g.stroke(); }
const HANDLES = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
function outline(g, b, on, badge) {
  g.save();
  g.translate(b.x + b.w / 2, b.y + b.h / 2); g.rotate((b.rot * Math.PI) / 180);
  const z = view.z, col = on ? '#1ec8e6' : '#d91f3c';
  g.strokeStyle = col; g.lineWidth = 1.5 / z;
  if (b.shape !== 'rect' || b.radius) { shapePath(g, b); g.stroke(); }
  if (b.shape === 'rect' || on) g.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
  if (badge) {
    g.font = `700 ${11 / z}px Inter, sans-serif`;
    const t = String(order(b)), w = g.measureText(t).width + 8 / z;
    g.fillStyle = col; g.fillRect(-b.w / 2, -b.h / 2 - 16 / z, w, 16 / z);
    g.fillStyle = on ? '#04252b' : '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(t, -b.w / 2 + 4 / z, -b.h / 2 - 7.5 / z);
  }
  if (on && sel.length === 1 && !b.locked && tool === 'select') {
    g.beginPath(); g.moveTo(0, -b.h / 2); g.lineTo(0, -b.h / 2 - 24 / z); g.stroke();
    knob(g, 0, -b.h / 2 - 24 / z);
    for (const [hx, hy] of HANDLES) knob(g, (hx * b.w) / 2, (hy * b.h) / 2);
  }
  g.restore();
}
const order = (b) => page().bubbles.indexOf(b) + 1;

function pane() { return cvs.b.clientWidth ? cvs.b : cvs.a; }
function fit() {
  const p = page(), c = pane();
  if (!p || !c.clientWidth) return;
  const tall = p.h / p.w > 2.1;
  view.z = tall ? (c.clientWidth - 24) / p.w : Math.min((c.clientWidth - 24) / p.w, (c.clientHeight - 24) / p.h);
  view.x = (c.clientWidth - p.w * view.z) / 2;
  view.y = tall ? 24 : (c.clientHeight - p.h * view.z) / 2;
  zoomed();
}
function zoomAt(f, x = pane().clientWidth / 2, y = pane().clientHeight / 2) {
  const z = clamp(view.z * f, 0.03, 12); f = z / view.z;
  view.x = x - (x - view.x) * f; view.y = y - (y - view.y) * f; view.z = z;
  zoomed();
}
function zoomed() { $('zoom').textContent = Math.round(view.z * 100) + '%'; draw(); }

// ---------- urungkan ----------
let undoS = [], redoS = [], lastKey = '', lastAt = 0;
const snap = (p) => ({ pid: p.id, bubbles: JSON.stringify(p.bubbles.map(plain)), paint: undefined });
function remember(key = '', p = page()) {
  const now = performance.now();
  if (key && key === lastKey && now - lastAt < 900) { lastAt = now; return; }
  lastKey = key; lastAt = now;
  undoS.push(snap(p)); redoS = [];
  if (undoS.length > 80) undoS.shift();
}
async function step(from, to) {
  const s = from.pop();
  if (!s) return;
  const p = pages.find((q) => q.id === s.pid);
  if (!p) return step(from, to);
  if (p !== page()) await go(pages.indexOf(p));
  if (s.area) { // goresan kuas: tukar piksel
    const g = ctx2d(p.paint), { x, y, data } = s.area;
    to.push({ pid: p.id, area: { x, y, data: g.getImageData(x, y, data.width, data.height) } });
    g.putImageData(data, x, y); p.paintDirty = true;
  } else {
    to.push(snap(p));
    p.bubbles = JSON.parse(s.bubbles);
    sel = sel.filter((id) => p.bubbles.some((b) => b.id === id));
  }
  lastKey = ''; refresh(); changed();
}

// ---------- alat dan penunjuk ----------
const brush = { size: 36, color: '#ffffff', from: null, off: null };
const isBrush = (t = tool) => ['heal', 'stamp', 'brush', 'restore'].includes(t);
let drag = null, hover = null, stroke = null, penPts = [], space = false;
const touches = new Map();
const HINTS = { select: 'Seret di panel Asli untuk memindah area, di panel Hasil untuk menggeser teks', box: 'Seret untuk membuat kotak di sekitar teks', pen: 'Klik titik demi titik mengikuti balon, lalu klik titik pertama untuk menutup', heal: 'Sapukan pada bagian yang ingin ditambal', stamp: 'Alt+klik untuk memilih sumber, lalu sapukan', brush: 'Sapukan warna pada halaman', restore: 'Sapukan untuk membuang tambalan' };
function setTool(t) {
  tool = t; penPts = []; picking = null;
  for (const b of $$('[data-tool]')) b.setAttribute('aria-pressed', b.dataset.tool === t);
  for (const c of Object.values(cvs)) c.style.cursor = t === 'select' ? 'default' : 'crosshair';
  if (isBrush(t) && innerWidth > 820) tab('paint'); else if (!isBrush(t) && !$('paint').hidden) tab('props');
  status(HINTS[t]); draw();
}
const at = (e, c) => { const r = c.getBoundingClientRect(); return { x: (e.clientX - r.left - view.x) / view.z, y: (e.clientY - r.top - view.y) / view.z, sx: e.clientX - r.left, sy: e.clientY - r.top }; };
function local(b, q) { const a = (-b.rot * Math.PI) / 180, dx = q.x - b.x - b.w / 2, dy = q.y - b.y - b.h / 2; return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) }; }
const inBox = (b, q) => { const l = local(b, q); return Math.abs(l.x) <= b.w / 2 && Math.abs(l.y) <= b.h / 2; };
function handleAt(b, q, coarse) {
  const l = local(b, q), r = (coarse ? 18 : 8) / view.z;
  if (Math.hypot(l.x, l.y + b.h / 2 + 24 / view.z) < r) return 'rot';
  return HANDLES.find(([hx, hy]) => Math.abs(l.x - (hx * b.w) / 2) < r && Math.abs(l.y - (hy * b.h) / 2) < r);
}

for (const [k, c] of Object.entries(cvs)) {
  c.addEventListener('pointerdown', (e) => down(e, c, k));
  c.addEventListener('pointermove', (e) => move(e, c));
  for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, (e) => up(e));
  c.addEventListener('pointerleave', () => { hover = null; draw(); });
  c.addEventListener('dblclick', () => { if (main()) { tab('props'); $('tr').focus(); $('tr').select(); } });
  c.addEventListener('contextmenu', (e) => e.preventDefault());
  c.addEventListener('wheel', (e) => {
    e.preventDefault();
    const q = at(e, c), u = e.deltaMode ? 30 : 1;
    if (e.ctrlKey || e.metaKey || e.altKey) zoomAt(Math.exp(-e.deltaY * u * (Math.abs(e.deltaY) < 20 ? 0.012 : 0.002)), q.sx, q.sy);
    else { view.x -= (e.shiftKey ? e.deltaY : e.deltaX) * u; view.y -= (e.shiftKey ? 0 : e.deltaY) * u; draw(); }
  }, { passive: false });
}
function down(e, c, k) {
  const p = page();
  if (!p?.img || busy) return;
  document.activeElement?.blur?.();
  c.setPointerCapture(e.pointerId);
  const q = at(e, c);
  hover = q;
  if (e.pointerType === 'touch') {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) { cancelStroke(); const [a, b] = [...touches.values()]; drag = { kind: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, c }; return; }
  }
  if (space || e.button === 1 || e.button === 2) { drag = { kind: 'pan', x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }; return; }
  if (picking) { pickColor(q, k); return; }
  if (tool === 'box') { drag = { kind: 'new', from: q, rect: { x: q.x, y: q.y, w: 0, h: 0 } }; return; }
  if (tool === 'pen') {
    const f = penPts[0];
    if (f && penPts.length > 2 && Math.hypot(f[0] - q.x, f[1] - q.y) < 12 / view.z) closePen(); else penPts.push([q.x, q.y]);
    draw(); return;
  }
  if (isBrush()) {
    if (tool === 'stamp' && (e.altKey || !brush.from)) { brush.from = { x: q.x, y: q.y }; brush.off = null; status('Sumber dipilih. Sekarang sapukan di bagian yang ingin ditutup'); draw(); return; }
    beginStroke(q); return;
  }
  const m = main(), h = m && sel.length === 1 && !m.locked && handleAt(m, q, e.pointerType === 'touch');
  if (h) { remember(); drag = { kind: h === 'rot' ? 'rot' : 'size', h, b: m, start: plain(m) }; return; }
  const hit = p.bubbles.filter((b) => !b.hidden && inBox(b, q)).sort((a, b) => a.w * a.h - b.w * b.h);
  const top = hit.find((b) => sel.includes(b.id)) || hit[0];
  if (!top) { if (!e.shiftKey) sel = []; drag = { kind: 'pan', x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }; refresh(); return; }
  if (e.shiftKey) sel = sel.includes(top.id) ? sel.filter((i) => i !== top.id) : [...sel, top.id];
  else if (!sel.includes(top.id)) sel = [top.id];
  refresh();
  drag = { kind: 'move', from: q, moved: false, text: k === 'b', items: chosen().filter((b) => !b.locked).map((b) => ({ b, x: b.x, y: b.y, tx: b.tx, ty: b.ty })) };
}
function move(e, c) {
  const q = at(e, c);
  hover = q;
  if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!drag) {
    if (stroke) extendStroke(q);
    else if (tool === 'select' && !picking) { const m = main(), h = m && sel.length === 1 && !m.locked && handleAt(m, q); c.style.cursor = h === 'rot' ? 'grab' : h ? (h[0] && h[1] ? (h[0] * h[1] > 0 ? 'nwse-resize' : 'nesw-resize') : h[0] ? 'ew-resize' : 'ns-resize') : page()?.bubbles.some((b) => !b.hidden && inBox(b, q)) ? 'move' : 'default'; }
    if (isBrush() || penPts.length) draw();
    return;
  }
  if (drag.kind === 'pinch') {
    if (touches.size < 2) return;
    const [a, b] = [...touches.values()], d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, r = c.getBoundingClientRect();
    view.x += cx - drag.cx; view.y += cy - drag.cy; zoomAt(d / drag.d, cx - r.left, cy - r.top);
    Object.assign(drag, { d, cx, cy });
  } else if (drag.kind === 'pan') { view.x = drag.vx + e.clientX - drag.x; view.y = drag.vy + e.clientY - drag.y; }
  else if (drag.kind === 'new') { const f = drag.from; drag.rect = { x: Math.min(f.x, q.x), y: Math.min(f.y, q.y), w: Math.abs(q.x - f.x), h: Math.abs(q.y - f.y) }; }
  else if (drag.kind === 'move') {
    const dx = q.x - drag.from.x, dy = q.y - drag.from.y;
    if (!drag.moved && Math.hypot(dx, dy) * view.z < 3) return;
    if (!drag.moved) { remember(); drag.moved = true; }
    for (const i of drag.items) {
      if (drag.text && (i.b.erase === 'smart' || i.b.erase === 'full')) { const a = (-i.b.rot * Math.PI) / 180; i.b.tx = i.tx + dx * Math.cos(a) - dy * Math.sin(a); i.b.ty = i.ty + dx * Math.sin(a) + dy * Math.cos(a); }
      else { i.b.x = i.x + dx; i.b.y = i.y + dy; }
    }
  } else if (drag.kind === 'rot') {
    const b = drag.b; let a = (Math.atan2(q.x - b.x - b.w / 2, -(q.y - b.y - b.h / 2)) * 180) / Math.PI;
    if (e.shiftKey) a = Math.round(a / 15) * 15; else if (Math.abs(a) < 2) a = 0;
    b.rot = Math.round(a * 10) / 10;
  } else if (drag.kind === 'size') { // sudut seberang tetap di tempat
    const s = drag.start, [hx, hy] = drag.h, l = local(s, q), a = (s.rot * Math.PI) / 180, b = drag.b;
    const w = hx ? Math.max(8, hx * l.x + s.w / 2) : s.w, h = hy ? Math.max(8, hy * l.y + s.h / 2) : s.h;
    const ox = (hx * (w - s.w)) / 2, oy = (hy * (h - s.h)) / 2;
    const cx = s.x + s.w / 2 + ox * Math.cos(a) - oy * Math.sin(a), cy = s.y + s.h / 2 + ox * Math.sin(a) + oy * Math.cos(a);
    Object.assign(b, { x: cx - w / 2, y: cy - h / 2, w, h, _l: null });
  }
  draw();
}
function up(e) {
  touches.delete(e.pointerId);
  if (stroke) { endStroke(); return; }
  const d = drag;
  drag = null;
  if (!d) return;
  if (d.kind === 'new' && d.rect.w * view.z > 8 && d.rect.h * view.z > 8) {
    remember();
    const p = page(), b = bubble(p, d.rect);
    b.cap = Math.round(Math.max(12, Math.min(p.w * 0.05, b.h * 0.6)));
    p.bubbles.push(b); sel = [b.id];
    setTool('select');
    if (aiReady()) say('Kotak dibuat.', false, ['Baca dan terjemahkan', () => acts.read()]);
  }
  if (d.kind !== 'pan' && d.kind !== 'pinch') changed();
  refresh();
}
function closePen() {
  const xs = penPts.map((q) => q[0]), ys = penPts.map((q) => q[1]), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(8, Math.max(...xs) - x), h = Math.max(8, Math.max(...ys) - y);
  remember();
  const p = page(), b = bubble(p, { x, y, w, h, shape: 'poly', erase: 'solid', poly: penPts.map((q) => [(q[0] - x) / w - 0.5, (q[1] - y) / h - 0.5]) });
  p.bubbles.push(b); sel = [b.id]; penPts = [];
  setTool('select'); refresh(); changed();
}

// kuas
function beginStroke(q) {
  const p = page();
  p.paint ??= canvas(p.w, p.h);
  if (tool === 'stamp' && !brush.off) brush.off = { x: brush.from.x - q.x, y: brush.from.y - q.y };
  stroke = { tool, pts: [q], x0: q.x, y0: q.y, x1: q.x, y1: q.y, preview: canvas(p.w, p.h), before: canvas(p.w, p.h) };
  ctx2d(stroke.before).drawImage(p.paint, 0, 0);
  if (tool === 'stamp') { stroke.src = canvas(p.w, p.h); composeBase(stroke.src.getContext('2d'), p, 1); }
  extendStroke(q);
}
function extendStroke(q) {
  const s = stroke, a = s.pts.at(-1), p = page();
  s.pts.push(q);
  s.x0 = Math.min(s.x0, q.x); s.y0 = Math.min(s.y0, q.y); s.x1 = Math.max(s.x1, q.x); s.y1 = Math.max(s.y1, q.y);
  const line = (g, style, op = 'source-over') => { g.save(); g.globalCompositeOperation = op; g.lineCap = g.lineJoin = 'round'; g.lineWidth = brush.size; g.strokeStyle = style; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(q.x + 0.01, q.y); g.stroke(); g.restore(); };
  if (s.tool === 'restore') line(ctx2d(p.paint), '#000', 'destination-out');
  else if (s.tool === 'brush') line(ctx2d(p.paint), brush.color);
  else if (s.tool === 'heal') healPreview(s);
  else { // stempel: pola dari komposit yang digeser
    s.fill ??= (() => { const t = ctx2d(p.paint).createPattern(s.src, 'no-repeat'); t.setTransform(new DOMMatrix().translate(-brush.off.x, -brush.off.y)); return t; })();
    line(ctx2d(p.paint), s.fill);
  }
  draw();
}
function healPreview(s) {
  const g = ctx2d(s.preview);
  g.save(); g.globalCompositeOperation = 'copy'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = brush.size; g.strokeStyle = '#d91f3c88'; g.beginPath();
  s.pts.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](q.x + (i ? 0.01 : 0), q.y)); g.stroke(); g.restore();
}
function endStroke() {
  const s = stroke, p = page(), m = brush.size / 2 + 2;
  stroke = null;
  const x = clamp(Math.floor(s.x0 - m), 0, p.w - 1), y = clamp(Math.floor(s.y0 - m), 0, p.h - 1), w = clamp(Math.ceil(s.x1 + m), x + 1, p.w) - x, h = clamp(Math.ceil(s.y1 + m), y + 1, p.h) - y;
  if (s.tool === 'heal') {
    const pad = 16, X = Math.max(0, x - pad), Y = Math.max(0, y - pad), W = Math.min(p.w, x + w + pad) - X, H = Math.min(p.h, y + h + pad) - Y;
    const c = canvas(W, H), g = ctx2d(c);
    g.translate(-X, -Y); composeBase(g, p, 1); g.setTransform(1, 0, 0, 1, 0, 0);
    const img = g.getImageData(0, 0, W, H), md = ctx2d(s.preview).getImageData(X, Y, W, H).data;
    let mask = new Uint8Array(W * H);
    for (let i = 0; i < mask.length; i++) mask[i] = md[i * 4 + 3] > 10 ? 1 : 0;
    mask = dilate(mask, W, H, 1);
    inpaint(img, mask);
    for (let i = 0; i < mask.length; i++) if (!mask[i]) img.data[i * 4 + 3] = 0;
    g.putImageData(img, 0, 0);
    ctx2d(p.paint).drawImage(c, X, Y);
  }
  undoS.push({ pid: p.id, area: { x, y, data: ctx2d(s.before).getImageData(x, y, w, h) } }); redoS = []; lastKey = '';
  if (undoS.length > 80) undoS.shift();
  p.paintDirty = true;
  refresh(); changed();
}
function cancelStroke() { if (!stroke) return; const g = ctx2d(page().paint); g.clearRect(0, 0, page().w, page().h); g.drawImage(stroke.before, 0, 0); stroke = null; }

function pickColor(q, k) {
  const p = page(), x = clamp(Math.floor(q.x), 0, p.w - 1), y = clamp(Math.floor(q.y), 0, p.h - 1), c = canvas(1, 1), g = ctx2d(c);
  g.translate(-x, -y);
  if (k === 'a') g.drawImage(p.img, 0, 0); else { composeBase(g, p, 1); for (const b of p.bubbles) if (!b.hidden) drawText(g, b, 1); }
  const d = g.getImageData(0, 0, 1, 1).data, hex = rgbHex(d[0], d[1], d[2]), what = picking;
  picking = null; status('Warna diambil: ' + hex);
  if (what === 'brush') { brush.color = hex; $('bcolor').value = hex; } else set({ [what]: hex });
  setTool(tool);
}

// ---------- properti ----------
function set(o, key) {
  const list = chosen().filter((b) => !b.locked);
  if (!list.length) return;
  remember(key || Object.keys(o).join());
  for (const b of list) Object.assign(b, o, { _l: null });
  refresh(); changed();
}
for (const i of $$('[data-k]')) i.addEventListener('input', () => {
  const k = i.dataset.k, v = i.type === 'number' ? parseFloat(i.value) : i.value;
  if (i.type === 'number' && !Number.isFinite(v)) return;
  set({ [k]: i.type === 'number' ? clamp(v, i.min === '' ? -1e5 : +i.min, i.max === '' ? 1e5 : +i.max) : v, ...(k === 'stroke' && main() && !main().strokeW ? { strokeW: 3 } : {}), ...(k === 'fill' ? { erase: 'solid' } : {}) }, k);
});
for (const b of $$('[data-set]')) b.addEventListener('click', () => {
  const [k, v] = b.dataset.set.split(':');
  if (v === 'poly' && !main()?.poly) { setTool('pen'); return; }
  set({ [k]: v });
});
for (const b of $$('[data-flip]')) b.addEventListener('click', () => set({ [b.dataset.flip]: !main()?.[b.dataset.flip] }));
for (const b of $$('[data-pick]')) b.addEventListener('click', () => { picking = b.dataset.pick; status('Klik pada gambar untuk mengambil warna'); });
for (const b of $$('[data-nudge]')) b.addEventListener('click', () => { const m = main(), [x, y] = b.dataset.nudge.split(',').map(Number); if (m) set(y === undefined ? { tx: 0, ty: 0 } : { tx: m.tx + x, ty: m.ty + y }, 'nudge'); });
for (const k of ['src', 'tr']) $(k).addEventListener('input', () => { const b = main(); if (!b || b.locked) return; remember(k + b.id); b[k] = $(k).value; b._l = null; draw(); layersTab(); changed(); });
$('font').addEventListener('change', async () => { const f = $('font').value; await needFonts([f]); set({ font: f }); });
$('presets').innerHTML = PRESET_NAMES.map((n, i) => `<button data-preset="${i}" title="Preset ${n}">${i + 1}</button>`).join('');
for (const b of $$('[data-preset]')) b.addEventListener('click', async () => { activePreset = +b.dataset.preset; await needFonts([presets[activePreset].font]); set({ ...presets[activePreset] }); refresh(); });

const loaded = new Set();
async function needFonts(names) {
  const miss = [...new Set(names)].filter((n) => !loaded.has(n));
  if (!miss.length) return;
  await Promise.all(miss.flatMap((n) => { loaded.add(n); return ['400', '700', 'italic 400', 'italic 700'].map((w) => document.fonts.load(`${w} 40px "${n}"`).catch(() => {})); }));
  clearMeasure();
  for (const p of pages) for (const b of p.bubbles) b._l = null;
  draw();
}
async function addFont(name, blob) {
  const f = new FontFace(name, await blob.arrayBuffer());
  await f.load(); document.fonts.add(f);
  if (!fonts.some((x) => x.name === name)) fonts.push({ name, blob });
  fontList();
}
function fontList() {
  $('font').textContent = '';
  const add = (label, names) => { const g = document.createElement('optgroup'); g.label = label; for (const n of names) g.append(new Option(n, n)); $('font').append(g); };
  if (fonts.length) add('Huruf saya', fonts.map((f) => f.name));
  for (const k of new Set(FONTS.map((f) => f[1]))) add(k, FONTS.filter((f) => f[1] === k).map((f) => f[0]));
}
$('fontfile').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  const name = f.name.replace(/\.[^.]+$/, '').replace(/["\\]/g, '');
  try { await addFont(name, f); await store.put('fonts', fonts).catch(storeFail); await needFonts([name]); set({ font: name }); say(`Huruf "${name}" siap dipakai.`); } catch { say('Berkas huruf itu tidak bisa dibuka.', true); }
});

// ---------- tampilan ----------
function refresh() {
  const p = page(), b = main();
  $('empty').hidden = !!p;
  $('stage').dataset.view = cfg.view;
  $('pageno').textContent = `${p ? cur + 1 : 0}/${pages.length}`;
  $('pagecount').textContent = `(${pages.length})`;
  $('sid').textContent = 'ID: ' + (sel.length > 1 ? sel.length + ' dipilih' : b ? order(b) : '-');
  $('count').textContent = `${p?.bubbles.length || 0} balon`;
  $('fs').disabled = !b || b.locked;
  for (const k of ['src', 'tr']) if (document.activeElement !== $(k)) $(k).value = b?.[k] ?? '';
  for (const i of $$('[data-k]')) if (document.activeElement !== i) i.value = b ? (i.type === 'number' ? Math.round(b[i.dataset.k] * 100) / 100 : b[i.dataset.k]) : i.type === 'color' ? '#000000' : '';
  for (const s of $$('[data-set]')) { const [k, v] = s.dataset.set.split(':'); s.classList.toggle('on', !!b && b[k] === v); }
  for (const s of $$('[data-flip]')) s.classList.toggle('on', !!b?.[s.dataset.flip]);
  for (const s of $$('[data-preset]')) s.classList.toggle('on', !!b && +s.dataset.preset === activePreset);
  $('autosize').classList.toggle('on', !!b && !b.size);
  if (b) { if (![...$('font').options].some((o) => o.value === b.font)) $('font').append(new Option(b.font + ' (belum dimuat)', b.font)); $('font').value = b.font; } else $('font').value = '';
  for (const [a, off] of [['undo', !undoS.length], ['redo', !redoS.length], ['prev', cur < 1], ['next', cur >= pages.length - 1], ...['detect', 'translate', 'auto', 'save', 'export'].map((x) => [x, !p])]) for (const q of $$(`[data-act=${a}]`)) q.disabled = off;
  $('all').setAttribute('aria-pressed', allPages);
  pageTab(); layersTab(); draw();
}
let listKey = '';
function pageTab() {
  const p = page(), key = pages.map((q) => q.id + q.name).join() + cur;
  if (key !== listKey) {
    listKey = key;
    $('pagelist').replaceChildren(...pages.map((q, i) => {
      const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('span'), n = document.createElement('small');
      n.textContent = q.name; s.append(`Halaman ${i + 1}`, n); b.append(q.thumb, s); b.title = q.name;
      b.setAttribute('aria-current', i === cur); b.onclick = () => go(i); li.append(b); return li;
    }));
    $('pagelist').children[cur]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  if (p) {
    $('imginfo').replaceChildren(...[['Ukuran', `${p.w} x ${p.h} px`], ['Berkas', `${(p.blob.size / 1024).toLocaleString('id', { maximumFractionDigits: 0 })} KB`], ['Balon', p.bubbles.length]].flatMap(([a, b]) => [Object.assign(document.createElement('dt'), { textContent: a }), Object.assign(document.createElement('dd'), { textContent: b })]));
    if (document.activeElement !== $('pname')) $('pname').value = p.name;
  }
}
$('pname').addEventListener('input', () => { if (page()) { page().name = $('pname').value; pageTab(); changed(); } });
function layersTab() {
  if ($('layers').hidden) return;
  const p = page();
  if (!p?.bubbles.length) { $('layerlist').replaceChildren(Object.assign(document.createElement('p'), { textContent: 'Belum ada balon di halaman ini.' })); return; }
  $('layerlist').replaceChildren(...p.bubbles.map((b, i) => {
    const li = document.createElement('li'); li.className = sel.includes(b.id) ? 'on' : '';
    const btn = (ic, title, fn, off) => { const q = document.createElement('button'); q.innerHTML = icon(ic); q.title = title; q.setAttribute('aria-label', title); q.className = off ? 'off' : ''; q.onclick = fn; return q; };
    const name = document.createElement('button'); name.className = 'name'; name.append(`${i + 1}. `, Object.assign(document.createElement('span'), { textContent: b.tr || b.src || 'Kosong' }));
    name.onclick = (e) => { sel = e.shiftKey ? [...new Set([...sel, b.id])] : [b.id]; refresh(); };
    const swap = (d) => () => { if (!p.bubbles[i + d]) return; remember(); [p.bubbles[i], p.bubbles[i + d]] = [p.bubbles[i + d], p.bubbles[i]]; refresh(); changed(); };
    li.append(btn('eye', b.hidden ? 'Tampilkan' : 'Sembunyikan', () => { remember(); b.hidden = !b.hidden; refresh(); changed(); }, b.hidden), name, btn('up', 'Naikkan', swap(-1)), btn('down', 'Turunkan', swap(1)), btn(b.locked ? 'lock' : 'unlock', b.locked ? 'Buka kunci' : 'Kunci', () => { remember(); b.locked = !b.locked; refresh(); changed(); }), btn('trash', 'Hapus', () => { remember(); p.bubbles.splice(i, 1); sel = []; refresh(); changed(); }));
    return li;
  }));
}
function tab(t) {
  for (const b of $$('[data-tab]')) { b.setAttribute('aria-selected', b.dataset.tab === t); $(b.dataset.tab).hidden = b.dataset.tab !== t; }
  layersTab();
}
for (const b of $$('[data-tab]')) b.addEventListener('click', () => tab(b.dataset.tab));
const status = (t) => { $('msg').textContent = t; };
let toastT;
function say(text, bad, action) {
  status(text);
  const t = $('toast'); t.textContent = text; t.hidden = false;
  if (action) { const b = Object.assign(document.createElement('button'), { textContent: action[0], className: 'primary', onclick: () => { t.hidden = true; action[1](); } }); b.style.marginLeft = '12px'; t.append(b); }
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, bad || action ? 8000 : 3000);
}
function startBusy(text) { busy = new AbortController(); stepBusy(text); $('busy').hidden = false; $('busy').querySelector('button').focus(); return busy.signal; }
function stepBusy(text, v) { $('busytext').textContent = text; if (v === undefined) $('busybar').removeAttribute('value'); else $('busybar').value = v; }
function endBusy() { busy = null; $('busy').hidden = true; }
function ask(title, text, ok) {
  $('askT').textContent = title; $('askP').textContent = text; $('askOk').textContent = ok;
  const d = $('dlgAsk'); d.returnValue = ''; d.showModal();
  return new Promise((r) => d.addEventListener('close', () => r(d.returnValue === 'ok'), { once: true }));
}

// ---------- Claude ----------
const options = (p) => {
  const before = pages[pages.indexOf(p) - 1];
  return { source: cfg.source === 'auto' ? 'auto' : LANGS[cfg.source], target: LANGS[cfg.target] || cfg.target, rtl: cfg.rtl, notes: cfg.notes.trim(), glossary: cfg.gloss.trim(), context: (before?.bubbles || []).filter((b) => b.tr).slice(-8).map((b) => b.tr) };
};
function fromFinding(p, f) {
  const preset = presets[KIND_PRESET[f.kind] ?? 0];
  let box = { x: f.x, y: f.y, w: f.w, h: f.h }, text = box, flat = false;
  if (Math.abs(f.angle || 0) >= 3) {
    // kotak tegak yang membungkus teks miring → kotak miring yang pas
    const a = (Math.abs(f.angle) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), k = c * c - s * s, w = ((f.w * c - f.h * s) / k + f.w) / 2, h = ((f.h * c - f.w * s) / k + f.h) / 2; // sudut teks jarang terisi penuh, jadi diambil tengahnya
    if (Math.abs(f.angle) < 38 && w > 8 && h > 8) box = { x: f.x + f.w / 2 - w / 2, y: f.y + f.h / 2 - h / 2, w, h };
    box = { x: box.x - box.w * 0.04, y: box.y - box.h * 0.04, w: box.w * 1.08, h: box.h * 1.08 };
  } else ({ text, box, flat } = refineBox(p.img, p.w, p.h, f));
  if (!flat && !(Math.abs(f.angle || 0) >= 3)) box = { x: box.x - 3, y: box.y - 3, w: box.w + 6, h: box.h + 6 };
  // perkiraan ukuran huruf asli, jadi batas atas ukuran otomatis
  const n = [...f.src.replace(/\s/g, '')].length || 1, cjk = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(f.src);
  const est = Math.sqrt((text.w * text.h) / (n * (cjk ? 1.35 : 0.72)));
  const cap = Math.round(clamp(est * (cjk ? 1.1 : 1.15), p.w * 0.014, f.kind === 'sfx' ? 400 : p.w * 0.06));
  const color = f.color || preset.color, strokeC = f.stroke || preset.stroke;
  return { ...preset, ...box, rot: f.angle && Math.abs(f.angle) >= 3 ? f.angle : 0, src: f.src, tr: f.tr || '', kind: f.kind, cap, color, stroke: strokeC, strokeW: f.stroke ? Math.max(2, Math.round(cap * 0.08)) : 0, inkColor: f.color || '#000000', inkStroke: f.stroke || null };
}
async function runAI(mode) { // 'detect' | 'translate' | 'auto'
  if (!needAI()) return;
  const list = allPages ? [...pages] : [page()];
  if (mode === 'translate' && !list.some((p) => p.bubbles.some((b) => b.src))) { say('Belum ada teks terdeteksi. Pakai "Terjemahkan otomatis" atau deteksi dulu.', true); return; }
  const signal = startBusy('Memulai...'), fails = [];
  let n = 0, stopped = false;
  for (const [i, p] of list.entries()) {
    const where = list.length > 1 ? ` halaman ${i + 1} dari ${list.length}` : '', done = i / list.length, bar = list.length > 1 ? done : undefined;
    try {
      await load(p);
      if (mode === 'translate') {
        const with_ = p.bubbles.filter((b) => b.src && !b.locked), empty = with_.filter((b) => !b.tr), todo = empty.length ? empty : with_;
        if (!todo.length) continue;
        stepBusy(`Menerjemahkan ${todo.length} balon${where}...`, bar);
        const got = await translate(todo.map((b) => ({ id: b.id, src: b.src })), options(p), p, signal);
        remember('', p);
        for (const b of todo) if (got.has(b.id)) { b.tr = got.get(b.id); b._l = null; n++; }
      } else {
        stepBusy(`${mode === 'auto' ? 'Membaca dan menerjemahkan' : 'Mendeteksi teks'}${where}...`, bar);
        const found = await detect(p.img, p.w, p.h, options(p), { translate: mode === 'auto', signal, onStep: (k, m) => m > 1 && stepBusy(`Membaca bagian ${k + 1} dari ${m}${where}...`, (i + k / m) / list.length) });
        const made = found.map((f) => fromFinding(p, f));
        await needFonts(made.map((b) => b.font));
        remember('', p);
        p.bubbles = p.bubbles.filter((b) => b.locked);
        for (const b of made) p.bubbles.push(bubble(p, b));
        n += made.length;
        if (p === page()) sel = [];
      }
      thumb(p); saveSoon(); refresh();
    } catch (e) {
      if (e?.code === 'cancelled' || signal.aborted) { stopped = true; break; }
      console.error('Panelku AI', e?.code, e?.message);
      fails.push(aiMessage(e));
      if (aiFatal(e)) break;
    }
  }
  endBusy(); changed(); refresh();
  if (stopped) say('Dibatalkan.');
  else if (fails.length) say(`${fails[0]}${fails.length > 1 ? ` (${fails.length} halaman gagal)` : ''}`, true);
  else say(mode === 'translate' ? `${n} balon diterjemahkan.` : n ? `${n} balon ${mode === 'auto' ? 'diterjemahkan' : 'terdeteksi'}.` : 'Tidak ada teks yang ditemukan.');
}
function needAI() {
  if (aiReady()) return true;
  if (nativeAI) { acts.settings(); $('aiKey').focus(); say('Masukkan kunci API dulu supaya Panelku bisa membaca dan menerjemahkan.', true); return false; }
  say(aiKnown ? 'Claude tidak tersedia di sini. Buka aplikasi ini di claude.ai sambil masuk ke akunmu.' : 'Masih menghubungkan ke Claude. Coba sebentar lagi.', true);
  return false;
}
async function runOne(label, fn) {
  const p = page(), b = main();
  if (!b || b.locked || !needAI()) return;
  const signal = startBusy(label);
  try { const o = await fn(p, b, signal); remember('', p); Object.assign(b, o, { _l: null }); endBusy(); changed(); refresh(); say('Selesai.'); } catch (e) { endBusy(); if (e?.code !== 'cancelled') say(aiMessage(e), true); }
}

// ---------- simpan, buka, ekspor ----------
let downloads = null, saveT, storeWarned = false;
function storeFail() { if (!storeWarned) { storeWarned = true; say('Penyimpanan browser penuh atau diblokir. Simpan proyek ke berkas agar tidak hilang.', true); } }
const meta = () => ({ v: 1, cur, pages: pages.map((p) => ({ id: p.id, name: p.name, w: p.w, h: p.h, paint: !!p.paint, bubbles: p.bubbles.map(plain) })) });
async function saveNow() {
  clearTimeout(saveT); saveT = null;
  try {
    for (const p of pages) if (p.paintDirty && p.paint) { p.paintDirty = false; await store.put('paint:' + p.id, await toBlob(p.paint)); }
    await store.put('project', meta());
  } catch { storeFail(); }
}
function saveSoon() { clearTimeout(saveT); saveT = setTimeout(saveNow, 700); }
let thumbT;
function changed() { saveSoon(); clearTimeout(thumbT); const p = page(); thumbT = setTimeout(() => { if (p?.img && pages.includes(p)) thumb(p); }, 400); }
addEventListener('pagehide', () => { if (saveT) saveNow(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && saveT) saveNow(); });

async function revive(m, getImg, getPaint) {
  const out = [];
  for (const q of m.pages) {
    const blob = await getImg(q);
    if (!blob) continue;
    const p = { id: q.id, name: q.name, w: q.w, h: q.h, blob, img: null, paint: null, used: 0, bubbles: [] };
    for (const b of q.bubbles) p.bubbles.push(bubble(p, b));
    if (q.paint) { const pb = await getPaint(q); if (pb) { p.paint = canvas(p.w, p.h); const im = await createImageBitmap(pb); ctx2d(p.paint).drawImage(im, 0, 0); im.close(); } }
    out.push(p);
  }
  await needFonts(out.flatMap((p) => p.bubbles.map((b) => b.font)));
  for (const p of out) { await load(p); thumb(p); if (out.length > 4) { p.img.close(); p.img = null; for (const b of p.bubbles) b._p = b._pk = null; } }
  return out;
}
async function openProject(z) {
  const by = new Map(z.map((e) => [e.name, e])), m = JSON.parse(await (await by.get('panelku.json').blob()).text());
  if (!Array.isArray(m?.pages)) throw new Error('Berkas proyek ini rusak.');
  const files = new Map(m.pages.map((q) => [q, q.id]));
  for (const q of m.pages) q.id = uid(); // hindari bentrok dengan halaman yang sudah terbuka
  const list = await revive(m, (q) => by.get('img/' + files.get(q))?.blob(), (q) => by.get('paint/' + files.get(q) + '.png')?.blob());
  for (const p of list) { await store.put('img:' + p.id, p.blob).catch(storeFail); p.paintDirty = !!p.paint; pages.push(p); }
}
async function give(filename, data) {
  if (nativeAI) {
    try { const to = await nativeAI.call('save', { filename, data: new Uint8Array(await new Blob([data]).arrayBuffer()) }); say(`Disimpan di ${to}`); } catch (e) { if (e.code === 'declined') status('Penyimpanan dibatalkan'); else say(`Berkas gagal disimpan: ${e.message}`, true); }
    return;
  }
  if (downloads) {
    try { await downloads.save({ filename, data }); say(`"${filename}" disimpan.`); } catch (e) { if (e?.code === 'declined') status('Penyimpanan dibatalkan'); else say('Berkas tidak bisa disimpan di tampilan ini. Coba buka aplikasi di browser komputer.', true); }
    return;
  }
  if (window.claude?.use) { say('Penyimpanan berkas tidak tersedia di tampilan ini.', true); return; }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(data), download: filename });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const stem = (p, i) => `${String(i + 1).padStart(3, '0')}_${p.name.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N}_-]+/gu, '_')}`;
async function exportFiles(scope, ext) {
  const type = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }[ext];
  if (scope === 'one') { await give(`${stem(page(), cur)}.${ext}`, await toBlob(await renderPage(page()), type, 0.93)); return; }
  const signal = startBusy('Mengekspor...'), files = [];
  try {
    for (const [i, p] of pages.entries()) { if (signal.aborted) return; stepBusy(`Mengekspor ${i + 1} dari ${pages.length}...`, i / pages.length); files.push({ name: `${stem(p, i)}.${ext}`, data: await toBlob(await renderPage(p), type, 0.93) }); }
  } finally { endBusy(); }
  await give('panelku-hasil.zip', await writeZip(files));
}

// ---------- perintah ----------
async function openDemo() {
  await needFonts(['Comic Neue', 'Bangers', 'Mali', 'Luckiest Guy']);
  const [p] = await addImage(await toBlob(drawDemo()), 'Contoh.png');
  await load(p);
  for (const f of demoText) p.bubbles.push(bubble(p, fromFinding(p, f)));
  thumb(p);
  await go(pages.indexOf(p));
}
const acts = {
  import: () => $('file').click(), font: () => $('fontfile').click(), demo: openDemo,
  detect: async () => { if (await okReplace()) runAI('detect'); }, auto: async () => { if (await okReplace()) runAI('auto'); }, translate: () => runAI('translate'),
  all: () => { allPages = !allPages; refresh(); status(allPages ? 'Perintah berlaku untuk semua halaman' : 'Perintah berlaku untuk halaman ini'); },
  undo: () => step(undoS, redoS), redo: () => step(redoS, undoS), cancel: () => busy?.abort(),
  view: () => { cfg.view = { ab: 'b', b: 'a', a: 'ab' }[cfg.view]; writeLS('panelku.cfg', cfg); refresh(); fit(); },
  prev: () => cur > 0 && go(cur - 1), next: () => cur < pages.length - 1 && go(cur + 1),
  zin: () => zoomAt(1.25), zout: () => zoomAt(0.8), z100: () => zoomAt(1 / view.z), fit,
  autosize: () => set({ size: main()?.size ? 0 : Math.round(main()?._l?.size || 24) }),
  read: () => runOne('Membaca kotak...', async (p, b, signal) => { const a = aabb(b), x = Math.max(0, a.x), y = Math.max(0, a.y), r = await readBox(p.img, x, y, Math.min(p.w, a.x + a.w) - x, Math.min(p.h, a.y + a.h) - y, options(p), signal); if (!r.src) throw new Error('Tidak ada teks yang terbaca di kotak ini.'); return r; }),
  retr: () => { if (main() && !main().src.trim()) { say('Isi dulu teks aslinya, atau pakai "Baca ulang kotak ini".', true); return; } runOne('Menerjemahkan...', async (p, b, signal) => { const t = await translate([{ id: b.id, src: b.src }], options(p), p, signal); if (!t.has(b.id)) throw { code: 'invalid_json' }; return { tr: t.get(b.id) }; }); },
  styleall: () => { const m = main(); if (!m) return; remember(); for (const b of page().bubbles) if (!b.locked) { for (const k of Object.keys(STYLE)) b[k] = m[k]; b._l = null; } refresh(); changed(); say('Gaya diterapkan ke semua balon di halaman ini.'); },
  stylepreset: () => { const m = main(); if (!m) return; presets[activePreset] = Object.fromEntries(Object.keys(STYLE).map((k) => [k, m[k]])); writeLS('panelku.presets', { ...presets }); say(`Disimpan ke preset ${activePreset + 1} (${PRESET_NAMES[activePreset]}).`); },
  settings: () => { if (nativeAI) { nativeForm(); $('dlgSettings').showModal(); return; } $('aiState').textContent = aiReady() ? 'Claude terhubung. Terjemahan memakai kuota akun Claude milikmu.' : aiKnown ? 'Claude tidak tersedia di tampilan ini. Penyuntingan manual tetap bisa dipakai.' : 'Menghubungkan ke Claude...'; $('dlgSettings').showModal(); },
  save: async () => { const files = [{ name: 'panelku.json', data: JSON.stringify(meta()) }]; for (const p of pages) { files.push({ name: 'img/' + p.id, data: p.blob }); if (p.paint) files.push({ name: `paint/${p.id}.png`, data: await toBlob(p.paint) }); } await give('proyek-panelku.zip', await writeZip(files)); },
  export: () => { const d = $('dlgExport'); d.returnValue = ''; d.showModal(); },
  clearpaint: () => { const p = page(); if (!p?.paint) return; const g = ctx2d(p.paint); undoS.push({ pid: p.id, area: { x: 0, y: 0, data: g.getImageData(0, 0, p.w, p.h) } }); redoS = []; g.clearRect(0, 0, p.w, p.h); p.paintDirty = true; refresh(); changed(); },
  clearbubbles: () => { if (!page()) return; remember(); page().bubbles = []; sel = []; refresh(); changed(); },
  up: () => reorder(-1), downp: () => reorder(1),
  delpage: async () => { const p = page(); if (!p || !(await ask('Hapus halaman ini?', `"${p.name}" beserta terjemahannya akan dihapus dan tidak bisa diurungkan.`, 'Hapus'))) return; pages.splice(pages.indexOf(p), 1); store.del('img:' + p.id).catch(() => {}); store.del('paint:' + p.id).catch(() => {}); await go(cur); changed(); },
  newproj: async () => { if (!pages.length || !(await ask('Kosongkan proyek?', 'Semua halaman dan terjemahan akan dihapus dari aplikasi. Simpan proyek ke berkas dulu bila masih dibutuhkan.', 'Kosongkan'))) return; pages = []; undoS = []; redoS = []; await store.clear().catch(() => {}); if (fonts.length) await store.put('fonts', fonts).catch(() => {}); await go(0); changed(); },
};
async function okReplace() {
  if (!needAI()) return false;
  const old = (allPages ? pages : [page()]).filter((p) => p.bubbles.some((b) => !b.locked)).length;
  return !old || ask('Deteksi ulang?', `Balon yang ada di ${old > 1 ? old + ' halaman' : 'halaman ini'} akan diganti dengan hasil baru. Balon yang dikunci tetap ada, dan langkah ini bisa diurungkan.`, 'Lanjutkan');
}
function reorder(d) { const j = cur + d; if (!pages[j]) return; [pages[cur], pages[j]] = [pages[j], pages[cur]]; cur = j; refresh(); changed(); }
document.addEventListener('click', (e) => { const b = e.target.closest('[data-act],[data-tool]'); if (!b || b.disabled) return; if (b.dataset.tool) setTool(b.dataset.tool); else if (!busy || b.dataset.act === 'cancel') Promise.resolve(acts[b.dataset.act]()).catch((err) => { console.error(err); endBusy(); say(err?.message || 'Terjadi kesalahan.', true); }); });

$('file').addEventListener('change', (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) importFiles(f); });
const stage = $('stage');
addEventListener('dragover', (e) => { e.preventDefault(); stage.classList.add('drop'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) stage.classList.remove('drop'); });
addEventListener('drop', (e) => { e.preventDefault(); stage.classList.remove('drop'); if (e.dataTransfer.files.length && !busy) importFiles(e.dataTransfer.files); });
addEventListener('paste', (e) => { const f = [...e.clipboardData.files]; if (f.length && !busy) { e.preventDefault(); importFiles(f); } });
$('dlgExport').addEventListener('close', (e) => { if (e.target.returnValue === 'ok') exportFiles($('xScope').value, $('xFmt').value).catch((err) => { endBusy(); say(err?.message || 'Ekspor gagal.', true); }); });
$('bsize').addEventListener('input', () => { brush.size = +$('bsize').value; $('bsizeo').textContent = brush.size + ' px'; draw(); });
$('bcolor').addEventListener('input', () => { brush.color = $('bcolor').value; });

$('sSource').append(new Option('Deteksi otomatis', 'auto'), ...Object.keys(LANGS).map((n) => new Option(n, n)));
$('sTarget').append(...Object.keys(LANGS).map((n) => new Option(n, n)));
for (const [id, k] of [['sSource', 'source'], ['sTarget', 'target'], ['sNotes', 'notes'], ['sGloss', 'gloss'], ['sRtl', 'rtl']]) {
  const e = $(id), prop = e.type === 'checkbox' ? 'checked' : 'value';
  e[prop] = cfg[k]; e.addEventListener('input', () => { cfg[k] = e[prop]; writeLS('panelku.cfg', cfg); });
}

// ---------- pengaturan AI di aplikasi Windows ----------
let aiConf = null;
async function nativeForm(fill = true) {
  aiConf = fill || !aiConf ? await nativeAI.call('conf') : aiConf;
  $('nativeAI').hidden = false; $('aiState').hidden = true;
  if (fill) { $('aiProvider').replaceChildren(...Object.entries(aiConf.providers).map(([id, p]) => new Option(p.name, id))); $('aiProvider').value = aiConf.provider; }
  const p = aiConf.providers[$('aiProvider').value];
  $('aiKey').value = ''; $('aiKey').placeholder = p.hasKey ? 'Kunci sudah tersimpan. Isi hanya untuk mengganti.' : 'Tempel kunci API di sini';
  $('aiModel').replaceChildren(...[...new Set([p.model, ...p.models])].map((m) => new Option(m, m)));
  $('aiDrop').hidden = !p.hasKey;
  $('aiResult').textContent = p.hasKey ? `${p.name} siap dipakai.` : `Belum ada kunci ${p.name}.`;
}
if (nativeAI) {
  $('aiProvider').addEventListener('change', () => nativeForm(false));
  $('aiGet').addEventListener('click', () => nativeAI.call('keyPage', $('aiProvider').value));
  $('aiDrop').addEventListener('click', async () => { await nativeAI.refresh(aiConf = await nativeAI.call('dropKey', $('aiProvider').value)); nativeForm(false); });
  $('aiSave').addEventListener('click', async () => {
    $('aiSave').disabled = true; $('aiResult').textContent = 'Memeriksa kunci...';
    try {
      const provider = $('aiProvider').value, model = $('aiModel').value;
      const c = await nativeAI.call('setConf', { provider, model, key: $('aiKey').value });
      const extra = c.available;
      await nativeAI.refresh(aiConf = c); await nativeForm(false);
      $('aiModel').replaceChildren(...[...new Set([model, ...extra])].map((m) => new Option(m, m)));
      $('aiResult').textContent = extra.includes(model) ? `Tersambung ke ${c.providers[provider].name} dengan ${model}.` : `Kunci benar, tetapi ${model} tidak ada di akun ini. Pilih model lain, lalu simpan lagi.`;
      status($('aiResult').textContent);
    } catch (e) { $('aiResult').textContent = aiMessage(e); } finally { $('aiSave').disabled = false; }
  });
}

const KEYS = { v: 'select', b: 'box', t: 'box', p: 'pen', j: 'heal', s: 'stamp', k: 'brush', e: 'restore' };
addEventListener('keydown', (e) => {
  if (busy) { if (e.key === 'Escape') busy.abort(); return; }
  if (document.querySelector('dialog[open]')) return;
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), typing = e.target.matches?.('input,textarea,select');
  if (mod && k === 's') { e.preventDefault(); if (page()) acts.save(); return; }
  if (typing) { if (k === 'escape') e.target.blur(); return; }
  const m = main(), stop = () => e.preventDefault();
  if (mod && k === 'z') { stop(); acts[e.shiftKey ? 'redo' : 'undo'](); } else if (mod && k === 'y') { stop(); acts.redo(); }
  else if (mod && k === 'a' && page()) { stop(); sel = page().bubbles.map((b) => b.id); refresh(); }
  else if (mod && k === 'd' && m) { stop(); remember(); const b = bubble(page(), { ...plain(m), id: undefined, x: m.x + 20, y: m.y + 20 }); b.id = Math.max(...page().bubbles.map((q) => q.id)) + 1; page().bubbles.push(b); sel = [b.id]; refresh(); changed(); }
  else if (mod) return;
  else if (k === ' ') { if (e.target.matches?.('button,summary')) return; stop(); space = true; for (const c of Object.values(cvs)) c.style.cursor = 'grab'; }
  else if ((k === 'delete' || k === 'backspace') && m) { stop(); remember(); const p = page(); p.bubbles = p.bubbles.filter((b) => !sel.includes(b.id) || b.locked); sel = []; refresh(); changed(); }
  else if (k.startsWith('arrow') && m) { stop(); const d = e.shiftKey ? 10 : 1, x = { arrowleft: -d, arrowright: d }[k] || 0, y = { arrowup: -d, arrowdown: d }[k] || 0; remember('arrow'); for (const b of chosen()) if (!b.locked) { b.x += x; b.y += y; } refresh(); changed(); }
  else if (k === 'pageup') { stop(); acts.prev(); } else if (k === 'pagedown') { stop(); acts.next(); }
  else if (k === 'escape') { penPts = []; picking = null; sel = []; setTool('select'); refresh(); }
  else if (k === '+' || k === '=') acts.zin(); else if (k === '-') acts.zout(); else if (k === '0') fit();
  else if (k === '[' || k === ']') { brush.size = clamp(brush.size + (k === ']' ? 4 : -4), 2, 300); $('bsize').value = brush.size; $('bsizeo').textContent = brush.size + ' px'; draw(); }
  else if (KEYS[k]) setTool(KEYS[k]);
});
addEventListener('keyup', (e) => { if (e.key === ' ') { space = false; for (const c of Object.values(cvs)) c.style.cursor = tool === 'select' ? 'default' : 'crosshair'; } });

// ---------- mulai ----------
let aiKnown = false, seen = '';
new ResizeObserver(() => { const k = pane().clientWidth + 'x' + pane().clientHeight; if (k !== seen) { seen = k; fit(); } draw(); }).observe(stage);
putIcons(document); fontList(); tab('props'); setTool('select'); $('bsizeo').textContent = brush.size + ' px'; status('Siap');
initAI().catch(() => false).then((ok) => { aiKnown = true; if (!ok) status(nativeAI ? 'Buka Pengaturan dan masukkan kunci API untuk mulai menerjemahkan' : 'Claude tidak tersedia di tampilan ini, penyuntingan manual tetap bisa dipakai'); });
window.claude?.use?.('downloads').then((d) => { downloads = d; }, () => {});
(async () => {
  try {
    if (await store.openStore()) {
      for (const f of (await store.get('fonts')) || []) await addFont(f.name, f.blob).catch(() => {});
      const m = await store.get('project');
      if (m) {
        pages = await revive(m, (q) => store.get('img:' + q.id), (q) => store.get('paint:' + q.id));
        await go(m.cur || 0);
        return;
      }
    }
  } catch (e) { console.error('Memuat proyek', e); }
  await openDemo();
})();
