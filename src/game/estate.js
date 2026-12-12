/**
 * Estate — buildings & multi-dimensional resources drawn from the workshop.
 *
 * 抽卡产出三类成果：科技 (tech) / 建筑 (building) / 资源 (resource)。
 *
 * 建筑（可加工升级，消耗矿产）：
 *  - factory  强化工厂：降低武器强化成本、提升每级强化收益
 *  - refinery 精炼厂：全局矿产产出倍率
 *  - habitat  居住环：增加土地（建筑容量）
 *
 * 资源节点（被动产出/加成，参考真实世界维度）：
 *  - land-based:
 *    - ground_base 地面武器基地：评级越高可部署的武器装备越多
 *    - mine        矿区：矿产产出
 *  - orbital:
 *    - collector   轨道资源采集平台：矿产产出（太空维度）
 *  - social:
 *    - academy     学院：教育 → 科技研发折扣
 *    - hero_hall   英雄公会：英雄天赋 → 全局伤害/幸运加成
 *
 * 资源维度：土地 land / 矿产 minerals / 教育 education / 天赋 talent。
 *
 * v3.6.0 (研发/经济审计):
 *  - 土地 is enforced: a building draw needs a free slot, otherwise the draw is
 *    converted into minerals (`LAND_OVERFLOW_MINERALS` × 评级强度). Before,
 *    `landCapacity` was displayed but never read by anything, so 居住环 was a
 *    decorative number and the building roster was unlimited.
 *  - 增值 levels stop at MAX_UNIT_LEVEL = 1000 (= 10 promotions, i.e. any base
 *    grade reaches SSSR), so cost and power stay finite forever.
 *  - 增值 prices come from economy.softCost (exponential to the knee, flattened
 *    after it): the old pure 1.05^/1.06^ curves reached 1e21..1e25 minerals at
 *    level 1000, i.e. far above MINERAL_CAP — the SSSR promise was unreachable.
 *  - every derived dimension is capped by ESTATE_CAPS and sanitized with
 *    `finite()`: a corrupted save can no longer turn the economy into NaN.
 *  - resource nodes now start at level 1 (they used to be level-less, so
 *    `upgradeResource` wrote `r.level = undefined + 1 → NaN` on the first tap
 *    and the node's power became NaN from then on).
 */
import { GRADES, GRADE_MUL, rollGrade, gachaLuck } from './workshop.js';
import { MINERAL_CAP, finite, softCost } from './economy.js';

export const RESOURCE_DIMS = ['land', 'minerals', 'education', 'talent'];

export const BUILDING_DEFS = {
  factory: {
    name: '强化工厂', desc: '加工效率：强化成本 -3%/评级段·级，强化收益提升',
    color: '#ffb454',
  },
  refinery: {
    name: '精炼厂', desc: '精炼产能：全局矿产产出提升',
    color: '#8fa3b8',
  },
  habitat: {
    name: '居住环', desc: '居住容量：土地 +',
    color: '#4cd97b',
  },
};

export const RESOURCE_DEFS = {
  ground_base: {
    name: '地面武器基地', desc: '评级越高，可部署的武器装备越多',
    color: '#58a6ff', dim: 'land',
  },
  mine: {
    name: '矿区', desc: '持续产出矿产',
    color: '#c9a86a', dim: 'minerals',
  },
  collector: {
    name: '轨道采集平台', desc: '太空维度：持续产出矿产',
    color: '#7ec4ff', dim: 'minerals',
  },
  academy: {
    name: '学院', desc: '教育水平：科技研发折扣',
    color: '#b58cff', dim: 'education',
  },
  hero_hall: {
    name: '英雄公会', desc: '英雄天赋：全局伤害与幸运',
    color: '#ff9de2', dim: 'talent',
  },
};

export const BASE_LAND = 4; // 初始土地（建筑容量）

/** 土地用尽时，抽到的建筑折算成矿产（按评级强度）。 */
export const LAND_OVERFLOW_MINERALS = 250;

/**
 * 增值 level ceiling: 1000 levels = 10 promotions, i.e. any base grade can
 * reach SSSR and no further. Keeps both the cost curve (1.06^999 ≈ 1e26) and
 * the power curve finite forever — no Infinity can ever enter a save.
 */
