import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const { Meta, saveMeta, loadMeta, clearMeta, ensureStarterHero } = await import('../src/game/meta.js');
const { Hero } = await import('../src/game/hero.js');
const { World } = await import('../src/game/world.js');

test('awardRun computes dark matter from wave/kills/elites/bosses', () => {
  const m = new Meta();
  const dm = m.awardRun({ wave: 10, kills: 50, eliteKills: 2, bossKills: 1 });
  assert.ok(dm > 0);
  assert.equal(m.darkMatter, dm);
  assert.equal(m.bestWave, 10);
  assert.equal(m.totalRuns, 1);
});

test('bestWave only increases', () => {
  const m = new Meta();
  m.awardRun({ wave: 20, kills: 0 });
  m.awardRun({ wave: 5, kills: 0 });
  assert.equal(m.bestWave, 20);
});

test('spendDarkMatter respects balance', () => {
  const m = new Meta();
  m.darkMatter = 100;
  assert.equal(m.spendDarkMatter(60), true);
  assert.equal(m.darkMatter, 40);
  assert.equal(m.spendDarkMatter(50), false);
  assert.equal(m.darkMatter, 40);
});

test('meta survives save/load round-trip', () => {
  const m = new Meta();
  m.darkMatter = 777;
  m.tech = { damage: 3 };
  m.workshop = [{ id: 'w1', grade: 'b' }];
  saveMeta(m);
  const m2 = loadMeta(null);
  assert.equal(m2.darkMatter, 777);
  assert.equal(m2.techLevel('damage'), 3);
  assert.equal(m2.workshop.length, 1);
});

test('world darkMatterReward matches meta formula', () => {
  const w = new World();
  w.turrets = [];
  w.wave = 12;
  w.kills = 80;
  w.eliteKills = 3;
  w.bossKills = 1;
  const expected = Math.floor(
    8 * Math.pow(12, 1.15) + 80 * 0.5 + 3 * 25 + 1 * 150,
  );
  assert.equal(w.darkMatterReward, expected);
});

test('elite and boss kills are tracked separately', () => {
  const w = new World();
  w.turrets = [];
  w.onKill({ x: 0, y: 500, radius: 10, bounty: 5, elite: true, kind: 'elite' });
  w.onKill({ x: 0, y: 500, radius: 30, bounty: 50, elite: true, kind: 'boss' });
  assert.equal(w.eliteKills, 1);
  assert.equal(w.bossKills, 1);
});

test('clearMeta wipes progress', () => {
  saveMeta(new Meta());
  clearMeta();
  const m = loadMeta(null);
  assert.equal(m.darkMatter, 0);
});
test('ensureStarterHero guarantees an owner for auto-deploy', () => {
  const m = new Meta();
  const hero = ensureStarterHero(m);
  assert.ok(hero);
  assert.ok(hero.authority >= 2, 'starter can auto-deploy');
  assert.equal(m.heroes.length, 1);
  // idempotent when roster already has heroes
  assert.equal(ensureStarterHero(m), null);
  const m2 = new Meta();
  m2.heroes.push(new Hero({ name: 'x', role: 'steward', grade: 'f' }));
  assert.equal(ensureStarterHero(m2), null);
});

test('starter hero survives serialization', () => {
  const m = new Meta();
  ensureStarterHero(m);
  const m2 = Meta.deserialize(JSON.parse(JSON.stringify(m.serialize())), null);
  assert.equal(m2.heroes.length, 1);
  assert.equal(m2.heroes[0].starter, true);
});
