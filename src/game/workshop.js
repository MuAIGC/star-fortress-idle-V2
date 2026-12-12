/**
 * Workshop — 创意工坊: dark-matter gacha that drops random new-style techs.
 * Each drop rolls a grade (f → sssr, higher = rarer) and a random effect
 * template scaled by the grade multiplier. 量子幸运 tech shifts the odds.
 *
 * v3.6.0 (R&D audit):
 *  - `gachaLuck` is now the ONE luck number every roll uses. Before, the
 *    estate/hero/forge rolls read only `tech.luck`, so 熵减阵列/命运编织 drops
 *    and 英雄公会 talent luck (both advertised as luck sources) silently did
 *    nothing, while `bonuses.luck` showed a bigger number than the rolls used.
 *  - 快乐抽 grades come from an attribute score; luck now lifts that score,
 *    so the 量子幸运 tech actually affects the workshop too.
 *  - `gachaCost` counts every pull (tech/building/resource/hero/weapon), not only
 *    tech drops, and flattens above 40 pulls (see economy.js) — otherwise 60% of
 *    the pulls kept the price frozen while the exponential curve outran income.
 *  - fifth outcome `weapon` (7%): a rare 装备 straight from the gacha. It is
 *    UNIQUE — exactly one 空间 platform slot (weapon.deployWeapon) — whereas
 *    基础装备 (turrets) is repeatable and bounded by 土地 pads (heroAuto).
 */

import { pullEstate, estateBonuses } from './estate.js';
import { pullHero } from './hero.js';
import { forgeWeapon } from './weapon.js';
import { softCost, finite } from './economy.js';
import { fmt } from '../utils/num.js';

export const GRADES = ['f', 'e', 'd', 'c', 'b', 'a', 's', 'sr', 'ssr', 'sssr'];

// Base weights: higher grades are progressively harder to pull.
const BASE_WEIGHTS = [4000, 2500, 1800, 1000, 600, 300, 120, 40, 9, 1];

// Effect magnitude multiplier per grade.
export const GRADE_MUL = {
  f: 0.5, e: 0.7, d: 1, c: 1.5, b: 2.2, a: 3.2,
  s: 5, sr: 8, ssr: 13, sssr: 21,
};

export const GRADE_COLOR = {
  f: '#8a93a3', e: '#8a93a3', d: '#4cd97b', c: '#4cd97b',
  b: '#58a6ff', a: '#58a6ff', s: '#ffb454', sr: '#ffb454',
  ssr: '#ff4d6d', sssr: '#ff4d6d',
};

/**
 * 卡库：预设属性模板（preset 基准值 + power 预算权重）。
 * 抽卡时：预设属性 × 随机浮动 → 属性评分 → 按评分评级 → 评级赋予额外加成。
 */
export const TECH_TEMPLATES = [
  { id: 'pulse_amp', name: '脉冲聚能', stat: 'damageMul', preset: 0.03, power: 1, fmt: '炮塔伤害' },
  { id: 'siege_optics', name: '攻坚光学', stat: 'damageMul', preset: 0.05, power: 2, fmt: '炮塔伤害' },
  { id: 'overcharge', name: '超载协议', stat: 'damageMul', preset: 0.02, power: 1, fmt: '炮塔伤害' },
  { id: 'coolant', name: '超导冷却', stat: 'cooldownMul', preset: -0.02, power: 1, fmt: '炮塔冷却', negative: true },
  { id: 'cryo_core', name: '低温核心', stat: 'cooldownMul', preset: -0.035, power: 2, fmt: '炮塔冷却', negative: true },
  { id: 'alloy', name: '行星合金', stat: 'maxShieldBonus', preset: 8, power: 1, fmt: '护盾上限' },
  { id: 'bastion_plate', name: '棱堡装甲', stat: 'maxShieldBonus', preset: 18, power: 2, fmt: '护盾上限' },
  { id: 'nanoswarm', name: '纳米虫群', stat: 'regenBonus', preset: 0.2, power: 1, fmt: '护盾再生' },
  { id: 'repair_nexus', name: '修复中枢', stat: 'regenBonus', preset: 0.45, power: 2, fmt: '护盾再生' },
  { id: 'fusion', name: '聚变改良', stat: 'incomeMul', preset: 0.05, power: 1, fmt: '能量收入' },
  { id: 'market_uplink', name: '市场上行', stat: 'incomeMul', preset: 0.09, power: 2, fmt: '能量收入' },
  { id: 'bounty_hunt', name: '猎赏协议', stat: 'bountyMul', preset: 0.06, power: 1, fmt: '击坠能量' },
  { id: 'tribute_pact', name: '纳贡盟约', stat: 'bountyMul', preset: 0.12, power: 2, fmt: '击坠能量' },
  { id: 'fortune', name: '熵减阵列', stat: 'luck', preset: 0.02, power: 1, fmt: '幸运' },
  { id: 'destiny_weave', name: '命运编织', stat: 'luck', preset: 0.05, power: 2, fmt: '幸运' },
  { id: 'orbital_blueprint', name: '轨道蓝图', stat: 'orbitSlots', preset: 1, power: 3, fmt: '轨道平台', integer: true },
];

