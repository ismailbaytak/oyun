import { getCharacter, getItem } from './data';
import {
  GOLD_MAX_PLUS,
  MAX_PLUS,
  REQUIRE_CHARACTER_LEVEL,
  computeBonus,
  goldCost,
} from './gear';
import { getLevelState } from './progression';
import { loadSave, writeSave } from './save';
import type { EquipSlot, ItemDef, StatBonus } from './battle/types';
import type { SaveData } from './save';

export { GOLD_MAX_PLUS, MAX_PLUS };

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

// Eşyanın belirli + seviyesindeki stat bonusu
export function bonusAtLevel(item: ItemDef, plus: number): StatBonus {
  if (!item.slot || item.itemLevel === undefined) return {};
  return computeBonus(item.slot, item.itemLevel, plus);
}

export function formatBonus(bonus: StatBonus): string {
  return Object.entries(bonus)
    .map(([k, v]) => `${STAT_LABELS[k] ?? k} +${v}`)
    .join(', ');
}

// Altınla bir sonraki + seviyesine çıkmanın maliyeti; altınla çıkılamıyorsa null
export function upgradeGoldCost(item: ItemDef, plus: number): number | null {
  if (item.itemLevel === undefined || plus >= GOLD_MAX_PLUS) return null;
  return goldCost(item.itemLevel, plus);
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

export interface ActionResult {
  ok: boolean;
  message: string;
}

export function equip(characterId: string, uid: string): ActionResult {
  const save = loadSave();
  const inst = save.equipment.find((e) => e.uid === uid);
  const item = inst ? getItem(inst.itemId) : undefined;
  const slot = item?.slot;
  if (!inst || !item || !slot) return { ok: false, message: 'Eşya bulunamadı' };

  // Karakter seviyesi şartı
  const level = getLevelState(save, characterId).level;
  if (REQUIRE_CHARACTER_LEVEL && item.itemLevel !== undefined && level < item.itemLevel) {
    return { ok: false, message: `Bu eşya için karakter seviyesi ${item.itemLevel} gerekir` };
  }

  // Başka bir karakterdeyse oradan al
  let fromId: string | undefined;
  for (const [id, slots] of Object.entries(save.loadouts)) {
    for (const s of SLOTS) {
      if (slots[s] === uid) {
        delete slots[s];
        fromId = id;
      }
    }
  }
  save.loadouts[characterId] = { ...(save.loadouts[characterId] ?? {}), [slot]: uid };
  writeSave(save);

  const fromName = fromId ? getCharacter(fromId)?.name : undefined;
  return {
    ok: true,
    message: fromName
      ? `${item.name}, ${fromName} üzerinden alınıp takıldı`
      : `${item.name} takıldı`,
  };
}

export function unequip(characterId: string, slot: EquipSlot) {
  const save = loadSave();
  const slots = save.loadouts[characterId];
  if (!slots) return;
  delete slots[slot];
  writeSave(save);
}

// Altınla geliştirme: +4'e kadar. Sonrası özel malzeme gerektirir (sonraki aşama).
export function upgrade(uid: string): ActionResult {
  const save = loadSave();
  const inst = save.equipment.find((e) => e.uid === uid);
  const item = inst ? getItem(inst.itemId) : undefined;
  if (!inst || !item) return { ok: false, message: 'Eşya bulunamadı' };

  if (inst.level >= MAX_PLUS) return { ok: false, message: `Bu eşya zaten +${MAX_PLUS}` };

  const cost = upgradeGoldCost(item, inst.level);
  if (cost === null) {
    return {
      ok: false,
      message: `+${GOLD_MAX_PLUS} sonrası için özel + basma malzemesi gerekir (yakında)`,
    };
  }
  if (save.gold < cost) return { ok: false, message: 'Yeterli altın yok' };

  save.gold -= cost;
  inst.level++;
  writeSave(save);
  return { ok: true, message: `${item.name} +${inst.level} oldu!` };
}