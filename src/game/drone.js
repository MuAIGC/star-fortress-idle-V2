/**
 * Drone — a wingman that patrols the starfield in formation and engages
 * nearby threats. Unlocked and scaled by the 无人机计划 tech; formation and
 * style choices come from 编队学 / 机体涂装 techs.
 */
import { Projectile } from './projectile.js';

export const FORMATIONS = {
  ring: { name: '环形卫戍', desc: '均匀环绕地球公转' },
  wedge: { name: '楔形突击', desc: 'V 形编队压向威胁方向' },
  patrol: { name: '远空巡游', desc: '两群无人机在远空对向巡逻' },
};

export const STYLES = {
  standard: { name: '标准机体', color: '#7ec4ff' },
  stealth: { name: '幽影涂装', color: '#8892a6' },
  prism: { name: '棱光涂装', color: '#ff9de2' },
};

const RING_RADIUS = 620;
const PATROL_RADIUS = 1150;
const WEDGE_LEAD_RADIUS = 700;
const DRONE_RANGE = 340;
const DRONE_COOLDOWN = 0.8;
const ORBIT_SPEED = 0.12; // rad/s around Earth

let nextId = 1;

export class Drone {
  constructor(index, total, formation) {
    this.id = nextId++;
    this.index = index;
    this.total = total;
    this.formation = formation;
    this.phase = (Math.PI * 2 * index) / Math.max(1, total);
    this.x = 0;
    this.y = 0;
    this.angle = 0; // facing (toward target or travel direction)
    this.cooldownLeft = Math.random() * DRONE_COOLDOWN;
    this.recompute(0);
  }

  /** Formation slot positions for orbit angle `t` (radians). */
  recompute(t) {
    switch (this.formation) {
      case 'wedge': {
        // Anchor orbits; drones trail behind in a V.
        const anchor = t - Math.PI / 2;
        const row = Math.ceil(this.index / 2);
        const side = this.index % 2 === 0 ? 1 : -1;
        const spread = 0.10 * row * side;
        const back = row * 46;
        const a = anchor + spread;
        const r = WEDGE_LEAD_RADIUS - back;
        this.x = Math.cos(a) * r;
        this.y = Math.sin(a) * r;
        this.angle = a + Math.PI / 2;
        break;
      }
      case 'patrol': {
        // Two groups on opposite sides, slowly sweeping the far ring.
        const group = this.index % 2;
        const within = Math.floor(this.index / 2);
        const base = t * 0.6 + group * Math.PI;
        const spread = (within - 1.5) * 0.14;
        const a = base + spread;
        this.x = Math.cos(a) * PATROL_RADIUS;
        this.y = Math.sin(a) * PATROL_RADIUS;
        this.angle = a + (group === 0 ? Math.PI / 2 : -Math.PI / 2);
        break;
      }
      default: { // ring
        const a = t + this.phase;
        this.x = Math.cos(a) * RING_RADIUS;
        this.y = Math.sin(a) * RING_RADIUS;
        this.angle = a + Math.PI / 2;
      }
    }
  }

  update(dt, world, orbitTime) {
    this.recompute(orbitTime * ORBIT_SPEED);
    this.cooldownLeft = Math.max(0, this.cooldownLeft - dt);
    if (this.cooldownLeft > 0) return;

    // Engage nearest enemy within drone range.
    let target = null;
    let bestD2 = DRONE_RANGE * DRONE_RANGE;
    for (const e of world.enemies) {
      if (e.dead) continue;
      const d2 = (e.x - this.x) ** 2 + (e.y - this.y) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        target = e;
      }
    }
    if (!target) return;

    this.cooldownLeft = DRONE_COOLDOWN / ((world.bonuses?.droneRateMul ?? 1) * (world.bonuses?.mechRateMul ?? 1));
    this.angle = Math.atan2(target.y - this.y, target.x - this.x);
    const dmg = 6 * (world.bonuses?.damageMul ?? 1);
    world.projectiles.push(new Projectile(this.x, this.y, target, {
      speed: 700,
      damage: dmg,
      kind: 'drone',
    }));
  }
}

/** Build the drone wing from meta/tech state. */
export function buildDrones(count, formation) {
  const drones = [];
  for (let i = 0; i < count; i++) drones.push(new Drone(i, count, formation));
  return drones;
}