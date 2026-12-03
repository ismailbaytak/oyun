import { getItem } from './data';
import { MAX_CHAR_LEVEL } from './leveling';
import type { EquipSlot } from './battle/types';

const KEY = 'oyun-save-v1';
const EXPORT_FORMAT = 'oyun-save';
const SLOT_KEYS: EquipSlot[] = ['weapon', 'armor', 'accessory'];
let uidSeq = 0;
// Eski (seviyesiz) eşya kimlikleri -> yeni seviyeli karşılıkları
const LEGACY_ITEM_IDS: Record<string, string> = {
  'rusty-sword': 'weapon-1',
  'iron-sword': 'weapon-10',
  'leather-armor': 'armor-1',
  'iron-armor': 'armor-10',
  'wind-charm': 'accessory-1',
  'ruby-ring': 'accessory-20',
};

export interface EquipInstance {
  uid: string;
  itemId: string;
  level: number;
  locked?: boolean; // true ise satılamaz
}

export type Loadout = Partial<Record<EquipSlot, string>>;

export interface Settings {
  sfx: boolean;
  music: boolean;
  autoSellLevel: number; // 0 = kapalı; bu eşya seviyesi ve altı düşünce otomatik satılır
}

export interface LevelState {
  level: number;
  exp: number; // mevcut seviyede biriken tecrübe
}

export interface SaveData {
  inventory: Record<string, number>; // malzemeler ve meyveler
  gold: number;
  equipment: EquipInstance[]; // sahip olunan ekipman parçaları
  loadouts: Record<string, Loadout>; // karakter id -> yuva -> ekipman uid
  levels: Record<string, LevelState>; // karakter id -> seviye durumu
  stageProgress: Record<string, number>; // harita id -> tamamlanan en yüksek bölüm
  lastTeam: string[];
  clears: Record<string, number>;
  settings: Settings;
}

const empty = (): SaveData => ({
  inventory: {},
  gold: 0,
  equipment: [],
  loadouts: {},
  levels: {},
  stageProgress: {},
  lastTeam: [],
  clears: {},
  settings: { sfx: true, music: true, autoSellLevel: 0 },
});

function newUid(itemId: string): string {
  return `${itemId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}-${uidSeq++}`;
}

// Eski kayıtları yeni sisteme taşır: eski ekipman kimliklerini seviyeli eşyalara çevirir
// ve envantere sayı olarak yazılmış ekipmanları parçalara dönüştürür
function migrate(save: SaveData): boolean {
  let changed = false;

  for (const inst of save.equipment) {
    const next = LEGACY_ITEM_IDS[inst.itemId];
    if (next) {
      inst.itemId = next;
      changed = true;
    }
  }

  for (const [id, n] of Object.entries(save.inventory)) {
    const itemId = LEGACY_ITEM_IDS[id] ?? id;
    if (getItem(itemId)?.type !== 'equipment') continue;
    for (let i = 0; i < n; i++) {
      save.equipment.push({ uid: newUid(itemId), itemId, level: 0 });
    }
    delete save.inventory[id];
    changed = true;
  }
  return changed;
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const save: SaveData = { ...empty(), ...JSON.parse(raw) };
    save.settings = { ...empty().settings, ...save.settings };
    if (migrate(save)) writeSave(save);
    return save;
  } catch {
    return empty(); // bozuk ya da erişilemeyen kayıt: boş başla
  }
}

export function writeSave(data: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // depolama dolu ya da kapalıysa oyun kayıtsız devam eder
  }
}

// Düşen eşyaları ekler: ekipman parça olarak, diğerleri adet olarak
export function addItems(drops: Record<string, number>) {
  const save = loadSave();
  for (const [id, n] of Object.entries(drops)) {
    if (getItem(id)?.type === 'equipment') {
      for (let i = 0; i < n; i++) {
        save.equipment.push({ uid: newUid(id), itemId: id, level: 0 });
      }
    } else {
      save.inventory[id] = (save.inventory[id] ?? 0) + n;
    }
  }
  writeSave(save);
}

export function addGold(amount: number) {
  if (amount <= 0) return;
  const save = loadSave();
  save.gold += amount;
  writeSave(save);
}

export function recordClear(mapId: string) {
  const save = loadSave();
  save.clears[mapId] = (save.clears[mapId] ?? 0) + 1;
  writeSave(save);
}

// Haritada tamamlanan en yüksek bölüm numarası (hiç yoksa 0)
export function getStageProgress(mapId: string): number {
  return loadSave().stageProgress[mapId] ?? 0;
}

