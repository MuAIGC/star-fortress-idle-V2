/**
 * Weapon — forged (铸造) equipment with random grade and random parameters.
 *
 * - Grades F→SSSR, rolled with the same rarity table as the workshop
 *   (higher grades are rarer; the single gachaLuck number helps).
 * - Types: 防御 defense / 攻击 attack / 辅助 support / 幸运 luck.
 * - Enhancement (暗物质强化): each enhancement +1% stats; every 100
 *   enhancements the weapon's grade rises one step (capped at SSSR), and every
 *   grade step multiplies the final stats (GRADE_MUL — 评级额外属性加成).
 * - Deployment occupies 空间 (an orbital platform slot). A weapon is a unique
 *   asset: it holds at most one slot, no two weapons share a slot, and a slot
 *   beyond the current platform capacity cannot be occupied.
 * - Only *validly* equipped weapons contribute to global bonuses
 *   (aggregateWeapons, slot-count aware).
 */
import { GRADES, GRADE_MUL, rollGrade, gachaLuck } from './workshop.js';
import { softCost, finite } from './economy.js';

export const WEAPON_TYPES = {
  attack: {
    name: '攻击', color: '#ff6b5c',
    suffixes: ['炮', '矛', '矢'],
    stats: [
      { stat: 'damageMul', base: 0.05 },
      { stat: 'cooldownMul', base: -0.03 },
    ],
  },
  defense: {
    name: '防御', color: '#58a6ff',
    suffixes: ['壁', '盾', '垒'],
    stats: [
      { stat: 'maxShieldBonus', base: 15 },
      { stat: 'regenBonus', base: 0.3 },
    ],
  },
  support: {
    name: '辅助', color: '#4cd97b',
    suffixes: ['环', '链', '枢'],
    stats: [
      { stat: 'incomeMul', base: 0.06 },
      { stat: 'bountyMul', base: 0.05 },
    ],
  },
  luck: {
    name: '幸运', color: '#ffd479',
    suffixes: ['符', '算', '仪'],
    stats: [
      { stat: 'luck', base: 0.03 },
      { stat: 'bountyMul', base: 0.08 },
    ],
  },
};

const NAME_PREFIXES = ['苍穹', '玄雷', '炽阳', '幽蓝', '星辉', '裂空', '鸿蒙', '玄武', '烛龙', '天枢', '紫电', '沧溟'];

const ENHANCE_LEVELS_PER_GRADE = 100;
export { ENHANCE_LEVELS_PER_GRADE };

/**
 * Grade-promotion progress for the equipment list:
 * 评级 F→SSSR, 每 100 级强化晋升 1 评级, 晋升后 GRADE_MUL 立即放大最终属性。
 */
export function promotionInfo(weapon) {
  const maxed = weapon.grade === GRADES[GRADES.length - 1];
  const toNext = maxed
    ? 0
    : ENHANCE_LEVELS_PER_GRADE - (Math.max(0, finite(weapon.enhancements, 0)) % ENHANCE_LEVELS_PER_GRADE);
  return { perGrade: ENHANCE_LEVELS_PER_GRADE, toNext, maxed };
}

let nextId = 1;

export class Weapon {
  /** Per-enhancement stat gain; 强化工厂 (enhPerLevel) boosts it above 1%. */
  static enhPerLevel = 0.01;

  /** Absolute ceiling for the factory bonus, so a save cannot inflate it. */
  static setEnhPerLevel(v) {
    Weapon.enhPerLevel = Math.min(0.1, Math.max(0.001, finite(v, 0.01)));
  }

  constructor({ name, type, grade, stats, enhancements = 0, orbitSlot = null }) {
    this.id = nextId++;
    this.name = name;
    this.type = WEAPON_TYPES[type] ? type : 'attack';
    this.baseGrade = GRADES.includes(grade) ? grade : 'f';
    this.enhancements = Math.max(0, finite(enhancements, 0));
    this.orbitSlot = orbitSlot;   // null = stored; number = equipped platform
  }

  /** Current grade after enhancement-driven promotions. */
  get grade() {
    const promoted = Math.floor(this.enhancements / ENHANCE_LEVELS_PER_GRADE);
    const idx = Math.min(GRADES.length - 1, GRADES.indexOf(this.baseGrade) + promoted);
    return GRADES[idx];
  }

  get level() {
    return this.enhancements + 1;
  }

  /** Current stat values including grade promotion + enhancement scaling. */
  currentStats() {
    const mul = GRADE_MUL[this.grade] / GRADE_MUL[this.baseGrade]; // promotion boost
    const enh = 1 + this.enhancements * (Weapon.enhPerLevel ?? 0.01);
    const out = {};
    for (const { stat, base } of WEAPON_TYPES[this.type].stats) {
      out[stat] = round3(base * mul * enh * (this._jitter?.[stat] ?? 1));
    }
    return out;
  }

  /** Enhancement price: 15 暗物质 base, ×1.015 while young, flattened after
   *  40 enhancements (economy.softCost) — the old pure exponential reached
   *  ~10 000 by Lv.500 and made the factory discount pointless. */
  enhanceCost() {
    return softCost(15, 1.015, this.enhancements, 40, 0.5);
  }

  enhance() {
    this.enhancements += 1;
  }

  serialize() {
    return {
      name: this.name,
      type: this.type,
      baseGrade: this.baseGrade,
      enhancements: this.enhancements,
      orbitSlot: this.orbitSlot,
      jitter: this._jitter,
    };
  }

