import skillsJson from './skills.json';
import charactersJson from './characters.json';
import type { CharacterDef, SkillDef, Team, Unit } from '../battle/types';

const skills = skillsJson as unknown as SkillDef[];
const characters = charactersJson as unknown as CharacterDef[];

export function createUnit(characterId: string, unitId: string, team: Team): Unit {
  const c = characters.find((x) => x.id === characterId);
  if (!c) throw new Error(`Karakter bulunamadı: ${characterId}`);

  return {
    id: unitId,
    name: c.name,
    team,
    color: parseInt(c.color.replace('#', ''), 16),
    maxHp: c.maxHp,
    hp: c.maxHp,
    atk: c.atk,
    def: c.def,
    spd: c.spd,
    crit: c.crit ?? 0.1,
    skills: c.skills.map((skillId) => {
      const s = skills.find((x) => x.id === skillId);
      if (!s) throw new Error(`Yetenek bulunamadı: ${skillId}`);
      return s;
    }),
    cooldowns: {},
    statuses: [],
  };
}