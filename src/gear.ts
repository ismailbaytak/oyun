import { CLASS_LABELS } from './classes';
import gearJson from './data/gear.json';
import type { CharacterClass, EquipSlot, ItemDef, Rarity, StatBonus } from './battle/types';

interface StatRule {
  base: number;
  perLevel: number;
}

// Bir yuvanın ekipman çeşidi (örn. silah: kılıç / asa / ok)
export interface GearVariant {
  id: string; // 'all' = herkes kullanır; aksi halde sınıf kimliği
  class?: CharacterClass;
  noun: string;
  stats: Partial<Record<keyof StatBonus, StatRule>>;
}

interface GearConfig {
  tiers: number[];
  tierNames: Record<string, string>;
  maxPlus: number;
  plusRules: { success: number; destroy: number }[];
  materials: {
    alsoGold: boolean;
    base: number[];
    perTier: number;
    ids: Record<EquipSlot, string>;
  };
    smith: { itemId: string; bonusPerPiece: number; maxPieces: number; maxSuccess: number };
  sell: { base: number; levelExponent: number; plusFactor: number };
  goldMaxPlus: number;
  plusBonus: number;
  goldCost: { base: number; levelExponent: number };
  requireCharacterLevel: boolean;
  slots: Record<EquipSlot, { variants: GearVariant[] }>;
}

const cfg = gearJson as unknown as GearConfig;

export const GEAR_TIERS = cfg.tiers;
export const GEAR_SLOTS: EquipSlot[] = ['weapon', 'armor', 'accessory'];
export const MAX_PLUS = cfg.maxPlus;
export const GOLD_MAX_PLUS = cfg.goldMaxPlus;
export const REQUIRE_CHARACTER_LEVEL = cfg.requireCharacterLevel;
export const SHARED_VARIANT = 'all';

export function variantsOf(slot: EquipSlot): GearVariant[] {
  return cfg.slots[slot].variants;
}

// Ortak eşyaların kimliği eskisi gibi (armor-10); sınıfa özel olanlarda çeşit eklenir (weapon-mage-10)
export function gearId(slot: EquipSlot, variantId: string, level: number): string {
  return variantId === SHARED_VARIANT ? `${slot}-${level}` : `${slot}-${variantId}-${level}`;
}

// Bir eşyanın stat bonusu: çeşit, eşya seviyesi ve + seviyesine göre
export function computeBonus(
  slot: EquipSlot,
  variantId: string,
  itemLevel: number,
  plus: number,
): StatBonus {
  const variants = cfg.slots[slot].variants;
  const variant = variants.find((v) => v.id === variantId) ?? variants[0];

  const out: StatBonus = {};
  for (const [stat, rule] of Object.entries(variant.stats) as [keyof StatBonus, StatRule][]) {
    const raw = (rule.base + rule.perLevel * (itemLevel - 1)) * (1 + cfg.plusBonus * plus);
    out[stat] = Math.max(1, Math.round(raw));
  }
  return out;
}

// +plus seviyesinden +plus+1'e çıkmanın altın maliyeti
export function goldCost(itemLevel: number, plus: number): number {
  return Math.round(cfg.goldCost.base * Math.pow(itemLevel, cfg.goldCost.levelExponent) * (plus + 1));
}

function rarityFor(level: number): Rarity {
  if (level <= 10) return 'common';
  if (level <= 30) return 'rare';
  return 'epic';
}

// gear.json'dan tüm ekipman tanımlarını üretir (yuva × çeşit × kademe)
export function generateGearItems(): ItemDef[] {
  const items: ItemDef[] = [];
  for (const slot of GEAR_SLOTS) {
    for (const variant of cfg.slots[slot].variants) {
      for (const level of cfg.tiers) {
        const classNote = variant.class ? ` | Sınıf: ${CLASS_LABELS[variant.class]}` : '';
        items.push({
          id: gearId(slot, variant.id, level),
          name: `${cfg.tierNames[String(level)] ?? `Sv${level}`} ${variant.noun}`,
          type: 'equipment',
          slot,
          variant: variant.id,
          classId: variant.class,
          itemLevel: level,
          rarity: rarityFor(level),
          bonus: computeBonus(slot, variant.id, level, 0),
          description: `Gerekli karakter seviyesi: ${level}${classNote}`,
        });
      }
    }
  }
  return items;
}

export interface UpgradeOdds {
  success: number; // başarı şansı (0-1)
  destroy: number; // başarısızlıkta eşyanın yok olma şansı (0-1)
}

// Hedef + seviyesine çıkma denemesinin şansları (+1 için targetPlus = 1)
export function upgradeOdds(targetPlus: number): UpgradeOdds {
  return cfg.plusRules[targetPlus - 1] ?? { success: 1, destroy: 0 };
}

// Eşyanın altın karşılığı: eşya seviyesi ve + seviyesiyle artar
export function sellPrice(itemLevel: number, plus: number): number {
  const raw =
    cfg.sell.base * Math.pow(itemLevel, cfg.sell.levelExponent) * (1 + cfg.sell.plusFactor * plus);
  return Math.max(1, Math.round(raw));
}

export const MATERIALS_ALSO_GOLD = cfg.materials.alsoGold;

// Bir yuvanın + basma parçacığının eşya kimliği
export function upgradeMaterialId(slot: EquipSlot): string {
  return cfg.materials.ids[slot];
}

// +5 ve sonrası için gereken parçacık adedi (plus = eşyanın şu anki + seviyesi).
// Altın aşamasındaki ya da maksimumdaki eşyalar için null.
export function materialCost(itemLevel: number, plus: number): number | null {
  if (plus < cfg.goldMaxPlus || plus >= cfg.maxPlus) return null;
  const tierIndex = Math.max(0, cfg.tiers.indexOf(itemLevel));
  const bases = cfg.materials.base;
  const base = bases[plus - cfg.goldMaxPlus] ?? bases[bases.length - 1];
  return Math.max(1, Math.round(base + cfg.materials.perTier * tierIndex));
}

export const SMITH_ITEM_ID = cfg.smith.itemId;
export const SMITH_MAX_PIECES = cfg.smith.maxPieces;
export const SMITH_MAX_SUCCESS = cfg.smith.maxSuccess;

// Demirci Parçası kullanımıyla gelen ek başarı şansı
export function smithBonus(pieces: number): number {
  return Math.max(0, Math.min(pieces, cfg.smith.maxPieces)) * cfg.smith.bonusPerPiece;
}