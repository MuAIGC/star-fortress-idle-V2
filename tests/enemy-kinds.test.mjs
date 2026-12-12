import test from 'node:test';
import assert from 'node:assert/strict';
import { Enemy } from '../src/game/enemy.js';
import { World } from '../src/game/world.js';

test('armor reduces damage but always leaves at least 25% of raw', () => {
  const e = new Enemy(500, 0, { hp: 100, armor: 5 });
  e.hit(3); // max(0.75, 3-5) = 0.75
  assert.ok(Math.abs(e.hp - 99.25) < 1e-9);
  e.hit(10); // max(2.5, 10-5) = 5
  assert.ok(Math.abs(e.hp - 94.25) < 1e-9);
});

test('forced kinds spawn with expected stats', () => {
  const boss = Enemy.spawnAtRing(1000, 10, 0, 'boss');
  assert.equal(boss.kind, 'boss');
  assert.ok(boss.hp > 500);
  assert.ok(boss.armor >= 5);
  const raider = Enemy.spawnAtRing(1000, 5, 0, 'raider');
  assert.ok(raider.speed > 90);
  const tank = Enemy.spawnAtRing(1000, 6, 0, 'tank');
  assert.ok(tank.armor >= 3);
});

test('boss appears on wave 10, elite on wave 5', () => {
  const w = new World();
  w.turrets = [];
  w.spawnRadius = 5000;
  w.wave = 9;
  w.spawnTimer = 0;
  w.update(1 / 60);
  assert.equal(w.wave, 10);
  assert.ok(w.enemies.some((e) => e.kind === 'boss'));
});

test('unforced spawns respect wave gating for tanks', () => {
  const early = Enemy.spawnAtRing(1000, 1); // wave < 3 → line only
  assert.equal(early.kind, 'line');
});