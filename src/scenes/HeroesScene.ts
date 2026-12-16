import Phaser from 'phaser';
import { sfx } from '../audio';
import { CLASS_LABELS } from '../classes';
import { getCharacter, getItem, getPlayableCharacters } from '../data';
import { SLOTS, SLOT_LABELS, getLoadoutBonus } from '../equipment';
import { addPortrait } from '../gfx/portrait';
import { MAX_CHAR_LEVEL, expToNext, statsAtLevel } from '../leveling';
import { getLevelState, getStars, getUnlockedCharacters, shardCount } from '../progression';
import { loadSave } from '../save';
import type { SaveData } from '../save';
import { MAX_STARS, UNLOCK_COST, starCost } from '../shards';
import { COLORS, FONT_TITLE, TEXT } from '../theme';
import { createButton } from '../ui/button';
import { drawLock, drawStars } from '../ui/icons';
import { drawEmptySlot, drawItemTile } from '../ui/itemTile';
import { addPanel, addTitle } from '../ui/panel';
import { getBusyCharacterIds } from '../afk';
import { hasFinishedReading } from '../mastery';
const COLS = 6;
const CARD_W = 190;
const CARD_H = 84;
const GAP = 10;
const X0 = 640 - (COLS * CARD_W + (COLS - 1) * GAP) / 2 + CARD_W / 2;
const Y0 = 138;
const fmt = (n: number) => n.toLocaleString('tr-TR');

