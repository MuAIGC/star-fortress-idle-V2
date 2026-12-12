/**
 * World — owns all entities and steps the simulation.
 * Pure logic: no DOM, no canvas. Fully unit-testable.
 */
import { Enemy } from './enemy.js';
import { Turret, TURRET_TYPES } from './turret.js';
import { ParticleSystem } from './particles.js';
import { OrbitalPlatform } from './orbital.js';
import { buildDrones } from './drone.js';
import { runReward } from './economy.js';
import { fmt } from '../utils/num.js';

export class World {
  constructor() {
    this.enemies = [];
    this.projectiles = [];
    this.turrets = [];
    this.effects = []; // short-lived visual/logic effects (arc lightning, explosions)
    this.platforms = []; // orbital weapon platforms (rebuilt from meta)
    this.drones = []; // drone wing (rebuilt from meta/tech)
    this.droneStyle = 'standard';
    this.ps = new ParticleSystem(); // particles + damage floaters
    this.shake = 0; // screen-shake magnitude (decays)
    // Tech bonuses (recomputed by main whenever R&D changes).
    this.bonuses = {
      damageMul: 1, cooldownMul: 1, incomeMul: 1, bountyMul: 1,
      maxShieldBonus: 0, regenBonus: 0, luck: 0,
    };
    this.events = []; // one-shot events for audio/UI ({ type, ... })
    this.time = 0;
    this.shield = 100;
    this.energy = 60; // starter budget: build a 4th turret right away
    this.wave = 0;
    this.spawnTimer = 5; // first wave arrives after 5s (breathing room)
    this.kills = 0;
    this.eliteKills = 0; // elites + bosses (for dark matter settlement)
    this.bossKills = 0;
    this.gameOver = false;
    this.waveBanner = 0;

    // Spawn ring radius in world units (enemies appear just off-screen).
    this.spawnRadius = 1400;

    // Starting defense: three pulse turrets evenly spaced on the inner ring.
    this.addTurret(170, 0);
    this.addTurret(170, (Math.PI * 2) / 3);
    this.addTurret(170, (Math.PI * 4) / 3);
  }

  emit(type, data = {}) {
    if (this.events.length < 64) this.events.push({ type, ...data });
  }

  drainEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  /** Restart the defense: clear the field, restore shield, keep nothing. */
  reset() {
    this.enemies.length = 0;
    this.projectiles.length = 0;
    this.effects.length = 0;
    this.turrets.length = 0;
    this.platforms.length = 0;
    this.drones.length = 0;
    this.time = 0;
    this.shield = this.maxShield;
    this.energy = 60;
    this.wave = 0;
    this.spawnTimer = 5;
    this.kills = 0;
    this.eliteKills = 0;
    this.bossKills = 0;
    this.waveBanner = 0;
    this.gameOver = false;
    this.addTurret(170, 0);
    this.addTurret(170, (Math.PI * 2) / 3);
    this.addTurret(170, (Math.PI * 4) / 3);
  }

  /** Rebuild orbital platforms from equipped weapons (called on R&D change). */
  setOrbital(slotCount, weapons) {
    this.platforms = [];
    const equipped = weapons
      .filter((w) => w.orbitSlot !== null && w.orbitSlot !== undefined && w.orbitSlot < slotCount)
      .sort((a, b) => a.orbitSlot - b.orbitSlot);
    for (const w of equipped) {
      this.platforms.push(new OrbitalPlatform(w.orbitSlot, slotCount, w));
    }
  }

  /** Rebuild the drone wing (count/formation/style from tech + choices). */
  setDrones(count, formation, style = 'standard') {
    this.drones = buildDrones(count, formation);
    this.droneStyle = style;
  }

  /** Place a turret on an orbit ring at the given angle. Returns the turret. */
  addTurret(orbitRadius, angle, type = 'pulse') {
    const turret = new Turret(orbitRadius, angle, type);
    this.turrets.push(turret);
    return turret;
  }

  /**
   * Try to build a turret for the player.
   * Snap rules: inner ring (170) or outer ring (300), whichever the click is
   * closer to; angle snapped to a 15° grid so towers never overlap.
   * Returns { ok, reason } — reason is 'energy' | 'occupied' | null.
   */
  /** Snap a world-space click to the nearest orbit ring + 15° slot. */
  snapSlot(clickX, clickY) {
    const rings = [170, 300];
    const dist = Math.hypot(clickX, clickY);
    const ring = rings.reduce((a, b) => (Math.abs(dist - a) < Math.abs(dist - b) ? a : b));
    const step = (Math.PI * 2) / 24; // 24 slots per ring
    let slot = Math.round(Math.atan2(clickY, clickX) / step) % 24;
    if (slot < 0) slot += 24;
    return { ring, angle: slot * step };
  }

  isSlotOccupied(ring, angle) {
    const step = (Math.PI * 2) / 24;
    return this.turrets.some(
      (t) => t.orbitRadius === ring &&
        Math.abs(((t.orbitAngle - angle + Math.PI) % (Math.PI * 2)) - Math.PI) < step * 0.5,
    );
  }

  /** Find a turret near a world point (for click-to-upgrade). */
  turretAt(clickX, clickY, grabRadius = 20) {
    let best = null;
    let bestD2 = grabRadius * grabRadius;
    for (const t of this.turrets) {
      const d2 = (t.x - clickX) ** 2 + (t.y - clickY) ** 2;
      if (d2 <= bestD2) {
        bestD2 = d2;
        best = t;
      }
    }
    return best;
  }

