import Phaser from 'phaser';
import { sfx } from '../audio';
import { CLASS_LABELS } from '../classes';
import { getCharacter, getItem } from '../data';
import {
  RARITY_COLORS,
  RARITY_LABELS,
  SLOTS,
  SLOT_LABELS,
  STAT_LABELS,
  bonusAtLevel,
  canClassUse,
  equip,
  findOwner,
  formatBonus,
  getLoadoutBonus,
  unequip,
} from '../equipment';
import { addPortrait } from '../gfx/portrait';
import { statsAtLevel } from '../leveling';
import { getLevelState, getStars, getUnlockedCharacters } from '../progression';
 
import { loadSave } from '../save';
import type { SaveData } from '../save';
import { COLORS, TEXT } from '../theme';
import { createButton } from '../ui/button';
import { drawEmptySlot, drawItemTile } from '../ui/itemTile';
import { addPanel, addTitle } from '../ui/panel';
import type { EquipSlot, ItemDef, StatBonus } from '../battle/types';

const COLS = 4;
const PER_PAGE = COLS * 3;
const TILE = 80;
const GAP = 10;
const GRID_X0 = 640 - (COLS * TILE + (COLS - 1) * GAP) / 2 + TILE / 2;
const GRID_Y0 = 305;
const SLOT_TILE = 76;
const STAT_KEYS: (keyof StatBonus)[] = ['maxHp', 'atk', 'def', 'spd'];

// Ekipman bebeği üzerindeki slot konumları (sol panelde)
const SLOT_POS: Record<EquipSlot, { x: number; y: number }> = {
  weapon: { x: 95, y: 345 },
  armor: { x: 365, y: 345 },
  accessory: { x: 230, y: 480 },
};

