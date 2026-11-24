import Phaser from 'phaser';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    const { width, height } = this.scale;

    this.add
      .text(width / 2, 80, 'Oyun Projesi - Aşama 1', {
        fontSize: '32px',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    const box = this.add.rectangle(width / 2, height / 2, 120, 120, 0x4cc9f0);

    this.tweens.add({
      targets: box,
      y: height / 2 - 60,
      duration: 600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }
}