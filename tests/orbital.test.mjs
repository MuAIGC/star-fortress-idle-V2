import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/game/world.js';
import { forgeWeapon } from '../src/game/weapon.js';
import { Enemy } from '../src/game/enemy.js';
import { OrbitalPlatform, ORBITAL_RADIUS } from '../src/game/orbital.js';

test('setOrbital builds platforms only for equipped weapons', () => {
  const w = new World();
  w.turrets = [];
  const wep = forgeWeapon({ techLevel: () => 0, workshop: [] });
  wep.orbitSlot = 1;
  const stored = forgeWeapon({ techLevel: () => 0, workshop: [] });
  w.setOrbital(4, [wep, stored]);
  assert.equal(w.platforms.length, 1);
  assert.equal(w.platforms[0].slot, 1);
  // Platform sits on the orbital ring.
  const p = w.platforms[0];
  assert.ok(Math.abs(Math.hypot(p.x, p.y) - ORBITAL_RADIUS) < 1e-9);
});

test('slots beyond tech limit are ignored', () => {
  const w = new World();
  w.turrets = [];
  const wep = forgeWeapon({ techLevel: () => 0, workshop: [] });
  wep.orbitSlot = 5;
  w.setOrbital(4, [wep]);
  assert.equal(w.platforms.length, 0);
});

test('orbital platform fires at threats in range', () => {
  const w = new World();
  w.turrets = [];
  const wep = forgeWeapon({ techLevel: () => 0, workshop: [] });
  wep.orbitSlot = 0;
  w.setOrbital(4, [wep]);
  // Put an enemy near the platform's angle region.
  const p = w.platforms[0];
  const e = new Enemy(p.x + 100, p.y + 100, { hp: 200 });
  w.enemies.push(e);
  w.update(1 / 60);
  assert.ok(w.projectiles.length >= 1, 'platform should fire');
  const shot = w.projectiles[0];
  assert.equal(shot.kind, 'orbital');
  assert.ok(shot.damage > 0);
});

test('attack weapons hit harder than others at same grade', () => {
  const mk = (type) => {
    const w = forgeWeapon({ techLevel: () => 0, workshop: [] });
    w.type = type;
    w.baseGrade = 's';
    return new OrbitalPlatform(0, 4, w).damage;
  };
  assert.ok(mk('attack') > mk('defense'));
});

test('platform damage scales with enhancements', () => {
  const w = forgeWeapon({ techLevel: () => 0, workshop: [] });
  const p1 = new OrbitalPlatform(0, 4, w);
  const d0 = p1.damage;
  w.enhancements = 50;
  assert.ok(p1.damage > d0);
});