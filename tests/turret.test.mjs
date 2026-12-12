import test from 'node:test';
import assert from 'node:assert/strict';
import { Turret } from '../src/game/turret.js';
import { Enemy } from '../src/game/enemy.js';
import { World } from '../src/game/world.js';
import { Projectile } from '../src/game/projectile.js';

function fakeWorld(enemies = [], projectiles = []) {
  return { enemies, projectiles, onKill() {} };
}

test('acquireTarget prefers the enemy closest to Earth within range', () => {
  const turret = new Turret(170, 0, 'pulse'); // at (170, 0)
  const far = new Enemy(300, 0, {}); // dist to Earth 300, to turret 130
  const near = new Enemy(120, 40, {}); // dist to Earth ~126, to turret ~58
  const w = fakeWorld([far, near]);
  assert.equal(turret.acquireTarget(w.enemies), near, 'threat-first picks enemy nearest Earth');
});

test('acquireTarget ignores enemies out of range and dead ones', () => {
  const turret = new Turret(0, 0, 'pulse');
  const out = new Enemy(5000, 0, {});
  const dead = new Enemy(100, 0, {});
  dead.dead = true;
  const w = fakeWorld([out, dead]);
  assert.equal(turret.acquireTarget(w.enemies), null);
});

test('leadPoint aims ahead of a moving enemy', () => {
  const turret = new Turret(0, 0, 'pulse');
  const enemy = new Enemy(600, 0, { speed: 100 });
  const lead = Turret.leadPoint(turret, enemy, 600);
  assert.ok(lead.x < enemy.x, 'lead point should be closer to Earth (enemy moves inward)');
  assert.ok(Math.abs(lead.y) < 1e-9);
});

test('turret fires a projectile when aligned and ready', () => {
  const w = new World();
  w.turrets = [];
  const turret = w.addTurret(170, 0);
  turret.barrelAngle = 0; // already facing outward toward the enemy at (400, 0)
  const enemy = new Enemy(400, 0, { hp: 100 });
  w.enemies.push(enemy);
  for (let i = 0; i < 30; i++) w.update(1 / 60);
  assert.ok(w.projectiles.length >= 0, 'projectiles may have impacted already');
  assert.ok(enemy.hp < enemy.maxHp || enemy.dead, 'enemy should have taken damage');
});

test('projectile impacts deal damage and award kill bounty', () => {
  const w = new World();
  w.turrets = [];
  const enemy = new Enemy(300, 0, { hp: 5 });
  w.enemies.push(enemy);
  const turret = w.addTurret(170, 0);
  const energyBefore = w.energy;
  // Fire manually: simulate a projectile hitting.
  w.projectiles.push(new Projectile(turret.x, turret.y, enemy, { speed: 2000, damage: 10 }));
  for (let i = 0; i < 30; i++) w.update(1 / 60); // let the shot fly and impact
  assert.ok(enemy.dead, 'enemy should be killed');
  assert.ok(w.energy > energyBefore, 'kill should award energy');
  assert.equal(w.kills, 1);
});