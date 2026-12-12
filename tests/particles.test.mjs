import test from 'node:test';
import assert from 'node:assert/strict';
import { ParticleSystem } from '../src/game/particles.js';
import { World } from '../src/game/world.js';
import { Enemy } from '../src/game/enemy.js';

test('particles decay and get removed', () => {
  const ps = new ParticleSystem();
  ps.explode(0, 0);
  assert.ok(ps.particles.length > 0);
  for (let i = 0; i < 120; i++) ps.update(1 / 60);
  assert.equal(ps.particles.length, 0);
});

test('floaters rise and expire', () => {
  const ps = new ParticleSystem();
  ps.floatText(10, 10, '-12');
  const y0 = ps.floaters[0].y;
  ps.update(0.1);
  assert.ok(ps.floaters[0].y < y0);
  for (let i = 0; i < 60; i++) ps.update(1 / 60);
  assert.equal(ps.floaters.length, 0);
});

test('enemy hit sets flash timer', () => {
  const e = new Enemy(500, 0, { hp: 50 });
  e.hit(5);
  assert.ok(e.flash > 0);
  e.update(0.1);
  assert.equal(e.flash, 0);
});

test('kill spawns explosion particles and reward floater', () => {
  const w = new World();
  w.turrets = [];
  const e = new Enemy(300, 0, { hp: 5 });
  w.enemies.push(e);
  w.onKill(e);
  assert.ok(w.ps.particles.length > 0);
  assert.ok(w.ps.floaters.some((f) => f.text.includes('+')));
});

test('shield impact triggers screen shake that decays', () => {
  const w = new World();
  w.turrets = [];
  w.spawnTimer = 9999;
  w.enemies.push(new Enemy(95, 0, { impactDamage: 8, speed: 500, drift: 0 }));
  w.update(1 / 60);
  assert.ok(w.shake > 0);
  for (let i = 0; i < 120; i++) w.update(1 / 60);
  assert.equal(w.shake, 0);
});