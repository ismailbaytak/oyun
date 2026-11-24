import type { BattleEvent, Team, Unit } from './types';

export class Battle {
  readonly units: Unit[];
  round = 0;
  private queue: string[] = [];

  constructor(units: Unit[]) {
    this.units = units.map((u) => ({ ...u }));
    this.nextRound();
  }

  // Her tur başında canlı birimleri hıza göre sıralar
  private nextRound() {
    this.round++;
    this.queue = this.units
      .filter((u) => u.hp > 0)
      .sort((a, b) => b.spd - a.spd)
      .map((u) => u.id);
  }

  // Sırası gelen birim (ölmüş olanları atlar)
  currentUnit(): Unit {
    for (;;) {
      const id = this.queue[0];
      if (id === undefined) {
        this.nextRound();
        if (this.queue.length === 0) throw new Error('Canlı birim yok');
        continue;
      }
      const unit = this.units.find((u) => u.id === id)!;
      if (unit.hp > 0) return unit;
      this.queue.shift();
    }
  }

  attack(targetId: string): BattleEvent {
    const attacker = this.currentUnit();
    const target = this.units.find((u) => u.id === targetId);
    if (!target || target.hp <= 0) throw new Error('Geçersiz hedef');
    if (target.team === attacker.team) throw new Error('Aynı takıma saldırılamaz');

    const damage = Math.max(1, attacker.atk - target.def);
    target.hp = Math.max(0, target.hp - damage);
    this.queue.shift();

    return {
      attackerId: attacker.id,
      targetId: target.id,
      damage,
      targetHp: target.hp,
      targetDied: target.hp === 0,
    };
  }

  get winner(): Team | null {
    const playerAlive = this.units.some((u) => u.team === 'player' && u.hp > 0);
    const enemyAlive = this.units.some((u) => u.team === 'enemy' && u.hp > 0);
    if (!enemyAlive) return 'player';
    if (!playerAlive) return 'enemy';
    return null;
  }
}