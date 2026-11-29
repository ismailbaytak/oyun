import Phaser from 'phaser';
import { sfx } from '../audio';
import { getCharacter, getItem, getMaps } from '../data';
import { bgKey } from '../gfx/backgrounds';
import { loadSave } from '../save';
import { COLORS, FONT_TITLE, TEXT } from '../theme';
import { createButton } from '../ui/button';
import { addPanel, addTitle } from '../ui/panel';
import type { MapDef } from '../battle/types';

const CARD_W = 1040;
const CARD_H = 128;

export class MapSelectScene extends Phaser.Scene {
  private team: string[] = [];

  constructor() {
    super('MapSelect');
  }

  init(data?: { team?: string[] }) {
    this.team = data?.team ?? [];
  }

  create() {
    addTitle(this, 'Harita Seç');

    const save = loadSave();
    getMaps().forEach((map, i) => this.buildCard(map, 140 + i * 144, save.clears[map.id] ?? 0));

    createButton(this, 120, 676, 'Geri', () => this.scene.start('Select', { team: this.team }), 20);
  }

  private buildCard(map: MapDef, y: number, clears: number) {
    addPanel(this, 640, y, CARD_W, CARD_H);
    const left = 640 - CARD_W / 2;

    // Haritanın arka planı küçük resim olarak
    const theme = map.background ?? 'plains';
    const key = this.textures.exists(bgKey(theme)) ? bgKey(theme) : bgKey('plains');
    const thumbX = left + 20 + 96;
    this.add.image(thumbX, y, key).setDisplaySize(192, 108);
    this.add.rectangle(thumbX, y, 192, 108).setStrokeStyle(2, COLORS.border);

    const textX = left + 240;
    const enemyNames = [...new Set(map.waves.flat())]
      .map((id) => getCharacter(id)?.name ?? id)
      .join(', ');
    const dropNames = map.drops.map((d) => getItem(d.itemId)?.name ?? d.itemId).join(', ');

    this.add.text(textX, y - 52, map.name, {
      fontFamily: FONT_TITLE,
      fontStyle: '700',
      fontSize: '24px',
      color: TEXT.accent,
    });
    this.add.text(textX, y - 20, map.description, { fontSize: '16px', color: TEXT.muted });
    this.add.text(textX, y + 4, `Düşmanlar: ${enemyNames}`, {
      fontSize: '15px',
      color: TEXT.main,
      wordWrap: { width: 640 },
    });
    this.add.text(textX, y + 28, `Olası ödüller: ${dropNames}`, {
      fontSize: '15px',
      color: TEXT.accent,
      wordWrap: { width: 640 },
    });

    this.add
      .text(left + CARD_W - 24, y - 52, `${map.waves.length} dalga`, {
        fontSize: '18px',
        fontStyle: '700',
        color: TEXT.info,
      })
      .setOrigin(1, 0);
    this.add
      .text(left + CARD_W - 24, y - 24, `Tamamlama: ${clears}`, {
        fontSize: '15px',
        color: TEXT.muted,
      })
      .setOrigin(1, 0);

    // Üzerine gelince altın çerçeve, tıklayınca savaşa
    const glow = this.add.graphics();
    glow.lineStyle(3, COLORS.accent, 1);
    glow.strokeRoundedRect(left, y - CARD_H / 2, CARD_W, CARD_H, 14);
    glow.setVisible(false);

    const hit = this.add.rectangle(640, y, CARD_W, CARD_H, 0xffffff, 0.001);
    hit.setInteractive({ useHandCursor: true });
    hit.on('pointerover', () => glow.setVisible(true));
    hit.on('pointerout', () => glow.setVisible(false));
    hit.on('pointerdown', () => {
      sfx('click');
      this.scene.start('Battle', { team: this.team, mapId: map.id });
    });
  }
}