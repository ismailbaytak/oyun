import Phaser from 'phaser';
import { sfx } from '../audio';
import { bgKey } from '../gfx/backgrounds';
import { COLORS, FONT_TITLE, TEXT } from '../theme';
import { createButton } from '../ui/button';
import { addPanel, addTitle } from '../ui/panel';

// Başla'dan sonraki ilk ekran: Haritalar ya da Zindanlar
export class ModeSelectScene extends Phaser.Scene {
  constructor() {
    super('ModeSelect');
  }

  create() {
    addTitle(this, 'Haritalar ve Zindanlar');

    this.buildCard(
      340,
      'Haritalar',
      'forest',
      [
        'Bölüm bölüm ilerle',
        'Tecrübe meyvesi, altın ve ekipman kazan',
        'İstediğin bölümü tekrar oynayabilirsin',
      ],
      () => this.scene.start('MapSelect'),
    );
    this.buildCard(
      940,
      'Zindanlar',
      'cave',
      [
        "Boss'a meydan oku",
        'Altın, ekipman ve karakter parçaları kazan',
        'Giriş şartı ve soğuma süresi var',
      ],
      () => this.scene.start('DungeonSelect'),
    );

    createButton(this, 120, 676, 'Geri', () => this.scene.start('Menu'), 20);
  }

  private buildCard(
    x: number,
    title: string,
    theme: string,
    lines: string[],
    onClick: () => void,
  ) {
    addPanel(this, x, 380, 520, 440);

    const key = this.textures.exists(bgKey(theme)) ? bgKey(theme) : bgKey('plains');
    this.add.image(x, 290, key).setDisplaySize(440, 248);
    this.add.rectangle(x, 290, 440, 248).setStrokeStyle(2, COLORS.border);

    this.add
      .text(x, 446, title, {
        fontFamily: FONT_TITLE,
        fontStyle: '700',
        fontSize: '32px',
        color: TEXT.accent,
      })
      .setOrigin(0.5);
    this.add
      .text(x, 508, lines, { fontSize: '16px', color: TEXT.main, align: 'center', lineSpacing: 8 })
      .setOrigin(0.5);

    // Üzerine gelince altın çerçeve
    const glow = this.add.graphics();
    glow.lineStyle(3, COLORS.accent, 1);
    glow.strokeRoundedRect(x - 260, 160, 520, 440, 14);
    glow.setVisible(false);

    const hit = this.add.rectangle(x, 380, 520, 440, 0xffffff, 0.001);
    hit.setInteractive({ useHandCursor: true });
    hit.on('pointerover', () => glow.setVisible(true));
    hit.on('pointerout', () => glow.setVisible(false));
    hit.on('pointerdown', () => {
      sfx('click');
      onClick();
    });
  }
}