export const MAX_UNIT_LEVEL = 1000;

const gradeIdx = (g) => GRADES.indexOf(g);

/** Processing levels per grade promotion (100 次增值 → 升 1 评级). */
export const LEVELS_PER_PROMOTION = 100;

/** Promoted grade after 增值/加工 levels (capped at SSSR). */
export function unitGrade(u) {
  const promoted = Math.floor(((u.level || 1) - 1) / LEVELS_PER_PROMOTION);
  const idx = Math.min(GRADES.length - 1, GRADES.indexOf(u.grade) + promoted);
  return GRADES[Math.max(0, idx)];
}

/** Grade-ratio multiplier from promotion (SSSR-cap aware). */
function promotionRatio(u) {
  const base = GRADE_MUL[u.grade];
  const now = GRADE_MUL[unitGrade(u)];
  if (!base || !now) return 1;
  return now / base;
}

/** Effective power of a resource node after 增值 levels + promotion. */
export function resourcePower(r) {
  const lv = Math.min(MAX_UNIT_LEVEL, r.level || 1);
  return finite(r.power, 1) * (1 + 0.25 * (lv - 1)) * promotionRatio(r);
}

/**
 * Mineral cost to 增值 a resource node.
 * softCost: ×1.05 per level up to the knee, then flattened — a pure 1.05^999
 * curve (≈1e21) is unpayable under MINERAL_CAP, so the SSSR promise of
 * MAX_UNIT_LEVEL could never actually be reached.
 */
export function resourceUpgradeCost(r) {
  const lv = Math.min(MAX_UNIT_LEVEL, finite(r.level, 1));
  return softCost(60 * finite(r.power, 1), 1.05, lv - 1);
}

/** 增值 a resource node. Returns { ok, reason }. */
export function upgradeResource(meta, r) {
  const cost = resourceUpgradeCost(r);
  if (!(meta.res.minerals >= cost)) return { ok: false, reason: 'minerals', cost };
  meta.res.minerals -= cost;
  r.level = Math.min(MAX_UNIT_LEVEL, (r.level || 1) + 1);
  bumpEstate(meta);
  return { ok: true, cost };
}

/**
 * Roll a building or resource drop (grade from the shared rarity table).
 *
 * Buildings occupy 土地 (land): the roster is capped by `landCapacity`, so the
 * 居住环 building is a real lever instead of a decorative number. When the land
 * is full, the draw is converted into minerals and `drop` is null with
 * `overflow` set to the granted amount.
 */
export function pullEstate(meta, kind, rng = Math.random) {
  const grade = rollGrade(rng, gachaLuck(meta));
  const power = 1 + gradeIdx(grade); // 1..10 by grade
  if (kind === 'building') {
    if (landFree(meta) <= 0) {
      const minerals = Math.ceil(LAND_OVERFLOW_MINERALS * power);
      meta.res.minerals = Math.min(MINERAL_CAP, meta.res.minerals + minerals);
      return { kind: 'building', drop: null, overflow: minerals, grade };
    }
    const keys = Object.keys(BUILDING_DEFS);
    const id = keys[Math.floor(rng() * keys.length)];
    const def = BUILDING_DEFS[id];
    const b = {
      id: `b_${meta.buildings.length}_${Date.now()}_${Math.floor(rng() * 1e6)}`,
      kind: id, name: def.name, grade, level: 1, power,
    };
    meta.buildings.push(b);
    bumpEstate(meta);
    return { kind: 'building', drop: b, overflow: 0 };
  }
  const keys = Object.keys(RESOURCE_DEFS);
  const id = keys[Math.floor(rng() * keys.length)];
  const def = RESOURCE_DEFS[id];
  const r = {
    id: `r_${meta.resources.length}_${Date.now()}_${Math.floor(rng() * 1e6)}`,
    kind: id, name: def.name, grade, power, level: 1,
  };
  meta.resources.push(r);
  bumpEstate(meta);
  return { kind: 'resource', drop: r, overflow: 0 };
}

/** Free 土地 (building slots) = capacity − buildings already standing. */
export function landFree(meta) {
  return Math.max(0, Math.floor(landCapacity(meta)) - (meta.buildings || []).length);
}

