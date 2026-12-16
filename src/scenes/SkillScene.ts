import Phaser from 'phaser';
import { sfx } from '../audio';
import {
  MASTERY_NAMES,
  MASTERY_STAGES,
  MAX_CONCURRENT,
  READ_MS,
  bookId,
  effectMultiplier,
} from '../books';
import { CLASS_LABELS } from '../classes';
import { getCharacter, getItem, getSkill } from '../data';
import { addPortrait } from '../gfx/portrait';
import { collectReadings, getMastery, getReading, startReading } from '../mastery';
import type { ReadingOutcome } from '../mastery';
import { getUnlockedCharacters } from '../progression';
import { loadSave } from '../save';
import type { SaveData } from '../save';
import { COLORS, FONT_TITLE, TEXT } from '../theme';
import { createButton } from '../ui/button';
import { drawStackTile } from '../ui/itemTile';
import { addPanel, addTitle } from '../ui/panel';
import type { CharacterDef } from '../battle/types';

const ROW_Y0 = 246;
const ROW_STEP = 96;
const ROW_H = 86;
const LEFT = 60;
const RIGHT = 1220;

const STAGE_BORDER = [0x4b4f86, 0x6fe3d1, 0xf2b950];
const STAGE_TEXT = [TEXT.muted, TEXT.info, TEXT.accent];

const fmtMult = (m: number) => `×${m.toFixed(2).replace('.', ',')}`;
const fmtDuration = (ms: number) =>
  ms >= 3_600_000 ? `${ms / 3_600_000} saat` : `${Math.round(ms / 60_000)} dk`;

