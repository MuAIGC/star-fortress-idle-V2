import test from 'node:test';
import assert from 'node:assert/strict';
import { Meta } from '../src/game/meta.js';
import { Weapon, forgeWeapon, tryForge, tryEnhance, forgeCost, aggregateWeapons, WEAPON_TYPES } from '../src/game/weapon.js';
import { GRADES } from '../src/game/workshop.js';
import { computeBonuses } from '../src/game/tech.js';

test('forgeWeapon creates typed weapon with jittered stats', () => {
  const m = new Meta();
  const w = forgeWeapon(m);
  assert.ok(WEAPON_TYPES[w.type]);
  assert.ok(GRADES.includes(w.grade));
  const stats = w.currentStats();
  assert.ok(Object.values(stats).every((v) => typeof v === 'number'));
});

test('different forgery rolls produce different parameters', () => {
  const m = new Meta();
  const seen = new Set();
  for (let i = 0; i < 20; i++) {
    const w = forgeWeapon(m);
    seen.add(JSON.stringify(w.currentStats()));
  }
  assert.ok(seen.size > 5, 'jitter should vary parameters');
});

test('enhancement raises stats and cost grows', () => {
  const m = new Meta();
  const w = forgeWeapon(m);
  const v0 = w.currentStats().damageMul ?? Object.values(w.currentStats())[0];
  const c0 = w.enhanceCost();
  for (let i = 0; i < 10; i++) w.enhance();
  const v1 = w.currentStats().damageMul ?? Object.values(w.currentStats())[0];
  assert.ok(Math.abs(v1) > Math.abs(v0));
  assert.ok(w.enhanceCost() > c0);
});

test('every 100 enhancements promotes one grade', () => {
  const w = new Weapon({ name: 'test', type: 'attack', grade: 'd' });
  assert.equal(w.grade, 'd');
  w.enhancements = 99;
  assert.equal(w.grade, 'd');
  w.enhancements = 100;
  assert.equal(w.grade, 'c');
  w.enhancements = 300;
  assert.equal(w.grade, 'f' === w.grade ? 'f' : GRADES[GRADES.indexOf('d') + 3]);
});

test('grade promotion caps at SSSR', () => {
  const w = new Weapon({ name: 'test', type: 'attack', grade: 'ssr' });
  w.enhancements = 1000;
  assert.equal(w.grade, 'sssr');
});

test('tryForge spends dark matter and stores weapon', () => {
  const m = new Meta();
  m.darkMatter = 100000;
  const res = tryForge(m);
  assert.ok(res.ok);
  assert.equal(m.weapons.length, 1);
  assert.equal(m.darkMatter, 100000 - res.cost);
});

test('tryEnhance fails when broke', () => {
  const m = new Meta();
  m.darkMatter = 0;
  const w = forgeWeapon(m);
  m.weapons.push(w);
  const res = tryEnhance(m, w);
  assert.equal(res.ok, false);
  assert.equal(w.enhancements, 0);
});

test('only equipped weapons contribute bonuses', () => {
  const m = new Meta();
  const stored = forgeWeapon(m);
  const equipped = forgeWeapon(m);
  equipped.orbitSlot = 0;
  m.weapons.push(stored, equipped);
  const delta = aggregateWeapons(m.weapons);
  assert.ok(Object.keys(delta).length > 0);
  const b = computeBonuses(m);
  // Bonus must reflect exactly the equipped weapon (no tech, no workshop).
  const s = equipped.currentStats();
  for (const [k, v] of Object.entries(s)) {
    const expectedBase = ['damageMul', 'cooldownMul', 'incomeMul', 'bountyMul'].includes(k) ? 1 : 0;
    // computeBonuses rounds flat shield values, so allow ±1 there.
    const tol = k === 'maxShieldBonus' ? 1 : 1e-9;
    assert.ok(Math.abs(b[k] - (expectedBase + v)) <= tol, `${k}: ${b[k]}`);
  }
});

test('weapon serialize round-trip keeps jitter and slot', () => {
  const m = new Meta();
  const w = forgeWeapon(m);
  w.orbitSlot = 2;
  w.enhance();
  const data = JSON.parse(JSON.stringify(w.serialize()));
  const w2 = Weapon.fromSerialized(data);
  assert.equal(w2.name, w.name);
  assert.equal(w2.orbitSlot, 2);
  assert.equal(w2.enhancements, 1);
  assert.deepEqual(w2.currentStats(), w.currentStats());
});

test('forgeCost grows with inventory', () => {
  const m = new Meta();
  const c0 = forgeCost(m);
  m.weapons.push(forgeWeapon(m));
  assert.ok(forgeCost(m) > c0);
});