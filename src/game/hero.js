/**
 * Hero — 人才系统: gacha-drawn personnel who automatically manage the
 * estate, command platforms/mechs and (at high authority) even pull the
 * workshop gacha themselves.
 *
 * 权限（authority）由评级决定（F=1 … SSSR=10），权限越高分工越自动：
 *  - 任意人才：参与建筑自动化管理（建筑产出加成）
 *  - 权限 ≥3：自动增值建筑（消耗矿产升级最低级建筑）
 *  - 权限 ≥4：自主指挥发射平台（轨道武器平台射速加成）
 *  - 权限 ≥5：自主调用资源修复地球护盾（矿产→护盾）
 *  - 权限 ≥6：自主指挥机甲编队（无人机射速加成）
 *  - 权限 ≥8：自主在创意工坊抽卡（保留储备后自动抽取）
 *
 * 自动化速度随等级/评级提升：automation = 1 + authority × 0.5。
 */
import { GRADES, rollGrade, gachaLuck } from './workshop.js';
import { finite, softCost } from './economy.js';

export const HERO_ROLES = {
  engineer: { name: '工程师', desc: '建筑管理特化', color: '#ffb454' },
  marshal: { name: '指挥官', desc: '平台/机甲指挥特化', color: '#58a6ff' },
  steward: { name: '政务官', desc: '资源调度特化', color: '#4cd97b' },
  oracle: { name: '先知', desc: '工坊研发特化', color: '#b58cff' },
};

const HERO_SURNAMES = ['林', '沈', '陆', '顾', '韩', '苏', '秦', '叶', '程', '唐', '萧', '云'];
const HERO_GIVEN = ['战穹', '星阑', '听澜', '枕戈', '望舒', '破军', '文渊', '惊鸿', '守拙', '临光', '听雪', '沐锋'];

const gradeIdx = (g) => GRADES.indexOf(g);

let nextHeroId = 1;

export const CULTIVATIONS_PER_PROMOTION = 100; // 培养一百次 → 升 1 评级

export class Hero {
  constructor({ name, role, grade }) {
    this.id = nextHeroId++;
    this.name = name;
    this.role = role;
    this.baseGrade = grade;      // grade at 0 cultivations
    this.cultivations = 0;       // 培养次数 (dark-matter investment)
    this.workDone = 0;           // automated actions performed
  }

  /** Promoted grade after cultivations (capped at SSSR). */
  get grade() {
    const promoted = Math.floor(this.cultivations / CULTIVATIONS_PER_PROMOTION);
    const idx = Math.min(GRADES.length - 1, gradeIdx(this.baseGrade) + promoted);
    return GRADES[idx];
  }

  /** Personal level: automation work + cultivation investment. */
  get level() {
    return 1 + Math.floor(finite(this.workDone, 0) / 25) + finite(this.cultivations, 0);
  }

  /** Authority 1..10 from promoted grade. */
  get authority() {
    return gradeIdx(this.grade) + 1;
  }

  /** Automation speed multiplier: higher grade → faster autonomous actions. */
  get automation() {
    return 1 + this.authority * 0.5;
  }

  /** Dark-matter cost of the next 培养 (flattened tail: see economy.softCost). */
  cultivateCost() {
    return softCost(40, 1.03, finite(this.cultivations, 0), 60, 0.5);
  }

  serialize() {
    return {
      name: this.name, role: this.role, grade: this.baseGrade,
      cultivations: finite(this.cultivations, 0), workDone: finite(this.workDone, 0),
      starter: this.starter || false,
    };
  }

  static fromSerialized(d) {
    const grade = GRADES.includes(d.grade) ? d.grade : 'f';
    const role = HERO_ROLES[d.role] ? d.role : 'engineer';
    const h = new Hero({ name: d.name || '无名者', role, grade });
    h.cultivations = Math.max(0, finite(d.cultivations, 0));
    h.workDone = Math.max(0, finite(d.workDone, 0));
    h.starter = d.starter || false;
    return h;
  }
}

/** Try to 培养 a hero with dark matter. Returns { ok, promoted, reason }. */
export function cultivateHero(meta, hero) {
  const cost = hero.cultivateCost();
  if (!meta.spendDarkMatter(cost)) return { ok: false, reason: 'energy', cost };
  const before = hero.grade;
  hero.cultivations += 1;
  return { ok: true, cost, promoted: hero.grade !== before };
}

/** Draw a hero (grade from the shared rarity table, luck from gachaLuck). */
export function pullHero(meta, rng = Math.random) {
  const grade = rollGrade(rng, gachaLuck(meta));
  const roles = Object.keys(HERO_ROLES);
  const role = roles[Math.floor(rng() * roles.length)];
  const name =
    HERO_SURNAMES[Math.floor(rng() * HERO_SURNAMES.length)] +
    HERO_GIVEN[Math.floor(rng() * HERO_GIVEN.length)];
  const hero = new Hero({ name, role, grade });
  meta.heroes.push(hero);
  return hero;
}

/**
 * Passive hero bonuses merged into computeBonuses:
 * building output, platform (发射平台) rate, mech (无人机) rate.
 *
 * v3.6.0: the three command multipliers are capped (HERO_CAPS). They used to
 * grow without bound — a cultivated hero at level 1000 pushed buildingMul past
 * ×20, and because computeBonuses wrote the product back into the *shared*
 * estate cache, the mineral income compounded every frame.
 */
export const HERO_CAPS = { buildingMul: 4, platformRateMul: 3, mechRateMul: 3 };

export function computeHeroBonuses(meta) {
  const b = { buildingMul: 1, platformRateMul: 1, mechRateMul: 1 };
  for (const h of meta.heroes || []) {
    const a = finite(h.authority, 1);
    const lv = 1 + 0.1 * (finite(h.level, 1) - 1);
    // Everyone contributes to estate management.
    b.buildingMul += 0.02 * a * lv;
    // 发射平台指挥（权限 ≥4）
    if (a >= 4) b.platformRateMul += 0.03 * (a - 3) * lv * (h.role === 'marshal' ? 1.5 : 1);
    // 机甲编队指挥（权限 ≥6）
    if (a >= 6) b.mechRateMul += 0.04 * (a - 5) * lv * (h.role === 'marshal' ? 1.5 : 1);
  }
  b.buildingMul = Math.min(HERO_CAPS.buildingMul, b.buildingMul);
  b.platformRateMul = Math.min(HERO_CAPS.platformRateMul, b.platformRateMul);
  b.mechRateMul = Math.min(HERO_CAPS.mechRateMul, b.mechRateMul);
  return b;
}