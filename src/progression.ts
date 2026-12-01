import { getItem } from './data';
import { MAX_CHAR_LEVEL, expToNext } from './leveling';
import { loadSave, writeSave } from './save';
import type { LevelState, SaveData } from './save';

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