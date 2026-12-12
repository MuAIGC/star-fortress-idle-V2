/**
 * economy.js — single source of truth for the game's money curves.
 *
 * Everything that costs, earns or caps lives here so the R&D tree, the gacha,
 * the forge and the estate can be balanced (and audited) in one place instead
 * of by grepping five modules.
 *
 * v3.6.0 (研发审计):
 *  - `softCost` replaces the raw exponential curves. A pure `base·g^n` curve
 *    outgrows the dark-matter income (`runReward`, roughly linear in the wave)
 *    and turns the gacha/forge into a dead end after ~80 pulls: cost 60·1.12^80
 *    ≈ 340 000 暗物质 while a strong run pays out ~1 000. The curve now grows
 *    exponentially up to `knee`, then flattens to `g^tail` per step so an
 *    endless idle sink stays reachable.
 *  - `runReward` is the one settlement formula (was duplicated in Meta.awardRun
 *    and World.darkMatterReward, which could drift apart silently).
 *  - `finite` / `MINERAL_CAP` stop non-finite numbers from ever entering a
 *    save: JSON.stringify(Infinity) is `null`, and `null` rehydrates to NaN —
 *    one bad tick then poisoned every derived statistic.
 */

/** Hard ceiling for the mineral stockpile (kept far above any real cost). */
export const MINERAL_CAP = 1e15;

/** Hard ceiling for 暗物质. An endless idle game must never overflow to
 *  Infinity (JSON serializes it as `null` → NaN on reload), so both currencies
 *  stop at the same honest number: nothing in the game costs more than 1e15. */
export const DARK_MATTER_CAP = 1e15;

/** Energy (⚡) ceiling for a single run: no runaway from bounty stacking. */
export const ENERGY_CAP = 1e9;

/** Clamp anything to a finite number, replacing NaN/±Infinity with a fallback. */
export function finite(n, fallback = 0) {
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback;
}

/** Non-negative integer clamp (levels, counts, slots). */
export function intClamp(n, min, max) {
  const v = Math.floor(finite(n, min));
  return Math.max(min, Math.min(max, v));
}

/** Add to a currency, staying finite and inside [0, cap]. */
export function cappedAdd(current, delta, cap) {
  const v = finite(current, 0) + finite(delta, 0);
  return Math.max(0, Math.min(cap, v));
}

/**
 * Cost curve: exponential while young, flattened tail once it passes `knee`.
 * Monotonic in `n` for any growth > 1, so a price never drops as you buy.
 *
 * @param {number} base  price of the first unit
 * @param {number} growth per-step multiplier below the knee
 * @param {number} n      how many units were already bought (0-based)
 * @param {number} knee   step where the curve flattens (default 40)
 * @param {number} tail   exponent scale above the knee (0.25 → g^0.25/step)
 * @returns {number} integer price ≥ base
 */
export function softCost(base, growth, n, knee = 40, tail = 0.25) {
  const k = Math.max(0, Math.floor(finite(n, 0)));
  if (k <= knee) return Math.ceil(base * Math.pow(growth, k));
  const at = base * Math.pow(growth, knee);
  return Math.ceil(at * Math.pow(growth, tail * (k - knee)));
}

/**
 * Dark-matter settlement for a finished run:
 *   dm = 8·wave^1.15 + 0.5·kills + 25·eliteKills + 150·bossKills
 * Elites/bosses dominate on purpose — pushing milestone waves is the goal.
 */
export function runReward({ wave, kills, eliteKills = 0, bossKills = 0 }) {
  const dm =
    8 * Math.pow(Math.max(1, finite(wave, 1)), 1.15) +
    finite(kills, 0) * 0.5 +
    finite(eliteKills, 0) * 25 +
    finite(bossKills, 0) * 150;
  return Math.max(0, Math.floor(finite(dm, 0)));
}
