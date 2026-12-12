import { fmt } from '../utils/num.js';

/**
 * Projectile — a shot traveling from turret to target.
 * Types:
 *  - 'pulse': fast tracer, direct damage on arrival (hitscan-ish with travel time)
 *  - 'missile': slower homing warhead with splash (added in a later iteration)
 * Pure logic; rendering lives in render/projectiles.js.
 */
let nextId = 1;

export class Projectile {
  constructor(x, y, target, opts = {}) {
    this.id = nextId++;
    this.x = x;
    this.y = y;
    this.target = target; // Enemy reference (may die mid-flight)
    this.speed = opts.speed ?? 620;
    this.damage = opts.damage ?? 10;
    this.kind = opts.kind ?? 'pulse';
    this.splash = opts.splash ?? 0;
    this.dead = false;
    this.trail = []; // recent positions for rendering
    this.maxTrail = 6;
  }

  update(dt, world) {
    if (this.dead) return;

    // Record trail before moving.
    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > this.maxTrail) this.trail.shift();

    const tx = this.target.x;
    const ty = this.target.y;
    const dx = tx - this.x;
    const dy = ty - this.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= this.speed * dt + (this.target.radius || 6)) {
      this.impact(world);
      return;
    }
    this.x += (dx / dist) * this.speed * dt;
    this.y += (dy / dist) * this.speed * dt;
  }

  impact(world) {
    this.dead = true;
    if (this.target && !this.target.dead) {
      const killed = this.target.hit(this.damage);
      if (!killed && world.ps) {
        world.ps.floatText(this.target.x, this.target.y - this.target.radius - 4,
          `-${fmt(Math.round(this.damage))}`, '#cfe3ff');
      }
      if (killed) world.onKill(this.target);
    }
    // Splash damage (missiles) — neighbors of the impact point.
    if (this.splash > 0) {
      for (const e of world.enemies) {
        if (e === this.target || e.dead) continue;
        const d = Math.hypot(e.x - this.x, e.y - this.y);
        if (d <= this.splash) {
          const killed = e.hit(this.damage * 0.5);
          if (killed) world.onKill(e);
        }
      }
    }
  }
}