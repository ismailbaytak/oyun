import Phaser from 'phaser';
import { sfx } from '../audio';
import { getCharacter, getItems  } from '../data';
import { RARITY_COLORS } from '../equipment';
import { addPortrait } from '../gfx/portrait';
import { MAX_CHAR_LEVEL, expToNext, statsAtLevel } from '../leveling';
 
import { loadSave } from '../save';
import type { SaveData } from '../save';
import { COLORS, FONT_TITLE, TEXT } from '../theme';
import { createButton } from '../ui/button';
import { addPanel, addTitle } from '../ui/panel';
import { getLevelState, getStars, getUnlockedCharacters, giveFruit } from '../progression';

const fmt = (n: number) => n.toLocaleString('tr-TR');

export class LevelScene extends Phaser.Scene {
  private charId = '';
  private message = '';
  private dynamic: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('Level');
  }

  init(data?: { charId?: string }) {
    this.charId = data?.charId ?? getUnlockedCharacters()[0].id;
  }

  create() {
    this.message = '';
    this.dynamic = [];

    addTitle(this, 'Seviye İşlemleri', 36);
    addPanel(this, 640, 143, 1220, 150);
    addPanel(this, 330, 417, 600, 365);
    addPanel(this, 955, 417, 600, 365);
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
    this.drawCharacter(save);
    this.drawFruits(save);

    this.track(
      this.add
        .text(640, 632, this.message, { fontSize: '18px', color: TEXT.info })
        .setOrigin(0.5),
    );
  }

  private drawGrid(save: SaveData) {
    getUnlockedCharacters(save).forEach((def, i) => {
      const x = 160 + (i % 6) * 192;
      const y = 95 + Math.floor(i / 6) * 48;
      const selected = def.id === this.charId;

      const bg = this.track(
        this.add
          .rectangle(x, y, 180, 40, selected ? COLORS.cardSelected : COLORS.card)
          .setStrokeStyle(selected ? 3 : 2, selected ? COLORS.accent : COLORS.border),
      );
      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerdown', () => {
        this.charId = def.id;
        this.message = '';
        this.render();
      });

      this.track(addPortrait(this, def, x - 76, y, 32));
      this.track(
        this.add.text(x - 60, y, def.name, { fontSize: '17px', color: '#ffffff' }).setOrigin(0, 0.5),
      );
      this.track(
        this.add
          .text(x + 82, y, `Sv ${getLevelState(save, def.id).level}`, {
            fontSize: '14px',
            fontStyle: '700',
            color: TEXT.accent,
          })
          .setOrigin(1, 0.5),
      );
    });
  }

  private drawCharacter(save: SaveData) {
    const def = getCharacter(this.charId);
    if (!def) return;

    const state = getLevelState(save, this.charId);
    const maxed = state.level >= MAX_CHAR_LEVEL;

    this.track(addPortrait(this, def, 120, 345, 150));
    this.track(
      this.add.text(215, 275, def.name, {
        fontFamily: FONT_TITLE,
        fontStyle: '700',
        fontSize: '28px',
        color: TEXT.accent,
      }),
    );
    this.track(
      this.add.text(215, 318, `Seviye ${state.level} / ${MAX_CHAR_LEVEL}`, {
        fontSize: '22px',
        fontStyle: '700',
        color: TEXT.main,
      }),
    );

    // Tecrübe çubuğu
    const need = expToNext(state.level);
    const ratio = maxed ? 1 : Math.min(1, state.exp / need);
    const bar = this.track(this.add.graphics());
    bar.fillStyle(0x0b0c1e, 1);
    bar.fillRoundedRect(215, 360, 360, 18, 9);
    if (ratio > 0) {
      bar.fillStyle(COLORS.accent2, 1);
      bar.fillRoundedRect(215, 360, Math.max(18, 360 * ratio), 18, 9);
    }
    bar.lineStyle(2, COLORS.border, 1);
    bar.strokeRoundedRect(215, 360, 360, 18, 9);
    this.track(
      this.add.text(215, 384, maxed ? 'MAKSİMUM SEVİYE' : `${fmt(state.exp)} / ${fmt(need)} EXP`, {
        fontSize: '16px',
        color: TEXT.muted,
      }),
    );

    // Şu anki ve sonraki seviye statları
    const stars = getStars(save, this.charId);
    const cur = statsAtLevel(def, state.level, stars);
    const next = maxed ? cur : statsAtLevel(def, state.level + 1, stars);
    const head = { fontSize: '14px', fontStyle: '700', color: TEXT.muted };
    this.track(this.add.text(200, 430, 'ŞU AN', head));
    this.track(this.add.text(300, 430, 'SONRAKİ SEVİYE', head));

    const rows: [string, number, number][] = [
      ['Can', cur.maxHp, next.maxHp],
      ['Saldırı', cur.atk, next.atk],
      ['Savunma', cur.def, next.def],
      ['Hız', cur.spd, next.spd],
    ];
    rows.forEach(([label, a, b], i) => {
      const y = 458 + i * 30;
      this.track(this.add.text(60, y, label, { fontSize: '20px', color: TEXT.main }));
      this.track(this.add.text(200, y, String(a), { fontSize: '20px', color: TEXT.main }));
      this.track(
        this.add.text(300, y, maxed ? '-' : `${b}  (+${b - a})`, {
          fontSize: '20px',
          color: maxed ? TEXT.muted : TEXT.good,
        }),
      );
    });
  }

  private drawFruits(save: SaveData) {
    this.track(
      this.add.text(685, 262, 'Tecrübe Meyveleri', {
        fontFamily: FONT_TITLE,
        fontStyle: '700',
        fontSize: '22px',
        color: TEXT.accent,
      }),
    );

    const fruits = getItems().filter((i) => i.type === 'fruit');
    const maxed = getLevelState(save, this.charId).level >= MAX_CHAR_LEVEL;

    if (fruits.length === 0) {
      this.track(this.add.text(685, 320, 'Tanımlı meyve yok', { fontSize: '16px', color: TEXT.muted }));
      return;
    }

    fruits.forEach((fruit, i) => {
      const y = 330 + i * 68;
      const owned = save.inventory[fruit.id] ?? 0;
      const usable = owned > 0 && !maxed;

      this.track(
        this.add.text(685, y - 16, fruit.name, {
          fontSize: '20px',
          fontStyle: '700',
          color: RARITY_COLORS[fruit.rarity ?? 'common'],
        }),
      );
      this.track(
        this.add.text(685, y + 8, `+${fmt(fruit.exp ?? 0)} EXP   |   Elinde: ${owned}`, {
          fontSize: '15px',
          color: TEXT.muted,
        }),
      );

      const addButton = (label: string, x: number, count: number) => {
        const button = createButton(this, x, y, label, () => this.use(fruit.id, count), 17, 60);
        button.setAlpha(usable ? 1 : 0.4);
        this.track(button);
      };
      addButton('+1', 1005, 1);
      addButton('+10', 1085, 10);
      addButton('Maks', 1185, 9999);
    });
  }

  private use(fruitId: string, count: number) {
    const result = giveFruit(this.charId, fruitId, count);
    this.message = result.message;
    sfx(!result.ok ? 'error' : result.levelsGained > 0 ? 'upgrade' : 'equip');
    this.render();
  }
}