/** 评级赋予的额外属性倍率（评级越高，附加越强）。 */
export const GRADE_BONUS = {
  f: 1, e: 1.1, d: 1.25, c: 1.45, b: 1.7, a: 2,
  s: 2.6, sr: 3.4, ssr: 4.5, sssr: 6,
};

/** Grade thresholds on the attribute score. */
const SCORE_TIERS = [1.5, 1.8, 2.1, 2.5, 2.9, 3.3, 3.8, 4.4, 5.2];

/** Map attribute score → grade. */
export function gradeFromScore(score) {
  for (let i = 0; i < SCORE_TIERS.length; i++) {
    if (score < SCORE_TIERS[i]) return GRADES[i];
  }
  return 'sssr';
}

/** Pick a template weighted toward lower-power (more common) entries. */
function pickTemplate(rng, excludeId = null) {
  const pool = TECH_TEMPLATES.filter((t) => t.id !== excludeId);
  const weights = pool.map((t) => 4 / t.power);
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  for (let i = 0; i < pool.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

/** Roll a grade index with luck shifting odds toward the top. */
export function rollGrade(rng = Math.random, luck = 0) {
  const weights = BASE_WEIGHTS.map((w, i) => {
    // Luck only helps mid/top tiers (index >= 4), scaled by tier rank.
    if (i >= 4) return w * (1 + luck * (i - 3));
    return w;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return GRADES[i];
  }
  return GRADES[GRADES.length - 1];
}

/** Luck is bounded: 量子幸运 Lv.10 + 幸运词条 + 英雄公会天赋 can't run away. */
export const LUCK_CAP = 1.5;

/**
 * The one luck value every roll in the game uses:
 *   量子幸运 tech (0.05/级) + 熵减阵列/命运编织 词条 + 英雄公会天赋.
 * @param {object} meta game meta state
 */
export function gachaLuck(meta) {
  if (!meta) return 0;
  const tech = 0.05 * (meta.techLevel ? meta.techLevel('luck') : 0);
  let fromDrops = 0;
  for (const d of meta.workshop || []) {
    const attrs = d.attrs || [{ stat: d.stat, value: d.value }];
    for (const a of attrs) if (a.stat === 'luck') fromDrops += finite(a.value, 0);
  }
  const talent = finite(estateBonuses(meta).talentLuck, 0);
  return Math.min(LUCK_CAP, Math.max(0, tech + fromDrops + talent));
}

/**
 * Forge one random tech drop:
 *  1. preset attributes × random variance (35% chance of a second attribute)
 *  2. attribute score × (1 + luck) → grade      ← 量子幸运/天赋作用点
 *  3. grade bonus multiplies final values (评级赋予额外属性)
 */
export function pullWorkshop(meta, rng = Math.random) {
  const primary = pickTemplate(rng);
  const templates = [primary];
  if (rng() < 0.35) templates.push(pickTemplate(rng, primary.id));

  // Rolled (pre-bonus) attributes and the score they produce.
  const rolled = [];
  let score = 0;
  for (const tpl of templates) {
    const variance = 0.6 + rng() * 0.8; // random part on top of the preset
    const value = tpl.preset * variance;
    rolled.push({ tpl, value });
    score += tpl.power * variance;
  }
  const luck = gachaLuck(meta);
  const graded = score * (1 + luck);
  const grade = gradeFromScore(graded);
  const bonus = GRADE_BONUS[grade];

  const attrs = rolled.map(({ tpl, value }) => {
    let v = value * bonus;
    if (tpl.integer) v = Math.max(1, Math.round(v));
    else v = round3(v);
    return { stat: tpl.stat, value: v };
  });

  const nameParts = templates.map((t) => t.name).join('·');
  const desc = attrs.map((a, i) => {
    const tpl = templates[i];
    const isFlat = tpl.stat === 'maxShieldBonus' || tpl.stat === 'regenBonus' || tpl.stat === 'orbitSlots';
    const txt = isFlat ? `+${a.value}` : `${a.value >= 0 ? '+' : ''}${(a.value * 100).toFixed(1)}%`;
    return `${tpl.fmt} ${txt}`;
  }).join(' · ');

  const drop = {
    kind: 'tech',
    id: `t_${meta.workshop.length}_${Date.now()}`,
    name: nameParts,
    grade,
    score: Math.round(score * 100) / 100,
    attrs,
    desc,
  };
  meta.workshop.push(drop);
  return drop;
}

function round3(v) {
  return Math.round(v * 1000) / 1000;
}

/** Aggregate all workshop drops into a bonus delta (old + new formats). */
export function aggregateWorkshop(workshop) {
  const delta = {};
  for (const d of workshop) {
    const attrs = d.attrs || [{ stat: d.stat, value: d.value }];
    for (const a of attrs) {
      delta[a.stat] = (delta[a.stat] || 0) + a.value;
    }
  }
  return delta;
}

/** Total pulls made — every outcome counts, not only tech drops. */
export function pullCount(meta) {
  const tech = (meta.workshop || []).length;
  const estate = (meta.buildings || []).length + (meta.resources || []).length;
  const heroes = (meta.heroes || []).length;
  const weapons = finite(meta.weaponPulls, 0);
  const overflow = finite(meta.landOverflow, 0);
  return tech + estate + heroes + weapons + overflow;
}

/**
 * Gacha price: 60 暗物质 base, ×1.12 per pull while young, flattened above 40
 * pulls (economy.softCost) so the endless idle sink stays reachable. Counting
 * every pull also removes the old exploit-free-but-unfair freeze: building /
 * resource / hero drops (60% of outcomes) left the price untouched.
 */
export function gachaCost(meta) {
  return softCost(60, 1.12, pullCount(meta));
}

/**
 * Outcome table of 快乐抽. Weights are percentages and must sum to 100.
 *
 * v3.6.0 adds `weapon`: a rare 装备 straight out of the gacha. Such a weapon is
 * UNIQUE — it may be deployed onto exactly one 空间 platform slot (see
 * weapon.deployWeapon), unlike 基础装备 (turrets), which 人才 deploy repeatedly
 * and which are bounded by 土地 pads instead.
 */
export const GACHA_KINDS = [
  { kind: 'tech', weight: 37 },
  { kind: 'resource', weight: 25 },
  { kind: 'building', weight: 18 },
  { kind: 'hero', weight: 13 },
  { kind: 'weapon', weight: 7 },
];

/** Cumulative cut points for GACHA_KINDS (computed once). */
const GACHA_CUTS = (() => {
  const cuts = [];
  let acc = 0;
  for (const k of GACHA_KINDS) { acc += k.weight / 100; cuts.push(acc); }
  return cuts;
})();

/**
 * Try to pull: spends dark matter. Returns
 * { ok, cost, drop, estateKind, overflow }.
 *  - tech     37%: a new-style tech effect (pullWorkshop)
 *  - resource 25%: a resource node card (地面武器基地 / 矿区 / 轨道采集平台 …)
 *  - building 18%: a building (factory, refinery, habitat) — converted to
 *                  minerals when 土地 is full (drop = null, overflow = amount)
 *  - hero     13%: personnel for the automation roster
 *  - weapon    7%: a rare forged weapon (unique, one 空间 slot)
 */
export const GACHA_LOG_CAP = 60;

export function tryPull(meta, rng = Math.random) {
  const cost = gachaCost(meta);
  if (!meta.spendDarkMatter(cost)) return { ok: false, reason: 'energy', cost };
  const roll = rng();
  const i = GACHA_CUTS.findIndex((cut) => roll < cut);
  const kind = i === -1 ? GACHA_KINDS[GACHA_KINDS.length - 1].kind : GACHA_KINDS[i].kind;
  let res;
  if (kind === 'tech') {
    res = { drop: pullWorkshop(meta, rng), estateKind: 'tech' };
  } else if (kind === 'resource') {
    const r = pullEstate(meta, 'resource', rng);
    res = { drop: r.drop, estateKind: r.kind, overflow: r.overflow };
  } else if (kind === 'building') {
    const r = pullEstate(meta, 'building', rng);
    res = { drop: r.drop, estateKind: r.kind, overflow: r.overflow };
  } else if (kind === 'hero') {
    res = { drop: pullHero(meta, rng), estateKind: 'hero' };
  } else {
    const weapon = forgeWeapon(meta, rng);
    (meta.weapons ||= []).push(weapon);
    meta.weaponPulls = finite(meta.weaponPulls, 0) + 1;
    res = { drop: weapon, estateKind: 'weapon' };
  }
  if (res.overflow) meta.landOverflow = finite(meta.landOverflow, 0) + 1;
  // 抽卡历史记录（快乐抽下方一目了然）
  meta.gachaLog.unshift({
    kind: res.estateKind,
    name: res.drop ? res.drop.name : `土地已满 · ⛏+${fmt(res.overflow)}`,
    grade: res.drop ? res.drop.grade : 'f',
    t: Date.now(),
  });
  if (meta.gachaLog.length > GACHA_LOG_CAP) meta.gachaLog.length = GACHA_LOG_CAP;
  return {
    ok: true,
    cost,
    drop: res.drop,
    estateKind: res.estateKind,
    overflow: res.overflow || 0,
  };
}