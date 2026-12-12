import test from 'node:test';
import assert from 'node:assert/strict';
import { Meta } from '../src/game/meta.js';
import { computeBonuses, buyTech, techPrice, TECHS } from '../src/game/tech.js';
import { Weapon, tryEnhance } from '../src/game/weapon.js';

test('ground base resource adds equipment slots', () => {
  const m = new Meta();
  m.resources.push({ kind: 'ground_base', grade: 'a', power: 7 });
  const b = computeBonuses(m);
  assert.equal(b.orbitSlots, 4 + 7);
});

test('hero hall talent boosts damage and luck', () => {
  const m = new Meta();
  m.resources.push({ kind: 'hero_hall', grade: 's', power: 8 });
  const b = computeBonuses(m);
  assert.ok(Math.abs(b.damageMul - (1 + 0.08)) < 1e-9);
  assert.ok(Math.abs(b.talentDamage - 0.08) < 1e-9);
  assert.ok(b.luck > 0);
});

test('academy education discounts tech prices', () => {
  const m = new Meta();
  const full = techPrice(m, 'damage');
  m.resources.push({ kind: 'academy', grade: 'a', power: 7 }); // 7% discount
  const discounted = techPrice(m, 'damage');
  assert.ok(discounted < full);
});

test('buyTech charges the discounted price', () => {
  const m = new Meta();
  m.darkMatter = 100000;
  m.resources.push({ kind: 'academy', grade: 'ssr', power: 10 }); // 10% off
  const price = techPrice(m, 'shield');
  const before = m.darkMatter;
  const res = buyTech(m, 'shield');
  assert.ok(res.ok);
  assert.equal(before - m.darkMatter, price);
});

test('factory reduces enhancement cost and boosts stat gain', () => {
  const m = new Meta();
  m.darkMatter = 1e6;
  m.buildings.push({ kind: 'factory', grade: 'ssr', level: 5, power: 10 });
  const b = computeBonuses(m);
  assert.ok(b.enhanceCostMul < 1, 'cost discounted');
  assert.ok(b.enhancePower > 0, 'stat gain boosted');

  // applyBonuses-style wiring
  Weapon.enhPerLevel = 0.01 + b.enhancePower;
  const w = new Weapon({ name: 't', type: 'attack', grade: 'd' });
  w.enhancements = 50;
  const boosted = w.currentStats().damageMul;
  Weapon.enhPerLevel = 0.01;
  const base = w.currentStats().damageMul;
  assert.ok(boosted > base, 'factory-boosted gain exceeds base');
  Weapon.enhPerLevel = 0.01;

  const cheap = Math.ceil(w.enhanceCost() * b.enhanceCostMul);
  const res = tryEnhance(m, w, b);
  assert.ok(res.ok);
  assert.equal(m.darkMatter, 1e6 - cheap);
});

test('tech discount is capped at 30%', () => {
  const m = new Meta();
  for (let i = 0; i < 10; i++) {
    m.resources.push({ kind: 'academy', grade: 'sssr', power: 10 });
  }
  const b = computeBonuses(m);
  assert.ok(b.techDiscount <= 0.3);
});