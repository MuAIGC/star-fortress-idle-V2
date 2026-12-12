import test from 'node:test';
import assert from 'node:assert/strict';
import { Camera } from '../src/core/camera.js';

const VW = 1280;
const VH = 800;

test('world origin maps to screen center at zoom 1', () => {
  const cam = new Camera();
  const p = cam.toScreen(0, 0, VW, VH);
  assert.equal(p.x, VW / 2);
  assert.equal(p.y, VH / 2);
});

test('toWorld/toScreen are inverses', () => {
  const cam = new Camera();
  cam.zoom = 2.5;
  cam.x = 137;
  cam.y = -42;
  const w = { x: 512, y: -99 };
  const s = cam.toScreen(w.x, w.y, VW, VH);
  const back = cam.toWorld(s.x, s.y, VW, VH);
  assert.ok(Math.abs(back.x - w.x) < 1e-9);
  assert.ok(Math.abs(back.y - w.y) < 1e-9);
});

test('zoomAt keeps the point under the cursor stationary', () => {
  const cam = new Camera();
  cam.x = 100;
  cam.y = 50;
  const sx = 900;
  const sy = 300;
  const before = cam.toWorld(sx, sy, VW, VH);
  cam.zoomAt(sx, sy, 1.8, VW, VH);
  const after = cam.toWorld(sx, sy, VW, VH);
  assert.ok(Math.abs(after.x - before.x) < 1e-6);
  assert.ok(Math.abs(after.y - before.y) < 1e-6);
});

test('zoom is clamped to [minZoom, maxZoom]', () => {
  const cam = new Camera();
  for (let i = 0; i < 100; i++) cam.zoomAt(100, 100, 1.5, VW, VH);
  assert.equal(cam.zoom, cam.maxZoom);
  for (let i = 0; i < 200; i++) cam.zoomAt(100, 100, 0.5, VW, VH);
  assert.equal(cam.zoom, cam.minZoom);
});

test('pan moves camera opposite to drag direction', () => {
  const cam = new Camera();
  cam.pan(100, 50);
  assert.equal(cam.x, -100);
  assert.equal(cam.y, -50);
});

test('worldBounds grows with margin and shrinks with zoom', () => {
  const cam = new Camera();
  const b1 = cam.worldBounds(VW, VH, 0);
  assert.equal(b1.right - b1.left, VW);
  cam.zoom = 2;
  const b2 = cam.worldBounds(VW, VH, 0);
  assert.equal(b2.right - b2.left, VW / 2);
  const b3 = cam.worldBounds(VW, VH, 0.5);
  assert.ok(b3.right - b3.left > VW / 2);
});