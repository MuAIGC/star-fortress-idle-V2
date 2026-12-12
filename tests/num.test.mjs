import test from 'node:test';
import assert from 'node:assert/strict';
import { fmt, fmt1 } from '../src/utils/num.js';

test('below 万 shows plain digits', () => {
  assert.equal(fmt(0), '0');
  assert.equal(fmt(9999), '9999');
  assert.equal(fmt(9999.9), '9999');
});

test('万-level formatting', () => {
  assert.equal(fmt(10000), '1万');
  assert.equal(fmt(12345), '1万2345');
  assert.equal(fmt(99999999), '9999万9999');
});

test('亿-level formatting with multiple segments', () => {
  assert.equal(fmt(100000000), '1亿');
  assert.equal(fmt(123456789), '1亿2345万6789');
  assert.equal(fmt(200000000), '2亿');
});

test('higher units chain correctly', () => {
  assert.equal(fmt(1e12), '1兆');
  assert.equal(fmt(1e16), '1京');
  assert.equal(fmt(1e20), '1垓');
  assert.equal(fmt(1.5e8), '1亿5000万');
});

test('zero groups are skipped', () => {
  assert.equal(fmt(100010000), '1亿1万');
  assert.equal(fmt(100000001), '1亿1');
});

test('maxSegments limits reading length', () => {
  const s = fmt(1234567890123, 2);
  assert.equal(s, '1兆2345亿');
});

test('beyond 大数 falls back to exponential', () => {
  const s = fmt(1e100);
  assert.ok(/e\+?\d/.test(s), s);
});

test('negative and non-finite', () => {
  assert.equal(fmt(-12345), '-1万2345');
  assert.equal(fmt(Infinity), '∞');
});

test('fmt1 keeps one decimal for small fractions', () => {
  assert.equal(fmt1(12.34), '12.3');
  assert.equal(fmt1(500), '500');
});