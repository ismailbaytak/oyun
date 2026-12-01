import Phaser from 'phaser';
import { sfx } from '../audio';
import { COLORS, TEXT } from '../theme';

export class UiButton extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.Graphics;
  private label: Phaser.GameObjects.Text;
  private hovered = false;
  private minWidth: number;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    text: string,
    onClick: () => void,
    fontSize = 22,
    minWidth = 110,
  ) {
    super(scene, x, y);
    this.minWidth = minWidth;

    this.bg = scene.add.graphics();
    this.label = scene.add
      .text(0, 0, text, { fontSize: `${fontSize}px`, fontStyle: '700', color: TEXT.main })
      .setOrigin(0.5);
    this.add([this.bg, this.label]);

    this.redraw();
    this.setInteractive({ useHandCursor: true });

    this.on('pointerover', () => {
      this.hovered = true;
      this.redraw();
      this.scene.tweens.add({ targets: this, scale: 1.04, duration: 90 });
    });
    this.on('pointerout', () => {
      this.hovered = false;
      this.redraw();
      this.scene.tweens.add({ targets: this, scale: 1, duration: 90 });
    });
    this.on('pointerdown', () => {
      sfx('click');
      onClick();
    });
  }

  setText(text: string): this {
    this.label.setText(text);
    this.redraw();
    return this;
  }

  private redraw() {
    const w = Math.max(this.minWidth, this.label.width + 44);
    const h = this.label.height + 20;
    this.setSize(w, h);
    if (this.input?.hitArea) (this.input.hitArea as Phaser.Geom.Rectangle).setSize(w, h);

    const g = this.bg;
    g.clear();
    g.fillStyle(this.hovered ? COLORS.cardSelected : COLORS.card, 0.96);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 12);
    g.lineStyle(2, this.hovered ? COLORS.accent : COLORS.border, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 12);
    g.lineStyle(1, 0xffffff, 0.1);
    g.lineBetween(-w / 2 + 12, -h / 2 + 3, w / 2 - 12, -h / 2 + 3);
  }
}

export function createButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  onClick: () => void,
  fontSize = 22,
  minWidth = 110,
): UiButton {
  const button = new UiButton(scene, x, y, label, onClick, fontSize, minWidth);
  scene.add.existing(button);
  return button;
}