/**
 * Building 增值 cost in minerals.
 * softCost (knee 40, tail 0.25): 1.06^999 ≈ 2.4e25 is unpayable under
 * MINERAL_CAP, so the flattened tail is what makes MAX_UNIT_LEVEL (= 10 评级
 * promotions, i.e. any base grade reaching SSSR) actually attainable.
 */
export function buildingUpgradeCost(b) {
  const lv = Math.min(MAX_UNIT_LEVEL, finite(b.level, 1));
  return softCost(80 * finite(b.power, 1), 1.06, lv - 1);
}

/** 增值 a building (mineral-funded level up). Returns { ok, reason }. */
export function upgradeBuilding(meta, b) {
  const cost = buildingUpgradeCost(b);
  if (!(meta.res.minerals >= cost)) return { ok: false, reason: 'minerals', cost };
  meta.res.minerals -= cost;
  b.level = Math.min(MAX_UNIT_LEVEL, (b.level || 1) + 1);
  bumpEstate(meta);
  return { ok: true, cost };
}

/** Caps on estate-derived modifiers: no single dimension may run away. */
export const ESTATE_CAPS = {
  landBonus: 100, // → at most 104 standing buildings
  mineralMul: 5, // → at most ×5 refined output
  mineralIncome: 1e7, // per second, absolute ceiling
  equipSlotsBonus: 12, // → 空间 from orbital nodes stays a meaningful path
  groundPadsBonus: 36, // → 土地 from ground bases: 30 + 36 = 66 standing turrets
  talentDamage: 1, // → +100% global damage from 英雄公会
};

/**
 * 地面阵地 (ground pads) — the 土地 a *basic* equipment deployment occupies.
 * 人才 may deploy the same basic turret repeatedly, so the field is limited by
 * pads rather than by uniqueness: BASE_GROUND_PADS + 地面武器基地 bonus, and the
 * auto-deploy loop never exceeds it (see heroAuto.autoDeploy).
 */
export const BASE_GROUND_PADS = 30;

export function groundSlots(meta) {
  return BASE_GROUND_PADS + Math.min(ESTATE_CAPS.groundPadsBonus, finite(estateBonuses(meta).groundPadsBonus, 0));
}

/**
 * Derived estate bonuses merged into computeBonuses:
 * land capacity (建筑用地), ground pads (地面阵地), orbital space (空间),
 * mineral income, tech discount, talent multipliers, factory modifiers.
 *
 * v3.6.0: every dimension is capped (ESTATE_CAPS) and every input is passed
 * through `finite()`, so a corrupted save (null/NaN/Infinity fields) can never
 * turn the economy into NaN — the old code multiplied whatever it found.
 *
 * v3.6.0 deployment footprint: the two capacity dimensions were split so they
 * match where equipment actually stands — 地面武器基地 (a *ground* node) adds
 * 地面阵地 pads, 轨道采集平台 (a *space* node) adds 空间 slots. Before, the
 * ground base fed the orbital slot count, which made the 地面/太空 distinction
 * meaningless and let one card type cap-size both dimensions.
 */
