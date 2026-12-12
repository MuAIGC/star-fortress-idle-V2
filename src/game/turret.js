/**
 * Turret — an orbital defense platform fixed on a ring around Earth.
 *
 * Enhanced shooting logic:
 *  - Target selection: the enemy CLOSEST TO EARTH within range (threat-first),
 *    not merely the first one acquired.
 *  - Lead targeting: aims at the enemy's predicted future position based on
 *    its velocity and projectile speed.
 *  - Turret rotation: the barrel turns toward the aim point at a limited
 *    angular speed; it only fires when roughly aligned.
 *  - Independent cooldown per turret.
 */
import { Projectile } from './projectile.js';
import { fmt } from '../utils/num.js';

let nextId = 1;

export const TURRET_TYPES = {
  pulse: {
    name: '脉冲炮',
    hint: '射速快 · 廉价泛用',
    range: 460,
    cooldown: 0.55,
    damage: 9,
    projectileSpeed: 640,
    turnSpeed: 6, // rad/s
    cost: 40,
    color: '#58a6ff',
  },
  missile: {
    name: '导弹舱',
    hint: '远程跟踪 · 溅射重击',
    range: 640,
    cooldown: 2.2,
    damage: 34,
    projectileSpeed: 300,
    turnSpeed: 3,
    splash: 90,
    cost: 110,
    color: '#ffb454',
  },
  arc: {
    name: '磁暴塔',
    hint: '链式闪电 · 近防扫场',
    range: 260,
    cooldown: 0.9,
    damage: 14,
    chain: 3, // targets zapped per shot, damage decays 30% per jump
    cost: 90,
    color: '#b58cff',
  },
};

export class Turret {
  constructor(orbitRadius, angle, type = 'pulse') {
    this.id = nextId++;
    this.type = type;
    this.spec = TURRET_TYPES[type];
    this.orbitRadius = orbitRadius;
    this.orbitAngle = angle;
    this.x = Math.cos(angle) * orbitRadius;
    this.y = Math.sin(angle) * orbitRadius;
    this.barrelAngle = angle + Math.PI; // start facing Earth
    this.cooldownLeft = 0;
    this.target = null;
    this.level = 1;
    this.invested = this.spec.cost; // energy sunk (build + upgrades)
  }

  static get MAX_LEVEL() {
    return 5;
  }

  /** Upgrade cost for going from `level` to level+1. */
  upgradeCost() {
    return Math.round(this.spec.cost * (0.6 + 0.45 * this.level));
  }

  /** Refund when sold: 60% of total energy invested. */
  get sellValue() {
    return Math.floor(this.invested * 0.6);
  }

  /** Damage multiplier from level (also applied to range). */
  get powerMul() {
    return 1 + (this.level - 1) * 0.35;
  }

  get rangeMul() {
    return 1 + (this.level - 1) * 0.06;
  }

  /** Threat-first targeting: enemy nearest to Earth (not to turret). */
  acquireTarget(enemies) {
    let best = null;
    let bestScore = Infinity;
    const range = this.spec.range * this.rangeMul;
    const rangeSq = range * range;
    for (const e of enemies) {
      if (e.dead) continue;
      const dx = e.x - this.x;
      const dy = e.y - this.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > rangeSq) continue;
      // Threat score = distance to Earth; tiebreak by distance to turret.
      const threat = e.distToEarth;
      if (threat < bestScore || (threat === bestScore && d2 < bestScore)) {
        bestScore = threat;
        best = e;
      }
    }
    return best;
  }

  /** Predict where the enemy will be when our shot arrives. */
  static leadPoint(turret, enemy, projectileSpeed) {
    const dx = enemy.x - turret.x;
    const dy = enemy.y - turret.y;
    const dist = Math.hypot(dx, dy) || 1;
    const t = dist / projectileSpeed;
    // Enemy velocity ≈ direction toward Earth (drift term is negligible for lead).
    const edx = -enemy.x;
    const edy = -enemy.y;
    const elen = Math.hypot(edx, edy) || 1;
    const vx = (edx / elen) * enemy.speed;
    const vy = (edy / elen) * enemy.speed;
    return { x: enemy.x + vx * t, y: enemy.y + vy * t };
  }

  update(dt, world) {
    this.cooldownLeft = Math.max(0, this.cooldownLeft - dt);

    const target = this.acquireTarget(world.enemies);
    this.target = target;
    if (!target) return;

    // Aim with lead prediction (instant-hit weapons aim directly).
    const projSpeed = this.spec.projectileSpeed ?? 1e6;
    const aim = Turret.leadPoint(this, target, projSpeed);
    const want = Math.atan2(aim.y - this.y, aim.x - this.x);
    // Rotate barrel toward aim (shortest arc).
    let diff = want - this.barrelAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const maxTurn = this.spec.turnSpeed * dt;
    this.barrelAngle += Math.max(-maxTurn, Math.min(maxTurn, diff));

    // Fire when aligned and ready.
    if (this.cooldownLeft <= 0 && Math.abs(diff) < 0.2) {
      this.cooldownLeft = this.spec.cooldown * (world.bonuses?.cooldownMul ?? 1);
      const dmg = this.spec.damage * this.powerMul * (world.bonuses?.damageMul ?? 1);
      if (this.type === 'arc') {
        world.emit('shot', { kind: 'arc' });
        this.fireArc(world, dmg);
      } else {
        world.emit('shot', { kind: this.type });
        world.projectiles.push(
          new Projectile(this.x, this.y, target, {
            speed: this.spec.projectileSpeed,
            damage: dmg,
            kind: this.type,
            splash: this.spec.splash ?? 0,
          }),
        );
      }
    }
  }

  /** Chain lightning: zap up to `chain` enemies, damage decays per jump. */
  fireArc(world, damage) {
    const rangeSq = this.spec.range * this.spec.range;
    const hitSet = [];
    // Seed with current target, then jump to nearest un-hit enemy in range.
    let origin = { x: this.x, y: this.y };
    let dmg = damage;
    for (let jump = 0; jump < (this.spec.chain ?? 1); jump++) {
      let best = null;
      let bestD2 = Infinity;
      for (const e of world.enemies) {
        if (e.dead || hitSet.includes(e)) continue;
        const dx = e.x - origin.x;
        const dy = e.y - origin.y;
        const d2 = dx * dx + dy * dy;
        if (d2 <= rangeSq && d2 < bestD2) {
          bestD2 = d2;
          best = e;
        }
      }
      if (!best) break;
      hitSet.push(best);
      world.effects.push({
        kind: 'arc',
        from: { x: origin.x, y: origin.y },
        to: { x: best.x, y: best.y },
        life: 0.18,
        maxLife: 0.18,
      });
      const killed = best.hit(dmg);
      if (!killed && world.ps) {
        world.ps.floatText(best.x, best.y - best.radius - 4,
          `-${fmt(Math.round(dmg))}`, '#d9c6ff');
      }
      if (killed) world.onKill(best);
      origin = best;
      dmg *= 0.7; // decay per jump
    }
  }
}