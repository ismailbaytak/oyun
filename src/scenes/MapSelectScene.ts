import Phaser from 'phaser';
import { getCharacter, getItem, getMaps } from '../data';
import { loadSave } from '../save';
import { createButton } from '../ui/button';
import type { MapDef } from '../battle/types';

export class MapSelectScene extends Phaser.Scene {
  private team: string[] = [];

  constructor() {
    super('MapSelect');
  }

  init(data?: { team?: string[] }) {
    this.team = data?.team ?? [];
  }

  create() {
    this.add
      .text(640, 40, 'Harita Seç', { fontSize: '30px', color: '#ffffff' })
      .setOrigin(0.5);

    const save = loadSave();
    getMaps().forEach((map, i) => this.buildCard(map, 140 + i * 150, save.clears[map.id] ?? 0));

    createButton(this, 120, 676, 'Geri', () => this.scene.start('Select', { team: this.team }), 20);
  }

  private buildCard(map: MapDef, y: number, clears: number) {
    const bg = this.add.rectangle(640, y, 900, 130, 0x2a2e45).setStrokeStyle(2, 0x3a3f5c);
    bg.setInteractive({ useHandCursor: true });
    bg.on('pointerover', () => bg.setFillStyle(0x353a5a));
    bg.on('pointerout', () => bg.setFillStyle(0x2a2e45));
    bg.on('pointerdown', () => this.scene.start('Battle', { team: this.team, mapId: map.id }));

    const enemyNames = [...new Set(map.waves.flat())]
      .map((id) => getCharacter(id)?.name ?? id)
      .join(', ');
    const dropNames = map.drops.map((d) => getItem(d.itemId)?.name ?? d.itemId).join(', ');

    this.add.text(200, y - 52, map.name, { fontSize: '24px', color: '#ffffff' });
    this.add.text(200, y - 20, map.description, { fontSize: '16px', color: '#bbbbbb' });
    this.add.text(200, y + 4, `Düşmanlar: ${enemyNames}`, {
      fontSize: '15px',
      color: '#cccccc',
      wordWrap: { width: 840 },
    });
    this.add.text(200, y + 28, `Olası ödüller: ${dropNames}`, {
      fontSize: '15px',
      color: '#ffd166',
      wordWrap: { width: 840 },
    });

    this.add
      .text(1070, y - 52, `${map.waves.length} dalga`, { fontSize: '18px', color: '#9bf6ff' })
      .setOrigin(1, 0);
    this.add
      .text(1070, y - 24, `Tamamlama: ${clears}`, { fontSize: '15px', color: '#aaaaaa' })
      .setOrigin(1, 0);
  }
}