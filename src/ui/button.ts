import Phaser from 'phaser';
import { sfx } from '../audio';

export function createButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  onClick: () => void,
  fontSize = 22,
): Phaser.GameObjects.Text {
  const btn = scene.add
    .text(x, y, label, {
      fontSize: `${fontSize}px`,
      color: '#ffffff',
      backgroundColor: '#3a3f5c',
      padding: { x: 18, y: 10 },
    })
    .setOrigin(0.5);

  btn.setInteractive({ useHandCursor: true });
  btn.on('pointerover', () => btn.setBackgroundColor('#4d5380'));
  btn.on('pointerout', () => btn.setBackgroundColor('#3a3f5c'));
  btn.on('pointerdown', () => {
    sfx('click');
    onClick();
  });
  return btn;
}