import Phaser from 'phaser';
import { loadSave } from '../save';
import { COLORS, FONT_TITLE, GAME_TAGLINE, GAME_TITLE, TEXT } from '../theme';
import { addGoldBadge } from '../ui/gold';
import { createButton } from '../ui/button';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create() {
    this.drawEmblem(640, 120);
    addGoldBadge(this, 1090, 40, loadSave().gold);

    const title = this.add
      .text(640, 232, GAME_TITLE, {
        fontFamily: FONT_TITLE,
        fontStyle: '700',
        fontSize: '84px',
        color: '#ffffff',
        stroke: '#2a1a3a',
        strokeThickness: 8,
      })
      .setOrigin(0.5);
    title.setTint(0xfff6dc, 0xfff6dc, 0xf2b950, 0xf2b950);
    this.tweens.add({
      targets: title,
      y: 228,
      duration: 2600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.add
      .text(640, 304, GAME_TAGLINE, { fontSize: '22px', color: TEXT.muted })
      .setOrigin(0.5);

    createButton(this, 640, 385, 'Başla', () => this.scene.start('ModeSelect'), 32);
    const afkBtn = createButton(this, 640, 460, 'AFK Farm', () => this.scene.start('Afk'), 24);
    createButton(this, 640, 523, 'Kahramanlar', () => this.scene.start('Heroes'), 24);
    createButton(this, 640, 586, 'Envanter', () => this.scene.start('Inventory'), 24);
    createButton(this, 640, 649, 'Ayarlar', () => this.scene.start('Settings'), 24);

    // AFK durumu: devam ediyor ya da ödüller hazır
    const afk = loadSave().afk;
    if (afk) {
      const done = Date.now() >= afk.endsAt;
      this.add
        .text(640 + afkBtn.width / 2 + 16, 460, done ? 'Ödüller hazır!' : 'Devam ediyor', {
          fontSize: '16px',
          fontStyle: '700',
          color: done ? '#7ee8a2' : '#8fe9ff',
        })
        .setOrigin(0, 0.5);
    }
  }

  // Yavaşça dönen rün amblemi
  private drawEmblem(x: number, y: number) {
    const g = this.add.graphics({ x, y });
    g.lineStyle(3, COLORS.accent, 1);
    g.strokeCircle(0, 0, 50);
    g.lineStyle(1.5, COLORS.accent, 0.6);
    g.strokeCircle(0, 0, 58);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.lineBetween(Math.cos(a) * 50, Math.sin(a) * 50, Math.cos(a) * 58, Math.sin(a) * 58);
    }
    g.fillStyle(COLORS.accent, 1);
    g.fillTriangle(0, -38, 8, 0, -8, 0);
    g.fillTriangle(0, 38, 8, 0, -8, 0);
    g.fillTriangle(-38, 0, 0, 8, 0, -8);
    g.fillTriangle(38, 0, 0, 8, 0, -8);
    g.fillStyle(0xffffff, 0.9);
    g.fillCircle(0, 0, 4);
    this.tweens.add({ targets: g, angle: 360, duration: 40000, repeat: -1 });
  }
}