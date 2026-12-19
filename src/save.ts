import { MAX_CHAR_LEVEL } from './leveling';
import { MAX_STARS } from './shards';
import { MAX_MASTERY } from './books';
import { getCharacter, getItem, getStarterIds } from './data';
import type { EquipSlot } from './battle/types';

const KEY = 'oyun-save-v1';
const EXPORT_FORMAT = 'oyun-save';
const SLOT_KEYS: EquipSlot[] = ['weapon', 'armor', 'accessory'];
let uidSeq = 0;
// Eski (seviyesiz) eşya kimlikleri -> yeni seviyeli karşılıkları
// Eski (seviyesiz) eşya kimlikleri -> yeni seviyeli karşılıkları
const LEGACY_ITEM_IDS: Record<string, string> = {
  'rusty-sword': 'weapon-warrior-1',
  'iron-sword': 'weapon-warrior-10',
  'leather-armor': 'armor-1',
  'iron-armor': 'armor-10',
  'wind-charm': 'accessory-1',
  'ruby-ring': 'accessory-20',
};

// Eski kimlikleri yeni sisteme çevirir; sınıf öncesi silahlar (weapon-10) Savaşçı silahı olur
function remapItemId(id: string): string {
  const legacy = LEGACY_ITEM_IDS[id];
  if (legacy) return legacy;
  const match = /^weapon-(\d+)$/.exec(id);
  return match ? `weapon-warrior-${match[1]}` : id;
}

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
export interface DungeonState {
  readyAt: number; // zindanın tekrar açılacağı zaman (Date.now, ms)
  clears: number; // tamamlanma sayısı
}
export interface AfkSession {
  mapId: string;
  stage: number; // AFK başladığında haritada tamamlanmış en yüksek bölüm
  startedAt: number; // Date.now (ms)
  endsAt: number;
  minutes: number;
  team: string[]; // süre bitene kadar kullanılamayan kahramanlar
}
export interface SkillMasteryState {
  stage: number; // 0 normal, 1 Master, 2 Süper Master
  read: number; // sıradaki ustalık için başarılı okunan kitap
}

export interface BookReading {
  charId: string;
  skillId: string;
  startedAt: number;
  endsAt: number;
}
export interface ShopOffer {
  itemId: string;
  count: number;
  price: number; // toplam fiyat
  sold: boolean;
}

export interface ShopState {
  window: number; // stoğun ait olduğu 4 saatlik dilim
  seen: number; // oyuncunun gördüğü son dilim (rozet için)
  offers: ShopOffer[];
}
export interface SaveData {
  inventory: Record<string, number>; // malzemeler ve meyveler
  gold: number;
  unlocked: string[]; // açık karakterlerin kimlikleri
  stars: Record<string, number>;
  skillMastery: Record<string, Record<string, SkillMasteryState>>; // kahraman -> yetenek -> ustalık
  readings: BookReading[]; // devam eden kitap okumaları
  dungeons: Record<string, DungeonState>;
  afk: AfkSession | null;
  equipment: EquipInstance[]; // sahip olunan ekipman parçaları
  loadouts: Record<string, Loadout>; // karakter id -> yuva -> ekipman uid
  levels: Record<string, LevelState>; // karakter id -> seviye durumu
  shop: ShopState | null; // dükkan stoğu
  stageProgress: Record<string, number>; // harita id -> tamamlanan en yüksek bölüm
  lastTeam: string[];
  clears: Record<string, number>;
  settings: Settings;
}

const empty = (): SaveData => ({
  inventory: {},
  gold: 0,
  unlocked: getStarterIds(),
  stars: {},
  skillMastery: {},
  readings: [],
  dungeons: {},
  afk: null,
  equipment: [],
  loadouts: {},
  levels: {},
  stageProgress: {},
  lastTeam: [],
  clears: {},
  shop: null,
  settings: { sfx: true, music: true, autoSellLevel: 0 },
});

function newUid(itemId: string): string {
  return `${itemId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}-${uidSeq++}`;
}

// Eski kayıtları yeni sisteme taşır: eski ekipman kimliklerini seviyeli eşyalara çevirir
// ve envantere sayı olarak yazılmış ekipmanları parçalara dönüştürür
// Sınıfına uymayan ya da artık var olmayan takılı eşyaları yuvalarından çıkarır
// Sınıfına uymayan, var olmayan ya da kaldırılmış karakterlere ait takılı eşyaları çıkarır
function sanitizeLoadouts(save: SaveData): boolean {
  let changed = false;
  for (const [characterId, slots] of Object.entries(save.loadouts)) {
    const character = getCharacter(characterId);
    if (!character) {
      delete save.loadouts[characterId];
      changed = true;
      continue;
    }
    for (const slot of SLOT_KEYS) {
      const uid = slots[slot];
      if (!uid) continue;
      const inst = save.equipment.find((e) => e.uid === uid);
      const item = inst ? getItem(inst.itemId) : undefined;
      if (!inst || !item || (item.classId && item.classId !== character.class)) {
        delete slots[slot];
        changed = true;
      }
    }
  }
  return changed;
}

