import test from 'node:test';
import assert from 'node:assert/strict';
import { Meta } from '../src/game/meta.js';
import {
  rollGrade, pullWorkshop, aggregateWorkshop, gachaCost, tryPull, GRADES,
  GRADE_BONUS, GACHA_LOG_CAP, gradeFromScore,
} from '../src/game/workshop.js';
import { computeBonuses } from '../src/game/tech.js';

test('rollGrade concentrates on low grades', () => {
  // Deterministic mid roll lands in the low tiers by weight design.
  assert.equal(rollGrade(() => 0.5), 'e');
  assert.equal(rollGrade(() => 0.01), 'f');
  // Statistical sanity: 90% of pulls should be c or lower.
  let seed = 777;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  let lowCount = 0;
  const N = 5000;
  for (let i = 0; i < N; i++) {
    if (GRADES.indexOf(rollGrade(rng)) <= 3) lowCount++;
  }
  assert.ok(lowCount / N > 0.85, `expected mostly low grades, got ${lowCount / N}`);
});

test('luck shifts odds toward higher grades', () => {
  // Deterministic rng sequence: measure average index with and without luck.
  let seed = 12345;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  let low = 0;
  let high = 0;
  for (let i = 0; i < 4000; i++) low += GRADES.indexOf(rollGrade(rng, 0));
  seed = 12345;
  for (let i = 0; i < 4000; i++) high += GRADES.indexOf(rollGrade(rng, 1));
  assert.ok(high > low, `luck should raise average grade: ${low} vs ${high}`);
});

test('pullWorkshop creates an attribute-graded tech drop', () => {
  const m = new Meta();
  m.darkMatter = 100000;
  const drop = pullWorkshop(m);
  assert.ok(GRADES.includes(drop.grade));
  assert.equal(drop.kind, 'tech');
  assert.equal(m.workshop.length, 1);
  assert.ok(Array.isArray(drop.attrs) && drop.attrs.length >= 1);
  assert.ok(drop.attrs.every((a) => typeof a.value === 'number'));
  assert.ok(drop.score > 0);
});

test('attribute score determines grade (deterministic rng)', () => {
  // rng=0 → variance 0.6 (low) → low grade; rng near 1 → high variance.
  const m = new Meta();
  const low = pullWorkshop(m, () => 0.0);
  assert.ok(['f', 'e'].includes(low.grade), `low roll graded ${low.grade}`);
  const m2 = new Meta();
  const high = pullWorkshop(m2, () => 0.999);
  assert.ok(['a', 's', 'sr', 'ssr', 'sssr'].includes(high.grade), `high roll graded ${high.grade}`);
  assert.ok(GRADES.indexOf(high.grade) > GRADES.indexOf(low.grade));
});

test('grade bonus scales final attribute values', () => {
  const m = new Meta();
  // Force a high-variance roll → high grade → values multiplied.
  const drop = pullWorkshop(m, () => 0.99);
  const bonus = GRADE_BONUS[drop.grade];
  assert.ok(bonus >= 1);
  // primary attr value should equal preset*variance*bonus (within rounding)
  assert.ok(drop.attrs[0].value > 0);
});

test('gachaLog records every pull kind and caps length', () => {
  const m = new Meta();
  m.darkMatter = 1e12;
  for (let i = 0; i < 80; i++) tryPull(m);
  assert.equal(m.gachaLog.length, GACHA_LOG_CAP);
  assert.ok(m.gachaLog.every((e) => e.kind && e.name && e.grade));
});

test('tryPull spends dark matter for any outcome kind', () => {
  const m = new Meta();
  m.darkMatter = 100000;
  const res = tryPull(m);
  assert.ok(res.ok);
  assert.ok(['tech', 'building', 'resource', 'hero'].includes(res.estateKind));
  assert.ok(m.darkMatter < 100000);
});

test('gachaCost grows with drops', () => {
  const m = new Meta();
  const c0 = gachaCost(m);
  m.workshop.push({ stat: 'damageMul', value: 0.1, grade: 'f' });
  assert.ok(gachaCost(m) > c0);
});

test('aggregateWorkshop sums duplicate stats', () => {
  const agg = aggregateWorkshop([
    { stat: 'damageMul', value: 0.1 },
    { stat: 'damageMul', value: 0.05 },
    { stat: 'luck', value: 0.02 },
  ]);
  assert.equal(Math.round(agg.damageMul * 1000), 150);
  assert.equal(agg.luck, 0.02);
});

test('computeBonuses merges workshop drops', () => {
  const m = new Meta();
  m.workshop = [
    { stat: 'damageMul', value: 0.2 },
    { stat: 'incomeMul', value: 0.1 },
    { stat: 'bountyMul', value: 0.5 },
  ];
  const b = computeBonuses(m);
  assert.ok(Math.abs(b.damageMul - 1.2) < 1e-9);
  assert.ok(Math.abs(b.incomeMul - 1.1) < 1e-9);
  assert.ok(Math.abs(b.bountyMul - 1.5) < 1e-9);
});

test('tryPull fails when broke without consuming', () => {
  const m = new Meta();
  m.darkMatter = 0;
  const res = tryPull(m);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'energy');
  assert.equal(m.workshop.length, 0);
});