function fmtTime(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

interface LiveTimer {
  startedAt: number;
  endsAt: number;
  label: Phaser.GameObjects.Text;
  bar: Phaser.GameObjects.Graphics;
  x: number;
  y: number;
  w: number;
}

export class SkillScene extends Phaser.Scene {
  private charId = '';
  private message = '';
  private dynamic: Phaser.GameObjects.GameObject[] = [];
  private timers: LiveTimer[] = [];
  private modal: Phaser.GameObjects.Container | null = null;
  private modalTimer: Phaser.Time.TimerEvent | null = null;

  constructor() {
    super('Skills');
  }

  init(data?: { charId?: string }) {
    this.charId = data?.charId ?? getUnlockedCharacters()[0].id;
  }

  create() {
    this.message = '';
    this.dynamic = [];
    this.timers = [];
    this.modal = null;
    this.modalTimer = null;

    addTitle(this, 'Yetenek Sayfası', 36);
    addPanel(this, 640, 372, 1230, 520);
    createButton(this, 120, 676, 'Geri', () => this.scene.start('Heroes', { charId: this.charId }), 20);

    this.time.addEvent({ delay: 1000, loop: true, callback: () => this.tick() });
    this.collectAndRender();
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.dynamic.push(obj);
    return obj;
  }

  // Süresi dolan okumaları sonuçlandırıp ekranı yeniler
  private collectAndRender() {
    const outcomes = collectReadings();
    this.render();
    if (outcomes.length > 0) this.showResults(outcomes);
  }

  // Her saniye: biten okuma varsa topla, yoksa sayaçları güncelle
  private tick() {
    const now = Date.now();
    if (loadSave().readings.some((r) => r.endsAt <= now)) {
      this.collectAndRender();
      return;
    }
    this.timers.forEach((t) => this.drawTimer(t, now));
  }

  private render() {
    this.dynamic.forEach((o) => o.destroy());
    this.dynamic = [];
    this.timers = [];

    const save = loadSave();
    const def = getCharacter(this.charId);
    if (!def) return;

    this.drawHeader(save, def);
    def.skills.forEach((skillId, i) => this.drawRow(save, def, skillId, i));

    this.track(
      this.add
        .text(
          640,
          606,
          `Kitaplar Mithras Kütüphanesi'nden düşer (giriş: takımdaki herkes Sv 30+). Her okuma ${fmtDuration(READ_MS)} sürer ve başarısız olabilir; başarısız okumada kitap harcanır.`,
          { fontSize: '14px', color: TEXT.muted, align: 'center', wordWrap: { width: 1100 } },
        )
        .setOrigin(0.5),
    );
    this.track(
      this.add.text(640, 648, this.message, { fontSize: '18px', color: TEXT.info }).setOrigin(0.5),
    );
  }

  private drawHeader(save: SaveData, def: CharacterDef) {
    const roster = getUnlockedCharacters(save);
    const index = Math.max(
      0,
      roster.findIndex((c) => c.id === def.id),
    );

    this.track(addPortrait(this, def, 96, 158, 62));
    this.track(
      this.add.text(140, 130, def.name, {
        fontFamily: FONT_TITLE,
        fontStyle: '700',
        fontSize: '26px',
        color: TEXT.accent,
      }),
    );
    const slots = MAX_CONCURRENT > 0 ? String(MAX_CONCURRENT) : 'sınırsız';
    this.track(
      this.add.text(
        140,
        164,
        `${def.class ? CLASS_LABELS[def.class] : '-'}  |  Okunan kitap: ${save.readings.length} (en çok ${slots})`,
        { fontSize: '15px', color: TEXT.muted },
      ),
    );

    const go = (delta: number) => {
      this.charId = roster[(index + delta + roster.length) % roster.length].id;
      this.message = '';
      sfx('click');
      this.render();
    };
    this.track(createButton(this, 1040, 158, '<', () => go(-1), 18, 44));
    this.track(
      this.add
        .text(1130, 158, `${index + 1}/${roster.length}`, { fontSize: '16px', color: TEXT.muted })
        .setOrigin(0.5),
    );
    this.track(createButton(this, 1220, 158, '>', () => go(1), 18, 44));

    const line = this.track(this.add.graphics());
    line.lineStyle(1.5, COLORS.border, 0.9);
    line.lineBetween(LEFT, 196, RIGHT, 196);
  }

  private drawRow(save: SaveData, def: CharacterDef, skillId: string, i: number) {
    const skill = getSkill(skillId);
    if (!skill) return;

    const y = ROW_Y0 + i * ROW_STEP;
    const upgradable = i > 0;
    const mastery = getMastery(save, def.id, skillId);

    const g = this.track(this.add.graphics());
    g.fillStyle(upgradable ? COLORS.card : COLORS.cardDim, 1);
    g.fillRoundedRect(LEFT, y - ROW_H / 2, RIGHT - LEFT, ROW_H, 10);
    g.lineStyle(2, STAGE_BORDER[mastery.stage] ?? COLORS.border, upgradable ? 1 : 0.5);
    g.strokeRoundedRect(LEFT, y - ROW_H / 2, RIGHT - LEFT, ROW_H, 10);

    this.track(
      this.add.text(LEFT + 18, y - 34, skill.name, {
        fontSize: '20px',
        fontStyle: '700',
        color: upgradable ? '#ffffff' : TEXT.muted,
      }),
    );
    this.track(
      this.add.text(LEFT + 18, y - 8, skill.description, {
        fontSize: '13px',
        color: TEXT.muted,
        wordWrap: { width: 480 },
        lineSpacing: 2,
      }),
    );

    // 1. yetenek (düz vuruş) geliştirilemez
    if (!upgradable) {
      this.track(
        this.add
          .text(900, y, 'Düz vuruş geliştirilemez', { fontSize: '16px', color: TEXT.muted })
          .setOrigin(0.5),
      );
      return;
    }

    // Ustalık, etki çarpanı ve ilerleme
    const next = MASTERY_STAGES[mastery.stage];
    this.track(
      this.add.text(600, y - 34, MASTERY_NAMES[mastery.stage].toLocaleUpperCase('tr-TR'), {
        fontSize: '16px',
        fontStyle: '700',
        color: STAGE_TEXT[mastery.stage] ?? TEXT.main,
      }),
    );
    const now = effectMultiplier(mastery.stage);
    this.track(
      this.add.text(
        600,
        y - 12,
        next
          ? `Etki ${fmtMult(now)} → ${fmtMult(next.effectMultiplier)}`
          : `Etki ${fmtMult(now)} (en yüksek)`,
        { fontSize: '14px', color: TEXT.main },
      ),
    );

    if (next) {
      const bar = this.track(this.add.graphics());
      const ratio = Math.min(1, mastery.read / next.booksNeeded);
      bar.fillStyle(0x0b0c1e, 1);
      bar.fillRoundedRect(600, y + 10, 230, 12, 6);
      if (ratio > 0) {
        bar.fillStyle(COLORS.accent2, 1);
        bar.fillRoundedRect(600, y + 10, Math.max(12, 230 * ratio), 12, 6);
      }
      bar.lineStyle(1.5, COLORS.border, 1);
      bar.strokeRoundedRect(600, y + 10, 230, 12, 6);

      this.track(
        this.add.text(
          600,
          y + 26,
          `${next.name} için ${mastery.read}/${next.booksNeeded} kitap (başarı %${Math.round(next.successChance * 100)})`,
          { fontSize: '13px', color: TEXT.muted },
        ),
      );
    }

    // Kitap karesi (elde yoksa soluk)
    const bookItem = getItem(bookId(def.id, skillId));
    const owned = save.inventory[bookId(def.id, skillId)] ?? 0;
    if (bookItem) {
      drawStackTile(this, 905, y, bookItem, owned, { size: 66 }).forEach((o) => {
        this.track(o);
        if (owned === 0) (o as unknown as Phaser.GameObjects.Components.Alpha).setAlpha(0.4);
      });
    }

    // Sağ: tamamlandı / okunuyor / okuma düğmesi
    const cx = 1110;
    if (!next) {
      this.track(
        this.add
          .text(cx, y, 'TAMAMLANDI', { fontSize: '20px', fontStyle: '700', color: TEXT.accent })
          .setOrigin(0.5),
      );
      return;
    }

    const reading = getReading(save, def.id, skillId);
    if (reading) {
      this.track(
        this.add.text(cx, y - 26, 'Okunuyor', { fontSize: '14px', color: TEXT.good }).setOrigin(0.5),
      );
      const label = this.track(
        this.add
          .text(cx, y - 4, '', { fontSize: '20px', fontStyle: '700', color: '#ffffff' })
          .setOrigin(0.5),
      );
      const bar = this.track(this.add.graphics());
      const timer: LiveTimer = {
        startedAt: reading.startedAt,
        endsAt: reading.endsAt,
        label,
        bar,
        x: cx - 90,
        y: y + 20,
        w: 180,
      };
      this.timers.push(timer);
      this.drawTimer(timer);
      return;
    }

    this.track(
      createButton(
        this,
        cx,
        y,
        `Kitap Oku (${fmtDuration(READ_MS)})`,
        () => {
          const result = startReading(def.id, skillId);
          this.message = result.message;
          sfx(result.ok ? 'equip' : 'error');
          this.render();
        },
        16,
        200,
      ).setAlpha(owned > 0 ? 1 : 0.4),
    );
  }

  private drawTimer(t: LiveTimer, now = Date.now()) {
    t.label.setText(fmtTime(t.endsAt - now));
    const ratio = Math.min(1, Math.max(0, (now - t.startedAt) / (t.endsAt - t.startedAt)));
    t.bar.clear();
    t.bar.fillStyle(0x0b0c1e, 1);
    t.bar.fillRoundedRect(t.x, t.y, t.w, 10, 5);
    if (ratio > 0) {
      t.bar.fillStyle(0x7ee8a2, 1);
      t.bar.fillRoundedRect(t.x, t.y, Math.max(10, t.w * ratio), 10, 5);
    }
    t.bar.lineStyle(1.5, COLORS.border, 1);
    t.bar.strokeRoundedRect(t.x, t.y, t.w, 10, 5);
  }

  // Biten okumaların sonuçları (4 sn sonra kapanır, tıklayınca erken kapanır)
  private showResults(outcomes: ReadingOutcome[]) {
    this.closeModal();
    const shown = outcomes.slice(0, 6);
    const h = 140 + shown.length * 56;

    const modal = this.add.container(0, 0).setDepth(100);
    this.modal = modal;

    const dim = this.add.rectangle(640, 360, 1280, 720, 0x05060f, 0.72);
    dim.setInteractive();
    dim.on('pointerdown', () => this.closeModal());
    modal.add(dim);
    modal.add(addPanel(this, 640, 360, 640, h, 0.97));
    modal.add(
      this.add
        .text(640, 360 - h / 2 + 36, 'OKUMA SONUCU', {
          fontFamily: FONT_TITLE,
          fontStyle: '700',
          fontSize: '30px',
          color: TEXT.accent,
          stroke: '#1a1020',
          strokeThickness: 5,
        })
        .setOrigin(0.5),
    );

    shown.forEach((o, i) => {
      const y = 360 - h / 2 + 96 + i * 56;
      const skillName = getSkill(o.skillId)?.name ?? o.skillId;
      const heroName = getCharacter(o.charId)?.name ?? o.charId;
      const need = MASTERY_STAGES[o.stage]?.booksNeeded ?? 0;

      let headline: string;
      let color: string;
      let detail: string;
      if (o.newStage !== null) {
        headline = `${skillName}: ${MASTERY_NAMES[o.newStage]} oldu!`;
        color = TEXT.accent;
        detail = `${heroName}: etkileri güçlendi`;
      } else if (o.success) {
        headline = `${skillName}: okuma başarılı`;
        color = TEXT.good;
        detail = `${heroName}: ${MASTERY_NAMES[o.stage + 1]} için ${o.read}/${need}`;
      } else {
        headline = `${skillName}: okuma başarısız`;
        color = TEXT.bad;
        detail = `${heroName}: kitap harcandı`;
      }

      modal.add(
        this.add.text(640, y, headline, { fontSize: '20px', fontStyle: '700', color }).setOrigin(0.5),
      );
      modal.add(
        this.add.text(640, y + 24, detail, { fontSize: '14px', color: TEXT.muted }).setOrigin(0.5),
      );
    });

    sfx(outcomes.some((o) => o.newStage !== null) ? 'upgrade' : outcomes.some((o) => o.success) ? 'equip' : 'miss');
    this.modalTimer = this.time.delayedCall(4000, () => this.closeModal());
  }

  private closeModal() {
    this.modalTimer?.remove(false);
    this.modalTimer = null;
    this.modal?.destroy();
    this.modal = null;
  }
}