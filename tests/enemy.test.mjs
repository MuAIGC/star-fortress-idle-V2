import test from 'node:test';
import assert from 'node:assert/strict';
import { Enemy } from '../src/game/enemy.js';
import { World } from '../src/game/world.js';

test('enemy moves toward Earth (distance decreases)', () => {
  const e = new Enemy(1000, 0, { speed: 100, drift: 0 });
  const d0 = e.distToEarth;
  for (let i = 0; i < 60; i++) e.update(1 / 60);
  assert.ok(e.distToEarth < d0 - 90, `expected travel, got ${d0 - e.distToEarth}`);
});

test('enemy reaches planet near origin', () => {
  const e = new Enemy(120, 0, { speed: 200, drift: 0 });
  for (let i = 0; i < 120 && !e.reachedPlanet(); i++) e.update(1 / 120);
  assert.ok(e.reachedPlanet());
});

test('hit() applies damage and reports kill', () => {
  const e = new Enemy(500, 0, { hp: 30 });
  assert.equal(e.hit(10), false);
  assert.equal(e.hp, 20);
  assert.equal(e.hit(25), true);
  assert.ok(e.dead);
  assert.equal(e.hit(5), false, 'dead enemies ignore further damage');
});

test('world spawns waves over time and damages shield on impact', () => {
  const w = new World();
  w.turrets = []; // isolate spawn/impact behavior from turret interception
  w.spawnRadius = 300; // short travel for a fast test
  const shieldBefore = w.shield;
  // 20 simulated seconds at 60Hz
  for (let i = 0; i < 20 * 60; i++) w.update(1 / 60);
  assert.ok(w.wave >= 1, 'at least one wave spawned');
  assert.ok(w.shield < shieldBefore, 'shield should drop when enemies land');
});

test('world ends when shield hits zero', () => {
  const w = new World();
  w.turrets = [];
  w.shield = 1;
  w.spawnRadius = 100;
  w.enemies.push(new Enemy(95, 0, { impactDamage: 10, speed: 100, drift: 0 }));
  for (let i = 0; i < 120; i++) w.update(1 / 60);
  assert.ok(w.gameOver);
  assert.equal(w.shield, 0);
});