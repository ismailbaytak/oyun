import Phaser from 'phaser';
import { sfx } from '../audio';
import { COLORS } from '../theme';

const R = 28;

// Yuvarlak duraklat düğmesi (iki çubuk simgesi)
export class PauseButton extends Phaser.GameObjects.Container {
  private disc: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, x: number, y: number, onClick: () => void) {
    super(scene, x, y);

    this.disc = scene.add.graphics();
    this.add(this.disc);

    // Dairesel tıklama alanı
    this.setSize(R * 2, R * 2);
    this.setInteractive({
      hitArea: new Phaser.Geom.Circle(R, R, R),
      hitAreaCallback: Phaser.Geom.Circle.Contains,
      useHandCursor: true,
    });

    this.draw(false);

    this.on('pointerover', () => {
      this.draw(true);
      this.scene.tweens.add({ targets: this, scale: 1.07, duration: 90 });
    });
    this.on('pointerout', () => {
      this.draw(false);
      this.scene.tweens.add({ targets: this, scale: 1, duration: 90 });
    });
    this.on('pointerdown', () => {
      sfx('click');
      onClick();
    });
  }

  private draw(hover: boolean) {
    const g = this.disc;
    g.clear();
    g.fillStyle(COLORS.card, 0.96);
    g.fillCircle(0, 0, R);
    g.lineStyle(3, hover ? COLORS.accent : COLORS.border, 1);
    g.strokeCircle(0, 0, R);
    g.lineStyle(1, 0xffffff, 0.1);
    g.strokeCircle(0, 0, R - 5);

    g.fillStyle(hover ? COLORS.accent : 0xcfd2ff, 1);
    g.fillRoundedRect(-9, -10, 6, 20, 2);
    g.fillRoundedRect(3, -10, 6, 20, 2);
  }
}