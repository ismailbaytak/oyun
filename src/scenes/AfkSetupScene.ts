import Phaser from 'phaser';
import { sfx } from '../audio';
import {
  AFK_DURATIONS,
  AFK_EFFICIENCY,
  checkAfkMap,
  estimateAfk,
  formatDuration,
} from '../afk';
import { getMap } from '../data';
import { bgKey } from '../gfx/backgrounds';
import { COLORS, FONT_TITLE, TEXT } from '../theme';
import { createButton } from '../ui/button';
import { addPanel, addTitle } from '../ui/panel';
import type { MapDef } from '../battle/types';

const CARD_W = 200;
const CARD_H = 220;
const GAP = 16;
const fmt = (n: number) => n.toLocaleString('tr-TR');

// AFK süresi seçimi: her süre kartında tahmini ödül yazar
export class AfkSetupScene extends Phaser.Scene {
  private mapId = '';
  private minutes = AFK_DURATIONS[0];
  private map!: MapDef;
  private stage = 0;
  private dynamic: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('AfkSetup');
  }

  init(data?: { mapId?: string; minutes?: number }) {
    this.mapId = data?.mapId ?? '';
    const minutes = data?.minutes;
    this.minutes = minutes !== undefined && AFK_DURATIONS.includes(minutes) ? minutes : AFK_DURATIONS[0];
  }

  create() {
    this.dynamic = [];

    const map = getMap(this.mapId);
    const check = map ? checkAfkMap(map) : undefined;
    if (!map || !check?.ok) {
      this.scene.start('Afk');
      return;
    }
    this.map = map;
    this.stage = check.stage;

    addTitle(this, 'AFK Farm');
    createButton(this, 120, 676, 'Geri', () => this.scene.start('Afk'), 20);

    // Harita bilgisi
    addPanel(this, 640, 165, 1040, 130);
    const theme = map.background ?? 'plains';
    const key = this.textures.exists(bgKey(theme)) ? bgKey(theme) : bgKey('plains');
    this.add.image(236, 165, key).setDisplaySize(192, 108);
    this.add.rectangle(236, 165, 192, 108).setStrokeStyle(2, COLORS.border);
    this.add.text(360, 118, map.name, {
      fontFamily: FONT_TITLE,
      fontStyle: '700',
      fontSize: '26px',
      color: TEXT.accent,
    });
    this.add.text(360, 160, `AFK bölümü: ${check.stage}  (tamamladığın en yüksek bölüm)`, {
      fontSize: '17px',
      color: TEXT.main,
    });
    this.add.text(
      360,
      190,
      `Ödüller bu bölümün normal ödüllerinin %${Math.round(AFK_EFFICIENCY * 100)} verimiyle hesaplanır`,
      { fontSize: '15px', color: TEXT.muted },
    );

    this.add
      .text(640, 535, 'Seçtiğin takımın kahramanları süre bitene kadar savaşta kullanılamaz.', {
        fontSize: '16px',
        color: TEXT.muted,
      })
      .setOrigin(0.5);

    createButton(
      this,
      640,
      600,
      'Takım Seç',
      () => this.scene.start('Select', { afk: { mapId: this.mapId, minutes: this.minutes } }),
      26,
      240,
    );

    this.render();
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.dynamic.push(obj);
    return obj;
  }

  private render() {
    this.dynamic.forEach((o) => o.destroy());
    this.dynamic = [];

    const x0 = 640 - (AFK_DURATIONS.length * CARD_W + (AFK_DURATIONS.length - 1) * GAP) / 2 + CARD_W / 2;

    AFK_DURATIONS.forEach((minutes, i) => {
      const x = x0 + i * (CARD_W + GAP);
      const y = 385;
      const selected = minutes === this.minutes;
      const est = estimateAfk(this.map, this.stage, minutes);

      const bg = this.track(
        this.add
          .rectangle(x, y, CARD_W, CARD_H, selected ? COLORS.cardSelected : COLORS.card)
          .setStrokeStyle(selected ? 4 : 2, selected ? COLORS.accent : COLORS.border),
      );
      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerdown', () => {
        sfx('click');
        this.minutes = minutes;
        this.render();
      });

      this.track(
        this.add
          .text(x, y - 82, formatDuration(minutes), {
            fontFamily: FONT_TITLE,
            fontStyle: '700',
            fontSize: '30px',
            color: selected ? TEXT.accent : '#ffffff',
          })
          .setOrigin(0.5),
      );
      this.track(
        this.add
          .text(x, y - 48, 'Tahmini ödül', { fontSize: '13px', color: TEXT.muted })
          .setOrigin(0.5),
      );

      const lines: string[] = [];
      if (est.exp > 0) lines.push(`~${fmt(est.exp)} EXP`);
      if (est.gold > 0) lines.push(`~${fmt(est.gold)} altın`);
      if (est.items > 0) lines.push(`~${est.items.toLocaleString('tr-TR')} eşya`);
      if (est.materials > 0) lines.push(`~${fmt(est.materials)} parçacık`);
      if (est.books > 0) lines.push(`~${fmt(est.books)} kitap`);
      if (lines.length === 0) lines.push('-');

      this.track(
        this.add
          .text(x, y + 10, lines, {
            fontSize: '18px',
            color: TEXT.main,
            align: 'center',
            lineSpacing: 10,
          })
          .setOrigin(0.5),
      );
    });
  }
}