import { getCharacter, getItem, getPlayableCharacters } from './data';
import { MAX_CHAR_LEVEL, expToNext } from './leveling';
import { loadSave, writeSave } from './save';
import { MAX_STARS, START_STARS, UNLOCK_COST, shardId, starCost } from './shards';
import type { LevelState, SaveData } from './save';
import type { CharacterDef, MapDef } from './battle/types';

export function getLevelState(save: SaveData, characterId: string): LevelState {
  return save.levels[characterId] ?? { level: 1, exp: 0 };
}

export interface FruitResult {
  ok: boolean;
  message: string;
  used: number;
  levelsGained: number;
}

// Bir karaktere meyve yedirir. count büyük verilirse (Maks) maksimum seviyeye
// kadar yeter kadar meyve harcanır.
export function giveFruit(characterId: string, fruitId: string, count: number): FruitResult {
  const fail = (message: string): FruitResult => ({ ok: false, message, used: 0, levelsGained: 0 });

  const save = loadSave();
  const fruit = getItem(fruitId);
  if (!fruit || fruit.type !== 'fruit' || !fruit.exp) return fail('Bu eşya bir tecrübe meyvesi değil');

  const state: LevelState = { ...getLevelState(save, characterId) };
  if (state.level >= MAX_CHAR_LEVEL) return fail('Karakter zaten en yüksek seviyede');

  const owned = save.inventory[fruitId] ?? 0;
  if (owned <= 0) return fail('Bu meyveden elinde yok');

  const startLevel = state.level;
  let used = 0;
  while (used < count && used < owned && state.level < MAX_CHAR_LEVEL) {
    state.exp += fruit.exp;
    used++;
    while (state.level < MAX_CHAR_LEVEL && state.exp >= expToNext(state.level)) {
      state.exp -= expToNext(state.level);
      state.level++;
    }
  }
  if (state.level >= MAX_CHAR_LEVEL) state.exp = 0;

  const left = owned - used;
  if (left > 0) save.inventory[fruitId] = left;
  else delete save.inventory[fruitId];
  save.levels[characterId] = state;
  writeSave(save);

  const gained = state.level - startLevel;
  const total = used * fruit.exp;
  return {
    ok: true,
    used,
    levelsGained: gained,
    message: `${fruit.name} x${used} kullanıldı: +${total} EXP${gained > 0 ? ` → Seviye ${state.level}!` : ''}`,
  };
}
// Oyuncunun açık karakterleri (başlangıçta Savaşçı, Büyücü ve Okçu)
export function getUnlockedCharacters(save: SaveData = loadSave()): CharacterDef[] {
  return getPlayableCharacters().filter((c) => save.unlocked.includes(c.id));
}

// İleride karakter açma sistemi için hazır: bir karakterin kilidini açar
export function unlockCharacter(characterId: string) {
  const save = loadSave();
  if (!getCharacter(characterId)?.playable || save.unlocked.includes(characterId)) return;
  save.unlocked.push(characterId);
  writeSave(save);
}
// ---------- Yıldızlar ve parçalar ----------

export function getStars(save: SaveData, characterId: string): number {
  return save.stars[characterId] ?? START_STARS;
}

export function shardCount(save: SaveData, characterId: string): number {
  return save.inventory[shardId(characterId)] ?? 0;
}

function spendShards(save: SaveData, characterId: string, amount: number) {
  const key = shardId(characterId);
  const left = (save.inventory[key] ?? 0) - amount;
  if (left > 0) save.inventory[key] = left;
  else delete save.inventory[key];
}

export interface HeroResult {
  ok: boolean;
  message: string;
}

// Kilitli bir karakteri parçalarla açar
export function unlockWithShards(characterId: string): HeroResult {
  const save = loadSave();
  const def = getCharacter(characterId);
  if (!def?.playable) return { ok: false, message: 'Bu karakter açılamaz' };
  if (save.unlocked.includes(characterId)) return { ok: false, message: 'Karakter zaten açık' };

  const have = shardCount(save, characterId);
  if (have < UNLOCK_COST) {
    return { ok: false, message: `Yeterli parça yok (${have}/${UNLOCK_COST})` };
  }

  spendShards(save, characterId, UNLOCK_COST);
  save.unlocked.push(characterId);
  save.stars[characterId] = START_STARS;
  writeSave(save);
  return { ok: true, message: `${def.name} açıldı!` };
}

// Açık bir karakterin yıldızını bir artırır
export function starUp(characterId: string): HeroResult {
  const save = loadSave();
  const def = getCharacter(characterId);
  if (!def || !save.unlocked.includes(characterId)) {
    return { ok: false, message: 'Önce karakteri açmalısın' };
  }

  const stars = getStars(save, characterId);
  const cost = starCost(stars);
  if (cost === null) return { ok: false, message: 'Karakter zaten maksimum yıldızda' };

  const have = shardCount(save, characterId);
  if (have < cost) return { ok: false, message: `Yeterli parça yok (${have}/${cost})` };

  spendShards(save, characterId, cost);
  save.stars[characterId] = stars + 1;
  writeSave(save);
  return { ok: true, message: `${def.name} ${stars + 1} yıldız oldu!` };
}

// Bölüm sonunda düşen karakter parçaları: { parçaId: adet }
export function rollShardDrops(
  map: MapDef,
  stage: number,
  firstClear: boolean,
  rng: () => number = Math.random,
): Record<string, number> {
  const cfg = map.shards;
  if (!cfg) return {};

  // Yıldızı maksimumda olan karakterlerin parçası düşmez
  const save = loadSave();
  const pool = cfg.pool.filter((p) => {
    const maxed = save.unlocked.includes(p.characterId) && getStars(save, p.characterId) >= MAX_STARS;
    return !maxed;
  });
  if (pool.length === 0) return {};

  const total = pool.reduce((sum, p) => sum + p.weight, 0);
  const multiplier = stage % 5 === 0 ? (cfg.milestoneMultiplier ?? 1) : 1;
  const result: Record<string, number> = {};

  cfg.chances.forEach((chance, i) => {
    // İlk tamamlamada ilk zar garanti
    const forced = firstClear && i === 0;
    if (!forced && rng() >= chance) return;

    let roll = rng() * total;
    let pick = pool[pool.length - 1];
    for (const p of pool) {
      roll -= p.weight;
      if (roll <= 0) {
        pick = p;
        break;
      }
    }

    const base = cfg.min + Math.floor(rng() * (cfg.max - cfg.min + 1));
    const id = shardId(pick.characterId);
    result[id] = (result[id] ?? 0) + Math.round(base * multiplier);
  });
  return result;
}