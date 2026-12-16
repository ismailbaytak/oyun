import Phaser from 'phaser';
import { sfx } from '../audio';
import { getCharacter, getItemDropInfo, getMap, getStageCount, getStageWaves } from '../data';
import { FIRST_CLEAR_BONUS } from '../leveling';
import { getLevelState } from '../progression';
import { getStageProgress, loadSave } from '../save';
import { bookDropChance } from '../mastery';
import { COLORS, FONT_TITLE, TEXT } from '../theme';
import { createButton } from '../ui/button';
import { drawCheck, drawDiamond, drawLock } from '../ui/icons';
import { addPanel, addTitle } from '../ui/panel';
import type { MapDef } from '../battle/types';

const COLS = 10;
const ROWS = 3;
const PER_PAGE = COLS * ROWS;
const CELL_W = 100;
const CELL_H = 88;
const GAP = 12;
const LOCKED_TEXT = '#5c5f8a';
const fmt = (n: number) => n.toLocaleString('tr-TR');

export class StageSelectScene extends Phaser.Scene {
  private team: string[] = [];
  private mapId = '';
  private selected = 1;
  private page = 0;
  private message = '';
  private dynamic: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('StageSelect');
  }

  init(data?: { mapId?: string }) {
    const save = loadSave();
    const lastTeam = save.lastTeam.filter((id) => save.unlocked.includes(id));
    this.team = lastTeam.length > 0 ? lastTeam : save.unlocked.slice(0, 3);
    this.mapId = data?.mapId ?? '';
  }

  create() {
    this.dynamic = [];
    this.message = '';

    const map = getMap(this.mapId);
    if (!map) {
      this.scene.start('MapSelect', { team: this.team });
      return;
    }

    addTitle(this, map.name);
    addPanel(this, 640, 300, 1180, 330);
    addPanel(this, 640, 565, 1180, 150);
    createButton(this, 120, 676, 'Geri', () => this.scene.start('MapSelect'), 20);

    // Varsayılan seçim: sıradaki açık bölüm (ve onun sayfası)
    this.selected = Math.min(getStageProgress(map.id) + 1, getStageCount(map));
    this.page = Math.floor((this.selected - 1) / PER_PAGE);
    this.render(map);
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.dynamic.push(obj);
    return obj;
  }

  private render(map: MapDef) {
    this.dynamic.forEach((o) => o.destroy());
    this.dynamic = [];

    const count = getStageCount(map);
    const progress = getStageProgress(map.id);
    const pages = Math.ceil(count / PER_PAGE);
    const first = this.page * PER_PAGE + 1;
    const last = Math.min(count, first + PER_PAGE - 1);

    this.track(
      this.add
        .text(640, 92, `İlerleme: ${progress}/${count} bölüm`, { fontSize: '18px', color: TEXT.muted })
        .setOrigin(0.5),
    );

    const startX = (1280 - (COLS * CELL_W + (COLS - 1) * GAP)) / 2 + CELL_W / 2;
    for (let n = first; n <= last; n++) {
      const idx = n - first;
      const x = startX + (idx % COLS) * (CELL_W + GAP);
      const y = 170 + Math.floor(idx / COLS) * (CELL_H + GAP);
      this.drawCell(map, n, x, y, progress);
    }

    if (pages > 1) {
      this.track(
        createButton(
          this,
          540,
          440,
          '<',
          () => {
            this.page = Math.max(0, this.page - 1);
            this.render(map);
          },
          20,
          50,
        ),
      );
      this.track(
        this.add
          .text(640, 440, `Bölüm ${first}-${last}`, { fontSize: '17px', color: TEXT.muted })
          .setOrigin(0.5),
      );
      this.track(
        createButton(
          this,
          740,
          440,
          '>',
          () => {
            this.page = Math.min(pages - 1, this.page + 1);
            this.render(map);
          },
          20,
          50,
        ),
      );
    }

    this.drawInfo(map, progress);

    this.track(
      this.add.text(640, 648, this.message, { fontSize: '18px', color: TEXT.bad }).setOrigin(0.5),
    );
  }

  private drawCell(map: MapDef, n: number, x: number, y: number, progress: number) {
    const cleared = n <= progress;
    const unlocked = n <= progress + 1;
    const selected = n === this.selected;
    const milestone = n % 10 === 0;

    const g = this.track(this.add.graphics());
    g.fillStyle(cleared ? 0x1f3a33 : unlocked ? COLORS.card : COLORS.cardDim, 1);
    g.fillRoundedRect(x - CELL_W / 2, y - CELL_H / 2, CELL_W, CELL_H, 10);
    g.lineStyle(
      selected ? 4 : 2,
      selected ? COLORS.accent : milestone ? COLORS.accent2 : COLORS.border,
      unlocked || selected ? 1 : 0.5,
    );
    g.strokeRoundedRect(x - CELL_W / 2, y - CELL_H / 2, CELL_W, CELL_H, 10);
    if (milestone) drawDiamond(g, x + CELL_W / 2 - 13, y - CELL_H / 2 + 13, 5, COLORS.accent2);

    this.track(
      this.add
        .text(x, y - 8, String(n), {
          fontFamily: FONT_TITLE,
          fontStyle: '700',
          fontSize: '30px',
          color: !unlocked ? LOCKED_TEXT : cleared ? TEXT.good : TEXT.main,
        })
        .setOrigin(0.5),
    );

    const icon = this.track(this.add.graphics());
    if (cleared) drawCheck(icon, x, y + 24);
    else if (!unlocked) drawLock(icon, x, y + 24, 0x5c5f8a);

    const hit = this.track(this.add.rectangle(x, y, CELL_W, CELL_H, 0xffffff, 0.001));
    hit.setInteractive({ useHandCursor: unlocked });
    hit.on('pointerdown', () => {
      if (!unlocked) {
        sfx('error');
        this.message = 'Önce önceki bölümü tamamlamalısın';
      } else {
        sfx('click');
        this.selected = n;
        this.message = '';
      }
      this.render(map);
    });
  }

  private drawInfo(map: MapDef, progress: number) {
    const n = this.selected;
    const waves = getStageWaves(map, n);
    const firstClear = n > progress;
    const bonus = firstClear ? FIRST_CLEAR_BONUS : 1;

    const enemyNames = [...new Set(waves.flat())]
      .map((id) => getCharacter(id)?.name ?? id)
      .join(', ');

    const save = loadSave();
    const levels = this.team.map((id) => getLevelState(save, id).level);
    const avg = levels.length > 0 ? Math.round(levels.reduce((a, b) => a + b, 0) / levels.length) : 1;
    const recommended = n + (map.enemyLevelOffset ?? 0);
    const behind = avg < recommended - 2;

    // Tahmini ödüller
    const parts: string[] = [];
    if (map.exp) {
      parts.push(`~${fmt(Math.round(map.exp.base * Math.pow(n, map.exp.exponent) * bonus))} EXP`);
    }
    if (map.gold) {
      parts.push(`~${fmt(Math.round(map.gold.base * Math.pow(n, map.gold.exponent) * bonus))} altın`);
    }
    const itemInfo = getItemDropInfo(map, n);
    if (itemInfo) {
      parts.push(
        `eşya şansı %${Math.round(itemInfo.chance * 100)} (Sv ${itemInfo.minLevel}-${itemInfo.maxLevel})`,
      );
    }
    if (map.upgradeDrops) {
      const up = map.upgradeDrops;
      const each =
        Math.round(up.chance * ((up.min + up.max) / 2 + Math.floor(n * up.perStage)) * 10) / 10;
      parts.push(`her tür için ~${each} parçacık`);
    }
        if (map.bookDrops) {
      parts.push(
        `kitap şansı %${Math.round(bookDropChance(map, n) * 100)} (${map.bookDrops.rolls} zar)`,
      );
    }
    if (map.shards) {
      const names = map.shards.pool
        .map((p) => getCharacter(p.characterId)?.name ?? p.characterId)
        .join(', ');
      parts.push(`parça: ${names}`);
    }
    const bonusNote =
      firstClear && (map.exp || map.gold)
        ? '  (ilk tamamlama bonusu dahil)'
        : firstClear && map.shards
          ? '  (ilk tamamlamada parça garantili)'
          : '';

    this.track(
      this.add.text(90, 498, `Bölüm ${n}${n % 10 === 0 ? '  (Kilometre taşı)' : ''}`, {
        fontFamily: FONT_TITLE,
        fontStyle: '700',
        fontSize: '24px',
        color: TEXT.accent,
      }),
    );
    this.track(
      this.add.text(
        90,
        534,
        `Dalga: ${waves.length}   |   Önerilen seviye: ${recommended}   |   Takım ortalaması: ${avg}`,
        { fontSize: '18px', color: behind ? TEXT.bad : TEXT.main },
      ),
    );
    this.track(
      this.add.text(90, 562, `Düşmanlar: ${enemyNames}`, { fontSize: '16px', color: TEXT.muted }),
    );
    if (parts.length > 0) {
      this.track(
        this.add.text(90, 588, `Tahmini ödül: ${parts.join('  |  ')}${bonusNote}`, {
          fontSize: '16px',
          color: TEXT.accent,
          wordWrap: { width: 820 },
        }),
      );
    }
    if (behind) {
      this.track(
        this.add.text(90, 614, 'Takımın bu bölüm için zayıf kalabilir: Menü > Seviye Atlat', {
          fontSize: '15px',
          color: TEXT.bad,
        }),
      );
    }

    this.track(
      createButton(
        this,
        1040,
        565,
        'Takım Seç',
        () => this.scene.start('Select', { target: { kind: 'map', mapId: map.id, stage: n } }),
        26,
      ),
    );
  }
}