import type { Battle } from './Battle';
import type { Unit } from './types';

export interface AiChoice {
  skillId: string;
  targetId?: string;
}

export function chooseAiAction(battle: Battle, actor: Unit): AiChoice {
  const usable = actor.skills.filter((s) => battle.canUse(actor, s));

  // Yaralı müttefik yoksa iyileştirme yeteneği seçme
  const sensible = usable.filter((s) => {
    if (s.effect !== 'heal') return true;
    return battle.validTargets(actor, s).some((u) => u.hp < u.maxHp);
  });

  const pool = sensible.length > 0 ? sensible : usable;
  const skill = pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)] : actor.skills[0];

  if (!battle.needsTarget(skill)) return { skillId: skill.id };

  const targets = battle.validTargets(actor, skill);
  let target: Unit;
  if (skill.effect === 'heal') {
    // En düşük can oranına sahip müttefik
    target = targets.reduce((a, b) => (a.hp / a.maxHp <= b.hp / b.maxHp ? a : b));
  } else {
    target = targets[Math.floor(Math.random() * targets.length)];
  }
  return { skillId: skill.id, targetId: target.id };
}