import Phaser from 'phaser';
import { sfx } from '../audio';
import { getCharacter, getItem, getMap, getMapEnemyIds, getMaps, getStageCount } from '../data';
import { bgKey } from '../gfx/backgrounds';
import { getStageProgress } from '../save';
import { COLORS, FONT_TITLE, TEXT } from '../theme';
import { createButton } from '../ui/button';
import { drawLock } from '../ui/icons';
import { addPanel, addTitle } from '../ui/panel';
import type { MapDef } from '../battle/types';

const CARD_W = 1040;
const CARD_H = 128;
const PER_PAGE = 4;
const LOCKED_TEXT = '#7b7ea8';

export class MapSelectScene extends Phaser.Scene {
  private team: string[] = [];
  private page = 0;

  constructor() {
    super('MapSelect');
  }

  init(data?: { team?: string[]; page?: number }) {
    this.team = data?.team ?? [];
    this.page = data?.page ?? 0;
  }

  create() {
    addTitle(this, 'Harita Seç');

    const maps = getMaps();
    const pages = Math.max(1, Math.ceil(maps.length / PER_PAGE));
    this.page = Math.min(this.page, pages - 1);

    maps
      .slice(this.page * PER_PAGE, (this.page + 1) * PER_PAGE)
      .forEach((map, i) => this.buildCard(map, 140 + i * 144));

    createButton(this, 120, 676, 'Geri', () => this.scene.start('ModeSelect'), 20);

    if (pages > 1) {
      createButton(
        this,
        560,
        676,
        '<',
        () => this.scene.restart({ team: this.team, page: Math.max(0, this.page - 1) }),
        20,
        50,
      );
      this.add
        .text(640, 676, `Sayfa ${this.page + 1}/${pages}`, { fontSize: '17px', color: TEXT.muted })
        .setOrigin(0.5);
      createButton(
        this,
        720,
        676,
        '>',
        () => this.scene.restart({ team: this.team, page: Math.min(pages - 1, this.page + 1) }),
        20,
        50,
      );
    }
  }

  // Haritanın neden kilitli olduğunu döndürür; açıksa null
  private lockReason(map: MapDef): string | null {
    if (map.enabled === false) return 'Kilitli: ilerledikçe yeni haritalar açılacak';
    if (map.unlock && getStageProgress(map.unlock.mapId) < map.unlock.stage) {
      const from = getMap(map.unlock.mapId)?.name ?? map.unlock.mapId;
      return `Kilitli: ${from} ${map.unlock.stage}. bölümü tamamla`;
    }
    return null;
  }

  private buildCard(map: MapDef, y: number) {
    const lockReason = this.lockReason(map);
    const enabled = lockReason === null;
    const count = getStageCount(map);
    const offset = map.enemyLevelOffset ?? 0;

    addPanel(this, 640, y, CARD_W, CARD_H);
    const left = 640 - CARD_W / 2;

    // Haritanın arka planı küçük resim olarak
    const theme = map.background ?? 'plains';
    const key = this.textures.exists(bgKey(theme)) ? bgKey(theme) : bgKey('plains');
    const thumbX = left + 20 + 96;
    const thumb = this.add.image(thumbX, y, key).setDisplaySize(192, 108);
    if (!enabled) thumb.setTint(0x30324a);
    this.add.rectangle(thumbX, y, 192, 108).setStrokeStyle(2, COLORS.border);
    if (!enabled) {
      const lock = this.add.graphics({ x: thumbX, y });
      drawLock(lock, 0, 0, 0xcfd2ff);
      lock.setScale(2.2);
    }

    const textX = left + 240;
    const nameText = this.add.text(textX, y - 52, map.name, {
      fontFamily: FONT_TITLE,
      fontStyle: '700',
      fontSize: '24px',
      color: enabled ? TEXT.accent : LOCKED_TEXT,
    });
    if (map.dungeon) {
      this.add.text(textX + nameText.width + 12, y - 46, 'ZİNDAN', {
        fontSize: '13px',
        fontStyle: '700',
        color: enabled ? '#6fe3d1' : LOCKED_TEXT,
      });
    }
    this.add.text(textX, y - 20, map.description, {
      fontSize: '16px',
      color: enabled ? TEXT.muted : LOCKED_TEXT,
      wordWrap: { width: 640 },
    });

    if (!enabled) {
      this.add.text(textX, y + 22, lockReason ?? 'Kilitli', {
        fontSize: '16px',
        fontStyle: '700',
        color: LOCKED_TEXT,
      });
      return;
    }

    const enemyNames = getMapEnemyIds(map)
      .map((id) => getCharacter(id)?.name ?? id)
      .join(', ');
    const rewards: string[] = [];
    if (map.exp) rewards.push('Tecrübe meyveleri');
    if (map.gold) rewards.push('Altın');
    if (map.itemDrops) rewards.push('Seviyeli ekipman');
        if (map.upgradeDrops) rewards.push('+ Basma parçacıkları');
    if (map.shards) rewards.push('Karakter parçaları');
    rewards.push(...map.drops.map((d) => getItem(d.itemId)?.name ?? d.itemId));

    this.add.text(textX, y + 4, `Düşmanlar: ${enemyNames}`, {
      fontSize: '15px',
      color: TEXT.main,
      wordWrap: { width: 640 },
    });
    this.add.text(textX, y + 28, `Ödüller: ${rewards.join(', ')}`, {
      fontSize: '15px',
      color: TEXT.accent,
      wordWrap: { width: 640 },
    });

    if (count > 1) {
      const progress = getStageProgress(map.id);
      this.add
        .text(left + CARD_W - 24, y - 52, `İlerleme: ${progress}/${count}`, {
          fontSize: '18px',
          fontStyle: '700',
          color: TEXT.info,
        })
        .setOrigin(1, 0);
      this.add
        .text(left + CARD_W - 24, y - 24, `Önerilen seviye: ${1 + offset}-${count + offset}`, {
          fontSize: '15px',
          color: TEXT.muted,
        })
        .setOrigin(1, 0);
    }

    // Üzerine gelince altın çerçeve, tıklayınca bölüm seçimine ya da savaşa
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
      if (count > 1) this.scene.start('StageSelect', { team: this.team, mapId: map.id });
      else this.scene.start('Select', { target: { kind: 'map', mapId: map.id, stage: 1 } });
    });
  }
}