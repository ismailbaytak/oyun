import { getItem } from './data';
import upgradesJson from './data/upgrades.json';
import { loadSave, writeSave } from './save';
import type { EquipSlot, ItemDef, StatBonus } from './battle/types';
import type { SaveData } from './save';

interface UpgradeConfig {
  maxLevel: number;
  bonusPerLevel: number;
  costs: Record<string, { itemId: string; perLevel: number }[]>;
}

const upgrades = upgradesJson as unknown as UpgradeConfig;

export const MAX_LEVEL = upgrades.maxLevel;
export const SLOTS: EquipSlot[] = ['weapon', 'armor', 'accessory'];

export const SLOT_LABELS: Record<string, string> = {
  weapon: 'Silah',
  armor: 'Zırh',
  accessory: 'Aksesuar',
};
export const STAT_LABELS: Record<string, string> = {
  maxHp: 'Can',
  atk: 'Saldırı',
  def: 'Savunma',
  spd: 'Hız',
};
export const RARITY_COLORS: Record<string, string> = {
  common: '#cccccc',
  rare: '#4cc9f0',
  epic: '#d98cff',
};
export const RARITY_LABELS: Record<string, string> = {
  common: 'Sıradan',
  rare: 'Nadir',
  epic: 'Destansı',
};

export interface Cost {
  itemId: string;
  count: number;
}

// Bir ekipmanın belirli seviyedeki stat bonusu
export function bonusAtLevel(item: ItemDef, level: number): StatBonus {
  const out: StatBonus = {};
  for (const [stat, base] of Object.entries(item.bonus ?? {}) as [keyof StatBonus, number][]) {
    out[stat] = Math.round(base * (1 + upgrades.bonusPerLevel * level));
  }
  return out;
}

export function formatBonus(bonus: StatBonus): string {
  return Object.entries(bonus)
    .map(([k, v]) => `${STAT_LABELS[k] ?? k} +${v}`)
    .join(', ');
}

// Sonraki seviyeye çıkmanın maliyeti; en yüksek seviyedeyse null
export function upgradeCost(item: ItemDef, level: number): Cost[] | null {
  if (level >= upgrades.maxLevel) return null;
  const defs = upgrades.costs[item.rarity ?? 'common'] ?? [];
  return defs.map((d) => ({ itemId: d.itemId, count: d.perLevel * (level + 1) }));
}

export function canAfford(save: SaveData, cost: Cost[]): boolean {
  return cost.every((c) => (save.inventory[c.itemId] ?? 0) >= c.count);
}

// Bir ekipman parçasını şu an takan karakterin id'si
export function findOwner(save: SaveData, uid: string): string | undefined {
  for (const [characterId, slots] of Object.entries(save.loadouts)) {
    if (Object.values(slots).includes(uid)) return characterId;
  }
  return undefined;
}

// Bir karakterin takılı ekipmanlarından gelen toplam stat bonusu
export function getLoadoutBonus(characterId: string, save: SaveData = loadSave()): StatBonus {
  const total: StatBonus = {};
  const slots = save.loadouts[characterId] ?? {};
  for (const uid of Object.values(slots)) {
    const inst = save.equipment.find((e) => e.uid === uid);
    const item = inst ? getItem(inst.itemId) : undefined;
    if (!inst || !item) continue;
    const bonus = bonusAtLevel(item, inst.level);
    for (const [k, v] of Object.entries(bonus) as [keyof StatBonus, number][]) {
      total[k] = (total[k] ?? 0) + v;
    }
  }
  return total;
}

export function equip(characterId: string, uid: string) {
  const save = loadSave();
  const inst = save.equipment.find((e) => e.uid === uid);
  const slot = inst ? getItem(inst.itemId)?.slot : undefined;
  if (!slot) return;

  // Başka bir karakterdeyse oradan al
  for (const slots of Object.values(save.loadouts)) {
    for (const s of SLOTS) {
      if (slots[s] === uid) delete slots[s];
    }
  }
  save.loadouts[characterId] = { ...(save.loadouts[characterId] ?? {}), [slot]: uid };
  writeSave(save);
}

export function unequip(characterId: string, slot: EquipSlot) {
  const save = loadSave();
  const slots = save.loadouts[characterId];
  if (!slots) return;
  delete slots[slot];
  writeSave(save);
}

export function upgrade(uid: string): { ok: boolean; message: string } {
  const save = loadSave();
  const inst = save.equipment.find((e) => e.uid === uid);
  const item = inst ? getItem(inst.itemId) : undefined;
  if (!inst || !item) return { ok: false, message: 'Eşya bulunamadı' };

  const cost = upgradeCost(item, inst.level);
  if (!cost) return { ok: false, message: 'Bu eşya zaten en yüksek seviyede' };
  if (!canAfford(save, cost)) return { ok: false, message: 'Yeterli malzeme yok' };

  cost.forEach((c) => {
    save.inventory[c.itemId] -= c.count;
  });
  inst.level++;
  writeSave(save);
  return { ok: true, message: `${item.name} +${inst.level} oldu!` };
}