import Phaser from 'phaser';
import { createButton } from '../ui/button';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create() {
    this.add
      .text(640, 240, 'OYUN ADI', { fontSize: '72px', color: '#ffffff' })
      .setOrigin(0.5);
    this.add
      .text(640, 320, 'Tur bazlı 3v3 savaş', { fontSize: '24px', color: '#aaaaaa' })
      .setOrigin(0.5);
    createButton(this, 640, 460, 'Başla', () => this.scene.start('Select'), 32);
  }
}