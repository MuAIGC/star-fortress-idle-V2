import test from 'node:test';
import assert from 'node:assert/strict';
import { Meta } from '../src/game/meta.js';
import { Hero } from '../src/game/hero.js';
import { HeroManager } from '../src/game/heroAuto.js';
import { World } from '../src/game/world.js';
import { gachaCost } from '../src/game/workshop.js';

const hero = (grade, role = 'engineer') =>
  new Hero({ name: 'T', role, grade });

test('autoProcess upgrades the cheapest affordable building', () => {
  const m = new Meta();
  m.buildings.push({ kind: 'factory', grade: 'c', level: 1, power: 4 });
  m.buildings.push({ kind: 'habitat', grade: 'f', level: 1, power: 1 });
  m.res.minerals = 1e6;
  const mgr = new HeroManager();
  const msg = mgr.autoProcess(m);
  assert.ok(msg);
  // cheapest is the f-grade habitat (power 1)
  assert.equal(m.buildings.find((b) => b.kind === 'habitat').level, 2);
});

test('autoProcess does nothing without minerals', () => {
  const m = new Meta();
  m.buildings.push({ kind: 'factory', grade: 'c', level: 1, power: 4 });
  m.res.minerals = 0;
  const mgr = new HeroManager();
  assert.equal(mgr.autoProcess(m), null);
});

test('autoShield repairs with minerals and scales with authority', () => {
  const m = new Meta();
  const w = new World();
  w.turrets = [];
  w.shield = 50;
  m.res.minerals = 1000;
  const mgr = new HeroManager();
  const low = hero('e'); // auth 2... needs ≥5 gate in tick; call directly here
  const high = hero('ssr'); // auth 9
  const msgLow = mgr.autoShield(m, w, low);
  assert.ok(msgLow.includes('+8')); // 6 + auth2
  assert.equal(w.shield, 58);
  const msgHigh = mgr.autoShield(m, w, high);
  assert.ok(msgHigh.includes('+15')); // 6 + auth9
  assert.equal(w.shield, 73);
});

test('autoShield respects full shield and empty pockets', () => {
  const m = new Meta();
  const w = new World();
  w.turrets = [];
  w.shield = w.maxShield;
  m.res.minerals = 1000;
  const mgr = new HeroManager();
  assert.equal(mgr.autoShield(m, w, hero('ssr')), null);
  w.shield = 10;
  m.res.minerals = 0;
  assert.equal(mgr.autoShield(m, w, hero('ssr')), null);
});

test('autoGacha keeps a reserve and respects the master switch', () => {
  const m = new Meta();
  m.darkMatter = gachaCost(m) * 2; // below 3× reserve
  const mgr = new HeroManager();
  assert.equal(mgr.autoGacha(m), null);
  m.darkMatter = gachaCost(m) * 5;
  const before = m.darkMatter;
  const msg = mgr.autoGacha(m);
  assert.ok(msg);
  assert.ok(m.darkMatter < before);

  m.autoGacha = false;
  const dm = m.darkMatter;
  // tick-level gate
  m.heroes.push(hero('sssr', 'oracle'));
  const mgr2 = new HeroManager();
  const acts = mgr2.tick(m, 100, { world: null, onMetaChanged: null });
  assert.ok(!acts.some((a) => a.includes('自动抽取')));
  assert.equal(m.darkMatter, dm);
});

test('tick fires automation only with sufficient authority', () => {
  const m = new Meta();
  m.buildings.push({ kind: 'factory', grade: 'c', level: 1, power: 4 });
  m.res.minerals = 1e6;
  m.heroes.push(hero('d')); // auth 4 — enough for processing
  const mgr = new HeroManager();
  const acts = mgr.tick(m, 30, { world: null, onMetaChanged: null });
  assert.ok(acts.some((a) => a.includes('自动增值')));
});

