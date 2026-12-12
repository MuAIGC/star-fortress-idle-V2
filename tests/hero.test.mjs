import test from 'node:test';
import assert from 'node:assert/strict';
import { Meta } from '../src/game/meta.js';
import { Hero, pullHero, computeHeroBonuses, HERO_ROLES, cultivateHero } from '../src/game/hero.js';
import { GRADES } from '../src/game/workshop.js';
import { computeBonuses } from '../src/game/tech.js';

const store = new Map();
if (typeof globalThis.localStorage === 'undefined') {
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
}

test('hero authority maps grade to 1..10', () => {
  assert.equal(new Hero({ name: 'a', role: 'engineer', grade: 'f' }).authority, 1);
  assert.equal(new Hero({ name: 'a', role: 'engineer', grade: 'sssr' }).authority, 10);
});

test('automation scales with authority', () => {
  const low = new Hero({ name: 'a', role: 'engineer', grade: 'f' });
  const high = new Hero({ name: 'b', role: 'engineer', grade: 'ssr' });
  assert.ok(high.automation > low.automation);
  assert.equal(low.automation, 1.5);
});

test('hero bonuses gate platform/mech command by authority', () => {
  const m = new Meta();
  m.heroes.push(new Hero({ name: 'low', role: 'marshal', grade: 'c' })); // auth 4
  let b = computeHeroBonuses(m);
  assert.ok(b.platformRateMul > 1);
  assert.equal(b.mechRateMul, 1); // needs authority ≥6

  m.heroes.length = 0;
  m.heroes.push(new Hero({ name: 'high', role: 'marshal', grade: 'ssr' })); // auth 9
  b = computeHeroBonuses(m);
  assert.ok(b.platformRateMul > 1.1);
  assert.ok(b.mechRateMul > 1);
  // marshal specialization boosts command rates
  const plain = new Meta();
  plain.heroes.push(new Hero({ name: 'x', role: 'steward', grade: 'ssr' }));
  const b2 = computeHeroBonuses(plain);
  assert.ok(b.platformRateMul > b2.platformRateMul);
});

test('all heroes contribute building management', () => {
  const m = new Meta();
  const base = computeHeroBonuses(m).buildingMul;
  m.heroes.push(new Hero({ name: 'a', role: 'engineer', grade: 'd' }));
  assert.ok(computeHeroBonuses(m).buildingMul > base);
});

test('hero bonuses flow through computeBonuses', () => {
  const m = new Meta();
  m.heroes.push(new Hero({ name: 'a', role: 'marshal', grade: 'ssr' }));
  const b = computeBonuses(m);
  assert.ok(b.platformRateMul > 1);
  assert.ok(b.mechRateMul > 1);
  assert.ok(b.buildingMul > 1);
});

test('hero serialization round-trips', () => {
  const h = new Hero({ name: '林战穹', role: 'oracle', grade: 'a' });
  h.cultivations = 2;
  h.workDone = 7;
  const h2 = Hero.fromSerialized(JSON.parse(JSON.stringify(h.serialize())));
  assert.equal(h2.name, '林战穹');
  assert.equal(h2.grade, 'a');
  assert.equal(h2.level, 1 + 0 + 2); // work 7 < 25 → level 1 + cultivations
  assert.equal(h2.workDone, 7);
  assert.equal(h2.cultivations, 2);
});

test('pullHero stores with valid grade and role', () => {
  const m = new Meta();
  const h = pullHero(m);
  assert.ok(GRADES.includes(h.grade));
  assert.ok(HERO_ROLES[h.role]);
  assert.equal(m.heroes.length, 1);
});
test('cultivation costs dark matter and promotes every 100', () => {
  const m = new Meta();
  m.darkMatter = 1e9;
  const h = new Hero({ name: 'test', role: 'engineer', grade: 'd' });
  m.heroes.push(h);
  assert.equal(cultivateHero(m, h).ok, true);
  assert.equal(h.cultivations, 1);
  assert.equal(h.grade, 'd');
  const cost = h.cultivateCost();
  assert.ok(h.cultivateCost() > 40, 'cost grows');
  h.cultivations = 99;
  assert.equal(h.grade, 'd');
  const res = cultivateHero(m, h);
  assert.ok(res.promoted);
  assert.equal(h.grade, 'c');
});

test('cultivation raises authority and automation', () => {
  const h = new Hero({ name: 'x', role: 'marshal', grade: 'c' }); // auth 4
  const a0 = h.authority;
  h.cultivations = 200; // +2 grades → e
  assert.ok(h.authority > a0);
  assert.ok(h.automation > 1 + a0 * 0.5);
});

test('cultivateHero fails when broke', () => {
  const m = new Meta();
  m.darkMatter = 0;
  const h = new Hero({ name: 'y', role: 'steward', grade: 'f' });
  const res = cultivateHero(m, h);
  assert.equal(res.ok, false);
  assert.equal(h.cultivations, 0);
});
