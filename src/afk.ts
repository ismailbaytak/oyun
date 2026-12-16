import afkJson from './data/afk.json';
import {
  getItem,
  getMap,
  rollDrops,
  rollExpFruits,
  rollGold,
  rollItemDrops,
  rollUpgradeDrops,
} from './data';
import { autoSellDrops } from './equipment';
import { addGold, addItems, getStageProgress, loadSave, writeSave } from './save';
import { bookDropChance, rollBookDrops } from './mastery';
import type { SaveData } from './save';
import type { MapDef } from './battle/types';

interface AfkConfig {
  durations: number[];
  runsPerHour: number;
  efficiency: number;
}

const cfg = afkJson as unknown as AfkConfig;

export const AFK_DURATIONS = cfg.durations;
export const AFK_EFFICIENCY = cfg.efficiency;
export const AFK_TEAM_SIZE = 3;

// ---------- Biçimlendirme ----------

export function formatDuration(minutes: number): string {
  return minutes < 60 ? `${minutes} dk` : `${minutes / 60} saat`;
}

// Kalan süre: 1:23:45 ya da 4:05
export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${minutes}:${ss}`;
}

// ---------- Durum ----------

// AFK süresi devam ediyorsa takımdaki kahramanlar kullanılamaz
export function getBusyCharacterIds(save: SaveData = loadSave(), now = Date.now()): string[] {
  return save.afk && now < save.afk.endsAt ? save.afk.team : [];
}

export interface AfkMapCheck {
  ok: boolean;
  reason: string;
  stage: number; // AFK'de esas alınacak bölüm (tamamlanmış en yüksek bölüm)
}

// Harita AFK için uygun mu: açık olmalı ve en az 1. bölüm bitirilmiş olmalı
export function checkAfkMap(map: MapDef): AfkMapCheck {
  if (map.enabled === false) {
    return { ok: false, reason: 'Kilitli: ilerledikçe yeni haritalar açılacak', stage: 0 };
  }
  if (map.unlock && getStageProgress(map.unlock.mapId) < map.unlock.stage) {
    const from = getMap(map.unlock.mapId)?.name ?? map.unlock.mapId;
    return {
      ok: false,
      reason: `Kilitli: ${from} ${map.unlock.stage}. bölümü tamamla`,
      stage: 0,
    };
  }
  const stage = getStageProgress(map.id);
  if (stage < 1) {
    return { ok: false, reason: 'Önce haritada en az 1. bölümü tamamla', stage: 0 };
  }
  return { ok: true, reason: '', stage };
}

// ---------- Ödüller ----------

// Süreye karşılık gelen "tur" sayısı
export function afkRuns(minutes: number): number {
  return Math.floor((minutes / 60) * cfg.runsPerHour);
}

export interface AfkEstimate {
  runs: number;
  exp: number;
  gold: number;
  items: number;
  materials: number;
  books: number;
}

// Arayüzde gösterilen beklenen ödül (tahmini)
export function estimateAfk(map: MapDef, stage: number, minutes: number): AfkEstimate {
  const runs = afkRuns(minutes);
  const k = runs * cfg.efficiency;
  const chanceSum = map.itemDrops ? map.itemDrops.chances.reduce((a, b) => a + b, 0) : 0;
  const up = map.upgradeDrops;
  return {
    runs,
    exp: map.exp ? Math.round(k * map.exp.base * Math.pow(stage, map.exp.exponent)) : 0,
    gold: map.gold ? Math.round(k * map.gold.base * Math.pow(stage, map.gold.exponent)) : 0,
    items: Math.round(k * chanceSum * 10) / 10,
    materials: up
      ? Math.round(k * 3 * up.chance * ((up.min + up.max) / 2 + Math.floor(stage * up.perStage)))
      : 0,
    books: map.bookDrops ? Math.round(k * map.bookDrops.rolls * bookDropChance(map, stage)) : 0,
  };
}

// Her tur, bölümün normal ödüllerinin verimle çarpılmış hali; turlar toplanır
export function rollAfkRewards(
  map: MapDef,
  stage: number,
  minutes: number,
  rng: () => number = Math.random,
): { drops: Record<string, number>; gold: number } {
  const drops: Record<string, number> = {};
  let gold = 0;

  for (let i = 0; i < afkRuns(minutes); i++) {
    const parts = [
      rollDrops(map, rng, cfg.efficiency),
      rollExpFruits(map, stage, cfg.efficiency, rng),
      rollItemDrops(map, stage, rng, cfg.efficiency),
      rollUpgradeDrops(map, stage, rng, cfg.efficiency),
            rollBookDrops(map, stage, rng, cfg.efficiency),
    ];
    for (const part of parts) {
      for (const [id, n] of Object.entries(part)) drops[id] = (drops[id] ?? 0) + n;
    }
    gold += rollGold(map, stage, cfg.efficiency, rng);
  }
  return { drops, gold };
}

// ---------- İşlemler ----------

export interface AfkResult {
  ok: boolean;
  message: string;
}

export function startAfk(mapId: string, minutes: number, team: string[]): AfkResult {
  const fail = (message: string): AfkResult => ({ ok: false, message });

  const save = loadSave();
  const map = getMap(mapId);
  if (!map) return fail('Harita bulunamadı');
  if (save.afk) return fail('Zaten bir AFK farm var: önce ödüllerini topla');

  const check = checkAfkMap(map);
  if (!check.ok) return fail(check.reason);
  if (!AFK_DURATIONS.includes(minutes)) return fail('Geçersiz süre');

  const unique = [...new Set(team)];
  if (unique.length !== AFK_TEAM_SIZE) return fail(`AFK için ${AFK_TEAM_SIZE} kahraman seç`);
  if (unique.some((id) => !save.unlocked.includes(id))) return fail('Kilitli kahraman seçilemez');

  const now = Date.now();
  save.afk = {
    mapId,
    stage: check.stage,
    startedAt: now,
    endsAt: now + minutes * 60_000,
    minutes,
    team: unique,
  };
  writeSave(save);
  return { ok: true, message: 'AFK farm başladı' };
}

export interface AfkClaim {
  ok: boolean;
  message: string;
  lines: string[]; // ödül listesi (arayüzde gösterilir)
}

// Süresi dolan AFK'nin ödüllerini hesaplayıp verir
export function claimAfk(): AfkClaim {
  const save = loadSave();
  const session = save.afk;
  if (!session) return { ok: false, message: 'AFK farm yok', lines: [] };
  if (Date.now() < session.endsAt) {
    return { ok: false, message: 'AFK farm henüz bitmedi', lines: [] };
  }

  const map = getMap(session.mapId);
  const loot = map
    ? rollAfkRewards(map, session.stage, session.minutes)
    : { drops: {}, gold: 0 };

  // Satış eşiğinin altındaki ekipmanlar otomatik altına çevrilir
  const sale = autoSellDrops(loot.drops);
  addItems(sale.kept);
  const totalGold = loot.gold + sale.gold;
  if (totalGold > 0) addGold(totalGold);

  const fresh = loadSave();
  fresh.afk = null;
  writeSave(fresh);

  const lines: string[] = [];
  if (loot.gold > 0) lines.push(`Altın: +${loot.gold.toLocaleString('tr-TR')}`);
  for (const [id, n] of Object.entries(sale.kept)) {
    const item = getItem(id);
    const label =
      item?.itemLevel !== undefined ? `${item.name} (Sv ${item.itemLevel})` : (item?.name ?? id);
    lines.push(`${label} x${n}`);
  }
  const soldCount = Object.values(sale.sold).reduce((a, b) => a + b, 0);
  if (soldCount > 0) {
    lines.push(`Otomatik satıldı: ${soldCount} eşya (+${sale.gold.toLocaleString('tr-TR')} altın)`);
  }
  if (lines.length === 0) lines.push('Bu AFK farmda ödül düşmedi.');

  return { ok: true, message: 'Ödüller toplandı', lines };
}

// Devam eden AFK'yi iptal eder: ödül verilmez, kahramanlar serbest kalır
export function cancelAfk() {
  const save = loadSave();
  save.afk = null;
  writeSave(save);
}