// Eski kayıtları yeni sisteme taşır: eski kimlikleri çevirir, envantere sayı olarak
// yazılmış ekipmanları parçalara dönüştürür ve sınıf şartını denetler
function migrate(save: SaveData): boolean {
  let changed = false;

  for (const inst of save.equipment) {
    const next = remapItemId(inst.itemId);
    if (next !== inst.itemId) {
      inst.itemId = next;
      changed = true;
    }
  }

  for (const [id, n] of Object.entries(save.inventory)) {
    const itemId = remapItemId(id);
    if (getItem(itemId)?.type !== 'equipment') continue;
    for (let i = 0; i < n; i++) {
      save.equipment.push({ uid: newUid(itemId), itemId, level: 0 });
    }
    delete save.inventory[id];
    changed = true;
  }

  if (sanitizeLoadouts(save)) changed = true;
  return changed;
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const save: SaveData = { ...empty(), ...JSON.parse(raw) };
    save.settings = { ...empty().settings, ...save.settings };
    save.unlocked = [...new Set([...getStarterIds(), ...(save.unlocked ?? [])])];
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
// Bir kayıt nesnesine eşya ekler (ekipman tek tek, diğerleri envantere sayı olarak)
export function grantItems(save: SaveData, drops: Record<string, number>) {
  for (const [id, n] of Object.entries(drops)) {
    if (getItem(id)?.type === 'equipment') {
      for (let i = 0; i < n; i++) {
        save.equipment.push({ uid: newUid(id), itemId: id, level: 0 });
      }
    } else {
      save.inventory[id] = (save.inventory[id] ?? 0) + n;
    }
  }
}

export function addItems(drops: Record<string, number>) {
  const save = loadSave();
  grantItems(save, drops);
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
  const unlocked = payload.unlocked;
  if (Array.isArray(unlocked)) {
    for (const id of unlocked) {
      if (typeof id === 'string' && getCharacter(id)?.playable && !save.unlocked.includes(id)) {
        save.unlocked.push(id);
      }
    }
  }
  const stars = payload.stars;
  if (isRecord(stars)) {
    for (const [id, n] of Object.entries(stars)) {
      if (
        typeof n === 'number' &&
        Number.isInteger(n) &&
        n >= 1 &&
        n <= MAX_STARS &&
        getCharacter(id)?.playable
      ) {
        save.stars[id] = n;
      }
    }
  }
  const skillMastery: SaveData['skillMastery'] = {};
  let shop: SaveData['shop'] = null;
  if (isRecord(payload.shop) && Array.isArray(payload.shop.offers)) {
    const offers: ShopOffer[] = [];
    for (const raw of payload.shop.offers) {
      if (!isRecord(raw) || typeof raw.itemId !== 'string' || !getItem(raw.itemId)) continue;
      offers.push({
        itemId: raw.itemId,
        count: Math.max(1, Math.floor(Number(raw.count) || 1)),
        price: Math.max(0, Math.floor(Number(raw.price) || 0)),
        sold: raw.sold === true,
      });
    }
    const windowIndex = Number(payload.shop.window);
    const seen = Number(payload.shop.seen);
    if (offers.length > 0 && Number.isFinite(windowIndex)) {
      shop = { window: windowIndex, seen: Number.isFinite(seen) ? seen : -1, offers };
    }
  }
  if (isRecord(payload.skillMastery)) {
    for (const [charId, bySkill] of Object.entries(payload.skillMastery)) {
      if (!isRecord(bySkill)) continue;
      for (const [skillId, raw] of Object.entries(bySkill)) {
        if (!isRecord(raw)) continue;
        const stage = Number(raw.stage);
        const read = Number(raw.read);
        if (!Number.isFinite(stage) || !Number.isFinite(read)) continue;
        (skillMastery[charId] ??= {})[skillId] = {
          stage: Math.min(MAX_MASTERY, Math.max(0, Math.floor(stage))),
          read: Math.max(0, Math.floor(read)),
        };
      }
    }
  }

  const readings: SaveData['readings'] = [];
  if (Array.isArray(payload.readings)) {
    for (const raw of payload.readings) {
      if (!isRecord(raw) || typeof raw.charId !== 'string' || typeof raw.skillId !== 'string') continue;
      const startedAt = Number(raw.startedAt);
      const endsAt = Number(raw.endsAt);
      if (!Number.isFinite(startedAt) || !Number.isFinite(endsAt)) continue;
      readings.push({ charId: raw.charId, skillId: raw.skillId, startedAt, endsAt });
    }
  }
  const dungeons = payload.dungeons;
  if (isRecord(dungeons)) {
    for (const [id, value] of Object.entries(dungeons)) {
      if (!isRecord(value)) continue;
      const { readyAt, clears } = value;
      save.dungeons[id] = {
        readyAt: typeof readyAt === 'number' && Number.isFinite(readyAt) && readyAt > 0 ? readyAt : 0,
        clears: typeof clears === 'number' && Number.isInteger(clears) && clears > 0 ? clears : 0,
      };
    }
  }
  const afk = payload.afk;
  if (isRecord(afk)) {
    const { mapId, stage, startedAt, endsAt, minutes, team } = afk;
    if (
      typeof mapId === 'string' &&
      typeof stage === 'number' &&
      typeof startedAt === 'number' &&
      typeof endsAt === 'number' &&
      typeof minutes === 'number' &&
      Array.isArray(team)
    ) {
      save.afk = {
        mapId,
        stage,
        startedAt,
        endsAt,
        minutes,
        team: team.filter((x): x is string => typeof x === 'string'),
      };
    }
  }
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
      const itemId = remapItemId(rawId);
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
  save.shop = shop;
  return save;
}