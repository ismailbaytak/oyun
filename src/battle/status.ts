import type { StatusType, Unit } from './types';

export const STATUS_LABELS: Record<StatusType, string> = {
  poison: 'Zehir',
  stun: 'Sersem',
  atkUp: 'Saldırı ↑',
  atkDown: 'Saldırı ↓',
  defUp: 'Savunma ↑',
  defDown: 'Savunma ↓',
};

export function hasStatus(unit: Unit, type: StatusType): boolean {
  return unit.statuses.some((s) => s.type === type);
}

// Aktif buff/debuff'lara göre stat çarpanı (en az 0.2)
export function statMultiplier(unit: Unit, stat: 'atk' | 'def'): number {
  const up: StatusType = stat === 'atk' ? 'atkUp' : 'defUp';
  const down: StatusType = stat === 'atk' ? 'atkDown' : 'defDown';
  let m = 1;
  for (const s of unit.statuses) {
    if (s.type === up) m += s.value;
    else if (s.type === down) m -= s.value;
  }
  return Math.max(0.2, m);
}