export class CharacterScene extends Phaser.Scene {
  private charId = '';
  private slot: EquipSlot = 'weapon';
  private selectedUid: string | null = null;
  private page = 0;
  private message = '';
  private dynamic: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('Character');
  }

  init(data?: { charId?: string }) {
    this.charId = data?.charId ?? getUnlockedCharacters()[0].id;
  }

  create() {
    this.slot = 'weapon';
    this.selectedUid = loadSave().loadouts[this.charId]?.weapon ?? null;
    this.page = 0;
    this.message = '';
    this.dynamic = [];

    addTitle(this, 'Ekipman', 36);
    addPanel(this, 640, 143, 1220, 150);
    addPanel(this, 230, 417, 380, 365);
    addPanel(this, 640, 417, 410, 365);
    addPanel(this, 1055, 417, 380, 365);
        createButton(this, 120, 676, 'Geri', () => this.scene.start('Heroes', { charId: this.charId }), 20);

    this.render();
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.dynamic.push(obj);
    return obj;
  }

  // Değişen her şey sonrası ekranın dinamik kısmı baştan çizilir
  private render() {
    this.dynamic.forEach((o) => o.destroy());
    this.dynamic = [];

    const save = loadSave();
    this.drawCharacterGrid(save);
    this.drawDoll(save);
    this.drawGrid(save);
    this.drawDetail(save);

    this.track(
      this.add
        .text(640, 632, this.message, { fontSize: '18px', color: TEXT.info })
        .setOrigin(0.5),
    );
  }

  private equippedUid(save: SaveData, charId = this.charId, slot = this.slot): string | null {
    return save.loadouts[charId]?.[slot] ?? null;
  }

  private drawCharacterGrid(save: SaveData) {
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
        this.selectedUid = this.equippedUid(save, def.id);
        this.page = 0;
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

  // Sol panel: karakter, üç ekipman slotu ve stat özeti
  private drawDoll(save: SaveData) {
    const def = getCharacter(this.charId);
    if (!def) return;

    const level = getLevelState(save, this.charId).level;
       const base = statsAtLevel(def, level, getStars(save, this.charId));
    const bonus = getLoadoutBonus(this.charId, save);

    this.track(
      this.add
        .text(230, 252, `${def.name}  Sv ${level}`, {
          fontSize: '20px',
          fontStyle: '700',
          color: '#ffffff',
        })
        .setOrigin(0.5),
    );

    // Karakterin durduğu plaka ve gölge
    const plate = this.track(this.add.graphics());
    plate.fillStyle(0x0b0c1e, 0.45);
    plate.fillRoundedRect(135, 270, 190, 170, 16);
    plate.fillStyle(0x000000, 0.35);
    plate.fillEllipse(230, 428, 100, 14);
    this.track(addPortrait(this, def, 230, 350, 140));

    // Ekipman slotları
    SLOTS.forEach((slot) => {
      const { x, y } = SLOT_POS[slot];
      const uid = this.equippedUid(save, this.charId, slot);
      const inst = uid ? save.equipment.find((e) => e.uid === uid) : undefined;
      const item = inst ? getItem(inst.itemId) : undefined;
      const active = slot === this.slot;

      const objects =
        item && inst
          ? drawItemTile(this, x, y, item, inst, { size: SLOT_TILE, selected: active })
          : drawEmptySlot(this, x, y, slot, {
              size: SLOT_TILE,
              selected: active,
              variant: slot === 'weapon' ? def.class : undefined,
            });
      objects.forEach((o) => this.track(o));

      this.track(
        this.add
          .text(x, y + SLOT_TILE / 2 + 12, SLOT_LABELS[slot].toLocaleUpperCase('tr-TR'), {
            fontSize: '12px',
            fontStyle: '700',
            color: active ? TEXT.accent : TEXT.muted,
          })
          .setOrigin(0.5),
      );

      const hit = this.track(this.add.rectangle(x, y, SLOT_TILE, SLOT_TILE, 0xffffff, 0.001));
      hit.setInteractive({ useHandCursor: true });
      hit.on('pointerdown', () => {
        sfx('click');
        this.slot = slot;
        this.selectedUid = uid;
        this.page = 0;
        this.message = '';
        this.render();
      });
    });

    // Stat özeti: ekipman bonusu parantez içinde
    const cell = (label: string, value: number, extra?: number) =>
      `${label} ${value + (extra ?? 0)}${extra ? ` (+${extra})` : ''}`;
    const style = { fontSize: '16px', color: '#cccccc', lineSpacing: 6 };
    this.track(
      this.add.text(
        62,
        551,
        [cell('Can', base.maxHp, bonus.maxHp), cell('Savunma', base.def, bonus.def)],
        style,
      ),
    );
    this.track(
      this.add.text(
        235,
        551,
        [cell('Saldırı', base.atk, bonus.atk), cell('Hız', base.spd, bonus.spd)],
        style,
      ),
    );
  }

  // Orta panel: seçili yuvaya ait ve karakterin sınıfına uygun eşyalar, kare kare
  private drawGrid(save: SaveData) {
    this.track(
      this.add.text(445, 250, `${SLOT_LABELS[this.slot]} envanteri`, {
        fontSize: '20px',
        color: '#ffffff',
      }),
    );

    // En yüksek eşya seviyesi ve + seviyesi üstte
    const list = save.equipment
      .filter((e) => {
        const item = getItem(e.itemId);
        return item?.slot === this.slot && canClassUse(item, this.charId);
      })
      .sort(
        (a, b) =>
          (getItem(b.itemId)?.itemLevel ?? 0) - (getItem(a.itemId)?.itemLevel ?? 0) ||
          b.level - a.level,
      );

    if (list.length === 0) {
      this.track(
        this.add.text(445, 300, 'Bu yuva için eşyan yok.\nTaş Mağara bölümlerinden kazan.', {
          fontSize: '16px',
          color: '#aaaaaa',
          lineSpacing: 6,
        }),
      );
      return;
    }

    const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
    this.page = Math.min(this.page, pages - 1);
    const charLevel = getLevelState(save, this.charId).level;

    const charClass = getCharacter(this.charId)?.class;
    const baseHint =
      this.slot === 'weapon' && charClass
        ? `Sadece ${CLASS_LABELS[charClass]} silahları listelenir`
        : 'Bir eşyaya tıkla: detayları sağda görünür';
    const hint = this.track(
      this.add.text(640, 540, baseHint, { fontSize: '13px', color: TEXT.muted }).setOrigin(0.5),
    );

    list.slice(this.page * PER_PAGE, (this.page + 1) * PER_PAGE).forEach((inst, i) => {
      const item = getItem(inst.itemId);
      if (!item) return;

      const x = GRID_X0 + (i % COLS) * (TILE + GAP);
      const y = GRID_Y0 + Math.floor(i / COLS) * (TILE + GAP);
      const owner = findOwner(save, inst.uid);
      const reqOk = item.itemLevel === undefined || charLevel >= item.itemLevel;

      drawItemTile(this, x, y, item, inst, {
        size: TILE,
        selected: inst.uid === this.selectedUid,
        equipped: owner !== undefined,
        levelWarn: !reqOk,
      }).forEach((o) => this.track(o));

      const ownerName = owner ? getCharacter(owner)?.name : undefined;
      const hit = this.track(this.add.rectangle(x, y, TILE, TILE, 0xffffff, 0.001));
      hit.setInteractive({ useHandCursor: true });
      hit.on('pointerover', () =>
        hint.setText(
          `${item.name} +${inst.level}  |  Sv ${item.itemLevel ?? '-'}${ownerName ? `  |  Takılı: ${ownerName}` : ''}`,
        ),
      );
      hit.on('pointerout', () => hint.setText(baseHint));
      hit.on('pointerdown', () => {
        sfx('click');
        this.selectedUid = inst.uid;
        this.message = '';
        this.render();
      });
    });

    if (pages > 1) {
      this.track(
        createButton(
          this,
          585,
          568,
          '<',
          () => {
            this.page = Math.max(0, this.page - 1);
            this.render();
          },
          16,
          40,
        ),
      );
      this.track(
        this.add
          .text(640, 568, `${this.page + 1}/${pages}`, { fontSize: '16px', color: TEXT.muted })
          .setOrigin(0.5),
      );
      this.track(
        createButton(
          this,
          695,
          568,
          '>',
          () => {
            this.page = Math.min(pages - 1, this.page + 1);
            this.render();
          },
          16,
          40,
        ),
      );
    }
  }

  // Seçili eşya takılırsa, bu yuvadaki mevcut eşyaya göre stat değişimi
  private compare(save: SaveData, item: ItemDef, plus: number): { up: string[]; down: string[] } {
    const currentUid = this.equippedUid(save);
    const currentInst = currentUid ? save.equipment.find((e) => e.uid === currentUid) : undefined;
    const currentItem = currentInst ? getItem(currentInst.itemId) : undefined;

    const next = bonusAtLevel(item, plus);
    const current: StatBonus =
      currentItem && currentInst ? bonusAtLevel(currentItem, currentInst.level) : {};

    const up: string[] = [];
    const down: string[] = [];
    for (const key of STAT_KEYS) {
      const delta = (next[key] ?? 0) - (current[key] ?? 0);
      if (delta > 0) up.push(`${STAT_LABELS[key]} +${delta}`);
      else if (delta < 0) down.push(`${STAT_LABELS[key]} ${delta}`);
    }
    return { up, down };
  }

  // Sağ panel: seçili eşyanın detayı ve tak/çıkar
  private drawDetail(save: SaveData) {
    const inst = this.selectedUid
      ? save.equipment.find((e) => e.uid === this.selectedUid)
      : undefined;
    const item = inst ? getItem(inst.itemId) : undefined;
    const slot = item?.slot;

    if (!inst || !item || !slot) {
      this.track(
        this.add.text(
          880,
          260,
          `${SLOT_LABELS[this.slot]} slotu boş.\nOrtadaki listeden bir eşya seç.`,
          { fontSize: '17px', color: '#aaaaaa', lineSpacing: 6 },
        ),
      );
      return;
    }

    const rarity = item.rarity ?? 'common';
    const plus = inst.level;
    const charLevel = getLevelState(save, this.charId).level;
    const owner = findOwner(save, inst.uid);
    const mine = owner === this.charId;
    const ownerName = owner ? getCharacter(owner)?.name : undefined;

    // Büyük eşya karesi ve temel bilgiler
    drawItemTile(this, 925, 297, item, inst, { size: 90, equipped: owner !== undefined }).forEach(
      (o) => this.track(o),
    );
    this.track(
      this.add.text(985, 250, `${item.name} +${plus}`, {
        fontSize: '20px',
        fontStyle: '700',
        color: RARITY_COLORS[rarity],
        wordWrap: { width: 255 },
      }),
    );
    this.track(
      this.add.text(
        985,
        284,
        [
          `${SLOT_LABELS[slot]} | ${RARITY_LABELS[rarity]}`,
          `Eşya seviyesi: ${item.itemLevel ?? '-'}`,
          `Sınıf: ${item.classId ? CLASS_LABELS[item.classId] : 'Tüm sınıflar'}`,
          ownerName ? `Takılı: ${ownerName}` : 'Takılı değil',
        ],
        { fontSize: '15px', color: '#cccccc', lineSpacing: 3 },
      ),
    );

    this.track(
      this.add.text(880, 372, `Bonus: ${formatBonus(bonusAtLevel(item, plus))}`, {
        fontSize: '16px',
        color: '#e6e6f0',
        wordWrap: { width: 340 },
      }),
    );

    // Karakter seviyesi şartı
    if (item.itemLevel !== undefined) {
      const ok = charLevel >= item.itemLevel;
      const who = getCharacter(this.charId)?.name ?? '';
      this.track(
        this.add.text(880, 414, `Gerekli seviye: ${item.itemLevel}  (${who} Sv ${charLevel})`, {
          fontSize: '16px',
          color: ok ? TEXT.good : TEXT.bad,
          wordWrap: { width: 340 },
        }),
      );
    }

    // Takılırsa ne değişir
    if (!mine) {
      const { up, down } = this.compare(save, item, plus);
      let y = 442;
      if (up.length > 0) {
        const line = this.track(
          this.add.text(880, y, `Artar: ${up.join(', ')}`, {
            fontSize: '15px',
            color: TEXT.good,
            wordWrap: { width: 340 },
          }),
        );
        y += line.height + 4;
      }
      if (down.length > 0) {
        this.track(
          this.add.text(880, y, `Azalır: ${down.join(', ')}`, {
            fontSize: '15px',
            color: TEXT.bad,
            wordWrap: { width: 340 },
          }),
        );
      }
      if (up.length === 0 && down.length === 0) {
        this.track(
          this.add.text(880, y, 'Mevcut eşyayla aynı bonus', { fontSize: '15px', color: TEXT.muted }),
        );
      }
    }

    this.track(
      createButton(
        this,
        1055,
        520,
        mine ? 'Çıkar' : 'Tak',
        () => {
          if (mine) {
            unequip(this.charId, slot);
            this.message = `${item.name} çıkarıldı`;
            sfx('equip');
          } else {
            const result = equip(this.charId, inst.uid);
            this.message = result.message;
            sfx(result.ok ? 'equip' : 'error');
          }
          this.render();
        },
        22,
        180,
      ),
    );

    // Geliştirme, satış ve kilitleme ayrı ekranda
    this.track(
      createButton(
        this,
        1055,
        570,
        'Ekipman İşlemleri',
        () => this.scene.start('Workshop', { uid: inst.uid, charId: this.charId }),
        15,
        180,
      ),
    );
  }
}