export function computeEstateBonuses(meta) {
  const b = {
    landBonus: 0,
    mineralIncome: 0,
    mineralMul: 1,
    techDiscount: 0,
    talentDamage: 0,
    talentLuck: 0,
    equipSlotsBonus: 0, // 空间 (orbital platforms)
    groundPadsBonus: 0, // 土地 (ground turret pads)
    enhanceCostMul: 1, // <1 = cheaper
    enhancePower: 0,   // extra stat gain per enhancement level
  };

  for (const h of meta.buildings || []) {
    const lv = Math.min(MAX_UNIT_LEVEL, finite(h.level, 1));
    const p = finite(h.power, 1) * lv * promotionRatio(h);
    switch (h.kind) {
      case 'habitat':
        b.landBonus += 2 * finite(h.power, 1) * Math.ceil(lv / 2);
        break;
      case 'refinery':
        b.mineralMul += 0.15 * p * 0.1;
        break;
      case 'factory':
        b.enhanceCostMul = Math.max(0.5, b.enhanceCostMul - 0.01 * p);
        b.enhancePower += 0.002 * p;
        break;
    }
  }

  for (const r of meta.resources || []) {
    const p = resourcePower(r); // includes 增值 + promotion
    switch (r.kind) {
      case 'ground_base':
        // 地面维度：每个评级点提供一块 地面阵地（人才可重复部署基础装备的容量）。
        b.groundPadsBonus += Math.round(p);
        break;
      case 'mine':
        b.mineralIncome += 2 * p;
        break;
      case 'collector':
        // 太空维度：矿产产出 + 少量 空间（轨道平台位）。
        b.mineralIncome += 1.2 * p;
        b.equipSlotsBonus += Math.round(p / 2);
        break;
      case 'academy': {
        const edu = p; // education points
        b.techDiscount = Math.min(0.3, b.techDiscount + edu * 0.01);
        break;
      }
      case 'hero_hall':
        b.talentDamage += 0.01 * p;
        b.talentLuck += 0.005 * p;
        break;
    }
  }

  // Education also widens land slightly (real-world: educated workforce).
  b.landBonus += Math.floor(b.techDiscount * 10);
  b.mineralIncome *= b.mineralMul;

  // Hard ceilings — the economy stays finite and comparable across dimensions.
  b.landBonus = Math.min(ESTATE_CAPS.landBonus, finite(b.landBonus, 0));
  b.mineralMul = Math.min(ESTATE_CAPS.mineralMul, finite(b.mineralMul, 1));
  b.mineralIncome = Math.min(ESTATE_CAPS.mineralIncome, finite(b.mineralIncome, 0));
  b.equipSlotsBonus = Math.min(ESTATE_CAPS.equipSlotsBonus, finite(b.equipSlotsBonus, 0));
  b.groundPadsBonus = Math.min(ESTATE_CAPS.groundPadsBonus, finite(b.groundPadsBonus, 0));
  b.talentDamage = Math.min(ESTATE_CAPS.talentDamage, finite(b.talentDamage, 0));
  b.talentLuck = finite(b.talentLuck, 0);
  b.techDiscount = finite(b.techDiscount, 0);
  b.enhanceCostMul = finite(b.enhanceCostMul, 1);
  b.enhancePower = Math.min(0.09, finite(b.enhancePower, 0)); // ≤ +9%/级 on top of 1%
  return b;
}

/** Bump the estate cache version after any building/resource change. */
export function bumpEstate(meta) {
  meta.estateVersion = (meta.estateVersion || 0) + 1;
}

/**
 * Cached estate bonuses. The game loop calls this every frame via
 * tickEstate, so we memoize on a cheap structural signature (counts + levels)
 * and recompute only when the estate actually changes — direct mutations
 * (push/level) are detected automatically, no manual invalidation needed.
 *
 * CONTRACT: the returned object is shared and read-only. Callers that want to
 * scale a value (heroes' buildingMul) must copy it first — see computeBonuses.
 */
export function estateBonuses(meta) {
  const b = meta.buildings || [];
  const r = meta.resources || [];
  let sig = b.length * 8191 + r.length * 31;
  for (const u of b) sig += (u.level || 1) * 7;
  for (const u of r) sig += (u.level || 1) * 13;
  if (meta._estateCache && meta._estateSig === sig) return meta._estateCache;
  const bonuses = computeEstateBonuses(meta);
  meta._estateCache = bonuses;
  meta._estateSig = sig;
  return bonuses;
}

/** Land capacity = base + estate bonus. */
export function landCapacity(meta) {
  return BASE_LAND + estateBonuses(meta).landBonus;
}

/**
 * Passive resource tick: minerals accrue per second.
 *
 * @param {object} meta game meta state
 * @param {number} dt seconds
 * @param {number} [income] hero-scaled mineral income from computeBonuses;
 *        falls back to the raw estate income when omitted.
 */
export function tickEstate(meta, dt, income) {
  const rate = income !== undefined ? income : estateBonuses(meta).mineralIncome;
  const step = finite(rate, 0) * finite(dt, 0);
  if (step > 0) {
    meta.res.minerals = Math.min(MINERAL_CAP, finite(meta.res.minerals, 0) + step);
  } else {
    meta.res.minerals = finite(meta.res.minerals, 0);
  }
}