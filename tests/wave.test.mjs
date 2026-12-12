import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/game/world.js';
import { Enemy } from '../src/game/enemy.js';

test('elite cruiser spawns on every 5th wave', () => {
  const w = new World();
  w.turrets = [];
  w.spawnRadius = 3000; // keep them far away
  // Force wave 5 directly.
  w.wave = 4;
  w.spawnTimer = 0;
  w.update(1 / 60);
  assert.equal(w.wave, 5);
  assert.ok(w.enemies.some((e) => e.elite), 'wave 5 must include an elite');
  assert.ok(w.waveBanner > 0, 'wave banner triggered');
});

test('shield regenerates slowly when not hit', () => {
  const w = new World();
  w.turrets = [];
  w.shield = 50;
  w.spawnTimer = 9999; // no spawns
  for (let i = 0; i < 60; i++) w.update(1 / 60);
  assert.ok(w.shield > 50 && w.shield <= 52.2); // 2.0/s regen
});

test('reset restores initial state', () => {
  const w = new World();
  w.wave = 9;
  w.kills = 40;
  w.shield = 12;
  w.energy = 500;
  w.gameOver = true;
  w.reset();
  assert.equal(w.wave, 0);
  assert.equal(w.kills, 0);
  assert.equal(w.shield, w.maxShield);
  assert.equal(w.energy, 60); // starter budget restored
  assert.equal(w.gameOver, false);
  assert.equal(w.turrets.length, 3, 'starter turrets restored');
});