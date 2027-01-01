// Halaman contoh yang digambar dengan kode, supaya aplikasi bisa langsung dicoba.
import { canvas, ctx2d } from './ops.js';

export function drawDemo() {
  const c = canvas(1000, 1400), g = ctx2d(c), INK = '#15151b';
  const poly = (pts, fill) => { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fillStyle = fill; g.fill(); };
  const oval = (x, y, rx, ry, fill, line) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.lineWidth = line; g.strokeStyle = INK; g.stroke(); } };
  const tone = (x, y, w, h, step, r0, r1, col) => { g.fillStyle = col; for (let j = 0, yy = y; yy < y + h; yy += step, j++) for (let xx = x + (j % 2) * step / 2; xx < x + w; xx += step) { g.beginPath(); g.arc(xx, yy, r0 + (r1 - r0) * ((yy - y) / h), 0, 7); g.fill(); } };
  const panel = (x, y, w, h, draw) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); draw(); g.restore(); g.lineWidth = 5; g.strokeStyle = INK; g.strokeRect(x, y, w, h); };
  const say = (lines, x, y, size, font = '700 ? "Comic Neue"', col = INK) => { g.font = font.replace('?', size + 'px'); g.textAlign = 'center'; g.fillStyle = col; lines.forEach((t, i) => g.fillText(t, x, y + i * size * 1.12)); };
  const balloon = (x, y, rx, ry, tail) => {
    g.lineWidth = 5; g.strokeStyle = INK; g.fillStyle = '#fff'; g.lineJoin = 'round';
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.stroke();
    poly(tail, '#fff'); g.beginPath(); g.moveTo(...tail[0]); g.lineTo(...tail[1]); g.lineTo(...tail[2]); g.stroke();
    oval(x, y, rx - 1, ry - 1, '#fff');
  };
  g.fillStyle = '#fff'; g.fillRect(0, 0, 1000, 1400);

  panel(40, 40, 920, 470, () => {
    const s = g.createLinearGradient(0, 40, 0, 510); s.addColorStop(0, '#26263a'); s.addColorStop(1, '#7c7c96');
    g.fillStyle = s; g.fillRect(40, 40, 920, 470);
    oval(690, 220, 128, 128, '#f7f3df'); oval(650, 180, 24, 20, '#e2dcc0'); oval(735, 260, 34, 28, '#e2dcc0'); oval(720, 165, 13, 11, '#e2dcc0');
    for (let i = 0; i < 46; i++) oval(50 + (i * 197) % 900, 50 + (i * 83) % 230, 1 + (i % 3) * .7, 1 + (i % 3) * .7, '#fff');
    for (let i = 0; i < 15; i++) { const w = 48 + (i * 37) % 40, h = 60 + (i * 71) % 110, x = 40 + i * 64; g.fillStyle = '#3a3a50'; g.fillRect(x, 460 - h, w, h + 60); g.fillStyle = '#f2dc8c'; for (let k = 0; k < 5; k++) if ((i * 3 + k) % 3) g.fillRect(x + 9 + (k % 2) * 20, 474 - h + ((k / 2) | 0) * 26, 9, 12); }
    poly([[40, 510], [40, 455], [960, 405], [960, 510]], INK);
    const cat = (x, y, f) => { oval(x, y, 33, 48, INK); oval(x + 4 * f, y - 58, 30, 26, INK); poly([[x - 24, y - 70], [x - 20, y - 106], [x + 2, y - 80]], INK); poly([[x + 30, y - 70], [x + 26, y - 106], [x + 4, y - 80]], INK); g.beginPath(); g.moveTo(x - 24 * f, y + 32); g.quadraticCurveTo(x - 92 * f, y + 30, x - 72 * f, y - 34); g.lineWidth = 12; g.lineCap = 'round'; g.strokeStyle = INK; g.stroke(); };
    cat(620, 386, 1); cat(742, 380, -1);
    g.fillStyle = '#fff'; g.fillRect(72, 74, 330, 100); g.lineWidth = 4; g.strokeStyle = INK; g.strokeRect(72, 74, 330, 100);
    say(['Midnight.', 'The last train is gone.'], 237, 116, 29);
  });
  const face = (x, y, r, fur, eye, mad) => {
    for (const s of [-1, 1]) { poly([[x + s * r * .95, y - r * .3], [x + s * r * .82, y - r * 1.4], [x + s * r * .18, y - r * .85]], fur); poly([[x + s * r * .8, y - r * .55], [x + s * r * .74, y - r * 1.12], [x + s * r * .4, y - r * .85]], '#c98f98'); }
    oval(x, y, r * 1.08, r * .92, fur);
    for (const s of [-1, 1]) {
      oval(x + s * r * .44, y - r * .08, r * .27, r * .31, eye, 4); oval(x + s * r * .4, y - r * .04, r * .11, r * .24, INK); oval(x + s * r * .35, y - r * .17, r * .06, r * .07, '#fff');
      if (mad) poly([[x + s * r * .1, y - r * .22], [x + s * r * .8, y - r * .56], [x + s * r * .8, y - r * .4]], INK);
      g.lineWidth = 3; g.strokeStyle = fur === INK ? '#fff' : INK;
      for (const k of [-.1, .06, .22]) { g.beginPath(); g.moveTo(x + s * r * .55, y + r * (.36 + k * .4)); g.lineTo(x + s * r * 1.35, y + r * (.3 + k)); g.stroke(); }
    }
    poly([[x - r * .1, y + r * .24], [x + r * .1, y + r * .24], [x, y + r * .35]], '#e8909c');
    g.lineWidth = 5; g.strokeStyle = fur === INK ? '#fff' : INK; g.beginPath();
    if (mad) { g.moveTo(x - r * .22, y + r * .58); g.quadraticCurveTo(x, y + r * .38, x + r * .22, y + r * .58); } else { g.moveTo(x - r * .24, y + r * .42); g.quadraticCurveTo(x - r * .1, y + r * .58, x, y + r * .38); g.quadraticCurveTo(x + r * .1, y + r * .58, x + r * .24, y + r * .42); }
    g.stroke();
  };
  panel(40, 535, 448, 520, () => {
    g.fillStyle = '#fff'; g.fillRect(40, 535, 448, 520); tone(40, 535, 448, 520, 13, 1, 5, '#b9b9c6');
    face(235, 915, 128, INK, '#ffe06a', true);
    balloon(265, 655, 186, 92, [[215, 736], [226, 792], [270, 742]]);
    say(['You missed it', 'for a fish?!'], 265, 648, 35);
  });
  panel(512, 535, 448, 520, () => {
    g.fillStyle = '#ececf2'; g.fillRect(512, 535, 448, 520); tone(512, 800, 448, 255, 13, 0, 5, '#c4c4d0');
    face(765, 905, 128, '#fff', '#9fd8e8', false);
    g.save(); g.translate(610, 1000); g.rotate(-.5); poly([[58, 0], [108, -32], [98, 0], [108, 32]], '#7f97b4'); oval(0, 0, 70, 32, '#93abc6', 4); oval(-42, -8, 6, 6, INK); g.restore();
    balloon(715, 645, 172, 84, [[740, 720], [775, 772], [790, 706]]);
    say(['It was a very', 'good fish.'], 715, 638, 35);
  });
  panel(40, 1080, 920, 280, () => {
    const s = g.createLinearGradient(40, 0, 960, 0); s.addColorStop(0, '#4c4c66'); s.addColorStop(1, '#a9a9be'); g.fillStyle = s; g.fillRect(40, 1080, 920, 280);
    g.strokeStyle = '#ffffff55'; for (let i = 0; i < 26; i++) { g.lineWidth = 1 + (i % 4); const y = 1088 + (i * 47) % 150; g.beginPath(); g.moveTo(40 + (i * 113) % 300, y); g.lineTo(500 + (i * 71) % 460, y); g.stroke(); }
    poly([[40, 1330], [40, 1238], [760, 1238], [880, 1330]], '#eceaf0'); g.fillStyle = '#d91f3c'; g.fillRect(40, 1300, 805, 12); g.fillStyle = INK; for (let x = 70; x < 700; x += 78) g.fillRect(x, 1254, 54, 30); g.fillRect(40, 1330, 920, 30);
    g.save(); g.translate(500, 1185); g.rotate(-.07); g.font = '104px Bangers'; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 16; g.strokeStyle = '#fff'; g.strokeText('WHOOOSH', 0, 30); g.fillStyle = '#d91f3c'; g.fillText('WHOOOSH', 0, 30); g.restore();
  });
  return c;
}
export const demoText = [
  { x: 90, y: 90, w: 294, h: 66, src: 'Midnight. The last train is gone.', tr: 'Tengah malam. Kereta terakhir sudah pergi.', kind: 'narration', color: '#15151b' },
  { x: 158, y: 620, w: 214, h: 74, src: 'You missed it for a fish?!', tr: 'Kamu ketinggalan kereta gara-gara ikan?!', kind: 'speech', color: '#15151b' },
  { x: 608, y: 610, w: 214, h: 74, src: 'It was a very good fish.', tr: 'Ikannya enak banget, sih.', kind: 'speech', color: '#15151b' },
  { x: 280, y: 1104, w: 440, h: 140, src: 'WHOOOSH', tr: 'WUUUSSS', kind: 'sfx', angle: -4, color: '#d91f3c', stroke: '#ffffff' },
];