  /** Upgrade a turret if affordable and below max level.
   *  Returns { ok, reason: 'energy' | 'max' | null }. */
  upgradeTurret(turret) {
    if (turret.level >= Turret.MAX_LEVEL) return { ok: false, reason: 'max' };
    const cost = turret.upgradeCost();
    if (this.energy < cost) return { ok: false, reason: 'energy' };
    this.energy -= cost;
    turret.level += 1;
    turret.invested += cost;
    return { ok: true, cost };
  }

  /** Sell a turret for 60% of its invested energy. Returns refund or null. */
  sellTurret(turret) {
    const idx = this.turrets.indexOf(turret);
    if (idx === -1) return null;
    const refund = turret.sellValue;
    this.energy += refund;
    this.turrets.splice(idx, 1);
    this.ps.explode(turret.x, turret.y, '#58a6ff', 10, 120);
    this.emit('sell', { refund });
    return refund;
  }

  tryBuild(type, clickX, clickY) {
    const spec = TURRET_TYPES[type];
    if (!spec) return { ok: false, reason: 'unknown' };
    if (this.energy < spec.cost) return { ok: false, reason: 'energy' };

    const { ring, angle } = this.snapSlot(clickX, clickY);
    if (this.isSlotOccupied(ring, angle)) return { ok: false, reason: 'occupied' };

    this.energy -= spec.cost;
    return { ok: true, turret: this.addTurret(ring, angle, type) };
  }

  /** Called by the spawner each tick; difficulty scales with wave number. */
  updateSpawns(dt) {
    if (this.gameOver) return;
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;

    this.wave += 1;
    this.waveBanner = 2.5; // seconds the banner stays up
    this.emit('wave', { boss: this.wave % 10 === 0 });
    // Guardrail: never pile more than MAX_ENEMIES ships on the field.
    const live = this.enemies.filter((e) => !e.dead).length;
    const budget = Math.max(0, 140 - live);
    const count = Math.min(budget, 2 + Math.floor(this.wave * 0.6));
    for (let i = 0; i < count; i++) {
      this.enemies.push(Enemy.spawnAtRing(this.spawnRadius, this.wave, i * 0.35));
    }
    // Milestone waves: boss every 10th, elite otherwise every 5th.
    if (this.wave % 10 === 0) {
      this.enemies.push(Enemy.spawnAtRing(this.spawnRadius, this.wave, 0, 'boss'));
    } else if (this.wave % 5 === 0) {
      this.enemies.push(Enemy.spawnAtRing(this.spawnRadius, this.wave, 0, 'elite'));
    }
    // Later waves arrive faster, floor of 4.5s between waves.
    this.spawnTimer = Math.max(5, 10 - this.wave * 0.3);
  }

  update(dt) {
    if (this.gameOver) return;
    this.time += dt;
    this.updateSpawns(dt);
    this.energy += 1.2 * this.bonuses.incomeMul * dt; // passive reactor trickle
    if (this.waveBanner > 0) this.waveBanner -= dt;

    // Shield regeneration: slow repair between impacts (tech can boost it).
    const maxShield = 100 + this.bonuses.maxShieldBonus;
    if (this.shield < maxShield && !this.gameOver) {
      this.shield = Math.min(maxShield, this.shield + (2.0 + this.bonuses.regenBonus) * dt);
    }

    for (const e of this.enemies) e.update(dt, this);
    for (const t of this.turrets) t.update(dt, this);
    for (const p of this.platforms) p.update(dt, this);
    for (const d of this.drones) d.update(dt, this, this.time);
    for (const p of this.projectiles) p.update(dt, this);
    this.projectiles = this.projectiles.filter((p) => !p.dead);
    for (const fx of this.effects) fx.life -= dt;
    this.effects = this.effects.filter((fx) => fx.life > 0);
    this.ps.update(dt);
    this.shake = Math.max(0, this.shake - 14 * dt);

    // Enemies that reached the planet damage the shield and die.
    for (const e of this.enemies) {
      if (!e.dead && e.reachedPlanet()) {
        e.dead = true;
        this.damageShield(e.impactDamage);
        this.ps.explode(e.x, e.y, '#7ec4ff', 18, 180);
        this.shake = Math.min(9, this.shake + 2 + e.impactDamage * 0.25);
        this.emit('planetHit');
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead || e.deathFlash > 0);

    if (this.shield <= 0) {
      this.shield = 0;
      this.gameOver = true;
    }
  }

  get maxShield() {
    return 100 + this.bonuses.maxShieldBonus;
  }

  /** Heroes can spend resources to repair the shield. */
  repairShield(amount) {
    this.shield = Math.min(this.maxShield, this.shield + amount);
  }

  damageShield(amount) {
    this.shield = Math.max(0, this.shield - amount);
  }

  /** Dark matter earned when Earth falls this run.
   *  v3.6.0: delegates to economy.runReward so this can never drift from
   *  Meta.awardRun (the settlement used to be typed in both places). */
  get darkMatterReward() {
    return runReward({
      wave: this.wave,
      kills: this.kills,
      eliteKills: this.eliteKills,
      bossKills: this.bossKills,
    });
  }

  /** Register a kill: bounty + explosion + floating reward text. */
  onKill(enemy) {
    this.kills += 1;
    if (enemy.kind === 'boss') this.bossKills += 1;
    else if (enemy.elite) this.eliteKills += 1;
    this.energy += enemy.bounty * (this.bonuses.bountyMul ?? 1);
    this.ps.explode(
      enemy.x, enemy.y,
      enemy.elite ? '#b58cff' : '#ffb454',
      enemy.elite ? 26 : 12,
      enemy.elite ? 220 : 140,
    );
    this.ps.floatText(enemy.x, enemy.y - enemy.radius - 6, `+${fmt(enemy.bounty)}`);
    this.emit('kill', { elite: enemy.elite, kind: enemy.kind });
  }
}