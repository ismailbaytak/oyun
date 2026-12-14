import Phaser from 'phaser';
import { sfx } from '../audio';
import { CLASS_LABELS } from '../classes';
import { getCharacter, getPlayableCharacters } from '../data';
import { getDungeons } from '../dungeons';
import { addPortrait } from '../gfx/portrait';
import { statsAtLevel } from '../leveling';
import {
  getLevelState,
  getStars,
  getUnlockedCharacters,
  shardCount,
  starUp,
  unlockWithShards,
} from '../progression';
import { loadSave } from '../save';
import type { SaveData } from '../save';
import { MAX_STARS, START_STARS, UNLOCK_COST, starCost } from '../shards';
import { COLORS, FONT_TITLE, TEXT } from '../theme';
import { createButton } from '../ui/button';
import { drawLock, drawStars } from '../ui/icons';
import { addPanel, addTitle } from '../ui/panel';

const COLS = 6;
const CARD_W = 190;
const CARD_H = 84;
const GAP = 10;
const X0 = 640 - (COLS * CARD_W + (COLS - 1) * GAP) / 2 + CARD_W / 2;
const Y0 = 138;

export class StarScene extends Phaser.Scene {
  private charId = '';
  private message = '';
  private dynamic: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('Stars');
  }

  init(data?: { charId?: string }) {
    this.charId = data?.charId ?? getUnlockedCharacters()[0].id;
  }

  create() {
    this.message = '';
    this.dynamic = [];

    addTitle(this, 'Yıldız İşlemleri', 36);
    addPanel(this, 640, 232, 1220, 300);
    addPanel(this, 640, 530, 1220, 230);
    createButton(this, 120, 676, 'Geri', () => this.scene.start('Heroes', { charId: this.charId }), 20);

    this.render();
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.dynamic.push(obj);
    return obj;
  }

  private render() {
    this.dynamic.forEach((o) => o.destroy());
    this.dynamic = [];

    const save = loadSave();
    this.drawGrid(save);
    this.drawDetail(save);

    this.track(
      this.add.text(640, 662, this.message, { fontSize: '18px', color: TEXT.info }).setOrigin(0.5),
    );
  }

  // Üstte tüm karakterler: kilitliler kararmış, açıklar yıldızlı
  private drawGrid(save: SaveData) {
    getPlayableCharacters().forEach((def, i) => {
      const x = X0 + (i % COLS) * (CARD_W + GAP);
      const y = Y0 + Math.floor(i / COLS) * (CARD_H + GAP);
      const unlocked = save.unlocked.includes(def.id);
      const stars = getStars(save, def.id);
      const have = shardCount(save, def.id);
      const cost = unlocked ? starCost(stars) : UNLOCK_COST;
      const ready = cost !== null && have >= cost;
      const selected = def.id === this.charId;

      const bg = this.track(
        this.add
          .rectangle(x, y, CARD_W, CARD_H, unlocked ? COLORS.card : COLORS.cardDim)
          .setStrokeStyle(selected ? 3 : 2, selected ? COLORS.accent : COLORS.border),
      );
      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerdown', () => {
        sfx('click');
        this.charId = def.id;
        this.message = '';
        this.render();
      });

      const portrait = this.track(addPortrait(this, def, x - 68, y, 58));
      if (!unlocked) portrait.setTint(0x2a2d4a);

      this.track(
        this.add.text(x - 34, y - 28, def.name, {
          fontSize: '16px',
          fontStyle: '700',
          color: unlocked ? '#ffffff' : TEXT.muted,
        }),
      );

      const g = this.track(this.add.graphics());
      if (unlocked) drawStars(g, x - 26, y + 2, stars, MAX_STARS, 7);
      else drawLock(g, x - 26, y - 1, 0x6b6f9c);

      this.track(
        this.add.text(x - 34, y + 15, cost === null ? 'MAKS' : `Parça ${have}/${cost}`, {
          fontSize: '13px',
          fontStyle: '700',
          color: ready ? TEXT.good : TEXT.muted,
        }),
      );

      // Açılabilir ya da yükseltilebilir kartta yeşil nokta
      if (ready) {
        g.fillStyle(0x7ee8a2, 1);
        g.fillCircle(x + CARD_W / 2 - 12, y - CARD_H / 2 + 12, 5);
      }
    });
  }

  // Altta seçili karakter: güç, parça ilerlemesi ve açma/yıldız yükseltme
  private drawDetail(save: SaveData) {
    const def = getCharacter(this.charId);
    if (!def) return;

    const unlocked = save.unlocked.includes(def.id);
    const stars = unlocked ? getStars(save, def.id) : START_STARS;
    const level = unlocked ? getLevelState(save, def.id).level : 1;
    const have = shardCount(save, def.id);
    const cost = unlocked ? starCost(stars) : UNLOCK_COST;
    const ready = cost !== null && have >= cost;

    // Sol: karakter, sınıf ve yıldızlar
    const portrait = this.track(addPortrait(this, def, 120, 530, 150));
    if (!unlocked) portrait.setTint(0x2a2d4a);

    this.track(
      this.add.text(215, 436, def.name, {
        fontFamily: FONT_TITLE,
        fontStyle: '700',
        fontSize: '26px',
        color: TEXT.accent,
      }),
    );
    this.track(
      this.add.text(
        215,
        476,
        `${def.class ? CLASS_LABELS[def.class] : '-'}  |  ${unlocked ? `Sv ${level}` : 'Kilitli'}`,
        { fontSize: '16px', color: TEXT.muted },
      ),
    );
    const starGfx = this.track(this.add.graphics());
    drawStars(starGfx, 228, 522, unlocked ? stars : 0, MAX_STARS, 14, 36);

    // Orta: parça ilerlemesi ve düğme
    this.track(
      this.add.text(420, 436, 'PARÇALAR', {
        fontFamily: FONT_TITLE,
        fontStyle: '700',
        fontSize: '15px',
        color: TEXT.muted,
      }),
    );
    this.track(
      this.add.text(420, 456, cost === null ? 'MAKSİMUM' : `${have} / ${cost}`, {
        fontSize: '28px',
        fontStyle: '700',
        color: ready ? TEXT.good : TEXT.main,
      }),
    );
    const description =
      cost === null
        ? 'Karakter maksimum yıldıza ulaştı'
        : unlocked
          ? `${stars + 1}. yıldız için ${cost} parça gerekir`
          : `Karakteri açmak için ${cost} parça gerekir`;
    this.track(
      this.add.text(420, 496, description, {
        fontSize: '15px',
        color: TEXT.muted,
        wordWrap: { width: 380 },
      }),
    );

    const ratio = cost === null ? 1 : Math.min(1, have / cost);
    const bar = this.track(this.add.graphics());
    bar.fillStyle(0x0b0c1e, 1);
    bar.fillRoundedRect(420, 540, 380, 14, 7);
    if (ratio > 0) {
      bar.fillStyle(ready ? 0x7ee8a2 : COLORS.accent2, 1);
      bar.fillRoundedRect(420, 540, Math.max(14, 380 * ratio), 14, 7);
    }
    bar.lineStyle(2, COLORS.border, 1);
    bar.strokeRoundedRect(420, 540, 380, 14, 7);

    const label =
      cost === null
        ? 'Maksimum yıldız'
        : unlocked
          ? `Yıldız Yükselt (${cost})`
          : `Karakteri Aç (${cost})`;
    this.track(
      createButton(
        this,
        610,
        596,
        label,
        () => {
          const result = unlocked ? starUp(def.id) : unlockWithShards(def.id);
          this.message = result.message;
          sfx(result.ok ? 'upgrade' : 'error');
          this.render();
        },
        20,
        240,
      ).setAlpha(ready ? 1 : 0.45),
    );

    // Sağ: şu anki ve bir sonraki yıldızdaki güç
    const current = statsAtLevel(def, level, stars);
    const next = unlocked && cost !== null ? statsAtLevel(def, level, stars + 1) : null;

    this.track(
      this.add.text(880, 436, 'GÜÇ', {
        fontFamily: FONT_TITLE,
        fontStyle: '700',
        fontSize: '15px',
        color: TEXT.muted,
      }),
    );
    const head = { fontSize: '13px', fontStyle: '700', color: TEXT.muted };
    this.track(this.add.text(985, 440, unlocked ? 'ŞU AN' : 'BAŞLANGIÇ', head));
    if (next) this.track(this.add.text(1070, 440, 'SONRAKİ YILDIZ', head));

    const rows: [string, number, number | null][] = [
      ['Can', current.maxHp, next?.maxHp ?? null],
      ['Saldırı', current.atk, next?.atk ?? null],
      ['Savunma', current.def, next?.def ?? null],
      ['Hız', current.spd, next?.spd ?? null],
    ];
    rows.forEach(([name, now, after], i) => {
      const y = 466 + i * 28;
      this.track(this.add.text(880, y, name, { fontSize: '18px', color: TEXT.main }));
      this.track(this.add.text(985, y, String(now), { fontSize: '18px', color: TEXT.main }));
      if (after !== null) {
        const same = after === now;
        this.track(
          this.add.text(1070, y, same ? '-' : `→ ${after} (+${after - now})`, {
            fontSize: '18px',
            color: same ? TEXT.muted : TEXT.good,
          }),
        );
      }
    });

    // Parçanın düştüğü zindanlar
        const sources = getDungeons()
      .filter(
        (d) =>
          d.rewards.shards?.some((s) => s.characterId === def.id) ||
          (d.rewards.shardPool &&
            (d.rewards.shardPool.characters === 'all' ||
              d.rewards.shardPool.characters.includes(def.id))),
      )
      .map((d) => d.name);
    this.track(
      this.add.text(
        880,
        584,
        sources.length > 0
          ? `Nerede düşer: ${sources.join(', ')}`
          : 'Bu karakterin parçası henüz hiçbir zindanda düşmüyor',
        { fontSize: '13px', color: TEXT.muted, wordWrap: { width: 340 } },
      ),
    );
  }
}