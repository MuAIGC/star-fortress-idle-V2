import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/game/world.js';
import { Turret, TURRET_TYPES } from '../src/game/turret.js';
import { Enemy } from '../src/game/enemy.js';

test('tryBuild deducts energy and places turret on snapped slot', () => {
  const w = new World();
  w.turrets = [];
  w.energy = 200;
  // Click between rings, at an arbitrary angle — should snap to inner ring (170).
  const res = w.tryBuild('pulse', 200, 60);
  assert.ok(res.ok);
  assert.equal(res.turret.orbitRadius, 170);
  assert.equal(w.energy, 200 - TURRET_TYPES.pulse.cost);
  assert.equal(w.turrets.length, 1);
});

test('tryBuild rejects when energy is insufficient or slot occupied', () => {
  const w = new World();
  w.turrets = [];
  w.energy = 0;
  assert.deepEqual(w.tryBuild('pulse', 200, 0), { ok: false, reason: 'energy' });
  w.energy = 100;
  w.tryBuild('pulse', 170, 0);
  const again = w.tryBuild('pulse', 175, 5); // same snapped slot
  assert.equal(again.ok, false);
  assert.equal(again.reason, 'occupied');
});

test('snapSlot picks nearest ring and 15-degree grid', () => {
  const w = new World();
  const s1 = w.snapSlot(310, 0);
  assert.equal(s1.ring, 300);
  const s2 = w.snapSlot(160, 40);
  assert.equal(s2.ring, 170);
  const step = (Math.PI * 2) / 24;
  assert.equal(s2.angle, Math.round(Math.atan2(40, 160) / step) * step);
});

test('missile turret fires splash projectiles that damage groups', () => {
  const w = new World();
  w.turrets = [];
  w.addTurret(170, 0, 'missile').barrelAngle = 0;
  const a = new Enemy(500, 0, { hp: 40 });
  const b = new Enemy(540, 30, { hp: 40 }); // within splash of impact
  w.enemies.push(a, b);
  for (let i = 0; i < 240; i++) w.update(1 / 60);
  assert.ok(a.dead || b.dead, 'at least one enemy should die from missile volley');
});

test('arc turret chains damage to multiple nearby enemies', () => {
  const w = new World();
  w.turrets = [];
  w.addTurret(170, 0, 'arc').barrelAngle = 0;
  const e1 = new Enemy(300, 0, { hp: 100 });
  const e2 = new Enemy(340, 20, { hp: 100 });
  const e3 = new Enemy(380, -10, { hp: 100 });
  w.enemies.push(e1, e2, e3);
  w.update(1 / 60); // one shot fires immediately (aligned, ready)
  const damaged = [e1, e2, e3].filter((e) => e.hp < 100).length;
  assert.ok(damaged >= 2, `chain should hit multiple targets, hit ${damaged}`);
  assert.ok(w.effects.some((fx) => fx.kind === 'arc'), 'arc effect recorded');
});

test('passive energy income accrues over time', () => {
  const w = new World();
  w.turrets = [];
  const before = w.energy;
  for (let i = 0; i < 60; i++) w.update(1 / 60);
  assert.ok(w.energy > before);
});