export function recordStageClear(mapId: string, stage: number) {
  const save = loadSave();
  if (stage > (save.stageProgress[mapId] ?? 0)) {
    save.stageProgress[mapId] = stage;
    writeSave(save);
  }
}

export function setLastTeam(team: string[]) {
  const save = loadSave();
  save.lastTeam = team;
  writeSave(save);
}

export function updateSettings(patch: Partial<Settings>) {
  const save = loadSave();
  save.settings = { ...save.settings, ...patch };
  writeSave(save);
}

export function resetSave() {
  writeSave(empty());
}

// ---------- Yedekleme ----------

export function exportSaveText(): string {
  return JSON.stringify(
    {
      format: EXPORT_FORMAT,
      version: 1,
      exportedAt: new Date().toISOString(),
      data: loadSave(),
    },
    null,
    2,
  );
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isCount(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}

// Dışarıdan gelen dosyayı doğrular ve temiz bir kayda çevirir; geçersizse null döner
export function parseSave(text: string): SaveData | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(raw)) return null;

  const payload = raw.format === EXPORT_FORMAT ? raw.data : raw;
  if (!isRecord(payload)) return null;

  const save = empty();
  const gold = payload.gold;
  if (typeof gold === 'number' && Number.isFinite(gold) && gold > 0) {
    save.gold = Math.floor(gold);
  }
  const inventory = payload.inventory;
  if (isRecord(inventory)) {
    for (const [id, n] of Object.entries(inventory)) {
      if (isCount(n) && getItem(id)) save.inventory[id] = Math.floor(n);
    }
  }

  const equipment = payload.equipment;
  if (Array.isArray(equipment)) {
    const seen = new Set<string>();
    for (const e of equipment) {
      if (!isRecord(e)) continue;
      const { uid, itemId: rawId, level, locked } = e;
      if (typeof uid !== 'string' || typeof rawId !== 'string') continue;
      const itemId = LEGACY_ITEM_IDS[rawId] ?? rawId;
      if (seen.has(uid) || !getItem(itemId)) continue;
      if (typeof level !== 'number' || !Number.isInteger(level) || level < 0 || level > 99) continue;
      seen.add(uid);
      save.equipment.push({ uid, itemId, level, locked: locked === true });
    }
  }

  const loadouts = payload.loadouts;
  if (isRecord(loadouts)) {
    for (const [characterId, slots] of Object.entries(loadouts)) {
      if (!isRecord(slots)) continue;
      const clean: Loadout = {};
      for (const slot of SLOT_KEYS) {
        const uid = slots[slot];
        if (typeof uid === 'string' && save.equipment.some((e) => e.uid === uid)) clean[slot] = uid;
      }
      save.loadouts[characterId] = clean;
    }
  }

  const levels = payload.levels;
  if (isRecord(levels)) {
    for (const [characterId, value] of Object.entries(levels)) {
      if (!isRecord(value)) continue;
      const { level, exp } = value;
      if (typeof level !== 'number' || !Number.isInteger(level)) continue;
      if (level < 1 || level > MAX_CHAR_LEVEL) continue;
      const cleanExp = typeof exp === 'number' && Number.isFinite(exp) && exp >= 0 ? Math.floor(exp) : 0;
      save.levels[characterId] = { level, exp: cleanExp };
    }
  }

  const stageProgress = payload.stageProgress;
  if (isRecord(stageProgress)) {
    for (const [mapId, n] of Object.entries(stageProgress)) {
      if (typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= 9999) {
        save.stageProgress[mapId] = n;
      }
    }
  }

  const lastTeam = payload.lastTeam;
  if (Array.isArray(lastTeam)) {
    save.lastTeam = lastTeam.filter((x): x is string => typeof x === 'string');
  }

  const clears = payload.clears;
  if (isRecord(clears)) {
    for (const [id, n] of Object.entries(clears)) {
      if (isCount(n)) save.clears[id] = Math.floor(n);
    }
  }

  const settings = payload.settings;
  if (isRecord(settings)) {
    if (typeof settings.sfx === 'boolean') save.settings.sfx = settings.sfx;
    if (typeof settings.music === 'boolean') save.settings.music = settings.music;
    if (
      typeof settings.autoSellLevel === 'number' &&
      Number.isFinite(settings.autoSellLevel) &&
      settings.autoSellLevel >= 0
    ) {
      save.settings.autoSellLevel = Math.floor(settings.autoSellLevel);
    }
  }

  return save;
}