test('automation cadence scales with hero automation speed', () => {
  const m = new Meta();
  m.buildings.push({ kind: 'factory', grade: 'c', level: 1, power: 4 });
  m.res.minerals = 1e6;
  const slow = new Meta();
  slow.buildings.push({ kind: 'factory', grade: 'c', level: 1, power: 4 });
  slow.res.minerals = 1e6;
  m.heroes.push(hero('d')); // auth 4 → automation ×3
  slow.heroes.push(hero('f')); // auth 1 → no processing at all
  const mgr = new HeroManager();
  mgr.tick(m, 9, { world: null }); // 9s × 3 = 27 > 25 → fires
  const acts = mgr.tick(slow, 9, { world: null });
  assert.ok(acts.length === 0);
});

test('heroes level up from automated work', () => {
  const h = hero('ssr');
  HeroManager.levelUp(h);
  assert.equal(h.level, 1);
  for (let i = 0; i < 24; i++) HeroManager.levelUp(h);
  assert.equal(h.workDone, 25);
  assert.equal(h.level, 2);
});
test('autoDeploy places turrets automatically within energy and cap', () => {
  const w = new World();
  w.turrets = [];
  w.energy = 500;
  const mgr = new HeroManager();
  const msg = mgr.autoDeploy(new Meta(), w);
  assert.ok(msg);
  assert.ok(w.turrets.length >= 1);
  // energy was spent, never negative
  assert.ok(w.energy >= 0);
});

test('autoDeploy refuses when energy is insufficient', () => {
  const w = new World();
  w.turrets = [];
  w.energy = 0;
  const mgr = new HeroManager();
  assert.equal(mgr.autoDeploy(new Meta(), w), null);
  assert.equal(w.turrets.length, 0);
});

test('autoDeploy respects the field cap', () => {
  const w = new World();
  w.energy = 1000000;
  // Fill both rings' 24 slots exactly (48 > cap 30).
  for (const radius of [200, 320]) {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      w.tryBuild('pulse', Math.cos(a) * radius, Math.sin(a) * radius);
    }
  }
  assert.ok(w.turrets.length >= 30);
  const mgr = new HeroManager();
  assert.equal(mgr.autoDeploy(new Meta(), w), null);
});

test('tick auto-deploys only with authority >= 2', () => {
  const low = new Meta();
  low.heroes.push(hero('f')); // authority 1
  const w = new World();
  w.turrets = [];
  w.energy = 500;
  const mgr = new HeroManager();
  mgr.tick(low, 30, { world: w });
  assert.equal(w.turrets.length, 0, 'authority 1 cannot deploy');

  const high = new Meta();
  high.heroes.push(hero('e')); // authority 2
  const w2 = new World();
  w2.turrets = [];
  w2.energy = 500;
  const mgr2 = new HeroManager();
  mgr2.tick(high, 30, { world: w2 });
  assert.ok(w2.turrets.length >= 1, 'authority 2 deploys automatically');
});

test('autoDeploy keeps an energy reserve for upgrades', () => {
  const w = new World();
  w.turrets = [];
  w.wave = 0;
  w.energy = 40; // exactly one pulse cost, below cost+reserve
  const mgr = new HeroManager();
  assert.equal(mgr.autoDeploy(new Meta(), w), null, 'must hold back to keep reserve');
  w.energy = 40 + 25 + 1; // above cost+reserve
  assert.ok(mgr.autoDeploy(new Meta(), w), 'builds once reserve satisfied');
});

test('autoDeploy field cap scales with wave', () => {
  const w = new World();
  w.turrets = [];
  w.wave = 0;
  w.energy = 1e6;
  const mgr = new HeroManager();
  // wave 0 cap = 6; fill to cap then assert it stops
  for (let i = 0; i < 10; i++) mgr.autoDeploy(new Meta(), w);
  assert.ok(w.turrets.length <= 6, `cap at wave 0 is 6, got ${w.turrets.length}`);
  const before = w.turrets.length;
  mgr.autoDeploy(new Meta(), w);
  assert.equal(w.turrets.length, before, 'cap enforced at wave 0');
  w.wave = 20; // cap = 6+24 = 30
  w.energy = 1e6;
  while (w.turrets.length < 20) mgr.autoDeploy(new Meta(), w);
  assert.ok(w.turrets.length > 6, 'cap grows with wave');
});
