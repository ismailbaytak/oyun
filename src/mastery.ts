import type { MapDef, SkillDef, Unit } from './battle/types';
import {
  MASTERY_STAGES,
  MAX_CONCURRENT,
  MAX_MASTERY,
  READ_MS,
  bookId,
  scaleSkill,
} from './books';
import { getCharacter, getPlayableCharacters, getSkill } from './data';
import { getLevelState } from './progression';
import { loadSave, writeSave } from './save';
import type { BookReading, SaveData, SkillMasteryState } from './save';

export function getMastery(save: SaveData, charId: string, skillId: string): SkillMasteryState {
  return save.skillMastery[charId]?.[skillId] ?? { stage: 0, read: 0 };
}

export function getReading(save: SaveData, charId: string, skillId: string): BookReading | undefined {
  return save.readings.find((r) => r.charId === charId && r.skillId === skillId);
}

export function hasFinishedReading(save: SaveData, now = Date.now()): boolean {
  return save.readings.some((r) => r.endsAt <= now);
}

// ---------- Okuma ----------

export interface ReadStart {
  ok: boolean;
  message: string;
}

// Kitabı harcar ve okumayı başlatır (sonuç süre bitince belli olur)
export function startReading(charId: string, skillId: string, now = Date.now()): ReadStart {
  const fail = (message: string): ReadStart => ({ ok: false, message });
  const save = loadSave();

  if (!save.unlocked.includes(charId)) return fail('Kahraman henüz açık değil');
  const def = getCharacter(charId);
  if (!def || def.skills.indexOf(skillId) < 1) return fail('Bu yetenek geliştirilemez');
  if (getMastery(save, charId, skillId).stage >= MAX_MASTERY) return fail('Yetenek zaten Süper Master');
  if (getReading(save, charId, skillId)) return fail('Bu yetenek için zaten bir kitap okunuyor');
  if (MAX_CONCURRENT > 0 && save.readings.length >= MAX_CONCURRENT) {
    return fail(`Aynı anda en çok ${MAX_CONCURRENT} kitap okunabilir`);
  }

  const id = bookId(charId, skillId);
  const owned = save.inventory[id] ?? 0;
  if (owned < 1) return fail('Bu yetenek için kitabın yok (Mithras Kütüphanesi)');

  if (owned === 1) delete save.inventory[id];
  else save.inventory[id] = owned - 1;
  save.readings.push({ charId, skillId, startedAt: now, endsAt: now + READ_MS });
  writeSave(save);
  return { ok: true, message: 'Kitap okunmaya başladı' };
}

export interface ReadingOutcome {
  charId: string;
  skillId: string;
  success: boolean;
  newStage: number | null; // ustalık atladıysa yeni seviye
  stage: number; // sonuçtan sonraki ustalık
  read: number; // sonuçtan sonraki ilerleme
}

// Süresi dolan okumaları sonuçlandırır (başarı zarı burada atılır)
export function collectReadings(now = Date.now(), rng: () => number = Math.random): ReadingOutcome[] {
  const save = loadSave();
  const done = save.readings.filter((r) => r.endsAt <= now).sort((a, b) => a.endsAt - b.endsAt);
  if (done.length === 0) return [];

  save.readings = save.readings.filter((r) => r.endsAt > now);
  const outcomes: ReadingOutcome[] = [];

  for (const r of done) {
    const state = { ...getMastery(save, r.charId, r.skillId) };
    const stageCfg = MASTERY_STAGES[state.stage];
    let success = false;
    let newStage: number | null = null;

    if (stageCfg) {
      success = rng() < stageCfg.successChance;
      if (success) {
        state.read++;
        if (state.read >= stageCfg.booksNeeded) {
          state.stage++;
          state.read = 0;
          newStage = state.stage;
        }
      }
    }

    (save.skillMastery[r.charId] ??= {})[r.skillId] = state;
    outcomes.push({
      charId: r.charId,
      skillId: r.skillId,
      success,
      newStage,
      stage: state.stage,
      read: state.read,
    });
  }

  writeSave(save);
  return outcomes;
}

// ---------- Savaşa etkisi ----------

// Oyuncu biriminin 2. ve sonraki yeteneklerine ustalık çarpanını uygular
export function applyMastery(unit: Unit, charId: string, save: SaveData): Unit {
  unit.skills = unit.skills.map((skill: SkillDef, i: number) =>
    i === 0 ? skill : scaleSkill(skill, getMastery(save, charId, skill.id).stage),
  );
  return unit;
}

// ---------- Harita: giriş seviyesi ve kitap düşmesi ----------

export function checkMapLevel(
  map: MapDef,
  team: string[],
  save: SaveData = loadSave(),
): { ok: boolean; reason: string } {
  const min = map.minLevel ?? 0;
  if (min <= 0) return { ok: true, reason: '' };

  const low = team
    .map((id) => ({ id, level: getLevelState(save, id).level }))
    .filter((m) => m.level < min);
  if (low.length === 0) return { ok: true, reason: '' };

  const names = low.map((m) => `${getCharacter(m.id)?.name ?? m.id} Sv ${m.level}`).join(', ');
  return { ok: false, reason: `Seviye yetersiz (en az ${min}): ${names}` };
}

// Bölüme göre her zarın kitap düşürme şansı (ilerledikçe artar)
export function bookDropChance(map: MapDef, stage: number): number {
  const cfg = map.bookDrops;
  if (!cfg) return 0;
  return Math.min(cfg.maxChance, cfg.baseChance + cfg.perStage * (stage - 1));
}

// Düşebilecek kitaplar: tamamlanmamış yetenekler (ownedOnly ise sadece açık kahramanlar)
function bookPool(map: MapDef, save: SaveData): string[] {
  const owned = map.bookDrops?.ownedOnly ?? false;
  const pool: string[] = [];
  for (const c of getPlayableCharacters()) {
    if (owned && !save.unlocked.includes(c.id)) continue;
    for (const skillId of c.skills.slice(1)) {
      if (!getSkill(skillId)) continue;
      if (getMastery(save, c.id, skillId).stage >= MAX_MASTERY) continue;
      pool.push(bookId(c.id, skillId));
    }
  }
  return pool;
}

// Bölüm sonunda kitap düşürür: { kitapId: adet }
export function rollBookDrops(
  map: MapDef,
  stage: number,
  rng: () => number = Math.random,
  chanceScale = 1,
  save: SaveData = loadSave(),
): Record<string, number> {
  const cfg = map.bookDrops;
  if (!cfg) return {};

  const pool = bookPool(map, save);
  if (pool.length === 0) return {};

  const chance = bookDropChance(map, stage) * chanceScale;
  const result: Record<string, number> = {};
  for (let i = 0; i < cfg.rolls; i++) {
    if (rng() >= chance) continue;
    const id = pool[Math.floor(rng() * pool.length)];
    result[id] = (result[id] ?? 0) + 1;
  }
  return result;
}