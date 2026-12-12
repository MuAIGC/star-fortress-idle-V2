import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/game/world.js';
import { Enemy } from '../src/game/enemy.js';

test('world emits wave event with boss flag', () => {
  const w = new World();
  w.turrets = [];
  w.wave = 9;
  w.spawnTimer = 0;
  w.update(1 / 60);
  const waveEv = w.drainEvents().find((e) => e.type === 'wave');
  assert.ok(waveEv);
  assert.equal(waveEv.boss, true);
  assert.equal(w.events.length, 0, 'drain empties the queue');
});

test('kill event carries elite/kind info', () => {
  const w = new World();
  w.turrets = [];
  const e = new Enemy(300, 0, { hp: 5, elite: true, kind: 'elite' });
  w.onKill(e);
  const ev = w.drainEvents().find((x) => x.type === 'kill');
  assert.ok(ev);
  assert.equal(ev.elite, true);
});

test('event queue is bounded', () => {
  const w = new World();
  for (let i = 0; i < 200; i++) w.emit('tick');
  assert.ok(w.events.length <= 64);
});