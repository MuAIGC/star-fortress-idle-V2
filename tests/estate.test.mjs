import test from 'node:test';
import assert from 'node:assert/strict';
import { Meta } from '../src/game/meta.js';
import {
  pullEstate, buildingUpgradeCost, upgradeBuilding, computeEstateBonuses,
  landCapacity, tickEstate, BUILDING_DEFS, RESOURCE_DEFS, BASE_LAND,
  resourcePower, resourceUpgradeCost, upgradeResource, unitGrade, estateBonuses,
} from '../src/game/estate.js';
import { tryPull, GRADES } from '../src/game/workshop.js';

const fakeMeta = () => {
  const m = new Meta();
  m.darkMatter = 1e9;
  return m;
};

test('gacha rolls across all four outcome kinds', () => {
  const m = fakeMeta();
  const counts = { tech: 0, building: 0, resource: 0, hero: 0 };
  let seed = 987654321;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 400; i++) {
    const res = tryPull(m, rng);
    counts[res.estateKind]++;
  }
  assert.ok(counts.tech > 0 && counts.building > 0 && counts.resource > 0 && counts.hero > 0,
    `all kinds should appear: ${JSON.stringify(counts)}`);
});

test('building drops are stored with grade and level', () => {
  const m = fakeMeta();
  const res = pullEstate(m, 'building');
  assert.equal(res.kind, 'building');
  assert.ok(GRADES.includes(res.drop.grade));
  assert.equal(res.drop.level, 1);
  assert.ok(BUILDING_DEFS[res.drop.kind]);
  assert.equal(m.buildings.length, 1);
});

test('resource drops cover all dimensions', () => {
  const m = fakeMeta();
  const seen = new Set();
  for (let i = 0; i < 50; i++) {
    const res = pullEstate(m, 'resource');
    seen.add(res.drop.kind);
  }
  for (const kind of Object.keys(RESOURCE_DEFS)) {
    assert.ok(seen.has(kind), `missing resource kind ${kind}`);
  }
  assert.equal(m.resources.length, 50);
});

test('building processing costs minerals and raises level', () => {
  const m = fakeMeta();
  pullEstate(m, 'building');
  const b = m.buildings[0];
  m.res.minerals = 0;
  assert.equal(upgradeBuilding(m, b).reason, 'minerals');
  m.res.minerals = 1e6;
  const cost = buildingUpgradeCost(b);
  const res = upgradeBuilding(m, b);
  assert.ok(res.ok);
  assert.equal(b.level, 2);
  assert.equal(m.res.minerals, 1e6 - cost);
  assert.ok(buildingUpgradeCost(b) > cost, 'next level costs more');
});

test('estate bonuses reflect buildings and resources', () => {
  const m = fakeMeta();
  // Manually place one of each kind at a known grade.
  m.buildings.push({ kind: 'habitat', grade: 'c', level: 2, power: 4 });
  m.buildings.push({ kind: 'factory', grade: 'a', level: 3, power: 7 });
  m.buildings.push({ kind: 'refinery', grade: 'b', level: 1, power: 6 });
  m.resources.push({ kind: 'ground_base', grade: 's', power: 8 });
  m.resources.push({ kind: 'mine', grade: 'c', power: 4 });
  m.resources.push({ kind: 'collector', grade: 'd', power: 3 });
  m.resources.push({ kind: 'academy', grade: 'a', power: 7 });
  m.resources.push({ kind: 'hero_hall', grade: 'b', power: 6 });
  const b = computeEstateBonuses(m);
  assert.ok(b.landBonus > 0);
  assert.ok(b.mineralIncome > 0);
  assert.ok(b.mineralMul > 1);
  assert.ok(b.equipSlotsBonus === 8);
  assert.ok(b.techDiscount > 0 && b.techDiscount <= 0.3);
  assert.ok(b.talentDamage > 0);
  assert.ok(b.enhanceCostMul < 1);
  assert.ok(b.enhancePower > 0);
});

test('land capacity grows with habitat and education', () => {
  const m = fakeMeta();
  assert.equal(landCapacity(m), BASE_LAND);
  m.buildings.push({ kind: 'habitat', grade: 'ssr', level: 4, power: 10 });
  assert.ok(landCapacity(m) > BASE_LAND);
});

test('mineral income ticks passively', () => {
  const m = fakeMeta();
  m.resources.push({ kind: 'mine', grade: 's', power: 8 });
  const before = m.res.minerals;
  tickEstate(m, 10); // 10 seconds
  const gained = m.res.minerals - before;
  const rate = computeEstateBonuses(m).mineralIncome;
  assert.ok(Math.abs(gained - rate * 10) < 1e-6);
});

test('meta.update drives estate tick', () => {
  const m = fakeMeta();
  m.resources.push({ kind: 'collector', grade: 'c', power: 4 });
  m.update(5);
  assert.ok(m.res.minerals > 0);
});
test('resource nodes can be processed (leveled) with minerals', () => {
  const m = fakeMeta();
  pullEstate(m, 'resource');
  const r = m.resources[0];
  m.res.minerals = 0;
  assert.equal(upgradeResource(m, r).reason, 'minerals');
  m.res.minerals = 1e6;
  const p0 = resourcePower(r);
  const res = upgradeResource(m, r);
  assert.ok(res.ok);
  assert.equal(r.level, 2);
  assert.ok(resourcePower(r) > p0);
  assert.ok(resourceUpgradeCost(r) > res.cost);
});

