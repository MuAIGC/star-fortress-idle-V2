/**
 * Meta — cross-run progression state (persists across defeats):
 * dark matter balance, tech levels, workshop drops, forged weapons,
 * drone unlocks/formations. Stored separately from the run save so a
 * defeat never wipes R&D progress.
 *
 * v3.6.0 (R&D audit):
 *  - the settlement formula lives in economy.runReward (it used to be typed
 *    twice — here and in World.darkMatterReward — so the two could drift).
 *  - `update(dt, mineralIncome)` takes the hero-scaled income computed once by
 *    the frame's bonuses; passing it in keeps the estate cache untouched and
 *    removes the old compounding path.
 *  - `deserialize` / `serialize` sanitize every numeric field, because JSON has
 *    no Infinity: one poisoned tick used to serialize `null` and come back as
 *    NaN, which then spread through every derived statistic. `sanitizeTech`
 *    closes the last hole — a hand-edited save can no longer inject
 *    `damage: Infinity` (or a string) into the bonus math.
 */
import { tickEstate } from './estate.js';
import { Hero } from './hero.js';
import { runReward, finite, cappedAdd, MINERAL_CAP, DARK_MATTER_CAP } from './economy.js';

/**
 * Logic-consistency guarantee: the game's auto-deployment is narratively
 * driven by heroes, so a fresh (or hero-less) roster must always include a
 * starter hero — otherwise turrets would "deploy themselves" with nobody
 * responsible. Called on load and after fresh saves.
 */
export function ensureStarterHero(meta) {
  if (meta.heroes.length > 0) return null;
  const hero = new Hero({ name: '苏临光', role: 'engineer', grade: 'e' });
  hero.starter = true; // authority 2 → can auto-deploy
  meta.heroes.push(hero);
  return hero;
}

const META_KEY = 'sfv2-meta';
const META_VERSION = 1;

export class Meta {
  constructor() {
    this.darkMatter = 0;
    this.tech = {};          // id → level
    this.workshop = [];      // dropped techs: { id, name, grade, effect }
    this.buildings = [];     // gacha-drawn buildings: { id, kind, name, grade, level, power }
    this.resources = [];     // gacha-drawn resource nodes: { id, kind, name, grade, power }
    this.res = { minerals: 0 }; // mineral stockpile (processing currency)
    this.heroes = [];           // drawn personnel (auto-manage the estate)
    this.autoGacha = true;      // master switch for hero-driven auto pulls
    this.gachaLog = [];         // 快乐抽 history (newest first)
    this.landOverflow = 0;      // 土地已满时被折算成矿产的建筑抽数
    this.weaponPulls = 0;       // 快乐抽直接产出的稀有装备数量
    this.estateVersion = 0;     // cache invalidation for estate bonuses
    this.weapons = [];       // forged weapons: Weapon instances (rehydrated)
    this.drones = { unlocked: false, count: 0, formation: 'ring', style: 'standard' };
    this.bestWave = 0;
    this.totalRuns = 0;
  }

  /**
   * Award dark matter for a defeated run (economy.runReward is the single
   * formula; see docs/DESIGN.md §经济).
   */
  awardRun(stats) {
    const dm = runReward(stats);
    this.darkMatter = cappedAdd(this.darkMatter, dm, DARK_MATTER_CAP);
    this.totalRuns += 1;
    this.bestWave = Math.max(finite(this.bestWave, 0), finite(stats.wave, 0));
    return dm;
  }

  /** Passive per-second update (mineral income from estate + heroes). */
  update(dt, mineralIncome) {
    this.darkMatter = finite(this.darkMatter, 0);
    tickEstate(this, dt, mineralIncome);
  }

  spendDarkMatter(amount) {
    const price = finite(amount, Infinity);
    if (this.darkMatter < price) return false;
    this.darkMatter -= price;
    return true;
  }

  techLevel(id) {
    return finite(this.tech[id], 0);
  }

