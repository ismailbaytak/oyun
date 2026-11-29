import Phaser from 'phaser';

const W = 1280;
const H = 720;

export type BgTheme = 'menu' | 'forest' | 'cave' | 'fortress' | 'plains';
const THEMES: BgTheme[] = ['menu', 'forest', 'cave', 'fortress', 'plains'];
const SEEDS: Record<BgTheme, number> = { menu: 11, forest: 23, cave: 37, fortress: 41, plains: 53 };

export const bgKey = (theme: string) => `bg-${theme}`;

type G = Phaser.GameObjects.Graphics;
type Rand = () => number;
type Pt = { x: number; y: number };

// ---------- Yardımcılar ----------

function makeRand(seed: number): Rand {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mix(c1: number, c2: number, t: number): number {
  const r = Math.round(((c1 >> 16) & 255) * (1 - t) + ((c2 >> 16) & 255) * t);
  const g = Math.round(((c1 >> 8) & 255) * (1 - t) + ((c2 >> 8) & 255) * t);
  const b = Math.round((c1 & 255) * (1 - t) + (c2 & 255) * t);
  return (r << 16) | (g << 8) | b;
}

// Dikey, çok duraklı renk geçişi
function gradient(g: G, y0: number, y1: number, stops: number[], steps = 60) {
  const h = (y1 - y0) / steps;
  for (let i = 0; i < steps; i++) {
    const pos = (i / (steps - 1)) * (stops.length - 1);
    const idx = Math.min(Math.floor(pos), stops.length - 2);
    g.fillStyle(mix(stops[idx], stops[idx + 1], pos - idx), 1);
    g.fillRect(0, y0 + i * h, W, Math.ceil(h) + 1);
  }
}

// Kenarları karartır, bakışı merkeze toplar
function vignette(g: G, strength: number) {
  const n = 36;
  for (let i = 0; i < n; i++) {
    const a = strength * Math.pow(1 - i / n, 2.2);
    g.fillStyle(0x000000, a);
    g.fillRect(i * 8, 0, 8, H);
    g.fillRect(W - (i + 1) * 8, 0, 8, H);
    g.fillStyle(0x000000, a * 0.7);
    g.fillRect(0, i * 5, W, 5);
    g.fillRect(0, H - (i + 1) * 5, W, 5);
  }
}

function starsField(g: G, r: Rand, count: number, maxY: number) {
  for (let i = 0; i < count; i++) {
    g.fillStyle(0xffffff, 0.25 + r() * 0.6);
    g.fillCircle(r() * W, r() * maxY, r() < 0.08 ? 1.8 : r() < 0.4 ? 1.2 : 0.8);
  }
}

function moon(g: G, x: number, y: number, radius: number) {
  for (let i = 12; i >= 1; i--) {
    g.fillStyle(0xfff1c9, 0.018);
    g.fillCircle(x, y, radius + i * 9);
  }
  g.fillStyle(0xfff4d6, 1);
  g.fillCircle(x, y, radius);
  g.fillStyle(0xd9c9a0, 0.35);
  g.fillCircle(x - radius * 0.32, y - radius * 0.18, radius * 0.2);
  g.fillCircle(x + radius * 0.27, y + radius * 0.27, radius * 0.14);
  g.fillCircle(x + radius * 0.14, y - radius * 0.4, radius * 0.09);
}

// Dalgalı tepe/dağ silueti (altı doldurulur)
function ridge(g: G, color: number, baseY: number, amp: number, r: Rand, bottom = H) {
  const f1 = 0.004 + r() * 0.004;
  const f2 = 0.011 + r() * 0.008;
  const p1 = r() * 6.28;
  const p2 = r() * 6.28;
  const pts: Pt[] = [{ x: 0, y: bottom }];
  for (let x = 0; x <= W; x += 16) {
    pts.push({ x, y: baseY + Math.sin(x * f1 + p1) * amp + Math.sin(x * f2 + p2) * amp * 0.4 });
  }
  pts.push({ x: W, y: bottom });
  g.fillStyle(color, 1);
  g.fillPoints(pts, true);
}

function pine(g: G, x: number, baseY: number, h: number, color: number) {
  const w = h * 0.42;
  g.fillStyle(color, 1);
  g.fillRect(x - w * 0.05, baseY - h * 0.04, w * 0.1, h * 0.06);
  for (let i = 0; i < 3; i++) {
    const tw = w * (0.55 + i * 0.25);
    const yTop = baseY - h + i * h * 0.26;
    const yBot = yTop + h * 0.46;
    g.fillTriangle(x, yTop, x - tw / 2, yBot, x + tw / 2, yBot);
  }
}

function aurora(g: G, r: Rand, color: number, baseY: number, alpha: number) {
  const f = 0.004 + r() * 0.003;
  const p = r() * 6.28;
  for (let layer = 0; layer < 5; layer++) {
    const top: Pt[] = [];
    for (let x = 0; x <= W; x += 20) {
      top.push({ x, y: baseY + Math.sin(x * f + p) * 40 + layer * 14 });
    }
    const bottom = top.map((pt) => ({ x: pt.x, y: pt.y + 90 })).reverse();
    g.fillStyle(color, alpha * (1 - layer * 0.15));
    g.fillPoints([...top, ...bottom], true);
  }
}

function crystals(g: G, r: Rand, x: number, y: number, size: number, color: number) {
  const count = 4 + Math.floor(r() * 3);
  for (let i = 0; i < count; i++) {
    const cx = x + (r() - 0.5) * size * 1.4;
    const h = size * (0.6 + r() * 1.1);
    const w = size * (0.16 + r() * 0.12);
    const lean = (r() - 0.5) * size * 0.3;
    g.fillStyle(color, 0.05);
    g.fillCircle(cx, y - h * 0.5, h * 0.9);
    g.fillStyle(mix(color, 0x000000, 0.35), 1);
    g.fillTriangle(cx - w, y, cx + lean, y - h, cx, y);
    g.fillStyle(color, 0.95);
    g.fillTriangle(cx, y, cx + lean, y - h, cx + w, y);
    g.fillStyle(0xffffff, 0.35);
    g.fillTriangle(cx + w * 0.2, y - h * 0.1, cx + lean, y - h, cx + w * 0.45, y - h * 0.15);
  }
}

function tufts(g: G, r: Rand, count: number, y0: number, color: number, alpha: number) {
  for (let i = 0; i < count; i++) {
    const x = r() * W;
    const y = y0 + r() * (H - y0 - 10);
    const s = 4 + (y - y0) / 60;
    g.fillStyle(color, alpha);
    g.fillTriangle(x - s * 0.6, y, x - s * 0.2, y - s * 1.6, x, y);
    g.fillTriangle(x, y, x + s * 0.1, y - s * 2, x + s * 0.6, y);
  }
}

// ---------- Temalar ----------

function drawMenu(g: G, r: Rand) {
  gradient(g, 0, H, [0x090a1c, 0x16183a, 0x2f2b5e, 0x6b4a7a]);
  starsField(g, r, 220, H * 0.7);
  aurora(g, r, 0x6fe3d1, 150, 0.1);
  aurora(g, r, 0x9b8cff, 220, 0.09);
  moon(g, 1000, 170, 44);

  ridge(g, 0x1f1c40, 470, 40, r);
  ridge(g, 0x15132e, 540, 34, r);
  ridge(g, 0x0d0c1f, 610, 26, r);
  g.fillStyle(0x0a0918, 1);
  g.fillRect(0, 660, W, 60);

  for (const [x, h] of [[60, 420], [175, 300], [1220, 440], [1105, 320]]) {
    pine(g, x, H + 10, h, 0x0a0918);
  }
  vignette(g, 0.6);
}

function drawForest(g: G, r: Rand) {
  const horizon = 150;
  gradient(g, 0, horizon + 20, [0x0a1424, 0x143642, 0x3d8c7c]);
  starsField(g, r, 70, 90);
  moon(g, 1060, 62, 24);

  for (let x = -20; x < W + 40; x += 22 + r() * 10) pine(g, x, horizon + 8, 60 + r() * 40, 0x1f5654);
  for (let x = -20; x < W + 40; x += 34 + r() * 14) pine(g, x, horizon + 12, 95 + r() * 45, 0x15403f);

  gradient(g, horizon, H, [0x2e6b4d, 0x1f4a36, 0x10281d]);
  for (let i = 0; i < 46; i++) {
    g.fillStyle(r() < 0.5 ? 0x4a9a68 : 0x0b1d14, 0.16);
    g.fillEllipse(r() * W, horizon + 30 + r() * (H - horizon - 30), 80 + r() * 160, 14 + r() * 22);
  }
  tufts(g, r, 160, horizon + 24, 0x4fa56c, 0.55);

  // Parlayan mantarlar
  for (let i = 0; i < 16; i++) {
    const x = r() * W;
    const y = 300 + r() * 380;
    g.fillStyle(0x7dffcf, 0.06);
    g.fillCircle(x, y, 22);
    g.fillStyle(0xcfeee3, 0.9);
    g.fillRect(x - 1.5, y, 3, 8);
    g.fillStyle(0x7dffcf, 0.95);
    g.fillEllipse(x, y, 13, 8);
  }

  // Kadrajı çerçeveleyen yakın çamlar
  for (const [x, h] of [[40, 560], [1240, 620], [-30, 420], [1310, 460]]) {
    pine(g, x, H + 30, h, 0x07140f);
  }

  // Işık huzmeleri
  for (const x0 of [300, 560, 820]) {
    g.fillStyle(0xd7ffe9, 0.045);
    g.fillPoints(
      [{ x: x0, y: 0 }, { x: x0 + 70, y: 0 }, { x: x0 + 330, y: 560 }, { x: x0 + 150, y: 560 }],
      true,
    );
  }
  vignette(g, 0.55);
}

function drawCave(g: G, r: Rand) {
  const horizon = 190;
  gradient(g, 0, horizon + 30, [0x090710, 0x1b1526, 0x30263d]);
  for (let i = 0; i < 36; i++) {
    g.fillStyle(r() < 0.5 ? 0x120d1a : 0x3a2f48, 0.28);
    g.fillEllipse(r() * W, 40 + r() * 190, 140 + r() * 260, 50 + r() * 90);
  }
  crystals(g, r, 330, horizon + 6, 46, 0x6fe3d1);
  crystals(g, r, 930, horizon + 2, 54, 0x9b8cff);

  gradient(g, horizon, H, [0x40344c, 0x2c2336, 0x150f1d]);
  for (let i = 0; i < 70; i++) {
    g.fillStyle(r() < 0.5 ? 0x5a4b69 : 0x0d0913, 0.22);
    g.fillEllipse(r() * W, horizon + 20 + r() * (H - horizon - 20), 24 + r() * 60, 8 + r() * 16);
  }
  // Merkezde soğuk ışık havuzu
  for (let i = 8; i >= 1; i--) {
    g.fillStyle(0x6fe3d1, 0.018);
    g.fillEllipse(640, 400, i * 120, i * 54);
  }
  crystals(g, r, 90, 330, 60, 0x6fe3d1);
  crystals(g, r, 1200, 310, 66, 0x9b8cff);
  crystals(g, r, 180, 690, 70, 0x9b8cff);
  crystals(g, r, 1110, 700, 62, 0x6fe3d1);

  // Sarkıtlar ve dikitler
  for (let x = -20; x < W + 20; x += 16 + r() * 24) {
    const len = 40 + r() * 150;
    const w = 14 + r() * 24;
    g.fillStyle(mix(0x07050c, 0x2d2437, r() * 0.7), 1);
    g.fillTriangle(x - w / 2, 0, x + w / 2, 0, x + (r() - 0.5) * 10, len);
  }
  for (let x = 0; x < W; x += 60 + r() * 80) {
    const len = 30 + r() * 80;
    const w = 20 + r() * 30;
    g.fillStyle(mix(0x07050c, 0x241c2d, r() * 0.7), 1);
    g.fillTriangle(x - w / 2, H, x + w / 2, H, x + (r() - 0.5) * 8, H - len);
  }
  vignette(g, 0.75);
}

function drawFortress(g: G, r: Rand) {
  const horizon = 180;
  gradient(g, 0, horizon + 30, [0x180a1a, 0x5a1f2e, 0xd2643a, 0xffb25c]);
  for (let i = 10; i >= 1; i--) {
    g.fillStyle(0xffd08a, 0.03);
    g.fillCircle(640, horizon - 8, 28 + i * 14);
  }
  g.fillStyle(0xffe2a8, 1);
  g.fillCircle(640, horizon - 8, 30);
  for (let i = 0; i < 14; i++) {
    g.fillStyle(0x2a0f1b, 0.25);
    g.fillEllipse(r() * W, 30 + r() * 120, 160 + r() * 200, 30 + r() * 40);
  }
  ridge(g, 0x3b1722, horizon - 6, 16, r, horizon + 30);

  // Kale surları ve kuleler
  const wallTop = horizon - 74;
  g.fillStyle(0x24101a, 1);
  g.fillRect(0, wallTop, W, 90);
  for (let x = 0; x < W; x += 36) g.fillRect(x, wallTop - 14, 20, 14);

  for (const tx of [150, 640, 1130]) {
    g.fillStyle(0x1c0c14, 1);
    g.fillRect(tx - 48, wallTop - 90, 96, 180);
    g.fillStyle(0x7a1b2a, 1);
    g.fillTriangle(tx - 58, wallTop - 90, tx + 58, wallTop - 90, tx, wallTop - 172);
    g.fillStyle(0xffc857, 0.95);
    g.fillRect(tx - 6, wallTop - 62, 12, 22);
  }
  // Kale kapısı
  g.fillStyle(0x090307, 1);
  g.fillRect(610, wallTop + 20, 60, 70);
  g.fillCircle(640, wallTop + 20, 30);

  // Sancaklar ve meşaleler
  for (const x of [380, 900]) {
    g.fillStyle(0x9b1c2e, 1);
    g.fillRect(x - 14, wallTop - 4, 28, 54);
    g.fillTriangle(x - 14, wallTop + 50, x + 14, wallTop + 50, x, wallTop + 36);
  }
  for (const x of [260, 500, 780, 1020]) {
    for (let i = 6; i >= 1; i--) {
      g.fillStyle(0xff9a3d, 0.025);
      g.fillCircle(x, wallTop + 30, i * 12);
    }
    g.fillStyle(0x3a2a22, 1);
    g.fillRect(x - 2, wallTop + 34, 4, 18);
    g.fillStyle(0xffa63d, 1);
    g.fillEllipse(x, wallTop + 26, 10, 18);
    g.fillStyle(0xffe08a, 1);
    g.fillEllipse(x, wallTop + 29, 5, 10);
  }

  // Perspektifli taş zemin
  gradient(g, horizon, H, [0x4b3a40, 0x2f2429, 0x181114]);
  g.lineStyle(1.5, 0x000000, 0.3);
  for (let i = 1; i <= 14; i++) {
    const y = horizon + (H - horizon) * Math.pow(i / 14, 1.9);
    g.lineBetween(0, y, W, y);
  }
  for (let xb = -1400; xb <= 2680; xb += 170) {
    g.lineBetween(640 + (xb - 640) * 0.08, horizon, xb, H);
  }
  for (let i = 6; i >= 1; i--) {
    g.fillStyle(0xff6a2a, 0.02);
    g.fillEllipse(80, 700, i * 120, i * 50);
    g.fillEllipse(1200, 700, i * 120, i * 50);
  }
  vignette(g, 0.6);
}

function drawPlains(g: G, r: Rand) {
  const horizon = 165;
  gradient(g, 0, horizon + 60, [0x1f2461, 0x7a4a8d, 0xf0996b, 0xffd28f]);
  for (let i = 10; i >= 1; i--) {
    g.fillStyle(0xffe1a8, 0.03);
    g.fillCircle(300, horizon - 6, 24 + i * 12);
  }
  g.fillStyle(0xfff0c8, 1);
  g.fillCircle(300, horizon - 6, 26);
  for (let i = 0; i < 10; i++) {
    g.fillStyle(0xffc0a0, 0.22);
    g.fillEllipse(r() * W, 40 + r() * 100, 160 + r() * 200, 22 + r() * 26);
  }
  ridge(g, 0x5d4687, horizon + 6, 20, r);
  ridge(g, 0x3f5a52, horizon + 34, 14, r);
  gradient(g, horizon + 58, H, [0x3f5a52, 0x4a7a4a, 0x2c5236]);

  const flowerColors = [0xffd166, 0xff8fa3, 0xf4f1de, 0x9bf6ff];
  for (let i = 0; i < 110; i++) {
    const y = horizon + 80 + r() * (H - horizon - 90);
    g.fillStyle(flowerColors[Math.floor(r() * 4)], 0.9);
    g.fillCircle(r() * W, y, 1.6 + (y - horizon) / 220);
  }
  tufts(g, r, 140, horizon + 70, 0x6bb26b, 0.5);
  vignette(g, 0.5);
}

const DRAWERS: Record<BgTheme, (g: G, r: Rand) => void> = {
  menu: drawMenu,
  forest: drawForest,
  cave: drawCave,
  fortress: drawFortress,
  plains: drawPlains,
};

// Tüm arka plan dokularını bir kez üretir (PreloadScene'den çağrılır)
export function generateBackgrounds(scene: Phaser.Scene) {
  for (const theme of THEMES) {
    const key = bgKey(theme);
    if (scene.textures.exists(key)) continue;
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    DRAWERS[theme](g, makeRand(SEEDS[theme]));
    g.generateTexture(key, W, H);
    g.destroy();
  }
}

// ---------- Hareketli ortam efektleri ----------

interface Drift {
  count: number;
  color: number;
  r: [number, number];
  alpha: [number, number];
  area: [number, number, number, number]; // x0, y0, x1, y1
  dx: number;
  dy: number;
  dur: [number, number];
  loop?: boolean; // true: yoyo yerine baştan başlar (yükselen kor gibi)
}

function drift(scene: Phaser.Scene, cfg: Drift) {
  for (let i = 0; i < cfg.count; i++) {
    const x = Phaser.Math.FloatBetween(cfg.area[0], cfg.area[2]);
    const y = Phaser.Math.FloatBetween(cfg.area[1], cfg.area[3]);
    const dot = scene.add
      .circle(x, y, Phaser.Math.FloatBetween(cfg.r[0], cfg.r[1]), cfg.color, cfg.alpha[1])
      .setDepth(-900);
    const delay = Phaser.Math.Between(0, 2500);

    scene.tweens.add({
      targets: dot,
      x: x + Phaser.Math.Between(-cfg.dx, cfg.dx),
      y: y + cfg.dy,
      duration: Phaser.Math.Between(cfg.dur[0], cfg.dur[1]),
      yoyo: !cfg.loop,
      repeat: -1,
      ease: 'Sine.easeInOut',
      delay,
    });
    scene.tweens.add({
      targets: dot,
      alpha: cfg.alpha[0],
      duration: Phaser.Math.Between(700, 1800),
      yoyo: true,
      repeat: -1,
      delay,
    });
  }
}

const AMBIENT: Record<BgTheme, (scene: Phaser.Scene) => void> = {
  menu: (s) =>
    drift(s, { count: 30, color: 0xffffff, r: [1, 2.2], alpha: [0.15, 0.9], area: [0, 0, W, 430], dx: 4, dy: 0, dur: [1200, 3200] }),
  forest: (s) =>
    drift(s, { count: 18, color: 0xe9ff70, r: [2, 3.5], alpha: [0.1, 0.95], area: [60, 200, W - 60, 680], dx: 50, dy: -30, dur: [2500, 5000] }),
  cave: (s) =>
    drift(s, { count: 16, color: 0x9bf6ff, r: [1.5, 2.5], alpha: [0.1, 0.6], area: [60, 120, W - 60, 680], dx: 24, dy: -50, dur: [3000, 6000] }),
  fortress: (s) =>
    drift(s, { count: 22, color: 0xffa63d, r: [1.5, 2.8], alpha: [0.2, 0.9], area: [0, 420, W, 720], dx: 30, dy: -260, dur: [3500, 6500], loop: true }),
  plains: (s) =>
    drift(s, { count: 14, color: 0xfff0c8, r: [1.5, 2.6], alpha: [0.2, 0.8], area: [0, 220, W, 700], dx: 90, dy: -20, dur: [4000, 8000] }),
};

// Sahneye arka plan resmi ve ortam efektlerini ekler (en arkada çizilir)
export function addBackground(scene: Phaser.Scene, theme: string) {
  const t: BgTheme = THEMES.includes(theme as BgTheme) ? (theme as BgTheme) : 'plains';
  scene.add.image(W / 2, H / 2, bgKey(t)).setDepth(-1000);
  AMBIENT[t](scene);
}