import { getMap, getStageCount } from '../data';
import type { BattleTarget } from './types';

// Savaş sahnesini başlatmak için gereken veri
export function battleStartData(team: string[], target: BattleTarget) {
  return target.kind === 'map'
    ? { team, mapId: target.mapId, stage: target.stage }
    : { team, dungeonId: target.dungeonId };
}

export interface Picker {
  key: string; // gidilecek sahne
  data?: object;
  label: string; // buton etiketi
}

// "Bölüm Seç" / "Harita Seç" / "Zindan Seç": savaşın geldiği seçim ekranına dönüş
export function pickerScene(target: BattleTarget): Picker {
  if (target.kind === 'dungeon') return { key: 'DungeonSelect', label: 'Zindan Seç' };
  const map = getMap(target.mapId);
  if (map && getStageCount(map) > 1) {
    return { key: 'StageSelect', data: { mapId: target.mapId }, label: 'Bölüm Seç' };
  }
  return { key: 'MapSelect', label: 'Harita Seç' };
}