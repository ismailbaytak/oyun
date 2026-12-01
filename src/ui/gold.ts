import Phaser from 'phaser';
import { COLORS, TEXT } from '../theme';

// Altın simgesi ve miktarı (simgenin merkezi x,y; miktar sağında)
export function addGoldBadge(
  scene: Phaser.Scene,
  x: number,
  y: number,
  amount: number,
): Phaser.GameObjects.GameObject[] {
  const coin = scene.add.graphics();
  coin.fillStyle(0xb9852a, 1);
  coin.fillCircle(x, y, 13);
  coin.fillStyle(COLORS.accent, 1);
  coin.fillCircle(x, y, 11);
  coin.lineStyle(2, 0xb9852a, 1);
  coin.strokeCircle(x, y, 7);
  coin.fillStyle(0xfff0c0, 0.7);
  coin.fillCircle(x - 4, y - 4, 2.5);

  const text = scene.add
    .text(x + 22, y, amount.toLocaleString('tr-TR'), {
      fontSize: '22px',
      fontStyle: '700',
      color: TEXT.accent,
    })
    .setOrigin(0, 0.5);

  return [coin, text];
}