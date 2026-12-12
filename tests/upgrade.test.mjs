import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/game/world.js';
import { Turret } from '../src/game/turret.js';

test('upgradeTurret raises level and deducts energy', () => {
  const w = new World();
  w.energy = 1000;
  const t = w.turrets[0];
  const cost = t.upgradeCost();
  const res = w.upgradeTurret(t);
  assert.ok(res.ok);
  assert.equal(t.level, 2);
  assert.equal(w.energy, 1000 - cost);
});

test('upgrade blocked at max level and when broke', () => {
  const w = new World();
  const t = w.turrets[0];
  t.level = Turret.MAX_LEVEL;
  assert.deepEqual(w.upgradeTurret(t), { ok: false, reason: 'max' });
  t.level = 1;
  w.energy = 0;
  assert.equal(w.upgradeTurret(t).reason, 'energy');
});

test('higher level increases damage and range multipliers', () => {
  const t = new Turret(170, 0, 'pulse');
  const d1 = t.powerMul;
  const r1 = t.rangeMul;
  t.level = 4;
  assert.ok(t.powerMul > d1);
  assert.ok(t.rangeMul > r1);
});

test('upgradeCost grows with level', () => {
  const t = new Turret(170, 0, 'pulse');
  const c1 = t.upgradeCost();
  t.level = 3;
  assert.ok(t.upgradeCost() > c1);
});

test('turretAt finds nearest turret within grab radius only', () => {
  const w = new World();
  const t = w.turrets[0]; // at (170, 0)
  assert.equal(w.turretAt(175, 3), t);
  assert.equal(w.turretAt(300, 300), null);
});
test('selling refunds 60% of invested energy and removes the turret', () => {
  const w = new World();
  w.energy = 1000;
  const t = w.turrets[0];
  w.upgradeTurret(t); // invested grows
  const invested = t.invested;
  const before = w.energy;
  const refund = w.sellTurret(t);
  assert.equal(refund, Math.floor(invested * 0.6));
  assert.equal(w.energy, before + refund);
  assert.equal(w.turrets.length, 2);
  assert.equal(w.sellTurret(t), null, 'selling twice is a no-op');
});

test('upgrade records investment for sell value', () => {
  const w = new World();
  w.energy = 1000;
  const t = w.turrets[0];
  const c0 = t.invested;
  const res = w.upgradeTurret(t);
  assert.equal(t.invested, c0 + res.cost);
});
