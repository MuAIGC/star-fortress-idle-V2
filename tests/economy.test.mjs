/**
 * v3.6.0 R&D / economy audit tests.
 *
 * These pin the invariants the audit introduced:
 *  - cost curves flatten instead of outrunning income (economy.softCost),
 *  - one settlement formula (economy.runReward) shared by Meta and World,
 *  - 土地 is a real constraint (building draws need a free slot),
 *  - one bounded luck number (workshop.gachaLuck),
 *  - 空间 deployment is unique and capacity-aware (weapon.js),
 *  - nothing non-finite ever reaches a save.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { Meta } from '../src/game/meta.js';
import { World } from '../src/game/world.js';
import {
  softCost, runReward, finite, intClamp, MINERAL_CAP,
} from '../src/game/economy.js';
import {
  pullEstate, landCapacity, upgradeResource, resourcePower, estateBonuses,
  BASE_LAND, MAX_UNIT_LEVEL, LAND_OVERFLOW_MINERALS, ESTATE_CAPS, unitGrade,
} from '../src/game/estate.js';
import {
  gachaLuck, LUCK_CAP, gachaCost, pullCount, tryPull,
} from '../src/game/workshop.js';
import {
  Weapon, forgeWeapon, forgeCost, isDeployed, deployWeapon, unequipWeapon,
  normalizeDeployments, aggregateWeapons, promotionInfo,
} from '../src/game/weapon.js';
import { computeBonuses } from '../src/game/tech.js';

const seqRng = (values) => {
  let i = 0;
  return () => values[i++ % values.length];
};

// ---------------------------------------------------------------- economy ---

test('softCost is monotonic and never below base', () => {
  let prev = 0;
  for (let n = 0; n <= 200; n++) {
    const c = softCost(60, 1.12, n);
    assert.ok(Number.isFinite(c), `finite at n=${n}`);
    assert.ok(c >= 60, `never below base at n=${n}`);
    assert.ok(c >= prev, `monotonic at n=${n}`);
    prev = c;
  }
  assert.equal(softCost(60, 1.12, -5), 60, 'negative steps clamp to base');
});

test('softCost flattens above the knee (endless sink stays reachable)', () => {
  const knee = 40;
  const growth = 1.12;
  const young = softCost(60, growth, knee) / softCost(60, growth, knee - 1);
  const old = softCost(60, growth, 120) / softCost(60, growth, 119);
  assert.ok(old < young, 'tail grows slower than the exponential part');
  assert.ok(old >= 1, 'tail still grows (price never drops)');
  // A pure exponential would be 1.12^80 ≈ 8 000× the knee price; the flattened
  // curve must stay orders of magnitude cheaper.
  const pureExp = 60 * Math.pow(growth, 120);
  assert.ok(softCost(60, growth, 120) < pureExp / 100, 'tail is dramatically flatter');
});

test('runReward is the single settlement formula', () => {
  const stats = { wave: 10, kills: 50, eliteKills: 2, bossKills: 1 };
  const expected = Math.floor(8 * Math.pow(10, 1.15) + 25 + 50 + 150);
  assert.equal(runReward(stats), expected);

  const m = new Meta();
  assert.equal(m.awardRun({ ...stats }), expected);

  const w = new World();
  w.wave = 10; w.kills = 50; w.eliteKills = 2; w.bossKills = 1;
  assert.equal(w.darkMatterReward, expected, 'World and Meta cannot drift apart');
});

test('runReward survives garbage input', () => {
  assert.ok(Number.isFinite(runReward({ wave: NaN, kills: undefined })));
  assert.ok(runReward({ wave: -10, kills: -100 }) >= 0);
});

test('finite / intClamp sanitize non-numbers', () => {
  assert.equal(finite(NaN, 7), 7);
  assert.equal(finite(Infinity, 7), 7);
  assert.equal(finite('12', 0), 0, 'strings are not numbers');
  assert.equal(intClamp(3.7, 0, 5), 3);
  assert.equal(intClamp(Infinity, 1, 1000), 1, 'non-finite falls back to the minimum');
  assert.equal(intClamp(null, 2, 9), 2);
});

// ------------------------------------------------------------------- 土地 ---

test('土地 caps the building roster; overflow converts to minerals', () => {
  const m = new Meta();
  m.darkMatter = 1e9;
  const cap = landCapacity(m);
  assert.equal(cap, BASE_LAND, 'no estate → base land');

  // Fill the land with non-habitat buildings (no extra land bonus).
  for (let i = 0; i < cap; i++) m.buildings.push({ kind: 'factory', grade: 'f', level: 1 });
  const before = m.res.minerals;

  const rng = seqRng([0.99]); // force a building roll every time
  const res = pullEstate(m, 'building', rng);
  assert.equal(res.drop, null, 'no card when 土地 is full');
  assert.equal(res.kind, 'building');
  assert.ok(res.overflow >= LAND_OVERFLOW_MINERALS, 'overflow pays minerals');
  assert.equal(m.res.minerals, before + res.overflow);
  assert.equal(m.buildings.length, cap, 'roster did not grow');
  assert.ok(Number.isFinite(m.res.minerals));
});

test('居住环 increases 土地 so more buildings fit', () => {
  const m = new Meta();
  // landBonus = 2 · power · ceil(level/2)
  m.buildings.push({ kind: 'habitat', grade: 'c', level: 4, power: 3 });
  assert.equal(landCapacity(m), BASE_LAND + 12);

  // …and is capped: one absurd habitat cannot turn 土地 into unlimited space.
  const m2 = new Meta();
  m2.buildings.push({ kind: 'habitat', grade: 'sssr', level: MAX_UNIT_LEVEL, power: 10 });
  assert.equal(landCapacity(m2), BASE_LAND + ESTATE_CAPS.landBonus);
});

test('resource nodes start at level 1 and never go NaN on first 增值', () => {
  const m = new Meta();
  m.res.minerals = 1e6;
  const res = pullEstate(m, 'resource', seqRng([0.1]));
  assert.equal(res.drop.level, 1, 'drops are born at level 1');
  const r = res.drop;
  const p0 = resourcePower(r);
  const up = upgradeResource(m, r);
  assert.ok(up.ok, `first upgrade affordable (cost ${up.cost})`);
  assert.equal(r.level, 2);
  assert.ok(Number.isFinite(resourcePower(r)));
  assert.ok(resourcePower(r) > p0, 'leveling increases output');
});

test('增值 stops at MAX_UNIT_LEVEL and that level is payable', () => {
  const m = new Meta();
  const r = { kind: 'mine', grade: 'f', level: 1, power: 1 };
  m.resources.push(r);
  m.res.minerals = MINERAL_CAP;
  let paid = 0;
  for (let i = 0; i < MAX_UNIT_LEVEL + 20; i++) {
    const before = m.res.minerals;
    if (upgradeResource(m, r).ok) paid += before - m.res.minerals;
  }
  assert.equal(r.level, MAX_UNIT_LEVEL, 'level ceiling holds');
  assert.ok(paid < MINERAL_CAP, `SSSR promotion path is reachable (paid ${paid.toExponential(1)})`);
  assert.ok(Number.isFinite(resourcePower(r)));
  assert.ok(Number.isFinite(estateBonuses(m).mineralIncome));
  assert.equal(unitGrade({ grade: 'f', level: MAX_UNIT_LEVEL }), 'sssr', 'f → sssr at the ceiling');
});

test('estate dimensions are capped so a corrupt save cannot explode', () => {
  const m = new Meta();
  for (let i = 0; i < 5000; i++) m.resources.push({ kind: 'mine', grade: 'sssr', level: 1000, power: 1e6 });
  const b = estateBonuses(m);
  assert.ok(b.mineralIncome <= ESTATE_CAPS.mineralIncome);
  assert.ok(b.equipSlotsBonus <= ESTATE_CAPS.equipSlotsBonus);
  assert.ok(Number.isFinite(b.landBonus));
});

test('mineral stockpile never exceeds MINERAL_CAP', () => {
  const m = new Meta();
  for (let i = 0; i < 50; i++) m.resources.push({ kind: 'mine', grade: 'sssr', level: 1000, power: 1e6 });
  m.update(1e9, estateBonuses(m).mineralIncome);
  assert.ok(m.res.minerals <= MINERAL_CAP);
  assert.ok(Number.isFinite(m.res.minerals));
});

// ------------------------------------------------------------------ 幸运 ---

test('gachaLuck merges tech + drops + talent and is capped', () => {
  const m = new Meta();
  assert.equal(gachaLuck(m), 0, 'nothing owned → no luck');
  assert.equal(gachaLuck(null), 0);

  m.tech = { luck: 10 };                       // 量子幸运 Lv.10 → +0.5
  assert.ok(Math.abs(gachaLuck(m) - 0.5) < 1e-9);

  m.workshop.push({ name: '命运编织', grade: 'ssr', stat: 'luck', value: 0.3, attrs: [{ stat: 'luck', value: 0.3 }] });
  assert.ok(Math.abs(gachaLuck(m) - 0.8) < 1e-9, '词条 luck counts');

  m.resources.push({ kind: 'hero_hall', grade: 'sssr', level: 1000, power: 1e6 });
  assert.equal(gachaLuck(m), LUCK_CAP, 'talent luck counts but the total is capped');
});

test('computeBonuses.luck equals gachaLuck (one number, no drift)', () => {
  const m = new Meta();
  m.tech = { luck: 4 };
  m.workshop.push({ name: '熵减阵列', grade: 'c', stat: 'luck', value: 0.04, attrs: [{ stat: 'luck', value: 0.04 }] });
  assert.equal(computeBonuses(m).luck, gachaLuck(m));
});

// ------------------------------------------------------------- 抽卡定价 ---

test('gachaCost counts every pull, not only tech drops', () => {
  const m = new Meta();
  const c0 = gachaCost(m);
  m.buildings.push({ kind: 'factory', grade: 'f', level: 1 });
  m.resources.push({ kind: 'mine', grade: 'f', level: 1 });
  assert.ok(pullCount(m) >= 2);
  assert.ok(gachaCost(m) > c0, 'non-tech pulls raise the price too');
});

test('land-overflow pulls are remembered and still priced', () => {
  const m = new Meta();
  m.darkMatter = 1e9;
  const cap = landCapacity(m);
  for (let i = 0; i < cap; i++) m.buildings.push({ kind: 'factory', grade: 'f', level: 1 });
  const before = pullCount(m);
  const res = tryPull(m, seqRng([0.8])); // building branch
  assert.equal(res.estateKind, 'building');
  assert.equal(res.drop, null);
  assert.ok(res.overflow > 0);
  assert.equal(m.landOverflow, 1);
  assert.equal(pullCount(m), before + 1, 'a converted pull still costs the next one more');
  assert.ok(m.gachaLog[0].name.includes('土地已满'), 'history explains the empty drop');
});

// ------------------------------------------------------------------ 空间 ---

test('deployWeapon occupies a unique slot and refuses double deployment', () => {
  const m = new Meta();
  const a = forgeWeapon(m);
  const b = forgeWeapon(m);
  const c = forgeWeapon(m);
  m.weapons.push(a, b, c);

  assert.deepEqual(deployWeapon(m, a, 2), { ok: true, slot: 0 });
  assert.deepEqual(deployWeapon(m, b, 2), { ok: true, slot: 1 });
  assert.deepEqual(deployWeapon(m, c, 2), { ok: false, reason: 'noslot' });
  assert.deepEqual(deployWeapon(m, a, 2), { ok: false, reason: 'deployed' }, '稀有装备不可重复部署');
  assert.ok(isDeployed(a, 2) && !isDeployed(c, 2));

  unequipWeapon(a);
  assert.equal(a.orbitSlot, null);
  assert.deepEqual(deployWeapon(m, c, 2), { ok: true, slot: 0 }, 'freed slot is reusable');
});

test('normalizeDeployments clears vanished and duplicated slots', () => {
  const m = new Meta();
  const a = forgeWeapon(m);
  const b = forgeWeapon(m);
  const c = forgeWeapon(m);
  m.weapons.push(a, b, c);
  a.orbitSlot = 0;
  b.orbitSlot = 0; // duplicate (corrupt save)
  c.orbitSlot = 7; // beyond capacity

  const changed = normalizeDeployments(m, 4);
  assert.equal(changed, 2);
  assert.equal(a.orbitSlot, 0, 'first occupant keeps the slot');
  assert.equal(b.orbitSlot, null);
  assert.equal(c.orbitSlot, null);
  assert.equal(normalizeDeployments(m, 4), 0, 'idempotent');
});

test('a weapon on a non-existent slot contributes no bonus', () => {
  const m = new Meta();
  const w = forgeWeapon(m);
  m.weapons.push(w);
  w.orbitSlot = 9; // far beyond the base capacity of 4 platforms

  assert.deepEqual(aggregateWeapons(m.weapons, 4), {}, 'slot 9 of capacity 4 is out of range');
  w.orbitSlot = 3;
  const withRoom = aggregateWeapons(m.weapons, 4);
  assert.ok(Object.keys(withRoom).length > 0, 'slot 3 of capacity 4 deploys normally');

  // computeBonuses resolves 空间 first, so a stale out-of-range slot is excluded
  // from the bonus delta even though orbitSlot is non-null (old/corrupt save).
  w.orbitSlot = 9;
  const capacity = 4 + estateBonuses(m).equipSlotsBonus;
  const b = computeBonuses(m);
  assert.equal(b.orbitSlots, capacity);
  assert.equal(capacity, 4, 'no estate → base 空间 of 4 platforms');
  for (const [k] of Object.entries(w.currentStats())) {
    const base = ['damageMul', 'cooldownMul', 'incomeMul', 'bountyMul'].includes(k) ? 1 : 0;
    const tol = k === 'maxShieldBonus' ? 1 : 1e-9;
    assert.ok(Math.abs(b[k] - base) <= tol, `${k}: ${b[k]} must not include a stale weapon`);
  }
});

test('promotionInfo reports the road to the next 评级', () => {
  const w = new Weapon({ name: 'x', type: 'attack', grade: 'd' });
  assert.equal(promotionInfo(w).toNext, 100);
  assert.equal(promotionInfo(w).perGrade, 100);
  w.enhancements = 150;
  assert.equal(w.grade, 'c', '150 强化 = 1 晋升 (d→c)');
  assert.equal(promotionInfo(w).toNext, 50);
  assert.equal(promotionInfo(w).maxed, false);

  const top = new Weapon({ name: 'y', type: 'attack', grade: 'sssr' });
  top.enhancements = 1234;
  assert.equal(promotionInfo(top).maxed, true);
  assert.equal(promotionInfo(top).toNext, 0);
  assert.equal(top.grade, 'sssr');
});

test('enhancement always raises final stats and the price stays finite', () => {
  const w = new Weapon({ name: 'z', type: 'attack', grade: 'f' });
  let prev = w.currentStats().damageMul;
  for (let i = 0; i <= 400; i += 40) {
    const v = w.currentStats().damageMul;
    assert.ok(v >= prev - 1e-9, `stats never shrink at ${i}`);
    assert.ok(Number.isFinite(w.enhanceCost()));
    prev = v;
    w.enhancements = i;
  }
  assert.ok(w.enhanceCost() < 15 * Math.pow(1.015, 400) / 5, 'flattened tail is cheaper');
});

test('forgeCost stays monotonic and reachable for a huge roster', () => {
  const m = new Meta();
  let prev = 0;
  for (let i = 0; i < 120; i++) {
    m.weapons.push(forgeWeapon(m));
    const c = forgeCost(m);
    assert.ok(c >= prev);
    assert.ok(Number.isFinite(c));
    prev = c;
  }
  assert.ok(forgeCost(m) < 120 * Math.pow(1.15, 120) / 1000, 'tail flattened vs pure exponential');
});

test('Weapon.setEnhPerLevel bounds the factory bonus', () => {
  const saved = Weapon.enhPerLevel;
  try {
    Weapon.setEnhPerLevel(0.9);
    assert.equal(Weapon.enhPerLevel, 0.1, 'upper bound');
    Weapon.setEnhPerLevel(-5);
    assert.equal(Weapon.enhPerLevel, 0.001, 'lower bound');
    Weapon.setEnhPerLevel(NaN);
    assert.equal(Weapon.enhPerLevel, 0.01, 'fallback');
    const w = new Weapon({ name: 'q', type: 'attack', grade: 'c' });
    w.enhancements = 1e6;
    assert.ok(Number.isFinite(w.currentStats().damageMul));
  } finally {
    Weapon.enhPerLevel = saved;
  }
});

// --------------------------------------------------------------- 存档安全 ---

test('serialize writes only finite numbers even for a poisoned state', () => {
  const m = new Meta();
  m.darkMatter = Infinity;
  m.res.minerals = NaN;
  m.bestWave = undefined;
  m.landOverflow = 'x';
  const data = m.serialize();
  assert.ok(Number.isFinite(data.darkMatter));
  assert.ok(Number.isFinite(data.res.minerals));
  assert.ok(Number.isFinite(data.bestWave));
  assert.ok(Number.isFinite(data.landOverflow));
  assert.equal(JSON.stringify(data).includes('null'), false, 'JSON null means NaN on reload');
});

test('deserialize rejects negative and non-finite injected values', () => {
  const m = new Meta();
  m.darkMatter = 500;
  m.tech = { damage: 3 };
  m.buildings = [{ kind: 'factory', grade: 'f', level: 2 }];
  m.resources = [{ kind: 'mine', grade: 'c', level: 1, power: 4 }];
  const raw = JSON.parse(JSON.stringify(m.serialize()));
  raw.res.minerals = -1e30;
  raw.tech.damage = Infinity;
  raw.tech.rate = '9000';
  raw.buildings[0].level = NaN;
  raw.resources[0].power = '9000';
  raw.darkMatter = -5;
  const back = Meta.deserialize(raw, Weapon);
  assert.equal(back.res.minerals, 0, 'negative stockpile is dropped');
  assert.equal(back.darkMatter, 0, 'negative balance is dropped');
  assert.equal(back.techLevel('damage'), 0, 'non-finite tech level → 0');
  assert.equal(back.techLevel('rate'), 0, 'string tech level → 0');
  assert.equal(back.buildings[0].level, 1, 'NaN level falls back to 1');
  assert.equal(back.resources[0].power, 1, 'string power falls back to 1');
  const b = computeBonuses(back);
  for (const v of Object.values(b)) {
    if (typeof v === 'number') assert.ok(Number.isFinite(v), 'no NaN bonus from a dirty save');
  }
});

test('computeBonuses clamps an over-bought tech tree', () => {
  const m = new Meta();
  m.tech = { damage: 1e9, luck: -4, orbit: 1e6 };
  const b = computeBonuses(m);
  assert.equal(b.damageMul, 1 + 0.08 * 20, '火力强化 stops at its max 20');
  assert.equal(b.luck, 0, 'negative luck level contributes nothing');
  assert.equal(b.orbitSlots, 4 + 6, '轨道扩展 stops at its max 6');
});
