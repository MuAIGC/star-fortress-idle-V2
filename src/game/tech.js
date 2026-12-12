/**
 * Tech — dark-matter R&D tree. Basic attribute technologies plus the gates
 * for orbital slots, drone program, formations and styles.
 * Pure logic; the panel UI renders from this table.
 *
 * Purity contract (v3.6.0, R&D audit): `computeBonuses` must not mutate
 * anything reachable from `meta`. `estateBonuses()` returns a memoized shared
 * object, and the old line `e.mineralIncome *= hb.buildingMul` re-applied the
 * hero multiplier to that cache on every call — mineral income grew
 * geometrically (×1.12 per hero action, i.e. several hundred-fold per minute),
 * eventually reached Infinity, serialized as `null` and rehydrated as NaN,
 * corrupting the save. Hero scaling is now applied to a local copy and exposed
 * as `bonuses.mineralIncome`, which the main loop feeds into `meta.update`.
 */
import { aggregateWorkshop, gachaLuck } from './workshop.js';
import { aggregateWeapons } from './weapon.js';
import { estateBonuses, BASE_GROUND_PADS, ESTATE_CAPS } from './estate.js';
import { computeHeroBonuses } from './hero.js';
import { FORMATIONS, STYLES } from './drone.js';
import { finite } from './economy.js';

/** Cost to buy the next level (level is the current, 0-based level). */
function cost(base, growth) {
  return (lv) => Math.ceil(base * Math.pow(growth, lv));
}

export const FORMATION_COUNT = Object.keys(FORMATIONS).length;
export const STYLE_COUNT = Object.keys(STYLES).length;

export const TECHS = {
  damage: {
    name: '火力强化', desc: '每级：全体炮塔伤害 +8%',
    max: 20, cost: cost(30, 1.55),
  },
  shield: {
    name: '护盾矩阵', desc: '每级：地球护盾上限 +15',
    max: 20, cost: cost(25, 1.5),
  },
  regen: {
    name: '纳米修复', desc: '每级：护盾再生 +0.4/秒',
    max: 10, cost: cost(40, 1.7),
  },
  rate: {
    name: '火控优化', desc: '每级：炮塔冷却 -4%',
    max: 15, cost: cost(35, 1.6),
  },
  income: {
    name: '能量核心', desc: '每级：能量收入 +10%',
    max: 15, cost: cost(30, 1.55),
  },
  luck: {
    name: '量子幸运', desc: '每级：抽卡/铸造高评级概率 +5%',
    max: 10, cost: cost(60, 1.8),
  },
  orbit: {
    name: '轨道扩展', desc: '每级：轨道武器平台 +1（基础 4）',
    max: 6, cost: cost(80, 2.0),
  },
  drone: {
    name: '无人机计划', desc: '1 级解锁无人机；每级 +2 架',
    max: 5, cost: cost(100, 1.9),
  },
  // 编队学/机体涂装 unlock one entry each on top of the free base one, and
  // there are exactly 3 formations and 3 styles — so 2 levels is the honest
  // maximum. Level 3 used to be sold and did nothing (dead dark matter).
  formation: {
    name: '编队学', desc: '每级：解锁一种无人机编队（共 3 种）',
    max: 2, cost: cost(120, 2.2),
  },
  style: {
    name: '机体涂装', desc: '每级：解锁一种无人机样式（共 3 种）',
    max: 2, cost: cost(90, 2.0),
  },
};

export const TECH_IDS = Object.keys(TECHS);

