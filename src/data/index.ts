import skillsJson from './skills.json';
import charactersJson from './characters.json';
import itemsJson from './items.json';
import mapsJson from './maps.json';
import type { CharacterDef, ItemDef, MapDef, SkillDef, StatBonus, Team, Unit } from '../battle/types';

const skills = skillsJson as unknown as SkillDef[];
const characters = charactersJson as unknown as CharacterDef[];
const items = itemsJson as unknown as ItemDef[];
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
export function rollDrops(map: MapDef, rng: () => number = Math.random): Record<string, number> {
  const result: Record<string, number> = {};
  for (const d of map.drops) {
    if (rng() >= d.chance) continue;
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
): Unit {
  const c = getCharacter(characterId);
  if (!c) throw new Error(`Karakter bulunamadı: ${characterId}`);

  const maxHp = c.maxHp + (bonus.maxHp ?? 0);

  return {
    id: unitId,
    characterId: c.id,
    name: c.name,
    team,
    color: toColorNumber(c.color),
    maxHp,
    hp: maxHp,
    atk: c.atk + (bonus.atk ?? 0),
    def: c.def + (bonus.def ?? 0),
    spd: c.spd + (bonus.spd ?? 0),
    crit: c.crit ?? 0.1,
    skills: c.skills.map((skillId) => {
      const s = getSkill(skillId);
      if (!s) throw new Error(`Yetenek bulunamadı: ${skillId}`);
      return s;
    }),
    cooldowns: {},
    statuses: [],
  };
}