test('processed nodes scale their bonuses', () => {
  const m = fakeMeta();
  const r = { kind: 'mine', grade: 'c', power: 4, level: 1 };
  m.resources.push(r);
  const income1 = computeEstateBonuses(m).mineralIncome;
  r.level = 5;
  const income5 = computeEstateBonuses(m).mineralIncome;
  assert.ok(Math.abs(income5 / income1 - 2) < 1e-9, 'level 5 doubles power (×2)');
});

test('gacha can draw heroes as the fourth outcome', () => {
  const m = fakeMeta();
  let heroCount = 0;
  for (let i = 0; i < 400; i++) {
    const res = tryPull(m, () => (i * 0.7548776662) % 1);
    if (res.estateKind === 'hero') heroCount++;
  }
  assert.ok(heroCount > 0, 'heroes should be drawable');
  assert.ok(m.heroes.length === heroCount);
});

test('100 增值 levels promote a building one grade', () => {
  const b = { kind: 'factory', grade: 'd', level: 1, power: 3 };
  assert.equal(unitGrade(b), 'd');
  b.level = 100;
  assert.equal(unitGrade(b), 'd');
  b.level = 101;
  assert.equal(unitGrade(b), 'c');
  b.level = 100001;
  assert.equal(unitGrade(b), 'sssr', 'promotion caps at SSSR');
});

test('promoted buildings output more', () => {
  const m = fakeMeta();
  const b = { kind: 'habitat', grade: 'f', level: 1, power: 2 };
  m.buildings.push(b);
  const land1 = landCapacity(m);
  b.level = 101; // promoted to e
  assert.ok(landCapacity(m) > land1);
});

test('value-add costs grow gently (reachable 100 levels)', () => {
  const b = { kind: 'factory', grade: 'f', level: 1, power: 1 };
  const c1 = buildingUpgradeCost(b);
  b.level = 100;
  const c100 = buildingUpgradeCost(b);
  assert.ok(c100 / c1 < 500, `1.06^99 growth, ratio ${c100 / c1}`);
});

test('layoutEstate places units on their rings with display cap', async () => {
  const { layoutEstate, unitAt, HERO_RING, BUILDING_RING, RESOURCE_RING } =
    await import('../src/game/estateLayout.js');
  const m = fakeMeta();
  for (let i = 0; i < 20; i++) {
    m.heroes.push({ role: 'engineer', grade: 'c' });
    m.buildings.push({ kind: 'factory', grade: 'c', level: 1, power: 1 });
    m.resources.push({ kind: 'mine', grade: 'c', level: 1, power: 1 });
  }
  const layout = layoutEstate(m, 10);
  assert.equal(layout.length, 48, 'display cap 16 per ring');
  const hero = layout.find((l) => l.kind === 'hero');
  const bld = layout.find((l) => l.kind === 'building');
  const res = layout.find((l) => l.kind === 'resource');
  assert.ok(Math.abs(Math.hypot(hero.x, hero.y) - HERO_RING) < 1e-6);
  assert.ok(Math.abs(Math.hypot(bld.x, bld.y) - BUILDING_RING) < 1e-6);
  assert.ok(Math.abs(Math.hypot(res.x, res.y) - RESOURCE_RING) < 1e-6);
  // unitAt finds the nearest within grab radius
  const hit = unitAt(layout, bld.x + 5, bld.y, 30);
  assert.equal(hit, bld);
  assert.equal(unitAt(layout, 0, 0, 30), null);
});

test('heroes orbit slowly while buildings stay static', async () => {
  const { layoutEstate } = await import('../src/game/estateLayout.js');
  const m = fakeMeta();
  m.heroes.push({ role: 'engineer', grade: 'c' });
  m.buildings.push({ kind: 'factory', grade: 'c', level: 1, power: 1 });
  const h0 = layoutEstate(m, 0)[0];
  const h1 = layoutEstate(m, 100)[0];
  assert.notEqual(h0.x, h1.x, 'hero moves over time');
  const b0 = layoutEstate(m, 0).find((l) => l.kind === 'building');
  const b1 = layoutEstate(m, 100).find((l) => l.kind === 'building');
  assert.equal(b0.x, b1.x, 'building static');
});

test('estateBonuses caches and auto-invalidates on mutation', () => {
  const m = fakeMeta();
  const b1 = estateBonuses(m);
  const b2 = estateBonuses(m);
  assert.equal(b1, b2, 'same object while unchanged');
  m.resources.push({ kind: 'mine', grade: 'c', level: 1, power: 4 });
  const b3 = estateBonuses(m);
  assert.notEqual(b3, b1, 'recomputed after push');
  assert.ok(b3.mineralIncome > b1.mineralIncome);
  m.resources[0].level = 3;
  const b4 = estateBonuses(m);
  assert.notEqual(b4, b3, 'recomputed after level change');
});
