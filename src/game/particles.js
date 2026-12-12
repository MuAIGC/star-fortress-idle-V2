/**
 * Particles & floating text — short-lived feedback elements.
 * Pure logic; rendered by render/particles.js.
 */

export class ParticleSystem {
  constructor() {
    this.particles = [];
    this.floaters = []; // damage numbers
  }

  /** Explosion burst at (x, y). Hard cap keeps worst-case frame costs bounded. */
  explode(x, y, color = '#ffb454', count = 14, speed = 140) {
    const room = 500 - this.particles.length;
    count = Math.min(count, Math.max(0, room));
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.5 + Math.random() * 0.4,
        maxLife: 0.9,
        size: 1.5 + Math.random() * 2.5,
        color,
      });
    }
  }

  /** Rising damage number. */
  floatText(x, y, text, color = '#ffd479') {
    this.floaters.push({ x, y, text, color, life: 0.8, maxLife: 0.8 });
  }

  update(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const f of this.floaters) {
      f.y -= 34 * dt;
      f.life -= dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
  }
}