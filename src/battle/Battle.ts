import { hasStatus, statMultiplier } from './status';
import type {
  ActionResult,
  HitResult,
  SkillDef,
  StatusApply,
  StatusType,
  Team,
  TurnStart,
  Unit,
} from './types';

export const CRIT_MULTIPLIER = 1.5;

export class Battle {
  readonly units: Unit[];
  round = 0;
  private queue: string[] = [];
  private rng: () => number;

  // rng parametresi test ve simülasyon için: sabit sayı üreten bir fonksiyon verilebilir
  constructor(units: Unit[], rng: () => number = Math.random) {
    this.units = units.map((u) => ({
      ...u,
      cooldowns: { ...u.cooldowns },
      statuses: u.statuses.map((s) => ({ ...s })),
    }));
    this.rng = rng;
    this.nextRound();
  }

  private nextRound() {
    this.round++;
    this.queue = this.units
      .filter((u) => u.hp > 0)
      .sort((a, b) => b.spd - a.spd)
      .map((u) => u.id);
  }

  currentUnit(): Unit {
    for (; ;) {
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

  turnOrder(): Unit[] {
    return this.queue
      .map((id) => this.units.find((u) => u.id === id)!)
      .filter((u) => u.hp > 0);
  }

  // Sıra başlangıcı: zehir hasarı işler, sersemlemişse sırayı atlar.
  // Her sıra için tam bir kez çağrılmalı.
  beginTurn(): TurnStart {
    const actor = this.currentUnit();
    let poison = 0;

    const p = actor.statuses.find((s) => s.type === 'poison');
    if (p) {
      poison = Math.max(1, Math.round(actor.maxHp * p.value));
      actor.hp = Math.max(0, actor.hp - poison);
    }

    if (actor.hp === 0) {
      actor.statuses = [];
      this.queue.shift();
      return { actorId: actor.id, poison, died: true, stunned: false };
    }

    const stunned = hasStatus(actor, 'stun');
    if (stunned) this.finishTurn(actor);
    return { actorId: actor.id, poison, died: false, stunned };
  }

  canUse(unit: Unit, skill: SkillDef): boolean {
    return (unit.cooldowns[skill.id] ?? 0) === 0;
  }

  needsTarget(skill: SkillDef): boolean {
    return skill.target === 'enemy' || skill.target === 'ally';
  }

  validTargets(actor: Unit, skill: SkillDef): Unit[] {
    const enemyTeam: Team = actor.team === 'player' ? 'enemy' : 'player';
    const hitsEnemies =
      skill.target === 'enemy' || skill.target === 'allEnemies' || skill.target === 'lowestEnemies';
    const team = hitsEnemies ? enemyTeam : actor.team;
    const alive = this.units.filter((u) => u.team === team && u.hp > 0);

    // Canı en düşük N düşman (hedef seçilmez, otomatik belirlenir)
    if (skill.target === 'lowestEnemies') {
      return [...alive].sort((a, b) => a.hp - b.hp).slice(0, skill.targetCount ?? 2);
    }
    return alive;
  }

  useSkill(skillId: string, targetId?: string): ActionResult {
    const actor = this.currentUnit();
    const skill = actor.skills.find((s) => s.id === skillId);
    if (!skill) throw new Error('Yetenek bulunamadı');
    if (!this.canUse(actor, skill)) throw new Error('Yetenek bekleme süresinde');

    let targets = this.validTargets(actor, skill);
    if (this.needsTarget(skill)) {
      const chosen = targets.find((u) => u.id === targetId);
      if (!chosen) throw new Error('Geçersiz hedef');
      targets = [chosen];
    }

    const hits = targets.map((t) => this.resolveHit(actor, skill, t));
    // Can çalma: verilen hasarın bir kısmı kullanıcıya döner
    let selfHeal = 0;
    // Öldürme kalkanı: öldürülen hedeflere verilen hasarın bir kısmı kalkan olur
    let selfShield = 0;
    // Can aktarma: verilen hasarın bir kısmı, canı en az olan yaralı müttefike iyileşme olur
    let allyHeal: ActionResult['allyHeal'] = null;
    if (skill.allyHeal) {
      const dealt = hits.reduce(
        (sum, h) => sum + (h.kind === 'damage' && !h.missed ? h.amount : 0),
        0,
      );
      const wounded = this.units.filter(
        (u) => u.team === actor.team && u.hp > 0 && u.hp < u.maxHp,
      );
      if (dealt > 0 && wounded.length > 0) {
        const ally = wounded.reduce((a, b) => (a.hp <= b.hp ? a : b));
        const before = ally.hp;
        ally.hp = Math.min(ally.maxHp, ally.hp + Math.max(1, Math.round(dealt * skill.allyHeal)));
        allyHeal = { targetId: ally.id, amount: ally.hp - before };
      }
    }
    if (skill.killShield) {
      const killedDamage = hits
        .filter((h) => h.kind === 'damage' && !h.missed && h.targetDied)
        .reduce((sum, h) => sum + h.amount, 0);
      if (killedDamage > 0) {
        selfShield = Math.round(killedDamage * skill.killShield);
        actor.shield += selfShield;
      }
    }
    if (skill.lifesteal) {
      const dealt = hits.reduce(
        (sum, h) => sum + (h.kind === 'damage' && !h.missed ? h.amount : 0),
        0,
      );
      if (dealt > 0) {
        const before = actor.hp;
        actor.hp = Math.min(
          actor.maxHp,
          actor.hp + Math.max(1, Math.round(dealt * skill.lifesteal)),
        );
        selfHeal = actor.hp - before;
      }
    }

    // Kullanıcının eski durumları ve bekleme süreleri burada sayılır.
    // Yeni uygulanacak etkiler bundan sonra eklendiği için tam süre kalır.
    this.finishTurn(actor);
    if (skill.cooldown > 0) actor.cooldowns[skill.id] = skill.cooldown;

    const effects = skill.effects ?? [];

    for (const hit of hits) {
      if (hit.missed) continue;
      const target = this.units.find((u) => u.id === hit.targetId)!;
      if (target.hp <= 0) continue;
      for (const fx of effects) {
        if (fx.onSelf) continue;
        if (this.rng() < (fx.chance ?? 1)) {
          this.addStatus(target, fx);
          hit.applied.push(fx.type);
        }
      }
    }

    const selfApplied: StatusType[] = [];
    if (hits.some((h) => !h.missed)) {
      for (const fx of effects) {
        if (!fx.onSelf) continue;
        if (this.rng() < (fx.chance ?? 1)) {
          this.addStatus(actor, fx);
          selfApplied.push(fx.type);
        }
      }
    }

        return { actorId: actor.id, skill, hits, selfApplied, selfHeal, selfShield, allyHeal };
  }

  // Sıra bitişi: bekleme sürelerini ve durum sürelerini bir azaltır, sırayı ilerletir
  private finishTurn(actor: Unit) {
    for (const id of Object.keys(actor.cooldowns)) {
      if (actor.cooldowns[id] > 0) actor.cooldowns[id]--;
    }
    actor.statuses = actor.statuses
      .map((s) => ({ ...s, turns: s.turns - 1 }))
      .filter((s) => s.turns > 0);
    this.queue.shift();
  }

  private addStatus(target: Unit, fx: StatusApply) {
    const value = fx.value ?? 0;
    const existing = target.statuses.find((s) => s.type === fx.type);
    if (existing) {
      existing.turns = Math.max(existing.turns, fx.turns);
      existing.value = Math.max(existing.value, value);
    } else {
      target.statuses.push({ type: fx.type, turns: fx.turns, value });
    }
  }

  private resolveHit(actor: Unit, skill: SkillDef, target: Unit): HitResult {
    const base = {
      targetId: target.id,
      missed: false,
      crit: false,
      applied: [] as StatusType[],
      absorbed: 0,
      shieldGain: 0,
    };

    if (skill.effect === 'support') {
      // Kalkan veren destek yeteneği: saldırı gücüne bağlı kalkan
      let shieldGain = 0;
      if (skill.shield) {
        shieldGain = Math.round(actor.atk * statMultiplier(actor, 'atk') * skill.shield);
        target.shield += shieldGain;
      }
      return {
        ...base,
        shieldGain,
        amount: 0,
        kind: 'support',
        targetHp: target.hp,
        targetDied: false,
      };
    }
    if (skill.effect === 'heal') {
      const before = target.hp;
      const healAmount = Math.round(actor.atk * statMultiplier(actor, 'atk') * skill.power);
      target.hp = Math.min(target.maxHp, target.hp + healAmount);
      return {
        ...base,
        amount: target.hp - before,
        kind: 'heal',
        targetHp: target.hp,
        targetDied: false,
      };
    }

    // Hasar: önce isabet, sonra kritik
    if (this.rng() >= (skill.accuracy ?? 1)) {
      return {
        ...base,
        amount: 0,
        kind: 'damage',
        targetHp: target.hp,
        targetDied: false,
        missed: true,
      };
    }

    const crit = this.rng() < Math.max(actor.crit, skill.critChance ?? 0);
    const raw =
      actor.atk * statMultiplier(actor, 'atk') * skill.power * (crit ? CRIT_MULTIPLIER : 1);
    const amount = Math.max(1, Math.round(raw - target.def * statMultiplier(target, 'def')));
    // Önce kalkan emer, kalan hasar cana işler
    const absorbed = Math.min(target.shield, amount);
    target.shield -= absorbed;
    target.hp = Math.max(0, target.hp - (amount - absorbed));
    if (target.hp === 0) {
      target.statuses = [];
      target.shield = 0;
    }

    return {
      ...base,
      amount,
      absorbed,
      kind: 'damage',
      targetHp: target.hp,
      targetDied: target.hp === 0,
      crit,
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