  static fromSerialized(data) {
    const w = new Weapon({
      name: data.name,
      type: data.type,
      grade: data.baseGrade,
      enhancements: data.enhancements || 0,
      orbitSlot: data.orbitSlot ?? null,
    });
    w._jitter = data.jitter || null;
    return w;
  }
}

function round3(v) {
  return Math.round(v * 1000) / 1000;
}

function randomName(rng) {
  const p = NAME_PREFIXES[Math.floor(rng() * NAME_PREFIXES.length)];
  return p;
}

/**
 * Forge a random weapon. Returns the new Weapon (not yet added to meta).
 */
export function forgeWeapon(meta, rng = Math.random) {
  const typeKeys = Object.keys(WEAPON_TYPES);
  const type = typeKeys[Math.floor(rng() * typeKeys.length)];
  const grade = rollGrade(rng, gachaLuck(meta));
  // Per-stat random jitter ±20% — parameters are never identical.
  const jitter = {};
  for (const { stat } of WEAPON_TYPES[type].stats) {
    jitter[stat] = 0.8 + rng() * 0.4;
  }
  const w = new Weapon({
    name: `${randomName(rng)}${WEAPON_TYPES[type].suffixes[Math.floor(rng() * 3)]}`,
    type,
    grade,
  });
  w._jitter = jitter;
  return w;
}

/**
 * Forge cost grows with inventory size: ×1.15 per weapon while the roster is
 * young, flattened above 30 weapons (economy.softCost) so late-game forging
 * stays a reachable sink instead of a wall (120·1.15^60 ≈ 841 000 暗物质).
 */
export function forgeCost(meta) {
  return softCost(120, 1.15, (meta.weapons || []).length, 30, 0.35);
}

/** Try to forge: spends dark matter, appends weapon, returns { ok, weapon|reason }. */
export function tryForge(meta, rng = Math.random) {
  const cost = forgeCost(meta);
  if (!meta.spendDarkMatter(cost)) return { ok: false, reason: 'energy', cost };
  const weapon = forgeWeapon(meta, rng);
  meta.weapons.push(weapon);
  return { ok: true, cost, weapon };
}

/** Try to enhance with dark matter. Returns { ok, promoted, reason }.
 *  bonuses.enhanceCostMul (强化工厂) discounts the price. */
export function tryEnhance(meta, weapon, bonuses = null) {
  const cost = Math.ceil(weapon.enhanceCost() * (bonuses?.enhanceCostMul ?? 1));
  if (!meta.spendDarkMatter(cost)) return { ok: false, reason: 'energy', cost };
  const before = weapon.grade;
  weapon.enhance();
  return { ok: true, cost, promoted: weapon.grade !== before };
}

/** Is this weapon occupying a platform slot (i.e. 已部署 in 太空)? */
export function isDeployed(w, slotCount = Infinity) {
  return Number.isInteger(w.orbitSlot) && w.orbitSlot >= 0 && w.orbitSlot < slotCount;
}

/**
 * Deploy a forged weapon onto a free platform slot — the occupation of 空间.
 *
 * A forged/gacha weapon is a *unique* asset: it can hold at most one slot and
 * no two weapons may share one, so a rare weapon can never be duplicate-
 * deployed (基础装备 such as 炮塔 are repeatable and are deployed by 人才 through
 * heroAuto instead). Slots are filled lowest-first so the ring stays compact.
 *
 * @returns {{ok:true,slot:number}|{ok:false,reason:('deployed'|'noslot')}}
 */
export function deployWeapon(meta, weapon, slotCount) {
  if (isDeployed(weapon, slotCount)) return { ok: false, reason: 'deployed' };
  const used = new Set(
    (meta.weapons || [])
      .filter((x) => x !== weapon && isDeployed(x, slotCount))
      .map((x) => x.orbitSlot),
  );
  for (let i = 0; i < slotCount; i++) {
    if (!used.has(i)) {
      weapon.orbitSlot = i;
      return { ok: true, slot: i };
    }
  }
  return { ok: false, reason: 'noslot' };
}

/** Return a weapon to storage (frees its 空间 slot). */
export function unequipWeapon(weapon) {
  weapon.orbitSlot = null;
}

/**
 * Reconcile deployments after the platform capacity changed (轨道扩展 研发,
 * 空间 from 抽卡建筑/资源, or an estate cap kicking in): a weapon sitting on a
 * slot that no longer exists — or sharing a slot with another weapon — is sent
 * back to storage instead of silently contributing bonuses it cannot fire.
 *
 * @returns {number} how many weapons were changed (0 = nothing to do)
 */
export function normalizeDeployments(meta, slotCount) {
  let changed = 0;
  const seen = new Set();
  for (const w of meta.weapons || []) {
    if (!isDeployed(w, slotCount) || seen.has(w.orbitSlot)) {
      if (w.orbitSlot !== null) {
        unequipWeapon(w);
        changed++;
      }
      continue;
    }
    seen.add(w.orbitSlot);
  }
  return changed;
}

/** Aggregate *validly* equipped weapons into a bonus delta. */
export function aggregateWeapons(weapons, slotCount = Infinity) {
  const delta = {};
  for (const w of weapons) {
    if (!isDeployed(w, slotCount)) continue;
    for (const [stat, value] of Object.entries(w.currentStats())) {
      delta[stat] = (delta[stat] || 0) + value;
    }
  }
  return delta;
}