import { CLASS_LABELS } from './classes';
import { getCharacter, getItem } from './data';
import {
  GEAR_TIERS,
  GOLD_MAX_PLUS,
  MATERIALS_ALSO_GOLD,
  MAX_PLUS,
  REQUIRE_CHARACTER_LEVEL,
  SHARED_VARIANT,
  computeBonus,
  goldCost,
  materialCost,
  sellPrice,
  upgradeMaterialId,
  upgradeOdds,
  SMITH_ITEM_ID,
  SMITH_MAX_PIECES,
  SMITH_MAX_SUCCESS,
  smithBonus,
} from './gear';
import { getLevelState } from './progression';
import { loadSave, updateSettings, writeSave } from './save';
import type { EquipSlot, ItemDef, StatBonus } from './battle/types';
import type { EquipInstance, SaveData } from './save';

export { GOLD_MAX_PLUS, MAX_PLUS, sellPrice, upgradeOdds };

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

export interface ActionResult {
  ok: boolean;
  message: string;
}

export interface UpgradeResult extends ActionResult {
  outcome: 'success' | 'fail' | 'destroyed' | 'blocked';
}

// Eşyanın belirli + seviyesindeki stat bonusu
export function bonusAtLevel(item: ItemDef, plus: number): StatBonus {
  if (!item.slot || item.itemLevel === undefined) return {};
  return computeBonus(item.slot, item.variant ?? SHARED_VARIANT, item.itemLevel, plus);
}

