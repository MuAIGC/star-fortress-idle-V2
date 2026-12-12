/**
 * HeroManager — executes hero-driven automation. Higher authority → more
 * autonomous powers and faster cadence (automation multiplies tick speed).
 *
 * Autonomous actions:
 *  - 自动增值 (auth ≥3): spends minerals to level the cheapest building.
 *  - 资源修盾 (auth ≥5): spends minerals to repair Earth's shield.
 *  - 自动抽卡 (auth ≥8 + master switch): pulls the workshop while keeping
 *    a 3× cost reserve.
 * Heroes gain personal levels from work (1 level / 25 tasks), which raises
 * their bonuses — automation begets more automation.
 */
import { buildingUpgradeCost, upgradeBuilding, BASE_GROUND_PADS } from './estate.js';
import { gachaCost, tryPull } from './workshop.js';
import { TURRET_TYPES } from './turret.js';
import { finite } from './economy.js';
import { fmt } from '../utils/num.js';

const WORK_PER_LEVEL = 25;
const SHIELD_COST = 40;   // minerals per repair tick
const SHIELD_GAIN_BASE = 6;
const GACHA_RESERVE = 3;  // keep 3× cost in reserve

export class HeroManager {
  constructor() {
    this.timers = { deploy: 4, process: 8, shield: 8, gacha: 20 };
  }

  /** Best (highest automation) hero meeting an authority threshold. */
  static best(meta, minAuth) {
    let best = null;
    for (const h of meta.heroes) {
      if (h.authority < minAuth) continue;
      if (!best || h.automation > best.automation) best = h;
    }
    return best;
  }

  static levelUp(hero) {
    hero.workDone += 1; // level derives from workDone + cultivations
  }

  /**
   * Tick automation. ctx: { world, onMetaChanged } — returns action log
   * strings for UI toasts.
   */
  tick(meta, dt, ctx) {
    const actions = [];
    if (meta.heroes.length === 0) return actions;

    // --- 自动部署炮塔（权限 ≥2，取代手动部署） ---
    const builder = HeroManager.best(meta, 2);
    if (builder && ctx.world && !ctx.world.gameOver) {
      this.timers.deploy -= dt * builder.automation;
      if (this.timers.deploy <= 0) {
        this.timers.deploy = 6;
        const msg = this.autoDeploy(meta, ctx.world, Math.random, builder);
        if (msg) {
          HeroManager.levelUp(builder);
          actions.push(msg);
          ctx.onMetaChanged?.();
        }
      }
    }

    // --- 自动增值 ---
    const proc = HeroManager.best(meta, 3);
    if (proc) {
      this.timers.process -= dt * proc.automation;
      if (this.timers.process <= 0) {
        this.timers.process = 25;
        const msg = this.autoProcess(meta);
        if (msg) {
          HeroManager.levelUp(proc);
          actions.push(msg);
          ctx.onMetaChanged?.();
        }
      }
    }

    // --- 资源修盾 ---
    const shielder = HeroManager.best(meta, 5);
    if (shielder && ctx.world && !ctx.world.gameOver) {
      this.timers.shield -= dt * shielder.automation;
      if (this.timers.shield <= 0) {
        this.timers.shield = 20;
        const msg = this.autoShield(meta, ctx.world, shielder);
        if (msg) {
          HeroManager.levelUp(shielder);
          actions.push(msg);
        }
      }
    }

    // --- 自动抽卡 ---
    const oracle = HeroManager.best(meta, 8);
    if (oracle && meta.autoGacha) {
      this.timers.gacha -= dt * oracle.automation;
      if (this.timers.gacha <= 0) {
        this.timers.gacha = 60;
        this._oracle = oracle;
        const msg = this.autoGacha(meta);
        if (msg) {
          HeroManager.levelUp(oracle);
          actions.push(msg);
          ctx.onMetaChanged?.();
        }
      }
    }

    return actions;
  }

