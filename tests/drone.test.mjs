import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/game/world.js';
import { Drone, buildDrones, FORMATIONS, STYLES } from '../src/game/drone.js';
import { Enemy } from '../src/game/enemy.js';

test('buildDrones creates the requested wing', () => {
  const drones = buildDrones(6, 'ring');
  assert.equal(drones.length, 6);
  assert.ok(drones.every((d) => d.formation === 'ring'));
});

test('ring formation spreads drones evenly on the orbit', () => {
  const drones = buildDrones(4, 'ring');
  const t = 10; // orbit time
  drones.forEach((d) => d.recompute(t * 0.12));
  const dists = drones.map((d) => Math.hypot(d.x, d.y));
  assert.ok(dists.every((r) => Math.abs(r - 620) < 1), 'all on ring radius');
  // Distinct positions.
  const set = new Set(drones.map((d) => `${d.x.toFixed(1)},${d.y.toFixed(1)}`));
  assert.equal(set.size, 4);
});

test('patrol formation uses two opposite groups at far radius', () => {
  const drones = buildDrones(4, 'patrol');
  drones.forEach((d) => d.recompute(5));
  const g0 = drones.filter((_, i) => i % 2 === 0);
  const g1 = drones.filter((_, i) => i % 2 === 1);
  for (const d of g0) assert.ok(Math.abs(Math.hypot(d.x, d.y) - 1150) < 1);
  for (const d of g1) assert.ok(Math.abs(Math.hypot(d.x, d.y) - 1150) < 1);
  // Groups on opposite sides.
  const a0 = Math.atan2(g0[0].y, g0[0].x);
  const a1 = Math.atan2(g1[0].y, g1[0].x);
  const diff = Math.abs(((a0 - a1 + Math.PI) % (Math.PI * 2)) - Math.PI);
  assert.ok(Math.abs(diff - Math.PI) < 0.6, 'groups roughly opposite');
});

test('drones fire at nearby enemies and scale with damage bonus', () => {
  const w = new World();
  w.turrets = [];
  w.setDrones(2, 'ring');
  const d = w.drones[0];
  const e = new Enemy(d.x + 50, d.y, { hp: 100 });
  w.enemies.push(e);
  w.bonuses.damageMul = 2;
  d.cooldownLeft = 0; // skip the random initial delay
  w.update(1 / 60);
  const shot = w.projectiles.find((p) => p.kind === 'drone');
  assert.ok(shot, 'drone should fire');
  assert.ok(Math.abs(shot.damage - 12) < 1e-9, `dmg scaled, got ${shot.damage}`);
});

test('world.setDrones respects zero count when locked', () => {
  const w = new World();
  w.turrets = [];
  w.setDrones(0, 'ring');
  assert.equal(w.drones.length, 0);
  w.setDrones(4, 'wedge', 'stealth');
  assert.equal(w.drones.length, 4);
  assert.equal(w.droneStyle, 'stealth');
});

test('formation and style catalogs are complete', () => {
  assert.equal(Object.keys(FORMATIONS).length, 3);
  assert.equal(Object.keys(STYLES).length, 3);
});