// DOM-shim regression test: runs every research-tab renderer against a fake
// meta and asserts none throws. This catches the "missing import / undefined
// identifier" class of bug that once left the hero tab empty and froze the
// game loop (a throw inside a tab propagated into update()).
import test from 'node:test';
import assert from 'node:assert/strict';

// ---- minimal DOM shim ----------------------------------------------------
function makeEl(tag = 'div') {
  const el = {
    tag,
    children: [],
    style: {},
    dataset: {},
    classList: {
      _s: new Set(),
      add(...c) { c.forEach((x) => this._s.add(x)); },
      remove(...c) { c.forEach((x) => this._s.delete(x)); },
      toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); },
      contains(c) { return this._s.has(c); },
    },
    _innerHTML: '',
    set innerHTML(v) { this._innerHTML = v; this.children = []; },
    get innerHTML() { return this._innerHTML; },
    textContent: '',
    disabled: false,
    title: '',
    appendChild(c) { this.children.push(c); return c; },
    remove() {},
    addEventListener() {},
    querySelector(sel) {
      this._q = this._q || {};
      if (!this._q[sel]) this._q[sel] = makeEl('q');
      return this._q[sel];
    },
    querySelectorAll() { return []; },
  };
  return el;
}

globalThis.document = {
  createElement: (t) => makeEl(t),
  getElementById: () => makeEl('div'),
  addEventListener() {},
};
globalThis.window = { addEventListener() {} };
globalThis.location = { hash: '' };

// ---- fake meta -----------------------------------------------------------
const { Meta } = await import('../src/game/meta.js');
const { Hero } = await import('../src/game/hero.js');
const { Weapon } = await import('../src/game/weapon.js');
const { ensureStarterHero } = await import('../src/game/meta.js');

function fakeMeta() {
  const m = new Meta();
  m.darkMatter = 5000;
  m.res.minerals = 5000;
  ensureStarterHero(m);
  m.heroes.push(new Hero({ name: '测试', role: 'marshal', grade: 'a' }));
  m.buildings.push({ kind: 'factory', grade: 'c', level: 2, power: 4 });
  m.resources.push({ kind: 'mine', grade: 'd', level: 1, power: 3 });
  const w = new Weapon({ name: 't', type: 'attack', grade: 'b' });
  w.orbitSlot = 0;
  m.weapons.push(w);
  m.tech = { damage: 2 };
  m.gachaLog = [{ kind: 'tech', name: 'x', grade: 'c', t: Date.now() }];
  return m;
}

const hooks = {
  getMeta: () => fakeMeta(),
  getBonuses: () => ({ orbitSlots: 4, droneCount: 2, formationsUnlocked: 1, stylesUnlocked: 1, droneUnlocked: true }),
  onToast: () => {},
  onChanged: () => {},
  refresh: () => {},
};

const TABS = {
  tech: '../src/ui/techtab.js',
  workshop: '../src/ui/workshoptab.js',
  forge: '../src/ui/forgeTab.js',
  drone: '../src/ui/dronetab.js',
  estate: '../src/ui/estatetab.js',
  hero: '../src/ui/herotab.js',
};

for (const [name, path] of Object.entries(TABS)) {
  test(`tab "${name}" renders without throwing`, async () => {
    const mod = await import(path);
    const render = Object.values(mod)[0];
    const container = makeEl('div');
    assert.doesNotThrow(() => render(container, hooks));
    assert.ok(container.children.length > 0 || container._innerHTML.length > 0,
      `tab ${name} rendered nothing`);
  });
}