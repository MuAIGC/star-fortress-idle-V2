import test from 'node:test';
import assert from 'node:assert/strict';
import { Meta } from '../src/game/meta.js';
import { TECHS, computeBonuses, buyTech } from '../src/game/tech.js';
import { World } from '../src/game/world.js';

test('computeBonuses reflects tech levels', () => {
  const m = new Meta();
  m.tech = { damage: 5, rate: 3, income: 2, shield: 4, regen: 2, orbit: 2, drone: 3, formation: 1, style: 2 };
  const b = computeBonuses(m);
  assert.equal(b.damageMul, 1.4);
  assert.ok(b.cooldownMul < 1);
  assert.equal(b.incomeMul, 1.2);
  assert.equal(b.maxShieldBonus, 60);
  assert.equal(b.regenBonus, 0.8);
  assert.equal(b.orbitSlots, 6);
  assert.equal(b.droneCount, 6);
  assert.equal(b.formationsUnlocked, 2);
  assert.equal(b.stylesUnlocked, 3);
});

test('buyTech deducts dark matter and raises level', () => {
  const m = new Meta();
  m.darkMatter = 100;
  const res = buyTech(m, 'damage');
  assert.ok(res.ok);
  assert.equal(m.techLevel('damage'), 1);
  assert.equal(m.darkMatter, 100 - res.cost);
});

test('buyTech blocks at max and when broke', () => {
  const m = new Meta();
  m.darkMatter = 0;
  assert.equal(buyTech(m, 'damage').reason, 'energy');
  m.tech.damage = TECHS.damage.max;
  assert.equal(buyTech(m, 'damage').reason, 'max');
  assert.equal(buyTech(m, 'nope').reason, 'unknown');
});

test('tech costs grow with level', () => {
  const c = TECHS.damage.cost;
  assert.ok(c(1) > c(0));
  assert.ok(c(5) > c(1));
});

test('world applies damage and income bonuses', () => {
  const w = new World();
  w.turrets = [];
  w.bonuses = { damageMul: 2, cooldownMul: 1, incomeMul: 2, maxShieldBonus: 0, regenBonus: 0 };
  const before = w.energy;
  for (let i = 0; i < 60; i++) w.update(1 / 60);
  const gained = w.energy - before;
  assert.ok(gained > 2.2 && gained < 2.6, `income doubled, got ${gained}`);
});

test('shield tech raises max shield cap', () => {
  const w = new World();
  w.bonuses = { ...w.bonuses, maxShieldBonus: 60 };
  assert.equal(w.maxShield, 160);
  w.shield = 150;
  w.spawnTimer = 9999;
  for (let i = 0; i < 60; i++) w.update(1 / 60);
  assert.ok(w.shield > 150);
});