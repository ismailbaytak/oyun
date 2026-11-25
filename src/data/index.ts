import skillsJson from './skills.json';
import charactersJson from './characters.json';
import type { CharacterDef, SkillDef, Team, Unit } from '../battle/types';

const skills = skillsJson as unknown as SkillDef[];
const characters = charactersJson as unknown as CharacterDef[];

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

export function createUnit(characterId: string, unitId: string, team: Team): Unit {
  const c = getCharacter(characterId);
  if (!c) throw new Error(`Karakter bulunamadı: ${characterId}`);

  return {
    id: unitId,
    name: c.name,
    team,
    color: toColorNumber(c.color),
    maxHp: c.maxHp,
    hp: c.maxHp,
    atk: c.atk,
    def: c.def,
    spd: c.spd,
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