// Kahramanlar merkezi: kahramanları listeler, Yıldız / Ekipman / Seviye sayfalarına yönlendirir
export class HeroesScene extends Phaser.Scene {
  private charId = '';
  private message = '';
  private dynamic: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('Heroes');
  }

  init(data?: { charId?: string }) {
    this.charId = data?.charId ?? getUnlockedCharacters()[0].id;
  }

  create() {
    this.message = '';
    this.dynamic = [];

    addTitle(this, 'Kahramanlar', 36);
    addPanel(this, 640, 232, 1220, 300);
    addPanel(this, 640, 530, 1220, 230);
    createButton(this, 120, 676, 'Geri', () => this.scene.start('Menu'), 20);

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

  // Üstte kahramanlar: açıklar önde, kilitliler kararmış
  private drawGrid(save: SaveData) {

    const heroes = [...getPlayableCharacters()].sort(
      (a, b) => Number(save.unlocked.includes(b.id)) - Number(save.unlocked.includes(a.id)),
    );
    const busyIds = getBusyCharacterIds(save);

    heroes.forEach((def, i) => {
      const x = X0 + (i % COLS) * (CARD_W + GAP);
      const y = Y0 + Math.floor(i / COLS) * (CARD_H + GAP);
      const unlocked = save.unlocked.includes(def.id);
      const selected = def.id === this.charId;
      const stars = getStars(save, def.id);
      const have = shardCount(save, def.id);
      const goal = unlocked ? starCost(stars) : UNLOCK_COST;
      const ready = goal !== null && have >= goal;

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
        this.add.text(
          x - 34,
          y + 15,
          unlocked ? `Sv ${getLevelState(save, def.id).level}` : `Parça ${have}/${UNLOCK_COST}`,
          {
            fontSize: '13px',
            fontStyle: '700',
            color: unlocked ? TEXT.accent : ready ? TEXT.good : TEXT.muted,
          },
        ),
      );
      // AFK farmdaki kahramanda etiket
      if (busyIds.includes(def.id)) {
        this.track(
          this.add
            .text(x + CARD_W / 2 - 10, y + CARD_H / 2 - 8, 'AFK', {
              fontSize: '13px',
              fontStyle: '700',
              color: '#6fe3d1',
            })
            .setOrigin(1, 1),
        );
      }
      // Kilit açmaya ya da yıldız yükseltmeye yetecek parça varsa yeşil nokta
      if (ready) {
        g.fillStyle(0x7ee8a2, 1);
        g.fillCircle(x + CARD_W / 2 - 12, y - CARD_H / 2 + 12, 5);
      }
    });
  }

  // Altta seçili kahramanın özeti ve sayfalara yönlendiren düğmeler
  private drawDetail(save: SaveData) {
    const def = getCharacter(this.charId);
    if (!def) return;

    const unlocked = save.unlocked.includes(def.id);
    const stars = getStars(save, def.id);
    const state = getLevelState(save, def.id);
    const have = shardCount(save, def.id);
    const goal = unlocked ? starCost(stars) : UNLOCK_COST;
    const starReady = goal !== null && have >= goal;
    const maxed = state.level >= MAX_CHAR_LEVEL;
    const hasFruit = Object.keys(save.inventory).some((id) => getItem(id)?.type === 'fruit');

    // Sol: görsel, ad, sınıf, yıldızlar ve ilerleme çubuğu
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
        474,
        `${def.class ? CLASS_LABELS[def.class] : '-'}  |  ${unlocked ? `Sv ${state.level}` : 'Kilitli'}`,
        { fontSize: '16px', color: TEXT.muted },
      ),
    );
    const starGfx = this.track(this.add.graphics());
    drawStars(starGfx, 228, 512, unlocked ? stars : 0, MAX_STARS, 14, 36);

    // Açıkta tecrübe, kilitlide parça ilerlemesi
    const need = expToNext(state.level);
    const ratio = unlocked
      ? maxed
        ? 1
        : Math.min(1, state.exp / need)
      : Math.min(1, have / UNLOCK_COST);
    const barLabel = unlocked
      ? maxed
        ? 'MAKSİMUM SEVİYE'
        : `EXP ${fmt(state.exp)} / ${fmt(need)}`
      : `Parça ${have} / ${UNLOCK_COST}`;
    this.track(this.add.text(215, 536, barLabel, { fontSize: '14px', color: TEXT.muted }));
    const bar = this.track(this.add.graphics());
    bar.fillStyle(0x0b0c1e, 1);
    bar.fillRoundedRect(215, 558, 170, 10, 5);
    if (ratio > 0) {
      bar.fillStyle(unlocked ? COLORS.accent2 : COLORS.accent, 1);
      bar.fillRoundedRect(215, 558, Math.max(10, 170 * ratio), 10, 5);
    }
    bar.lineStyle(1.5, COLORS.border, 1);
    bar.strokeRoundedRect(215, 558, 170, 10, 5);

    // Orta: takılı ekipmanlar ve statlar (kilitli kahramanda bilgi notu)
    if (unlocked) {
      this.track(
        this.add.text(420, 436, 'EKİPMAN', {
          fontFamily: FONT_TITLE,
          fontStyle: '700',
          fontSize: '15px',
          color: TEXT.muted,
        }),
      );

      SLOTS.forEach((slot, i) => {
        const x = 456 + i * 100;
        const y = 516;
        const uid = save.loadouts[def.id]?.[slot];
        const inst = uid ? save.equipment.find((e) => e.uid === uid) : undefined;
        const item = inst ? getItem(inst.itemId) : undefined;

        const objects =
          item && inst
            ? drawItemTile(this, x, y, item, inst, { size: 72 })
            : drawEmptySlot(this, x, y, slot, {
              size: 72,
              variant: slot === 'weapon' ? def.class : undefined,
            });
        objects.forEach((o) => this.track(o));

        this.track(
          this.add
            .text(x, y + 48, SLOT_LABELS[slot].toLocaleUpperCase('tr-TR'), {
              fontSize: '12px',
              fontStyle: '700',
              color: TEXT.muted,
            })
            .setOrigin(0.5),
        );
      });

      const base = statsAtLevel(def, state.level, stars);
      const bonus = getLoadoutBonus(def.id, save);
      const cell = (label: string, value: number, extra?: number) =>
        `${label} ${value + (extra ?? 0)}${extra ? ` (+${extra})` : ''}`;
      this.track(
        this.add.text(
          420,
          588,
          [
            `${cell('Can', base.maxHp, bonus.maxHp)}    ${cell('Saldırı', base.atk, bonus.atk)}`,
            `${cell('Savunma', base.def, bonus.def)}    ${cell('Hız', base.spd, bonus.spd)}`,
          ],
          { fontSize: '15px', color: '#cccccc', lineSpacing: 6 },
        ),
      );
    } else {
      this.track(
        this.add.text(
          420,
          470,
          [
            'Bu kahraman henüz kilitli.',
            `Açmak için ${UNLOCK_COST} parça gerekir.`,
            'Parçaları zindanlardan kazanabilirsin.',
          ],
          { fontSize: '17px', color: TEXT.muted, lineSpacing: 8 },
        ),
      );
    }

    // Sağ: sayfalara yönlendiren düğmeler
    this.track(
      this.add
        .text(1040, 430, 'İŞLEMLER', {
          fontFamily: FONT_TITLE,
          fontStyle: '700',
          fontSize: '15px',
          color: TEXT.muted,
        })
        .setOrigin(0.5),
    );

    const nav = (label: string, y: number, enabled: boolean, dot: boolean, key: string) => {
      const button = createButton(
        this,
        1040,
        y,
        label,
        () => {
          if (!enabled) {
            this.message = 'Önce kahramanı açmalısın (Yıldız Sayfası)';
            sfx('error');
            this.render();
            return;
          }
          this.scene.start(key, { charId: def.id });
        },
        18,
        300,
      );
      button.setAlpha(enabled ? 1 : 0.4);
      this.track(button);

      // Yapılabilecek bir işlem varsa yeşil nokta
      if (dot && enabled) {
        const g = this.track(this.add.graphics());
        g.fillStyle(0x7ee8a2, 1);
        g.fillCircle(1040 + button.width / 2 - 10, y - button.height / 2 + 10, 6);
      }
    };

    nav(unlocked ? 'Yıldız Sayfası' : 'Kilidi Aç (Yıldız Sayfası)', 466, true, starReady, 'Stars');
    nav('Ekipman Sayfası', 516, unlocked, false, 'Character');
    nav('Seviye Sayfası', 566, unlocked, hasFruit && !maxed, 'Level');
    nav('Yetenek Sayfası', 616, unlocked, hasFinishedReading(save), 'Skills');
  }
}