  /**
   * Auto-deploy turrets (replaces manual placement). Heroes pick a type by
   * wave maturity and a free orbit slot; respects energy and a field cap.
   *
   * v3.6.0: 基础装备 is repeatable — 人才 may deploy the same turret type over
   * and over — so the bound is 土地 (ground pads), not uniqueness. Every standing
   * turret occupies one pad; 地面武器基地 draws widen the pool.
   */
  autoDeploy(meta, world, rng = Math.random, builder = null) {
    // Economy guardrails: scale the field with the wave, never exceed the pads
    // the estate owns, and keep an energy reserve so the player can still
    // afford manual upgrades instead of auto-deploy draining every drop.
    const pads = finite(world.bonuses?.groundSlots, BASE_GROUND_PADS);
    const maxTurrets = Math.min(pads, 6 + Math.floor(world.wave * 1.2));
    if (world.turrets.length >= maxTurrets) return null;
    const reserve = 15 + world.wave; // small buffer left for upgrades
    const wave = world.wave;
    const types =
      wave >= 6 ? ['pulse', 'pulse', 'pulse', 'pulse', 'pulse', 'missile', 'missile', 'missile', 'arc', 'arc']
      : wave >= 4 ? ['pulse', 'pulse', 'pulse', 'pulse', 'pulse', 'pulse', 'missile', 'missile']
      : ['pulse'];
    let built = 0;
    let lastName = '';
    // Build several turrets per tick while energy (minus reserve) allows, so
    // a rich economy scales the defense instead of dribbling one per tick.
    for (let attempt = 0; attempt < 8 && built < 3; attempt++) {
      if (world.turrets.length >= maxTurrets) break;
      const type = types[Math.floor(rng() * types.length)];
      const spec = TURRET_TYPES[type];
      if (world.energy < spec.cost + reserve) break;
      const angle = rng() * Math.PI * 2;
      const radius = rng() < 0.5 ? 200 : 320; // snapSlot picks the nearer ring
      const res = world.tryBuild(type, Math.cos(angle) * radius, Math.sin(angle) * radius);
      if (res.ok) {
        built++;
        lastName = spec.name;
      }
    }
    if (built > 0) {
      if (builder) builder.lastAction = Date.now();
      return `【部署】人才自动部署了${built} 座${lastName}（保留⚡储备）`;
    }
    return null;
  }

  /** Process the cheapest affordable building. */
  autoProcess(meta) {
    let target = null;
    let bestCost = Infinity;
    for (const b of meta.buildings) {
      const cost = buildingUpgradeCost(b);
      if (cost < bestCost) {
        bestCost = cost;
        target = b;
      }
    }
    if (!target || meta.res.minerals < bestCost) return null;
    const res = upgradeBuilding(meta, target);
    if (!res.ok) return null;
    target.lastAction = Date.now();
    return `【${target.name}】被自动增值至 Lv.${target.level}`;
  }

  /** Spend minerals to repair the shield (authority-scaled gain). */
  autoShield(meta, world, hero) {
    if (world.shield >= world.maxShield) return null;
    if (meta.res.minerals < SHIELD_COST) return null;
    meta.res.minerals -= SHIELD_COST;
    const gain = SHIELD_GAIN_BASE + hero.authority;
    world.repairShield(gain);
    hero.lastAction = Date.now();
    return `【${hero.name}】调用资源修复护盾 +${gain}`;
  }

  /** Auto-pull the workshop while keeping a reserve. */
  autoGacha(meta) {
    const cost = gachaCost(meta);
    if (meta.darkMatter < cost * GACHA_RESERVE) return null;
    const res = tryPull(meta);
    if (!res.ok) return null;
    if (this._oracle) this._oracle.lastAction = Date.now();
    // 土地已满时建筑抽被折算成矿产：res.drop 为 null，不能当对象读。
    if (!res.drop) return `工坊自动抽取 → 土地已满，折算 ⛏+${fmt(res.overflow)}`;
    const label = { building: '建筑', resource: '资源', hero: '人才', weapon: '稀有装备' }[res.estateKind] || '科技';
    return `工坊自动抽取 →【${label}·${res.drop.name}】${res.drop.grade.toUpperCase()}`;
  }
}