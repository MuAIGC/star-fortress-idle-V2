/**
 * Enemy — a hostile ship converging on Earth (world origin).
 * Moves straight toward the center with slight angular drift for variety.
 */
let nextId = 1;

export class Enemy {
  constructor(x, y, opts = {}) {
    this.id = nextId++;
    this.x = x;
    this.y = y;
    this.radius = opts.radius ?? 10;
    this.maxHp = opts.hp ?? 20;
    this.hp = this.maxHp;
    this.speed = opts.speed ?? 55; // world units / s
    this.bounty = opts.bounty ?? 8;
    this.impactDamage = opts.impactDamage ?? 6;
    this.drift = opts.drift ?? 0; // rad/s angular drift around Earth
    this.elite = opts.elite ?? false;
    this.kind = opts.kind ?? 'raider'; // raider | line | tank | elite | boss
    this.armor = opts.armor ?? 0; // flat damage reduction per hit (min 1 dmg)
    this.dead = false;
    this.deathFlash = 0;
    this.flash = 0; // white hit-flash timer
    this.angle = Math.atan2(y, x);
  }

  static spawnAtRing(radius, wave, delayPhase = 0, forcedKind = null) {
    // Deterministic-ish spread: golden-angle offsets keep ships apart.
    const angle = (nextId * 2.399963 + delayPhase + wave * 0.7) % (Math.PI * 2);
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    const hpScale = 1 + wave * 0.12;

    // Wave composition: pick a kind when not forced.
    let kind = forcedKind;
    if (!kind) {
      const roll = Math.random();
      if (wave >= 6 && roll < 0.16) kind = 'tank';
      else if (wave >= 3 && roll < 0.5) kind = 'raider';
      else kind = 'line';
    }

    switch (kind) {
      case 'raider': // fast, fragile
        return new Enemy(x, y, {
          kind, radius: 7,
          hp: Math.round(10 * hpScale),
          speed: 95 + Math.min(50, wave * 2.5),
          impactDamage: 3 + Math.floor(wave / 6),
          bounty: 5 + Math.floor(wave / 4),
          drift: (Math.random() - 0.5) * 0.3,
        });
      case 'tank': // slow, armored
        return new Enemy(x, y, {
          kind, radius: 14,
          hp: Math.round(44 * hpScale),
          speed: 32 + Math.min(15, wave),
          armor: 3 + Math.floor(wave / 8),
          impactDamage: 10 + Math.floor(wave / 5),
          bounty: 16 + Math.floor(wave / 2),
          drift: (Math.random() - 0.5) * 0.05,
        });
      case 'elite':
        return new Enemy(x, y, {
          kind, radius: 18, elite: true,
          hp: Math.round(140 * hpScale),
          speed: 34 + Math.min(20, wave),
          armor: 2,
          impactDamage: 18 + Math.floor(wave / 5),
          bounty: 45 + wave * 2,
          drift: (Math.random() - 0.5) * 0.08,
        });
      case 'boss':
        return new Enemy(x, y, {
          kind, radius: 30, elite: true,
          hp: Math.round(700 * (1 + wave * 0.1)),
          speed: 24 + Math.min(12, wave * 0.5),
          armor: 5 + Math.floor(wave / 6),
          impactDamage: 40 + Math.floor(wave / 2),
          bounty: 200 + wave * 6,
          drift: (Math.random() - 0.5) * 0.04,
        });
      default: // 'line' — baseline
        return new Enemy(x, y, {
          kind: 'line',
          hp: Math.round(18 * hpScale),
          speed: 50 + Math.min(40, wave * 2),
          impactDamage: 4 + Math.floor(wave / 6),
          bounty: 6 + Math.floor(wave / 3),
          drift: (Math.random() - 0.5) * 0.15,
        });
    }
  }

  get distToEarth() {
    return Math.hypot(this.x, this.y);
  }

  reachedPlanet(planetRadius = 90) {
    return this.distToEarth <= planetRadius + this.radius;
  }

  update(dt) {
    this.flash = Math.max(0, this.flash - dt);
    if (this.dead) {
      this.deathFlash = Math.max(0, this.deathFlash - dt);
      return;
    }
    const dist = this.distToEarth || 1;
    // Straight-line approach + gentle tangential drift.
    const nx = -this.x / dist;
    const ny = -this.y / dist;
    const tx = -ny;
    const ty = nx;
    this.x += (nx * this.speed + tx * this.drift * dist * 0.15) * dt;
    this.y += (ny * this.speed + ty * this.drift * dist * 0.15) * dt;
    this.angle = Math.atan2(-this.y, -this.x); // face Earth
  }

  hit(damage) {
    if (this.dead) return false;
    // Armor reduces damage flatly, but always leaves at least 25% of raw
    // damage — low-tier weapons stay relevant against armored ships.
    const dealt = Math.max(damage * 0.25, damage - this.armor);
    this.hp -= dealt;
    this.flash = 0.08;
    if (this.hp <= 0) {
      this.dead = true;
      this.deathFlash = 0.35;
      return true; // killed
    }
    return false;
  }
}