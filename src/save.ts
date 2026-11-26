import { getItem } from './data';
import type { EquipSlot } from './battle/types';

const KEY = 'oyun-save-v1';
let uidSeq = 0;

export interface EquipInstance {
  uid: string;
  itemId: string;
  level: number;
}

export type Loadout = Partial<Record<EquipSlot, string>>;

export interface SaveData {
  inventory: Record<string, number>; // sadece malzemeler
  equipment: EquipInstance[]; // sahip olunan ekipman parçaları
  loadouts: Record<string, Loadout>; // karakter id -> yuva -> ekipman uid
  lastTeam: string[];
  clears: Record<string, number>;
}

const empty = (): SaveData => ({
  inventory: {},
  equipment: [],
  loadouts: {},
  lastTeam: [],
  clears: {},
});

function newUid(itemId: string): string {
  return `${itemId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}-${uidSeq++}`;
}

// Eski kayıtlarda envantere sayı olarak yazılmış ekipmanları parçalara çevirir
function migrate(save: SaveData): boolean {
  let changed = false;
  for (const [id, n] of Object.entries(save.inventory)) {
    if (getItem(id)?.type !== 'equipment') continue;
    for (let i = 0; i < n; i++) {
      save.equipment.push({ uid: newUid(id), itemId: id, level: 0 });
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

// Düşen eşyaları ekler: ekipman parça olarak, malzeme adet olarak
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

export function recordClear(mapId: string) {
  const save = loadSave();
  save.clears[mapId] = (save.clears[mapId] ?? 0) + 1;
  writeSave(save);
}

export function setLastTeam(team: string[]) {
  const save = loadSave();
  save.lastTeam = team;
  writeSave(save);
}

export function resetSave() {
  writeSave(empty());
}