import type { Battle } from './Battle';
import { hasStatus, statMultiplier } from './status';
import type { SkillDef, StatusApply, Unit } from './types';

export interface AiChoice {
  skillId: string;
  targetId?: string;
}

// ---------- Düşman yapay zekası (rastgele, mevcut davranış) ----------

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

// ---------- Oto savaş (oyuncu takımı için puanlama tabanlı seçim) ----------

interface Candidate {
  choice: AiChoice;
  score: number;
}

// Beklenen hasar: isabet ve kritik şansı hesaba katılır
function expectedDamage(actor: Unit, skill: SkillDef, target: Unit): number {
  const raw = actor.atk * statMultiplier(actor, 'atk') * skill.power;
  const hit = Math.max(1, Math.round(raw - target.def * statMultiplier(target, 'def')));
  const crit = Math.max(actor.crit, skill.critChance ?? 0);
  return hit * (skill.accuracy ?? 1) * (1 + crit * 0.5);
}

// Bir durum etkisinin yaklaşık değeri; hedefte zaten varsa değersiz
function statusValue(actor: Unit, fx: StatusApply, target: Unit): number {
  if (hasStatus(target, fx.type)) return 0;
  const chance = fx.chance ?? 1;
  switch (fx.type) {
    case 'stun':
      return chance * actor.atk * 1.2;
    case 'poison':
      return chance * target.maxHp * (fx.value ?? 0.08) * fx.turns * 0.8;
    default:
      return chance * actor.atk * 0.8; // saldırı/savunma artırma ve düşürme
  }
}

// Hasar ya da iyileştirmenin tek bir hedefteki değeri (durum etkileri hariç)
function baseScore(actor: Unit, skill: SkillDef, target: Unit): number {
  if (skill.effect === 'damage') {
    const dmg = expectedDamage(actor, skill, target);
    let score = Math.min(dmg, target.hp); // fazla hasar boşa gider
    score += dmg * (skill.lifesteal ?? 0); // can çalma da değerlidir
    score += dmg * (skill.allyHeal ?? 0) * 0.5; // dosta can aktarma da değerlidir
    if (dmg >= target.hp) score += actor.atk * 0.8 + dmg * (skill.killShield ?? 0) * 0.5; // öldürme bonusu
    score += (1 - target.hp / target.maxHp) * actor.atk * 0.3; // yaralı hedefi tercih et
    return score;
  }

  if (skill.effect === 'heal') {
    const missing = 1 - target.hp / target.maxHp;
    if (missing < 0.3) return 0; // can neredeyse dolu, iyileştirmeye değmez
    const healAmount = Math.round(actor.atk * statMultiplier(actor, 'atk') * skill.power);
    return Math.min(target.maxHp - target.hp, healAmount) * (1 + missing);
  }

  // Kalkan veren destek yetenekleri: verilen kalkan kadar değerlidir
  if (skill.shield) return actor.atk * statMultiplier(actor, 'atk') * skill.shield * 0.7;
  return 0; // diğer destek yetenekleri sadece durum etkisiyle puan alır
}

function scoreSkill(battle: Battle, actor: Unit, skill: SkillDef): Candidate | null {
  const targets = battle.validTargets(actor, skill);
  if (targets.length === 0) return null;

  const effects = skill.effects ?? [];
  const targetEffects = effects.filter((fx) => !fx.onSelf);
  const selfScore = effects
    .filter((fx) => fx.onSelf)
    .reduce((sum, fx) => sum + statusValue(actor, fx, actor), 0);

  const perTarget = (t: Unit) =>
    baseScore(actor, skill, t) +
    targetEffects.reduce((sum, fx) => sum + statusValue(actor, fx, t), 0);

  // Alan yeteneği: tüm hedeflerin toplam değeri
  if (!battle.needsTarget(skill)) {
    const total = targets.reduce((sum, t) => sum + perTarget(t), 0) + selfScore;
    return { choice: { skillId: skill.id }, score: total };
  }

  // Tek hedef: en değerli hedefi seç
  let best = targets[0];
  let bestScore = -Infinity;
  for (const t of targets) {
    const s = perTarget(t);
    if (s > bestScore) {
      best = t;
      bestScore = s;
    }
  }
  return { choice: { skillId: skill.id, targetId: best.id }, score: bestScore + selfScore };
}

export function chooseAutoAction(battle: Battle, actor: Unit): AiChoice {
  const candidates = actor.skills
    .filter((s) => battle.canUse(actor, s))
    .map((s) => scoreSkill(battle, actor, s))
    .filter((c): c is Candidate => c !== null && c.score > 0);

  // Değerli hiçbir şey bulunamazsa (nadir) rastgele seçime düş
  if (candidates.length === 0) return chooseAiAction(battle, actor);

  // Çok yakın puanlarda çeşitlilik olsun diye küçük rastgelelik
  candidates.forEach((c) => {
    c.score *= 0.95 + Math.random() * 0.1;
  });
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0].choice;
}