/**
 * OrbitalPlatform — a forged weapon mounted on an orbital weapons platform.
 * Platforms live on a wide ring (radius 430), evenly spread by slot index.
 *
 * Combat: platforms auto-engage the threat-nearest-to-Earth enemy in range
 * (same doctrine as turrets) firing grade-scaled bolts. Attack-type weapons
 * hit twice as hard; all types still contribute their global stat bonuses
 * (aggregated separately in weapon.js).
 */
import { Projectile } from './projectile.js';
import { GRADE_MUL } from './workshop.js';

export const ORBITAL_RADIUS = 430;
const ORBITAL_RANGE = 560;
const ORBITAL_COOLDOWN = 1.4;

export class OrbitalPlatform {
  constructor(slot, total, weapon) {
    this.slot = slot;
    this.total = total;
    this.weapon = weapon;
    this.cooldownLeft = 0;
    this.recompute();
  }

  recompute() {
    const angle = (Math.PI * 2 * this.slot) / this.total - Math.PI / 2;
    this.x = Math.cos(angle) * ORBITAL_RADIUS;
    this.y = Math.sin(angle) * ORBITAL_RADIUS;
    this.angle = angle;
  }

  /** Damage scales with grade multiplier and enhancement level. */
  get damage() {
    const gradeMul = GRADE_MUL[this.weapon.grade];
    const typeMul = this.weapon.type === 'attack' ? 2 : 1;
    return 8 * gradeMul * typeMul * (1 + this.weapon.enhancements * 0.01);
  }

  update(dt, world) {
    this.cooldownLeft = Math.max(0, this.cooldownLeft - dt);
    if (this.cooldownLeft > 0) return;

    // Threat-first targeting: enemy closest to Earth within range.
    let target = null;
    let bestThreat = Infinity;
    const rangeSq = ORBITAL_RANGE * ORBITAL_RANGE;
    for (const e of world.enemies) {
      if (e.dead) continue;
      const d2 = (e.x - this.x) ** 2 + (e.y - this.y) ** 2;
      if (d2 > rangeSq) continue;
      const threat = e.distToEarth;
      if (threat < bestThreat) {
        bestThreat = threat;
        target = e;
      }
    }
    if (!target) return;

    this.cooldownLeft = ORBITAL_COOLDOWN * (world.bonuses?.cooldownMul ?? 1) / (world.bonuses?.platformRateMul ?? 1);
    world.emit('shot', { kind: 'orbital' });
    world.projectiles.push(new Projectile(this.x, this.y, target, {
      speed: 520,
      damage: this.damage,
      kind: 'orbital',
    }));
  }
}