/** Derived gameplay bonuses from tech levels + workshop drops + estate + heroes. */
export function computeBonuses(meta) {
  // Clamped to the tree's own maxima: a corrupted / hand-edited tech level must
  // not buy infinite damage, and `lv()` is never NaN (meta.sanitizeTech).
  const lv = (id) => Math.min(TECHS[id] ? TECHS[id].max : 0, Math.max(0, finite(meta.techLevel(id), 0)));
  const ws = aggregateWorkshop(meta.workshop || []);
  const cached = estateBonuses(meta); // shared cache — read-only below
  const hb = computeHeroBonuses(meta);
  const estate = {
    ...cached,
    // Heroes streamline estate management: the only scaling applied on top of
    // the cached estate numbers, applied to a copy, never to the cache itself.
    mineralIncome: finite(cached.mineralIncome, 0) * hb.buildingMul,
  };
  // 空间 (platform capacity) is resolved BEFORE the weapons are aggregated:
  // a weapon parked on a slot that no longer exists must neither fire nor
  // contribute its stats (phantom bonuses after an estate cap or a save edit).
  const orbitSlots =
    4 + lv('orbit') + estate.equipSlotsBonus + Math.round(finite(ws.orbitSlots, 0));
  const w = mergeDeltas(ws, aggregateWeapons(meta.weapons || [], orbitSlots));
  return {
    damageMul: 1 + 0.08 * lv('damage') + (w.damageMul || 0) + estate.talentDamage,
    cooldownMul: Math.max(0.4, 1 - 0.04 * lv('rate') + (w.cooldownMul || 0)),
    incomeMul: 1 + 0.10 * lv('income') + (w.incomeMul || 0),
    maxShieldBonus: 15 * lv('shield') + Math.round(finite(w.maxShieldBonus, 0)),
    regenBonus: 0.4 * lv('regen') + (w.regenBonus || 0),
    bountyMul: 1 + (w.bountyMul || 0),
    // One luck number for every roll: 量子幸运 + 熵减阵列/命运编织 + 英雄公会.
    luck: gachaLuck(meta),
    orbitSlots,
    // 土地 (ground pads) a basic-equipment deployment occupies: 人才 may deploy
    // the same basic turret repeatedly, so the field is bounded by pads, not by
    // uniqueness. 地面武器基地 draws widen it.
    groundSlots: Math.min(
      BASE_GROUND_PADS + ESTATE_CAPS.groundPadsBonus,
      BASE_GROUND_PADS + estate.groundPadsBonus,
    ),
    droneUnlocked: lv('drone') >= 1,
    droneCount: lv('drone') >= 1 ? 2 * lv('drone') : 0,
    formationsUnlocked: Math.min(FORMATION_COUNT, 1 + lv('formation')),
    stylesUnlocked: Math.min(STYLE_COUNT, 1 + lv('style')),
    // Estate-derived economy modifiers (mineralIncome already hero-scaled).
    mineralIncome: estate.mineralIncome,
    talentDamage: estate.talentDamage,
    talentLuck: estate.talentLuck,
    techDiscount: estate.techDiscount,
    enhanceCostMul: estate.enhanceCostMul,
    enhancePower: estate.enhancePower,
    enhPerLevel: 0.01 + estate.enhancePower, // 强化工厂 boosts every enhancement
    // Hero command bonuses.
    buildingMul: hb.buildingMul,
    platformRateMul: hb.platformRateMul,
    mechRateMul: hb.mechRateMul,
  };
}

/** Actual tech price after education discount. */
export function techPrice(meta, id) {
  const spec = TECHS[id];
  if (!spec) return Infinity;
  const lv = meta.techLevel(id);
  const discount = estateBonuses(meta).techDiscount;
  return Math.ceil(spec.cost(lv) * (1 - discount));
}

/** Total dark matter still needed to finish a tech (education discount applied). */
export function techRemainingCost(meta, id) {
  const spec = TECHS[id];
  if (!spec) return 0;
  const discount = estateBonuses(meta).techDiscount;
  let sum = 0;
  for (let lv = meta.techLevel(id); lv < spec.max; lv++) {
    sum += Math.ceil(spec.cost(lv) * (1 - discount));
  }
  return sum;
}

/** Buy one level of a tech if affordable. Returns { ok, reason }.
 *  reason: 'unknown' | 'max' | 'energy' (energy = any currency shortfall id). */
export function buyTech(meta, id) {
  const spec = TECHS[id];
  if (!spec) return { ok: false, reason: 'unknown' };
  const lv = meta.techLevel(id);
  if (lv >= spec.max) return { ok: false, reason: 'max' };
  const price = techPrice(meta, id);
  if (!meta.spendDarkMatter(price)) return { ok: false, reason: 'energy' };
  meta.tech[id] = lv + 1;
  return { ok: true, cost: price };
}

function mergeDeltas(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = (out[k] || 0) + v;
  return out;
}
