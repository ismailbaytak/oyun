import progressionJson from './data/progression.json';
import { starMultiplier } from './shards';

interface ProgressionConfig {
  maxLevel: number;
  growth: Record<'maxHp' | 'atk' | 'def' | 'spd', number>;
  exp: { base: number; exponent: number };
  firstClearBonus: number;
}

const cfg = progressionJson as unknown as ProgressionConfig;

export const MAX_CHAR_LEVEL = cfg.maxLevel;
export const FIRST_CLEAR_BONUS = cfg.firstClearBonus;

export interface BaseStats {
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
}

// Taban statların belirli seviyedeki değeri (hem oyuncular hem düşmanlar için)
// Taban statların belirli seviye ve yıldızdaki değeri (hem oyuncular hem düşmanlar için)
export function statsAtLevel(base: BaseStats, level: number, stars = 1): BaseStats {
  const steps = Math.min(Math.max(1, Math.floor(level)), cfg.maxLevel) - 1;
  const mult = starMultiplier(stars);
  const scale = (value: number, rate: number, byStars: boolean) =>
    Math.round(value * (1 + rate * steps) * (byStars ? mult : 1));
  return {
    maxHp: scale(base.maxHp, cfg.growth.maxHp, true),
    atk: scale(base.atk, cfg.growth.atk, true),
    def: scale(base.def, cfg.growth.def, true),
    spd: scale(base.spd, cfg.growth.spd, false),
  };
}

// Bu seviyeden sonrakine geçmek için gereken tecrübe (maksimum seviyede 0)
export function expToNext(level: number): number {
  if (level >= cfg.maxLevel) return 0;
  return Math.round(cfg.exp.base * Math.pow(level, cfg.exp.exponent));
}