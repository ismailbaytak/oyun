import Phaser from 'phaser';
import { COLORS, FONT_TITLE, TEXT } from '../theme';

function diamond(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number) {
  g.fillTriangle(x, y - s, x + s, y, x, y + s);
  g.fillTriangle(x, y - s, x - s, y, x, y + s);
}

// Köşelerinde rün elmasları olan yarı saydam panel (merkez koordinatlı)
export function addPanel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha = 0.82,
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  const left = x - w / 2;
  const top = y - h / 2;

  g.fillStyle(COLORS.panel, alpha);
  g.fillRoundedRect(left, top, w, h, 14);
  g.lineStyle(2, COLORS.border, 1);
  g.strokeRoundedRect(left, top, w, h, 14);
  g.lineStyle(1, 0xffffff, 0.06);
  g.strokeRoundedRect(left + 4, top + 4, w - 8, h - 8, 11);

  g.fillStyle(COLORS.accent, 0.9);
  diamond(g, left, top, 6);
  diamond(g, left + w, top, 6);
  diamond(g, left, top + h, 6);
  diamond(g, left + w, top + h, 6);
  return g;
}

// Süslü sahne başlığı (iki yanında çizgi ve elmas)
export function addTitle(scene: Phaser.Scene, text: string, y = 44): Phaser.GameObjects.Text {
  const t = scene.add
    .text(640, y, text, {
      fontFamily: FONT_TITLE,
      fontStyle: '700',
      fontSize: '34px',
      color: TEXT.accent,
      stroke: '#1a1020',
      strokeThickness: 5,
    })
    .setOrigin(0.5);

  const g = scene.add.graphics();
  const half = t.width / 2 + 28;
  g.lineStyle(2, COLORS.accent, 0.7);
  g.lineBetween(640 - half - 120, y, 640 - half, y);
  g.lineBetween(640 + half, y, 640 + half + 120, y);
  g.fillStyle(COLORS.accent, 1);
  diamond(g, 640 - half - 6, y, 5);
  diamond(g, 640 + half + 6, y, 5);
  return t;
}