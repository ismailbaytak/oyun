import Phaser from 'phaser';
import {
  getCharacter,
  getItem,
  getItems,
  getPlayableCharacters,
} from '../data';
import {
  MAX_LEVEL,
  RARITY_COLORS,
  RARITY_LABELS,
  SLOTS,
  SLOT_LABELS,
  bonusAtLevel,
  canAfford,
  equip,
  findOwner,
  formatBonus,
  getLoadoutBonus,
  unequip,
  upgrade,
  upgradeCost,
} from '../equipment';
import { loadSave } from '../save';
import { createButton } from '../ui/button';
import { sfx } from '../audio';
import { addPortrait } from '../gfx/portrait';
import { COLORS } from '../theme';
import { addPanel, addTitle } from '../ui/panel';
import { statsAtLevel } from '../leveling';
import { getLevelState } from '../progression';
import type { SaveData } from '../save';
import type { EquipSlot } from '../battle/types';


const MAX_LIST = 8;

export class CharacterScene extends Phaser.Scene {
  private charId = '';
  private slot: EquipSlot = 'weapon';
  private selectedUid: string | null = null;
  private message = '';
  private dynamic: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('Character');
  }

  init(data?: { charId?: string }) {
    this.charId = data?.charId ?? getPlayableCharacters()[0].id;
  }

  create() {
    this.slot = 'weapon';
    this.selectedUid = loadSave().loadouts[this.charId]?.weapon ?? null;
    this.message = '';
    this.dynamic = [];

    addTitle(this, 'Karakterler ve Ekipman', 36);
    addPanel(this, 640, 143, 1220, 150);
    addPanel(this, 230, 417, 380, 365);
    addPanel(this, 640, 417, 410, 365);
    addPanel(this, 1055, 417, 380, 365);
    createButton(this, 120, 676, 'Geri', () => this.scene.start('Menu'), 20);

    this.render();
    sfx('equip');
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
    this.drawStats(save);
    this.drawSlots(save);
    this.drawList(save);
    this.drawDetail(save);

    this.track(
      this.add
        .text(640, 632, this.message, { fontSize: '18px', color: '#9bf6ff' })
        .setOrigin(0.5),
    );
  }

  private equippedUid(save: SaveData, charId = this.charId, slot = this.slot): string | null {
    return save.loadouts[charId]?.[slot] ?? null;
  }

  private drawCharacterGrid(save: SaveData) {
    getPlayableCharacters().forEach((def, i) => {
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
        this.message = '';
        this.render();
      });

 
      this.track(addPortrait(this, def, x - 76, y, 32));
      this.track(
        this.add
          .text(x - 60, y, def.name, { fontSize: '18px', color: '#ffffff' })
          .setOrigin(0, 0.5),
      );
    });
  }

   private drawStats(save: SaveData) {
    const def = getCharacter(this.charId);
    if (!def) return;
    const level = getLevelState(save, this.charId).level;
    const base = statsAtLevel(def, level);
    const b = getLoadoutBonus(this.charId, save);

    const line = (label: string, value: number, bonus?: number) =>
      `${label}: ${value + (bonus ?? 0)}${bonus ? `  (+${bonus})` : ''}`;

    this.track(
      this.add.text(60, 250, `${def.name}  Sv ${level}`, { fontSize: '24px', color: '#ffffff' }),
    );
    this.track(
      this.add.text(
        60,
        286,
        [
          line('Can', base.maxHp, b.maxHp),
          line('Saldırı', base.atk, b.atk),
          line('Savunma', base.def, b.def),
          line('Hız', base.spd, b.spd),
        ],
        { fontSize: '18px', color: '#cccccc', lineSpacing: 6 },
      ),
    );
  }

  private drawSlots(save: SaveData) {
    SLOTS.forEach((slot, i) => {
      const y = 440 + i * 52;
      const active = slot === this.slot;
      const uid = this.equippedUid(save, this.charId, slot);
      const inst = uid ? save.equipment.find((e) => e.uid === uid) : undefined;
      const item = inst ? getItem(inst.itemId) : undefined;

      const bg = this.track(
        this.add
          .rectangle(230, y, 340, 44, active ? COLORS.cardSelected : COLORS.card)
          .setStrokeStyle(active ? 3 : 2, active ? COLORS.accent : COLORS.border),
      );
      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerdown', () => {
        this.slot = slot;
        this.selectedUid = this.equippedUid(save, this.charId, slot);
        this.message = '';
        this.render();
      });

      const label = item && inst ? `${item.name} +${inst.level}` : '—';
      this.track(
        this.add
          .text(70, y, `${SLOT_LABELS[slot]}: ${label}`, {
            fontSize: '18px',
            color: item ? RARITY_COLORS[item.rarity ?? 'common'] : '#888888',
          })
          .setOrigin(0, 0.5),
      );
    });
  }

  private drawList(save: SaveData) {
    this.track(
      this.add.text(440, 250, `${SLOT_LABELS[this.slot]} envanteri`, {
        fontSize: '20px',
        color: '#ffffff',
      }),
    );

    const order = new Map(getItems().map((it, i) => [it.id, i] as const));
    const list = save.equipment
      .filter((e) => getItem(e.itemId)?.slot === this.slot)
      .sort((a, b) => (order.get(a.itemId) ?? 0) - (order.get(b.itemId) ?? 0) || b.level - a.level);

    if (list.length === 0) {
      this.track(
        this.add.text(440, 290, 'Bu yuva için eşyan yok.\nHaritalarda farm yaparak kazan.', {
          fontSize: '16px',
          color: '#aaaaaa',
          lineSpacing: 6,
        }),
      );
      return;
    }

    list.slice(0, MAX_LIST).forEach((inst, i) => {
      const item = getItem(inst.itemId);
      if (!item) return;
      const y = 305 + i * 38;
      const selected = inst.uid === this.selectedUid;

      const bg = this.track(
        this.add
          .rectangle(640, y, 400, 34, selected ? COLORS.cardSelected : COLORS.card)
          .setStrokeStyle(selected ? 3 : 1, selected ? COLORS.accent : COLORS.border),
      );
      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerdown', () => {
        this.selectedUid = inst.uid;
        this.message = '';
        this.render();
      });

      this.track(
        this.add
          .text(452, y, `${item.name} +${inst.level}`, {
            fontSize: '18px',
            color: RARITY_COLORS[item.rarity ?? 'common'],
          })
          .setOrigin(0, 0.5),
      );

      const owner = findOwner(save, inst.uid);
      if (owner) {
        const tag = owner === this.charId ? '[Takılı]' : `[${getCharacter(owner)?.name ?? '?'}]`;
        this.track(
          this.add
            .text(828, y, tag, { fontSize: '14px', color: '#aaaaaa' })
            .setOrigin(1, 0.5),
        );
      }
    });

    if (list.length > MAX_LIST) {
      this.track(
        this.add.text(440, 305 + MAX_LIST * 38, `+${list.length - MAX_LIST} eşya daha`, {
          fontSize: '14px',
          color: '#888888',
        }),
      );
    }
  }

  private drawDetail(save: SaveData) {
    const inst = this.selectedUid
      ? save.equipment.find((e) => e.uid === this.selectedUid)
      : undefined;
    const item = inst ? getItem(inst.itemId) : undefined;
    const slot = item?.slot;

    if (!inst || !item || !slot) {
      this.track(
        this.add.text(880, 250, 'Listeden bir eşya seç', { fontSize: '18px', color: '#aaaaaa' }),
      );
      return;
    }

    const rarity = item.rarity ?? 'common';
    this.track(
      this.add.text(880, 250, `${item.name} +${inst.level}`, {
        fontSize: '24px',
        color: RARITY_COLORS[rarity],
      }),
    );

    const next =
      inst.level < MAX_LEVEL
        ? `Sonraki seviye: ${formatBonus(bonusAtLevel(item, inst.level + 1))}`
        : 'En yüksek seviyede';
    this.track(
      this.add.text(
        880,
        286,
        [
          `${SLOT_LABELS[slot]} | ${RARITY_LABELS[rarity]} | Seviye ${inst.level}/${MAX_LEVEL}`,
          `Şu an: ${formatBonus(bonusAtLevel(item, inst.level))}`,
          next,
          item.description,
        ],
        { fontSize: '16px', color: '#cccccc', lineSpacing: 6, wordWrap: { width: 340 } },
      ),
    );

    const cost = upgradeCost(item, inst.level);
    if (cost) {
      this.track(
        this.add.text(880, 462, 'Geliştirme maliyeti:', { fontSize: '16px', color: '#aaaaaa' }),
      );
      cost.forEach((c, j) => {
        const owned = save.inventory[c.itemId] ?? 0;
        this.track(
          this.add.text(
            880,
            488 + j * 24,
            `${getItem(c.itemId)?.name ?? c.itemId}: ${owned}/${c.count}`,
            { fontSize: '16px', color: owned >= c.count ? '#57cc99' : '#ff6b6b' },
          ),
        );
      });
    }

    const owner = findOwner(save, inst.uid);
    const mine = owner === this.charId;

    this.track(
      createButton(
        this,
        960,
        572,
        mine ? 'Çıkar' : 'Tak',
        () => {
          if (mine) {
            unequip(this.charId, slot);
            this.message = `${item.name} çıkarıldı`;
          } else {
            equip(this.charId, inst.uid);
            const from = owner ? getCharacter(owner)?.name : undefined;
            this.message = from
              ? `${item.name}, ${from} üzerinden alınıp takıldı`
              : `${item.name} takıldı`;
          }
          this.render();
        },
        20,
      ),
    );

    const affordable = cost ? canAfford(save, cost) : false;
    this.track(
      createButton(
        this,
        1130,
        572,
        cost ? 'Geliştir' : 'Maks. seviye',
        () => {
          const result = upgrade(inst.uid);
          sfx(result.ok ? 'upgrade' : 'error');
          this.message = result.message;
          this.render();
        },
        20,
      ).setAlpha(cost && affordable ? 1 : 0.4),
    );
  }
}