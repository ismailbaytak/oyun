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