// Karakterin sınıfı eşyanın sınıf şartına uyuyor mu (şart yoksa herkes kullanır)
export function canClassUse(item: ItemDef, characterId: string): boolean {
  return !item.classId || getCharacter(characterId)?.class === item.classId;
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
export interface UpgradeCost {
  gold: number;
  materialId: string | null; // + basma parçacığı (altın aşamasında null)
  materials: number;
}

// Bir sonraki + seviyesinin maliyeti: +4'e kadar altın, +5'ten sonra yuvanın parçacığı
export function upgradeCost(item: ItemDef, plus: number): UpgradeCost | null {
  if (item.itemLevel === undefined || !item.slot || plus >= MAX_PLUS) return null;

  if (plus < GOLD_MAX_PLUS) {
    return { gold: goldCost(item.itemLevel, plus), materialId: null, materials: 0 };
  }

  const materials = materialCost(item.itemLevel, plus);
  if (materials === null) return null;
  return {
    gold: MATERIALS_ALSO_GOLD ? goldCost(item.itemLevel, plus) : 0,
    materialId: upgradeMaterialId(item.slot),
    materials,
  };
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

// Bir ekipman parçasını envanterden ve takılı olduğu yuvadan siler
function removeInstance(save: SaveData, uid: string) {
  save.equipment = save.equipment.filter((e) => e.uid !== uid);
  for (const slots of Object.values(save.loadouts)) {
    for (const s of SLOTS) {
      if (slots[s] === uid) delete slots[s];
    }
  }
}

export function equip(characterId: string, uid: string): ActionResult {
  const save = loadSave();
  const inst = save.equipment.find((e) => e.uid === uid);
  const item = inst ? getItem(inst.itemId) : undefined;
  const slot = item?.slot;
  if (!inst || !item || !slot) return { ok: false, message: 'Eşya bulunamadı' };
  // Sınıf şartı
  if (!canClassUse(item, characterId)) {
    const label = item.classId ? CLASS_LABELS[item.classId] : '';
    return { ok: false, message: `Bu eşya sadece ${label} sınıfı içindir` };
  }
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

// Altınla geliştirme: +4'e kadar. Her denemede altın harcanır; başarısızlıkta
// eşya risk tablosuna göre yok olabilir. Sonrası özel malzeme gerektirir (sonraki aşama).
// Geliştirme: +4'e kadar altın, sonrası parçacık. Her denemede maliyet harcanır;
// başarısızlıkta eşya risk tablosuna göre yok olabilir.
export function upgrade(
  uid: string,
  rng: () => number = Math.random,
  smithPieces = 0,
): UpgradeResult {
  const blocked = (message: string): UpgradeResult => ({ ok: false, message, outcome: 'blocked' });

  const save = loadSave();
  const inst = save.equipment.find((e) => e.uid === uid);
  const item = inst ? getItem(inst.itemId) : undefined;
  if (!inst || !item) return blocked('Eşya bulunamadı');

  if (inst.level >= MAX_PLUS) return blocked(`Bu eşya zaten +${MAX_PLUS}`);

  const cost = upgradeCost(item, inst.level);
  if (!cost) return blocked('Bu eşya geliştirilemez');
  if (save.gold < cost.gold) return blocked('Yeterli altın yok');

  if (cost.materialId) {
    const owned = save.inventory[cost.materialId] ?? 0;
    if (owned < cost.materials) {
      const name = getItem(cost.materialId)?.name ?? 'Malzeme';
      return blocked(`Yeterli ${name} yok (${owned}/${cost.materials})`);
    }
  }
    // Demirci Parçası: sadece parçacık aşamasında (+5 ve üstü)
  let pieces = 0;
  if (smithPieces > 0 && cost.materialId) {
    pieces = Math.min(Math.floor(smithPieces), SMITH_MAX_PIECES);
    const ownedSmith = save.inventory[SMITH_ITEM_ID] ?? 0;
    if (ownedSmith < pieces) return blocked('Yeterli Demirci Parçası yok');
  }

    const odds = upgradeOdds(inst.level + 1);
  const successChance =
    pieces > 0
      ? Math.max(odds.success, Math.min(SMITH_MAX_SUCCESS, odds.success + smithBonus(pieces)))
      : odds.success;

  // Başarılı da olsa başarısız da olsa maliyet harcanır
  save.gold -= cost.gold;
  if (cost.materialId) {
    const left = (save.inventory[cost.materialId] ?? 0) - cost.materials;
    if (left > 0) save.inventory[cost.materialId] = left;
    else delete save.inventory[cost.materialId];
  }
    if (pieces > 0) {
    const leftSmith = (save.inventory[SMITH_ITEM_ID] ?? 0) - pieces;
    if (leftSmith > 0) save.inventory[SMITH_ITEM_ID] = leftSmith;
    else delete save.inventory[SMITH_ITEM_ID];
  }

  if (rng() < successChance) {
    inst.level++;
    writeSave(save);
    return { ok: true, message: `${item.name} +${inst.level} oldu!`, outcome: 'success' };
  }

  if (rng() < odds.destroy) {
    removeInstance(save, uid);
    writeSave(save);
    return {
      ok: false,
      message: `${item.name} +${inst.level} yok oldu!`,
      outcome: 'destroyed',
    };
  }

  writeSave(save);
  return { ok: false, message: 'Geliştirme başarısız oldu, eşya korundu', outcome: 'fail' };
}

// ---------- Kilitleme ve satış ----------

export function toggleLock(uid: string): ActionResult {
  const save = loadSave();
  const inst = save.equipment.find((e) => e.uid === uid);
  if (!inst) return { ok: false, message: 'Eşya bulunamadı' };
  inst.locked = !inst.locked;
  writeSave(save);
  return { ok: true, message: inst.locked ? 'Eşya kilitlendi' : 'Eşyanın kilidi açıldı' };
}

export function sellItem(uid: string): ActionResult {
  const save = loadSave();
  const inst = save.equipment.find((e) => e.uid === uid);
  const item = inst ? getItem(inst.itemId) : undefined;
  if (!inst || !item || item.itemLevel === undefined) return { ok: false, message: 'Eşya bulunamadı' };
  if (inst.locked) return { ok: false, message: 'Kilitli eşya satılamaz' };
  if (findOwner(save, uid)) return { ok: false, message: 'Takılı eşya satılamaz' };

  const price = sellPrice(item.itemLevel, inst.level);
  removeInstance(save, uid);
  save.gold += price;
  writeSave(save);
  return { ok: true, message: `${item.name} +${inst.level} satıldı: +${price.toLocaleString('tr-TR')} altın` };
}

export function getAutoSellLevel(): number {
  return loadSave().settings.autoSellLevel ?? 0;
}

// Satış eşiğini sıradaki değere geçirir: Kapalı(0) → 1 → 5 → 10 → ... → 50 → Kapalı
const AUTO_SELL_STEPS = [0, ...GEAR_TIERS];

export function cycleAutoSellLevel(): number {
  const current = getAutoSellLevel();
  const idx = AUTO_SELL_STEPS.indexOf(current);
  const next = AUTO_SELL_STEPS[(idx + 1) % AUTO_SELL_STEPS.length];
  updateSettings({ autoSellLevel: next });
  return next;
}

// Toplu satışa uygun parçalar: eşik ve altı seviyede, +0, kilitsiz, takılı olmayan
export function bulkSellCandidates(save: SaveData, slot: EquipSlot): EquipInstance[] {
  const threshold = save.settings.autoSellLevel ?? 0;
  if (threshold <= 0) return [];
  return save.equipment.filter((e) => {
    const item = getItem(e.itemId);
    return (
      item?.slot === slot &&
      item.itemLevel !== undefined &&
      item.itemLevel <= threshold &&
      e.level === 0 &&
      !e.locked &&
      findOwner(save, e.uid) === undefined
    );
  });
}

export function previewBulkSell(save: SaveData, slot: EquipSlot): { count: number; gold: number } {
  const targets = bulkSellCandidates(save, slot);
  let gold = 0;
  for (const inst of targets) {
    const item = getItem(inst.itemId);
    if (item?.itemLevel !== undefined) gold += sellPrice(item.itemLevel, inst.level);
  }
  return { count: targets.length, gold };
}

export function bulkSell(slot: EquipSlot): ActionResult {
  const save = loadSave();
  const targets = bulkSellCandidates(save, slot);
  if (targets.length === 0) return { ok: false, message: 'Satılacak eşya yok' };

  const { gold } = previewBulkSell(save, slot);
  save.equipment = save.equipment.filter((e) => !targets.includes(e));
  save.gold += gold;
  writeSave(save);
  return {
    ok: true,
    message: `${targets.length} eşya satıldı: +${gold.toLocaleString('tr-TR')} altın`,
  };
}

// Savaş ödüllerindeki eşiğin altındaki ekipmanları otomatik satar.
// Geri dönen `kept` envantere eklenir, `gold` bakiyeye yazılır.
export function autoSellDrops(drops: Record<string, number>): {
  kept: Record<string, number>;
  sold: Record<string, number>;
  gold: number;
} {
  const threshold = getAutoSellLevel();
  const kept: Record<string, number> = {};
  const sold: Record<string, number> = {};
  let gold = 0;

  for (const [id, n] of Object.entries(drops)) {
    const item = getItem(id);
    if (
      threshold > 0 &&
      item?.type === 'equipment' &&
      item.itemLevel !== undefined &&
      item.itemLevel <= threshold
    ) {
      sold[id] = n;
      gold += sellPrice(item.itemLevel, 0) * n;
    } else {
      kept[id] = n;
    }
  }
  return { kept, sold, gold };
}