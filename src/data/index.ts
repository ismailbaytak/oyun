import skillsJson from './skills.json';
import charactersJson from './characters.json';
import itemsJson from './items.json';
import mapsJson from './maps.json';
import { bookId } from '../books';
import { shardId } from '../shards';
import { statsAtLevel } from '../leveling';

import { GEAR_SLOTS, GEAR_TIERS, SMITH_ITEM_ID, gearId, generateGearItems, upgradeMaterialId, variantsOf } from '../gear';
import type { CharacterDef, ItemDef, MapDef, SkillDef, StatBonus, Team, Unit } from '../battle/types';

const skills = skillsJson as unknown as SkillDef[];
const characters = charactersJson as unknown as CharacterDef[];
// Her oynanabilir karakter için bir "parça" eşyası (kilit açma ve yıldız yükseltme)
const shardItems: ItemDef[] = characters
  .filter((c) => c.playable)
  .map(
    (c): ItemDef => ({
      id: shardId(c.id),
      name: `${c.name} Parçası`,
      type: 'shard',
      rarity: 'rare',
      characterId: c.id,
      description: 'Karakteri açmak ve yıldız seviyesini yükseltmek için kullanılır',
    }),
  );
// Her oynanabilir karakterin 1. yetenek dışındaki her yeteneği için bir kitap
const bookItems: ItemDef[] = characters
  .filter((c) => c.playable)
  .flatMap((c) =>
    c.skills.slice(1).map((skillId): ItemDef => {
      const skillName = skills.find((s) => s.id === skillId)?.name ?? skillId;
      return {
        id: bookId(c.id, skillId),
        name: `${c.name}: ${skillName} Kitabı`,
        type: 'book',
        rarity: 'epic',
        characterId: c.id,
        skillId,
        description: `${c.name} kahramanının ${skillName} yeteneğini geliştirir`,
      };
    }),
  );
const items = [
  ...(itemsJson as unknown as ItemDef[]),
  ...generateGearItems(),
  ...shardItems,
  ...bookItems,
];
const maps = mapsJson as unknown as MapDef[];

export const toColorNumber = (hex: string): number => parseInt(hex.replace('#', ''), 16);

export function getSkill(id: string): SkillDef | undefined {
  return skills.find((s) => s.id === id);
}

export function getCharacter(id: string): CharacterDef | undefined {
  return characters.find((c) => c.id === id);
}

export function getPlayableCharacters(): CharacterDef[] {
  return characters.filter((c) => c.playable);
}
// Oyuna açık başlayan karakterlerin kimlikleri
export function getStarterIds(): string[] {
  return characters.filter((c) => c.starter).map((c) => c.id);
}
export function getCharacters(): CharacterDef[] {
  return characters;
}

export function getItem(id: string): ItemDef | undefined {
  return items.find((i) => i.id === id);
}

export function getItems(): ItemDef[] {
  return items;
}

export function getMap(id: string): MapDef | undefined {
  return maps.find((m) => m.id === id);
}

export function getMaps(): MapDef[] {
  return maps;
}

// Haritanın düşme tablosunu çalıştırır: { eşyaId: adet }
export function rollDrops(
  map: MapDef,
  rng: () => number = Math.random,
  chanceScale = 1,
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const d of map.drops) {
    if (rng() >= d.chance * chanceScale) continue;
    const min = d.min ?? 1;
    const max = d.max ?? min;
    const count = min + Math.floor(rng() * (max - min + 1));
    result[d.itemId] = (result[d.itemId] ?? 0) + count;
  }
  return result;
}

export function createUnit(
  characterId: string,
  unitId: string,
  team: Team,
  bonus: StatBonus = {},
  level = 1,
  stars = 1,
): Unit {
  const c = getCharacter(characterId);
  if (!c) throw new Error(`Karakter bulunamadı: ${characterId}`);

  const lv = Math.max(1, Math.floor(level));
  const base = statsAtLevel(c, lv, stars);
  const maxHp = base.maxHp + (bonus.maxHp ?? 0);

  return {
    id: unitId,
    characterId: c.id,
    name: c.name,
    team,
    level: lv,
    color: toColorNumber(c.color),
    maxHp,
    hp: maxHp,
    atk: base.atk + (bonus.atk ?? 0),
    def: base.def + (bonus.def ?? 0),
    spd: base.spd + (bonus.spd ?? 0),
    crit: c.crit ?? 0.1,
    skills: c.skills.map((skillId) => {
      const s = getSkill(skillId);
      if (!s) throw new Error(`Yetenek bulunamadı: ${skillId}`);
      return s;
    }),
    cooldowns: {},
    statuses: [],
    shield: 0,
  };
}
export function getStageCount(map: MapDef): number {
  return map.stageCount ?? 1;
}

// Bölüm numarasına uyan şablonun dalgaları (bölümsüz haritalarda eski `waves`)
export function getStageWaves(map: MapDef, stage: number): string[][] {
  const template = map.stages?.find((s) => stage >= s.from && stage <= s.to);
  return template?.waves ?? map.waves ?? [];
}

// Haritada karşılaşılan tüm düşman karakter id'leri (tekrarsız)
export function getMapEnemyIds(map: MapDef): string[] {
  const all = [...(map.stages ?? []).flatMap((s) => s.waves.flat()), ...(map.waves ?? []).flat()];
  return [...new Set(all)];
}

