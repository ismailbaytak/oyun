import gearJson from './data/gear.json';
import type { EquipSlot, ItemDef, Rarity, StatBonus } from './battle/types';

interface StatRule {
  base: number;
  perLevel: number;
}

interface GearConfig {
  tiers: number[];
  tierNames: Record<string, string>;
  maxPlus: number;
  plusRules: { success: number; destroy: number }[];
  sell: { base: number; levelExponent: number; plusFactor: number };
  goldMaxPlus: number;
  plusBonus: number;
  goldCost: { base: number; levelExponent: number };
  requireCharacterLevel: boolean;
  slots: Record<EquipSlot, { noun: string; stats: Partial<Record<keyof StatBonus, StatRule>> }>;
}

const cfg = gearJson as unknown as GearConfig;

export const GEAR_TIERS = cfg.tiers;
export const GEAR_SLOTS: EquipSlot[] = ['weapon', 'armor', 'accessory'];
export const MAX_PLUS = cfg.maxPlus;
export const GOLD_MAX_PLUS = cfg.goldMaxPlus;
export const REQUIRE_CHARACTER_LEVEL = cfg.requireCharacterLevel;

export const gearId = (slot: EquipSlot, level: number) => `${slot}-${level}`;

// Bir eşyanın stat bonusu: eşya seviyesi ve + seviyesine göre
export function computeBonus(slot: EquipSlot, itemLevel: number, plus: number): StatBonus {
  const out: StatBonus = {};
  const rules = cfg.slots[slot].stats;
  for (const [stat, rule] of Object.entries(rules) as [keyof StatBonus, StatRule][]) {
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

// gear.json'dan tüm ekipman tanımlarını üretir (3 yuva × her kademe)
export function generateGearItems(): ItemDef[] {
  const items: ItemDef[] = [];
  for (const slot of GEAR_SLOTS) {
    for (const level of cfg.tiers) {
      items.push({
        id: gearId(slot, level),
        name: `${cfg.tierNames[String(level)] ?? `Sv${level}`} ${cfg.slots[slot].noun}`,
        type: 'equipment',
        slot,
        itemLevel: level,
        rarity: rarityFor(level),
        bonus: computeBonus(slot, level, 0),
        description: `Gerekli karakter seviyesi: ${level}`,
      });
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