import Phaser from 'phaser';
import { sfx } from '../audio';
import { COLORS, TEXT } from '../theme';

const R = 36;

// Yuvarlak OTO düğmesi: açıkken parlar ve içindeki ok simgesi döner
export class AutoButton extends Phaser.GameObjects.Container {
  private glow: Phaser.GameObjects.Graphics;
  private disc: Phaser.GameObjects.Graphics;
  private icon: Phaser.GameObjects.Graphics;
  private label: Phaser.GameObjects.Text;
  private autoOn: boolean;
  private hovered = false;
  private spin: Phaser.Tweens.Tween | null = null;
  private pulse: Phaser.Tweens.Tween | null = null;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    on: boolean,
    onToggle: (on: boolean) => void,
  ) {
    super(scene, x, y);
    this.autoOn = on;

    this.glow = scene.add.graphics();
    this.disc = scene.add.graphics();
    this.icon = scene.add.graphics();
    this.icon.y = -8;
    this.label = scene.add
      .text(0, 19, 'OTO', { fontSize: '14px', fontStyle: '700', color: TEXT.muted })
      .setOrigin(0.5);
    this.add([this.glow, this.disc, this.icon, this.label]);

    // Dairesel tıklama alanı
    this.setSize(R * 2, R * 2);
    this.setInteractive({
      hitArea: new Phaser.Geom.Circle(R, R, R),
      hitAreaCallback: Phaser.Geom.Circle.Contains,
      useHandCursor: true,
    });

    this.refresh();

    this.on('pointerover', () => {
      this.hovered = true;
      this.refresh();
      this.scene.tweens.add({ targets: this, scale: 1.07, duration: 90 });
    });
    this.on('pointerout', () => {
      this.hovered = false;
      this.refresh();
      this.scene.tweens.add({ targets: this, scale: 1, duration: 90 });
    });
    this.on('pointerdown', () => {
      this.setAuto(!this.autoOn);
      sfx(this.autoOn ? 'buff' : 'click');
      onToggle(this.autoOn);
    });
  }

  isAuto(): boolean {
    return this.autoOn;
  }

  // Durumu değiştirir (geri çağrıyı tetiklemez; klavye kısayolu ile senkron için)
  setAuto(on: boolean): this {
    this.autoOn = on;
    this.refresh();
    return this;
  }

  private refresh() {
    const on = this.autoOn;

    this.disc.clear();
    this.disc.fillStyle(on ? 0x3a2b10 : COLORS.card, 0.96);
    this.disc.fillCircle(0, 0, R);
    this.disc.lineStyle(3, on || this.hovered ? COLORS.accent : COLORS.border, 1);
    this.disc.strokeCircle(0, 0, R);
    this.disc.lineStyle(1, 0xffffff, 0.1);
    this.disc.strokeCircle(0, 0, R - 5);

    this.glow.clear();
    if (on) {
      this.glow.fillStyle(COLORS.accent, 0.16);
      this.glow.fillCircle(0, 0, R + 9);
      this.glow.fillStyle(COLORS.accent, 0.1);
      this.glow.fillCircle(0, 0, R + 17);
    }
    this.glow.setVisible(on);

    this.drawIcon(on ? COLORS.accent : 0x8b8fbf);
    this.label.setColor(on ? TEXT.accent : TEXT.muted);

    if (on && !this.spin) {
      this.spin = this.scene.tweens.add({
        targets: this.icon,
        angle: 360,
        duration: 2400,
        repeat: -1,
      });
      this.pulse = this.scene.tweens.add({
        targets: this.glow,
        alpha: { from: 0.5, to: 1 },
        duration: 800,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    } else if (!on && this.spin) {
      this.spin.stop();
      this.spin = null;
      this.pulse?.stop();
      this.pulse = null;
      this.icon.setAngle(0);
      this.glow.setAlpha(1);
    }
  }

  // İki yarım daire ok: geri dönüşüm simgesi
  private drawIcon(color: number) {
    const g = this.icon;
    const r = 13;
    g.clear();
    g.lineStyle(3, color, 1);

    const arc = (from: number, to: number) => {
      g.beginPath();
      g.arc(0, 0, r, Phaser.Math.DegToRad(from), Phaser.Math.DegToRad(to), false);
      g.strokePath();
    };
    arc(200, 340);
    arc(20, 160);

    g.fillStyle(color, 1);
    this.arrowHead(Phaser.Math.DegToRad(340), r);
    this.arrowHead(Phaser.Math.DegToRad(160), r);
  }

  private arrowHead(angle: number, r: number) {
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    const tx = -Math.sin(angle); // dönüş yönü
    const ty = Math.cos(angle);
    const nx = Math.cos(angle); // yarıçap yönü
    const ny = Math.sin(angle);
    this.icon.fillTriangle(
      px + tx * 7,
      py + ty * 7,
      px + nx * 5,
      py + ny * 5,
      px - nx * 5,
      py - ny * 5,
    );
  }
}