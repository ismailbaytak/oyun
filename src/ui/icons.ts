import Phaser from 'phaser';

export function drawDiamond(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  size: number,
  color: number,
) {
  g.fillStyle(color, 1);
  g.fillTriangle(x, y - size, x + size, y, x, y + size);
  g.fillTriangle(x, y - size, x - size, y, x, y + size);
}

export function drawCheck(g: Phaser.GameObjects.Graphics, x: number, y: number, color = 0x7ee8a2) {
  g.lineStyle(4, color, 1);
  g.lineBetween(x - 9, y + 2, x - 3, y + 9);
  g.lineBetween(x - 3, y + 9, x + 10, y - 6);
}

export function drawLock(g: Phaser.GameObjects.Graphics, x: number, y: number, color = 0x6b6f9c) {
  g.fillStyle(color, 1);
  g.fillRoundedRect(x - 9, y - 2, 18, 13, 3);
  g.lineStyle(3, color, 1);
  g.beginPath();
  g.arc(x, y - 2, 6, Math.PI, 0, false);
  g.strokePath();
}
function starPoints(cx: number, cy: number, radius: number): { x: number; y: number }[] {
  const points: { x: number; y: number }[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? radius : radius * 0.45;
    points.push({ x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r });
  }
  return points;
}

// Yan yana `total` yıldız çizer; ilk `filled` tanesi dolu, kalanlar boş çerçeve
export function drawStars(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  filled: number,
  total: number,
  size: number,
  gap = size * 2.4,
) {
  for (let i = 0; i < total; i++) {
    const points = starPoints(x + i * gap, y, size);
    if (i < filled) {
      g.fillStyle(0xf2b950, 1);
      g.fillPoints(points, true);
      g.lineStyle(1.5, 0xb9852a, 1);
      g.strokePoints(points, true);
    } else {
      g.lineStyle(2, 0x5c5f8a, 1);
      g.strokePoints(points, true);
    }
  }
}