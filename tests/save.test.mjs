import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal localStorage stub for Node.
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const { World } = await import('../src/game/world.js');
const { serialize, save, load, clearSave } = await import('../src/game/save.js');

test('serialize round-trips through save/load', () => {
  const w = new World();
  w.energy = 250;
  w.wave = 7;
  w.kills = 33;
  w.shield = 64;
  w.addTurret(300, 1.2, 'missile').level = 3;
  save(w);

  const w2 = new World();
  w2.turrets.length = 0;
  w2.energy = 0;
  const res = load(w2);
  assert.ok(res.restored);
  assert.equal(w2.wave, 7);
  assert.equal(w2.kills, 33);
  assert.equal(w2.shield, 64);
  assert.equal(w2.turrets.length, 4); // 3 starter + 1 saved... starter cleared first
  const missile = w2.turrets.find((t) => t.type === 'missile');
  assert.ok(missile && missile.level === 3);
});

test('load with corrupt save starts fresh', () => {
  store.set('sfv2-save', '{not json');
  const w = new World();
  const res = load(w);
  assert.equal(res.restored, false);
});

test('offline earnings accrue capped by save age', () => {
  const w = new World();
  const data = serialize(w);
  data.t = Date.now() - 3600_000; // 1 hour ago
  store.set('sfv2-save', JSON.stringify(data));
  const w2 = new World();
  const res = load(w2);
  assert.ok(res.restored);
  // 1h * 1.2/s ≈ 4320, allow rounding slack
  assert.ok(res.offlineEnergy > 4200 && res.offlineEnergy < 4400);
});

test('clearSave removes the record', () => {
  save(new World());
  clearSave();
  assert.equal(store.get('sfv2-save'), undefined);
});
test('defeated runs are never persisted (reload-farm exploit closed)', () => {
  const w = new World();
  save(w);
  assert.ok(store.get('sfv2-save'), 'live run persists');
  w.gameOver = true;
  save(w); // autosave/unload after defeat must wipe, not store
  assert.equal(store.get('sfv2-save'), undefined);
});

test('legacy shield-0 saves are discarded on load', () => {
  const w = new World();
  w.wave = 30;
  const data = serialize(w);
  data.shield = 0; // old defeated-state save
  store.set('sfv2-save', JSON.stringify(data));
  const w2 = new World();
  const res = load(w2);
  assert.equal(res.restored, false);
  assert.equal(store.get('sfv2-save'), undefined, 'corrupt defeated save removed');
});
