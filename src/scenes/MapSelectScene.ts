
import Phaser from 'phaser';

import { sfx } from '../audio';
import {
  getCharacter,
  getItem,
  getMap,
  getMapEnemyIds,
  getMaps,
  getStageCount,
} from '../data';

import { bgKey } from '../gfx/backgrounds';
import { getStageProgress } from '../save';

import {
  COLORS,
  FONT_TITLE,
  TEXT,
} from '../theme';

import { createButton } from '../ui/button';
import { drawLock } from '../ui/icons';
import { addTitle } from '../ui/panel';

import type { MapDef } from '../battle/types';

const WIDTH = 1280;
const HEIGHT = 720;

const CARD_W = 1120;
const CARD_H = 126;

const PER_PAGE = 4;

const GOLD = 0xe5b75b;
const GOLD_LIGHT = 0xffdf8a;
const GOLD_DARK = 0x8f682d;

const BG = 0x100f1b;
const PANEL = 0x201d30;
const PANEL_LIGHT = 0x2b263d;

const LOCKED_TEXT = '#77738d';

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
    this.drawBackground();

    addTitle(this, 'HARİTA SEÇİMİ');

    const maps = getMaps();

    const pages = Math.max(
      1,
      Math.ceil(maps.length / PER_PAGE),
    );

    this.page = Phaser.Math.Clamp(
      this.page,
      0,
      pages - 1,
    );

    this.drawHeader(maps.length);

    const visibleMaps = maps.slice(
      this.page * PER_PAGE,
      (this.page + 1) * PER_PAGE,
    );

    visibleMaps.forEach((map, i) => {
      this.buildCard(map, 170 + i * 137);
    });

    this.drawFooter(pages);
  }

  // --------------------------------------------------
  // BACKGROUND
  // --------------------------------------------------

  private drawBackground() {
    this.cameras.main.setBackgroundColor(BG);

    const bg = this.add.graphics();

    bg.fillGradientStyle(
      0x171326,
      0x171326,
      0x0b0a13,
      0x0b0a13,
      1,
    );

    bg.fillRect(0, 0, WIDTH, HEIGHT);

    // Dekoratif ışıklar

    bg.fillStyle(0x9b6b31, 0.055);
    bg.fillCircle(1120, 100, 260);

    bg.fillStyle(0x51418b, 0.06);
    bg.fillCircle(100, 600, 250);

    // Altın çizgiler

    bg.lineStyle(1, GOLD, 0.18);

    bg.lineBetween(80, 112, 1200, 112);
    bg.lineBetween(80, 635, 1200, 635);

    // Dekoratif parçacıklar

    for (let i = 0; i < 28; i++) {
      const x = Phaser.Math.Between(30, 1250);
      const y = Phaser.Math.Between(30, 690);

      const particle = this.add.circle(
        x,
        y,
        Phaser.Math.Between(1, 2),
        GOLD_LIGHT,
        Phaser.Math.FloatBetween(0.15, 0.45),
      );

      this.tweens.add({
        targets: particle,
        alpha: 0.05,
        duration: Phaser.Math.Between(1200, 2600),
        yoyo: true,
        repeat: -1,
      });
    }
  }

  // --------------------------------------------------
  // HEADER
  // --------------------------------------------------

  private drawHeader(totalMaps: number) {
    this.add.text(
      640,
      94,
      'Keşfedilecek bölgeler ve zindanlar',
      {
        fontSize: '16px',
        color: '#aaa4bd',
        fontFamily: 'Arial',
      },
    ).setOrigin(0.5);

    this.add.text(
      1160,
      94,
      `${totalMaps} BÖLGE`,
      {
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#d9b76d',
      },
    ).setOrigin(1, 0.5);
  }

  // --------------------------------------------------
  // LOCK SYSTEM
  // --------------------------------------------------

  private lockReason(map: MapDef): string | null {
    if (map.enabled === false) {
      return 'İlerledikçe yeni haritalar açılacak';
    }

    if (
      map.unlock &&
      getStageProgress(map.unlock.mapId) < map.unlock.stage
    ) {
      const from =
        getMap(map.unlock.mapId)?.name ??
        map.unlock.mapId;

      return `${from} - ${map.unlock.stage}. bölümü tamamla`;
    }

    return null;
  }

  // --------------------------------------------------
  // MAP CARD
  // --------------------------------------------------

  private buildCard(map: MapDef, y: number) {
    const lockReason = this.lockReason(map);
    const enabled = lockReason === null;

    const count = getStageCount(map);
    const progress = getStageProgress(map.id);

    const offset = map.enemyLevelOffset ?? 0;

    const left = (WIDTH - CARD_W) / 2;
    const top = y - CARD_H / 2;

    const container = this.add.container(0, 0);

    // Kart gölgesi

    const shadow = this.add.graphics();

    shadow.fillStyle(0x000000, 0.42);
    shadow.fillRoundedRect(
      left + 5,
      top + 6,
      CARD_W,
      CARD_H,
      13,
    );

    container.add(shadow);

    // Kart arka planı

    const background = this.add.graphics();

    background.fillStyle(PANEL, 1);
    background.fillRoundedRect(
      left,
      top,
      CARD_W,
      CARD_H,
      13,
    );

    background.lineStyle(
      2,
      enabled ? GOLD_DARK : 0x393447,
      0.9,
    );

    background.strokeRoundedRect(
      left,
      top,
      CARD_W,
      CARD_H,
      13,
    );

    container.add(background);

    // Harita görseli

    const theme = map.background ?? 'plains';

    const key = this.textures.exists(bgKey(theme))
      ? bgKey(theme)
      : bgKey('plains');

    const thumbX = left + 112;
    const thumbY = y;

    const thumb = this.add.image(
      thumbX,
      thumbY,
      key,
    );

    thumb.setDisplaySize(184, 104);

    container.add(thumb);

    // Görsel kenarlığı

    const thumbBorder = this.add.graphics();

    thumbBorder.lineStyle(
      2,
      enabled ? GOLD : 0x555064,
      0.85,
    );

    thumbBorder.strokeRoundedRect(
      thumbX - 94,
      thumbY - 54,
      188,
      108,
      7,
    );

    container.add(thumbBorder);

    // Kilitli harita

    if (!enabled) {
      thumb.setTint(0x454253);

      const overlay = this.add.rectangle(
        thumbX,
        thumbY,
        184,
        104,
        0x080811,
        0.65,
      );

      container.add(overlay);

      const lock = this.add.graphics({
        x: thumbX,
        y: thumbY,
      });

      drawLock(lock, 0, 0, 0xd0c9e9);
      lock.setScale(2);

      container.add(lock);
    }

    // --------------------------------------------------
    // MAP NAME
    // --------------------------------------------------

    const textX = left + 220;

    const name = this.add.text(
      textX,
      y - 49,
      map.name.toUpperCase(),
      {
        fontFamily: FONT_TITLE,
        fontSize: '22px',
        fontStyle: 'bold',
        color: enabled ? '#f1d28a' : LOCKED_TEXT,
      },
    );

    container.add(name);

    if (map.dungeon) {
      const dungeon = this.add.text(
        textX + name.width + 12,
        y - 43,
        '✦ ZİNDAN',
        {
          fontSize: '12px',
          fontStyle: 'bold',
          color: enabled ? '#70dcca' : LOCKED_TEXT,
        },
      );

      container.add(dungeon);
    }

    // Açıklama

    const description = this.add.text(
      textX,
      y - 20,
      map.description,
      {
        fontSize: '13px',
        color: enabled ? '#aaa5b8' : LOCKED_TEXT,
        wordWrap: { width: 590 },
      },
    );

    container.add(description);

    // --------------------------------------------------
    // LOCKED CARD
    // --------------------------------------------------

    if (!enabled) {
      const locked = this.add.text(
        textX,
        y + 27,
        `🔒 ${lockReason ?? 'Kilitli'}`,
        {
          fontSize: '14px',
          fontStyle: 'bold',
          color: LOCKED_TEXT,
          wordWrap: { width: 650 },
        },
      );

      container.add(locked);

      return;
    }

    // --------------------------------------------------
    // ENEMIES
    // --------------------------------------------------

    const enemyNames = getMapEnemyIds(map)
      .map(
        (id) => getCharacter(id)?.name ?? id,
      )
      .join(', ');

    const enemyText = this.add.text(
      textX,
      y + 5,
      `⚔ DÜŞMANLAR  ${enemyNames || 'Bilinmiyor'}`,
      {
        fontSize: '12px',
        color: '#d4cce1',
        wordWrap: { width: 650 },
      },
    );

    container.add(enemyText);

    // --------------------------------------------------
    // REWARDS
    // --------------------------------------------------

    const rewards: string[] = [];

    if (map.exp) rewards.push('Tecrübe');
    if (map.gold) rewards.push('Altın');
    if (map.itemDrops) rewards.push('Ekipman');
    if (map.upgradeDrops) rewards.push('+ Parçacıkları');
    if (map.bookDrops) rewards.push('Yetenek Kitabı');
    if (map.shards) rewards.push('Karakter Parçası');

    rewards.push(
      ...map.drops.map(
        (d) => getItem(d.itemId)?.name ?? d.itemId,
      ),
    );

    const rewardText = this.add.text(
      textX,
      y + 30,
      `✦ ÖDÜLLER  ${rewards.join(', ') || 'Özel ödül yok'}`,
      {
        fontSize: '12px',
        color: '#e6bd72',
        wordWrap: { width: 650 },
      },
    );

    container.add(rewardText);

    // --------------------------------------------------
    // RIGHT SIDE INFO
    // --------------------------------------------------

    const right = left + CARD_W - 22;

    if (count > 1) {
      const percentage = Math.min(
        100,
        (progress / count) * 100,
      );

      const progressLabel = this.add.text(
        right,
        y - 47,
        `İLERLEME ${progress}/${count}`,
        {
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#e7c77e',
        },
      ).setOrigin(1, 0);

      container.add(progressLabel);

      // Progress bar background

      const barX = right - 142;
      const barY = y - 23;

      const barBg = this.add.graphics();

      barBg.fillStyle(0x100e1b, 1);
      barBg.fillRoundedRect(
        barX,
        barY,
        142,
        7,
        4,
      );

      container.add(barBg);

      // Progress bar fill

      const bar = this.add.graphics();

      if (percentage > 0) {
        bar.fillStyle(0xdcb15b, 1);

        bar.fillRoundedRect(
          barX,
          barY,
          142 * percentage / 100,
          7,
          4,
        );
      }

      container.add(bar);

      const level = this.add.text(
        right,
        y + 1,
        `SEVİYE ${1 + offset}-${count + offset}`,
        {
          fontSize: '12px',
          color: '#aaa4b9',
        },
      ).setOrigin(1, 0);

      container.add(level);
    } else {
      const single = this.add.text(
        right,
        y - 28,
        'TEK BÖLGE',
        {
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#c8a96d',
        },
      ).setOrigin(1, 0);

      container.add(single);
    }

    // --------------------------------------------------
    // HOVER EFFECT
    // --------------------------------------------------

    const glow = this.add.graphics();

    glow.lineStyle(3, GOLD_LIGHT, 1);

    glow.strokeRoundedRect(
      left,
      top,
      CARD_W,
      CARD_H,
      13,
    );

    glow.setVisible(false);

    container.add(glow);

    const hit = this.add.rectangle(
      WIDTH / 2,
      y,
      CARD_W,
      CARD_H,
      0xffffff,
      0.001,
    );

    hit.setInteractive({
      useHandCursor: true,
    });

    hit.on('pointerover', () => {
      glow.setVisible(true);

      this.tweens.killTweensOf(container);

      this.tweens.add({
        targets: container,
        scaleX: 1.008,
        scaleY: 1.008,
        duration: 130,
        ease: 'Quad.Out',
      });
    });

    hit.on('pointerout', () => {
      glow.setVisible(false);

      this.tweens.killTweensOf(container);

      this.tweens.add({
        targets: container,
        scaleX: 1,
        scaleY: 1,
        duration: 130,
        ease: 'Quad.Out',
      });
    });

    hit.on('pointerdown', () => {
      sfx('click');

      if (count > 1) {
        this.scene.start('StageSelect', {
          team: this.team,
          mapId: map.id,
        });
      } else {
        this.scene.start('Select', {
          target: {
            kind: 'map',
            mapId: map.id,
            stage: 1,
          },
        });
      }
    });
  }

  // --------------------------------------------------
  // FOOTER / PAGINATION
  // --------------------------------------------------

  private drawFooter(pages: number) {
    createButton(
      this,
      120,
      676,
      'Geri',
      () => {
        this.scene.start('ModeSelect');
      },
      20,
    );

    if (pages <= 1) return;

    createButton(
      this,
      520,
      676,
      '<',
      () => {
        if (this.page <= 0) return;

        this.scene.restart({
          team: this.team,
          page: this.page - 1,
        });
      },
      20,
      50,
    );

    this.add.text(
      640,
      676,
      `SAYFA ${this.page + 1} / ${pages}`,
      {
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#e5c783',
      },
    ).setOrigin(0.5);

    createButton(
      this,
      760,
      676,
      '>',
      () => {
        if (this.page >= pages - 1) return;

        this.scene.restart({
          team: this.team,
          page: this.page + 1,
        });
      },
      20,
      50,
    );
  }
}
