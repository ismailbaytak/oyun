import shardsJson from './data/shards.json';
import type { SaveData } from './save';

interface ShardConfig {
  maxStars: number;
  startStars: number;
  starMultipliers: number[];
  unlockCost: number;
  starCosts: number[];
}

const cfg = shardsJson as unknown as ShardConfig;

export const MAX_STARS = cfg.maxStars;
export const START_STARS = cfg.startStars;
export const UNLOCK_COST = cfg.unlockCost;

// Bir karakterin parçasının envanterdeki eşya kimliği
export const shardId = (characterId: string) => `shard-${characterId}`;

// Yıldız seviyesine göre can/saldırı/savunma çarpanı
export function starMultiplier(stars: number): number {
  const index = Math.min(Math.max(stars, 1), cfg.starMultipliers.length) - 1;
  return cfg.starMultipliers[index] ?? 1;
}

// Bir sonraki yıldız için gereken parça sayısı; maksimumdaysa null
export function starCost(stars: number): number | null {
  if (stars >= cfg.maxStars) return null;
  return cfg.starCosts[stars - cfg.startStars] ?? cfg.starCosts[cfg.starCosts.length - 1];
}
// Karakterin mevcut yıldız seviyesini getirir
export function getStars(save: SaveData, characterId: string): number {
  return save.stars[characterId] ?? cfg.startStars;
}