  serialize() {
    return {
      v: META_VERSION,
      darkMatter: Math.max(0, Math.min(DARK_MATTER_CAP, finite(this.darkMatter, 0))),
      tech: sanitizeTech(this.tech),
      workshop: this.workshop,
      buildings: this.buildings,
      resources: this.resources,
      res: { minerals: Math.max(0, Math.min(MINERAL_CAP, finite(this.res.minerals, 0))) },
      heroes: this.heroes.map((h) => h.serialize()),
      autoGacha: this.autoGacha,
      gachaLog: this.gachaLog,
      landOverflow: finite(this.landOverflow, 0),
      weaponPulls: finite(this.weaponPulls, 0),
      weapons: this.weapons.map((w) => w.serialize()),
      drones: this.drones,
      bestWave: finite(this.bestWave, 0),
      totalRuns: finite(this.totalRuns, 0),
    };
  }

  static deserialize(data, WeaponCtor) {
    const m = new Meta();
    if (!data || data.v !== META_VERSION) return m;
    m.darkMatter = Math.max(0, Math.min(DARK_MATTER_CAP, finite(data.darkMatter, 0)));
    m.tech = sanitizeTech(data.tech);
    m.workshop = Array.isArray(data.workshop) ? data.workshop : [];
    m.buildings = (data.buildings || []).map((b) => ({
      ...b,
      level: Math.max(1, finite(b.level, 1)),
      power: Math.max(1, finite(b.power, 1)),
    }));
    // Pre-v3.6 resource nodes had no `level`; give them 1 instead of letting
    // the first 增值 produce NaN (undefined + 1).
    m.resources = (data.resources || []).map((r) => ({
      ...r,
      level: Math.max(1, finite(r.level, 1)),
      power: Math.max(1, finite(r.power, 1)),
    }));
    m.res = {
      minerals: Math.max(0, Math.min(MINERAL_CAP, finite((data.res || {}).minerals, 0))),
    };
    m.heroes = Array.isArray(data.heroes) ? data.heroes.map((h) => Hero.fromSerialized(h)) : [];
    m.autoGacha = data.autoGacha !== false;
    m.gachaLog = Array.isArray(data.gachaLog) ? data.gachaLog : [];
    m.landOverflow = Math.max(0, finite(data.landOverflow, 0));
    m.weaponPulls = Math.max(0, finite(data.weaponPulls, 0));
    m.weapons = (data.weapons || []).map((w) => WeaponCtor.fromSerialized(w));
    m.drones = Object.assign(new Meta().drones, data.drones || {});
    m.bestWave = Math.max(0, finite(data.bestWave, 0));
    m.totalRuns = Math.max(0, finite(data.totalRuns, 0));
    return m;
  }
}

/**
 * Sanitize the tech table at the save boundary.
 *
 * A hand-edited (or half-written) save must not be able to inject
 * `damage: Infinity` / `"9000"` / `-5`: those values used to flow straight into
 * computeBonuses and turn every derived bonus into NaN. Non-finite entries drop
 * to 0, everything else is clamped to an integer 0…999 (tech.js still clamps to
 * each tech's own `max`, so the tree cannot be over-bought either).
 */
export function sanitizeTech(tech) {
  const out = {};
  if (!tech || typeof tech !== 'object') return out;
  for (const [id, v] of Object.entries(tech)) {
    out[id] = Math.max(0, Math.min(999, Math.floor(finite(v, 0))));
  }
  return out;
}

export function saveMeta(meta) {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta.serialize()));
  } catch { /* storage unavailable */ }
}

export function loadMeta(WeaponCtor) {
  let data = null;
  try {
    data = JSON.parse(localStorage.getItem(META_KEY));
  } catch { /* corrupt — fresh meta */ }
  return Meta.deserialize(data, WeaponCtor);
}

export function clearMeta() {
  try {
    localStorage.removeItem(META_KEY);
  } catch { /* ignore */ }
}