import dungeonsJson from './data/dungeons.json';
import { GEAR_SLOTS, GEAR_TIERS, gearId, variantsOf } from './gear';
import { getLevelState, getStars } from './progression';
import { loadSave, writeSave } from './save';
import type { SaveData } from './save';
import { MAX_STARS, shardId } from './shards';
import { getCharacter, getPlayableCharacters } from './data';
import type { DungeonDef } from './battle/types';

const dungeons = dungeonsJson as unknown as DungeonDef[];

export function getDungeons(): DungeonDef[] {
  return dungeons;
}

export function getDungeon(id: string): DungeonDef | undefined {
  return dungeons.find((d) => d.id === id);
}

// ---------- Soğuma ----------

// Zindanın tekrar açılmasına kalan süre (ms); hazırsa 0
export function cooldownRemaining(save: SaveData, dungeonId: string, now = Date.now()): number {
  const readyAt = save.dungeons[dungeonId]?.readyAt ?? 0;
  return Math.max(0, readyAt - now);
}

export function formatCooldown(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

// Zindan temizlenince soğuma başlar ve tamamlama sayısı artar
export function recordDungeonClear(dungeon: DungeonDef) {
  const save = loadSave();
  const state = save.dungeons[dungeon.id] ?? { readyAt: 0, clears: 0 };
  state.readyAt = Date.now() + dungeon.cooldownMinutes * 60_000;
  state.clears += 1;
  save.dungeons[dungeon.id] = state;
  writeSave(save);
}

// ---------- Giriş şartı ----------

export interface EntryCheck {
  ok: boolean;
  reason: string;
}

// Soğuma bitmiş mi ve takımdaki herkes minimum seviyede mi
export function checkEntry(
  dungeon: DungeonDef,
  team: string[],
  save: SaveData = loadSave(),
): EntryCheck {
  const remaining = cooldownRemaining(save, dungeon.id);
  if (remaining > 0) return { ok: false, reason: `Zindan soğuyor: ${formatCooldown(remaining)}` };

  const low = team
    .map((id) => ({ id, level: getLevelState(save, id).level }))
    .filter((member) => member.level < dungeon.minLevel);
  if (low.length > 0) {
    const names = low.map((m) => `${getCharacter(m.id)?.name ?? m.id} Sv ${m.level}`).join(', ');
    return { ok: false, reason: `Seviye yetersiz (en az ${dungeon.minLevel}): ${names}` };
  }
  return { ok: true, reason: '' };
}

// ---------- Ödüller ----------

export interface DungeonLoot {
  gold: number;
  items: Record<string, number>; // ekipman
  shards: Record<string, number>; // karakter parçaları
}

// Zindan seviyesine yakın ekipman kademeleri daha olası, yüksekler daha nadir
function pickTier(tiers: number[], level: number, rng: () => number): number {
  const weights = tiers.map((t) => (t > level ? 0.4 : 1 / (1 + (level - t) / 8)));
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  for (let i = 0; i < tiers.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return tiers[i];
  }
  return tiers[tiers.length - 1];
}

export function rollDungeonLoot(dungeon: DungeonDef, rng: () => number = Math.random): DungeonLoot {
  const { gold, item, shards, shardPool } = dungeon.rewards;
  const loot: DungeonLoot = {
    gold: gold ? gold.min + Math.floor(rng() * (gold.max - gold.min + 1)) : 0,
    items: {},
    shards: {},
  };

  // Ekipman: şans tutarsa zindan seviyesine uygun bir parça
  if (item && rng() < item.chance) {
    const level = dungeon.enemyLevel;
    const tiers = GEAR_TIERS.filter((t) => t <= level + item.lookAhead && t >= level - item.lookBehind);
    if (tiers.length > 0) {
      const tier = pickTier(tiers, level, rng);
      const slot = GEAR_SLOTS[Math.floor(rng() * GEAR_SLOTS.length)];
      const variants = variantsOf(slot);
      const variant = variants[Math.floor(rng() * variants.length)];
      loot.items[gearId(slot, variant.id, tier)] = 1;
    }
  }

  // Karakter parçaları: yıldızı maksimumda olan karakterin parçası düşmez
  const save = loadSave();
  for (const entry of shards ?? []) {
    const maxed =
      save.unlocked.includes(entry.characterId) &&
      getStars(save, entry.characterId) >= MAX_STARS;
    if (maxed || rng() >= entry.chance) continue;
    const count = entry.min + Math.floor(rng() * (entry.max - entry.min + 1));
    loot.shards[shardId(entry.characterId)] = count;
  }

    // Parça havuzu: her zar başarılı olursa uygun karakterlerden biri rastgele seçilir
  // (yıldızı maksimumda olanlar elenir)
  if (shardPool) {
    const ids =
      shardPool.characters === 'all'
        ? getPlayableCharacters().map((c) => c.id)
        : shardPool.characters;
    const eligible = ids.filter(
      (id) => !(save.unlocked.includes(id) && getStars(save, id) >= MAX_STARS),
    );

    if (eligible.length > 0) {
      for (const chance of shardPool.chances) {
        if (rng() >= chance) continue;
        const id = eligible[Math.floor(rng() * eligible.length)];
        const count = shardPool.min + Math.floor(rng() * (shardPool.max - shardPool.min + 1));
        const key = shardId(id);
        loot.shards[key] = (loot.shards[key] ?? 0) + count;
      }
    }
  }

  return loot;
}