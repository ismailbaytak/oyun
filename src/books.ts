import booksJson from './data/skillBooks.json';
import type { SkillDef, StatusApply } from './battle/types';

interface MasteryStageConfig {
  name: string;
  booksNeeded: number;
  successChance: number;
  effectMultiplier: number;
}

interface BooksConfig {
  readMinutes: number;
  maxConcurrent: number;
  stages: MasteryStageConfig[];
}

const cfg = booksJson as unknown as BooksConfig;

export const MASTERY_STAGES = cfg.stages; // [Master, Süper Master]
export const MAX_MASTERY = cfg.stages.length;
export const MASTERY_NAMES = ['Normal', ...cfg.stages.map((s) => s.name)];
export const READ_MS = cfg.readMinutes * 60_000;
export const MAX_CONCURRENT = cfg.maxConcurrent;

// Her kahraman + yetenek çiftinin kitabı
export const bookId = (characterId: string, skillId: string) => `book-${characterId}-${skillId}`;

// Ustalık seviyesine göre etki çarpanı (0 = normal)
export function effectMultiplier(stage: number): number {
  if (stage <= 0) return 1;
  return cfg.stages[Math.min(stage, cfg.stages.length) - 1].effectMultiplier;
}

const round = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits;
const RATIO_FIELDS = ['lifesteal', 'allyHeal', 'killShield'] as const;

// Yeteneğin etkileri büyütülmüş bir kopyasını döndürür (orijinal değişmez)
export function scaleSkill(skill: SkillDef, stage: number): SkillDef {
  const mult = effectMultiplier(stage);
  if (mult === 1) return skill;

  const scaled: SkillDef = { ...skill, power: round(skill.power * mult, 2) };
  const record = scaled as unknown as Record<string, unknown>;
  for (const key of RATIO_FIELDS) {
    const value = (skill as unknown as Record<string, unknown>)[key];
    if (typeof value === 'number') record[key] = round(value * mult, 3);
  }
  if (skill.effects) {
    scaled.effects = skill.effects.map((e: StatusApply) =>
      e.value === undefined ? e : { ...e, value: round(e.value * mult, 3) },
    );
  }
  return scaled;
}