// Bölüm için tecrübe bütçesini meyvelere böler (en büyük meyveden başlayarak).
// Kalan küçük kısım, olasılıkla bir küçük meyveye dönüşür.
export function rollExpFruits(
  map: MapDef,
  stage: number,
  bonus = 1,
  rng: () => number = Math.random,
): Record<string, number> {
  if (!map.exp) return {};

  const fruits = items
    .filter((i) => i.type === 'fruit' && i.exp)
    .sort((a, b) => (b.exp ?? 0) - (a.exp ?? 0));
  if (fruits.length === 0) return {};

  let remaining = map.exp.base * Math.pow(stage, map.exp.exponent) * bonus * (0.85 + rng() * 0.3);
  const result: Record<string, number> = {};

  for (const fruit of fruits) {
    const value = fruit.exp ?? 0;
    const count = Math.floor(remaining / value);
    if (count > 0) {
      result[fruit.id] = count;
      remaining -= count * value;
    }
  }

  const smallest = fruits[fruits.length - 1];
  const smallValue = smallest.exp ?? 1;
  if (remaining > 0 && rng() < remaining / smallValue) {
    result[smallest.id] = (result[smallest.id] ?? 0) + 1;
  }
  return result;
}
// Bir bölümde düşebilecek eşya seviyeleri (bölüme yakın olanlar)
export function candidateTiers(map: MapDef, stage: number): number[] {
  const cfg = map.itemDrops;
  if (!cfg) return [];

  const inWindow = GEAR_TIERS.filter(
    (level) => level <= stage + cfg.lookAhead && level >= stage - cfg.lookBehind,
  );
  if (inWindow.length > 0) return inWindow;

  // Pencerede hiç seviye yoksa bölüme en yakın olanı kullan
  const nearest = GEAR_TIERS.reduce((a, b) =>
    Math.abs(b - stage) < Math.abs(a - stage) ? b : a,
  );
  return [nearest];
}

// Arayüz için: ilk eşya zarının şansı ve düşebilecek seviye aralığı
export function getItemDropInfo(
  map: MapDef,
  stage: number,
): { chance: number; minLevel: number; maxLevel: number } | null {
  const cfg = map.itemDrops;
  if (!cfg || cfg.chances.length === 0) return null;

  const tiers = candidateTiers(map, stage);
  if (tiers.length === 0) return null;

  const milestone = stage % 10 === 0 ? (cfg.milestoneBonus ?? 0) : 0;
  return {
    chance: Math.min(1, cfg.chances[0] + milestone),
    minLevel: Math.min(...tiers),
    maxLevel: Math.max(...tiers),
  };
}

// Bölüme yakın seviyeler daha olası, bölümden yüksek olanlar daha nadir
function pickTier(tiers: number[], stage: number, rng: () => number): number {
  const weights = tiers.map((level) => (level > stage ? 0.4 : 1 / (1 + (stage - level) / 8)));
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  for (let i = 0; i < tiers.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return tiers[i];
  }
  return tiers[tiers.length - 1];
}

// Bölüm sonunda düşen ekipmanlar: { eşyaId: adet }
export function rollItemDrops(
  map: MapDef,
  stage: number,
  rng: () => number = Math.random,
  chanceScale = 1,
): Record<string, number> {
  const cfg = map.itemDrops;
  if (!cfg) return {};
  const tiers = candidateTiers(map, stage);
  if (tiers.length === 0) return {};

  const milestone = stage % 10 === 0 ? (cfg.milestoneBonus ?? 0) : 0;
  const result: Record<string, number> = {};

  cfg.chances.forEach((chance, i) => {
    if (rng() >= (chance + (i === 0 ? milestone : 0)) * chanceScale) return;
    const level = pickTier(tiers, stage, rng);
    const slot = GEAR_SLOTS[Math.floor(rng() * GEAR_SLOTS.length)];
    const variants = variantsOf(slot);
    const variant = variants[Math.floor(rng() * variants.length)];
    const id = gearId(slot, variant.id, level);
    result[id] = (result[id] ?? 0) + 1;
  });
  return result;
}

// Bölüm sonunda düşen altın miktarı
export function rollGold(
  map: MapDef,
  stage: number,
  bonus = 1,
  rng: () => number = Math.random,
): number {
  if (!map.gold) return 0;
  const raw = map.gold.base * Math.pow(stage, map.gold.exponent) * bonus * (0.85 + rng() * 0.3);
  return Math.max(1, Math.round(raw));
}

// Bölüm sonunda düşen + basma parçacıkları: her yuva türü için ayrı zar atılır
export function rollUpgradeDrops(
  map: MapDef,
  stage: number,
  rng: () => number = Math.random,
  chanceScale = 1,
): Record<string, number> {
  const cfg = map.upgradeDrops;
  if (!cfg) return {};

  const result: Record<string, number> = {};
  for (const slot of GEAR_SLOTS) {
    if (rng() >= cfg.chance * chanceScale) continue;
    const base = cfg.min + Math.floor(rng() * (cfg.max - cfg.min + 1));
    const id = upgradeMaterialId(slot);
    result[id] = (result[id] ?? 0) + base + Math.floor(stage * cfg.perStage);
  }
  const sm = cfg.smith;
  if (sm && rng() < (sm.chance + stage * sm.perStage) * chanceScale) {
    result[SMITH_ITEM_ID] = (result[SMITH_ITEM_ID] ?? 0) + 1;
  }
  return result;
}