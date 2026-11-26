const KEY = 'oyun-save-v1';

export interface SaveData {
  inventory: Record<string, number>;
  lastTeam: string[];
  clears: Record<string, number>;
}

const empty = (): SaveData => ({ inventory: {}, lastTeam: [], clears: {} });

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    return { ...empty(), ...JSON.parse(raw) };
  } catch {
    return empty(); // bozuk ya da erişilemeyen kayıt: boş başla
  }
}

function writeSave(data: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // depolama dolu ya da kapalıysa oyun kayıtsız devam eder
  }
}

export function addItems(drops: Record<string, number>) {
  const save = loadSave();
  for (const [id, n] of Object.entries(drops)) {
    save.inventory[id] = (save.inventory[id] ?? 0) + n;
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