# Changelog

All notable changes to this project are documented here.
Version format: `MAJOR.MINOR.PATCH` — each iteration bumps MINOR (or PATCH for fixes).

## [Unreleased]

## [3.5.3] - 2026-12-12 — "polish"

Performance / playability / UI release audit.

### Release audit
- 66/66 modules syntax-clean; 159/159 unit tests green; smoke PASS.
- Wide (1280px) and narrow (400px) screenshots verified: two-row HUD,
  centered Earth, grouped research panel.
- Docs (README/DESIGN) updated for the grouped panel and economy guardrails.

## [3.5.2] - 2026-12-12 — "balance"

### Economy audit & fix
- **Auto-deploy no longer drains every drop**: it now keeps an energy reserve
  (15 + wave) so the player can still afford manual upgrades, and scales the
  field cap with the wave (6 + 1.2·wave, max 30). When energy is plentiful it
  deploys up to 3 turrets per tick instead of dribbling one.
- Verified by simulation: energy stays positive and turrets reach avg Lv3.8
  (upgrades now happen) while defense still scales — previously energy hit 0
  and upgrades were impossible.

### Debug notes
- 2 new economy tests (reserve hold-back, wave-scaled cap); 159/159 green.

## [3.5.1] - 2026-12-12 — "hierarch"

### UI
- Research panel reorganized into a **two-level hierarchy**: a group row
  (研发 / 抽卡 / 装备 / 经营) above the per-group tab row, so the six systems
  are grouped by purpose instead of a flat six-tab bar. Selecting a group
  auto-selects its first tab; the `#tab=` hook now also sets the group.

### Debug notes
- 66/66 syntax-clean; smoke PASS; hierarchical panel verified by screenshot.

## [3.5.0] - 2026-12-12 — "swift"

### Performance
- **Estate bonus cache**: `tickEstate` ran a full buildings+resources scan
  every frame; now memoized on a cheap structural signature (counts+levels),
  auto-invalidated on any mutation — no manual invalidation needed.
  Benchmark: 3600 ticks × 600 units = 23.6ms total (~0.007ms/frame).
- **Single estate layout per frame**: `layoutEstate` was computed twice per
  frame (render + click hit-test); now computed once in render and reused by
  the click path.
- `techPrice`/`computeBonuses` reuse the cached bonuses.

### Debug notes
- Cache test (same-object while unchanged, recompute on push/level);
  157/157 green.

## [3.4.2] - 2026-12-12 — "stability"

Multi-angle stability pass fixing the two reported defects.

### Fixed — empty hero list (root cause found)
- `herotab.js` used `fmt()` but never imported it, so the 人才 tab threw
  `ReferenceError: fmt is not defined` on every render. The panel showed an
  empty/errored list, and (before the panel guard below) the same throw
  propagated into `update()` and killed the rAF loop → "freeze until refresh".
- Added the missing import; verified all six tabs render with zero console
  errors via headless `#tab=<id>` dump-dom.

### Fixed — freeze-until-refresh (loop resilience)
- `Loop` now isolates `update()` and `render()` in try/catch: a single bad
  frame can no longer stop the rAF chain; errors are counted, logged, and
  surfaced via a toast. Backlog is dropped instead of spiraling.
- `ResearchPanel.refresh()` contains per-tab render errors so one broken tab
  can never take down the panel or the loop.
- `estateUnits` renderer uses defensive lookups (unknown role/kind fall back
  to defaults) instead of throwing on legacy/corrupt meta.

### Added
- `#tab=<id>` dev/QA hook to open the research panel on a tab (used for the
  headless render checks above).
- `tests/dom-render.test.mjs`: DOM-shim test that runs all six tab renderers
  against a fake meta, asserting none throws — guards the whole bug class.

### Debug notes
- 6 new DOM-render tests; 156/156 green; 66/66 syntax-clean; smoke PASS.

## [3.4.1] - 2026-12-12 — "parity"

### Fixed (logic consistency)
- **Ownerless auto-deploy**: a fresh game had three starter turrets and the
  docs said "turrets are deployed by heroes" — but with zero heroes nothing
  could own a deployment. `ensureStarterHero()` now guarantees a starter
  hero (苏临光, authority 2) whenever the roster is empty, on load and after
  fresh saves; the flag survives serialization. The deploy gate itself was
  verified correct (no heroes ⇒ no deploys).

### Fixed (frontend self-audit)
- **Narrow-screen HUD**: top chips now wrap to two rows (flex-wrap) instead
  of overflowing; mute chip moved to a fixed top-right slot; zoom hint moved
  to bottom-center (the build bar removal left that space free); toast
  repositioned above it.
- Panel tabs and workshop heads wrap on narrow screens; ≤560px media query
  shrinks chips, panels and the game-over card.
- Verified with 420px and 1280px headless screenshots.

### Debug notes
- 2 new tests (starter guarantee + serialization); 150/150 green; smoke PASS.

## [3.4.0] - 2026-12-12 — "audit"

Debug audit for the v3.x rework.

### Fixed
- **Black-canvas regression**: v3.0.0's manual-deploy removal left a
  `buildType` reference in `drawHoverRange` — a per-frame ReferenceError
  that killed the render loop. Caught via headless console logging.
- **Missing CSS**: the build-bar removal had deleted the wave-banner and
  game-over style blocks along with it; restored (overlay was rendering
  unstyled over the canvas).
- `herotab` 培养 click referenced an undeclared variable (ReferenceError).

### Added
- `scripts/smoke.mjs` + npm `smoke`: headless render test that fails on any
  console error or missing title; wired into CI. This class of bug can no
  longer ship silently.

### Verified
- 12-minute hero-automation simulation: 0 runtime errors, 23 auto-deployed
  turrets, hero work counters advancing.
- 148/148 unit tests, 64/64 syntax-clean, smoke PASS, screenshot verified.

## [3.3.0] - 2026-12-12 — "joygacha"

### Changed
- **工坊 → 快乐抽**: tab renamed; the panel now shows a **抽卡历史记录**
  (newest-first, capped at 60) so every pull is visible at a glance —
  including hero-driven auto-pulls (they share `tryPull`).

### Added
- **Richer card library**: 16 preset attribute templates across 8 stats
  (incl. rare 轨道蓝图 +1 platform, power-weighted draw odds).
- **Attribute-score grading**: each drop rolls preset × random variance
  (35% chance of a second attribute), sums a power-weighted **score**, and
  grades F→SSSR from score tiers — higher attributes ⇒ higher grade, no
  separate rarity roll for techs.
- **Grade bonus attributes**: the resulting grade multiplies final values
  (F ×1 … SSSR ×6) — 评级完再按评级赋予额外属性.
- `orbitSlots` workshop stat flows into orbital platform count.

### Debug notes
- Fixed estateKind mapping for building/resource pulls (was undefined);
  5 new tests; 148/148 green.

## [3.2.0] - 2026-12-12 — "canvasview"

### Added
- **Estate & heroes visible on the canvas**: heroes orbit at r=520, buildings
  occupy static slots at r=680, resources at r=840 (16-per-ring display cap).
  Shared pure layout module (`estateLayout.js`) drives both rendering and
  click hit-testing.
- **Activity display**: units breathe with a glow; a bright flash fires for
  1.2s whenever a unit acts (auto/manual 增值, 培养, hero shield-repair,
  auto-deploy, auto-gacha).
- **Click → status popup**: clicking a unit opens a status panel with grade,
  level, live stats and its upgrade action (培养 / 增值); Esc/close/backdrop
  dismiss. Panel actions flash the unit on canvas.

### Debug notes
- 2 layout tests (rings, caps, orbit-vs-static, hit-testing); 145/145 green.

## [3.1.0] - 2026-12-12 — "growth"

### Added
- **地产增值**: building/resource upgrades renamed 增值 with flattened cost
  growth (buildings ×1.06/级, resources ×1.05/级) so deep levels are
  reachable; **every 100 增值 levels promotes the unit one grade**
  (F→SSSR cap), and promoted grades multiply all outputs
  (`unitGrade` + promotion ratio in bonuses).
- **人才培养**: heroes invest dark matter to cultivate
  (`cultivateHero`, cost ×1.03/次); level = 自动任务 + 培养次数;
  **every 100 培养 promotes one grade**, raising authority/automation.
- UI: promoted grade badges everywhere, 培养 button in the 人才 tab,
  增值 wording + promotion hints in the 地产 tab.

### Debug notes
- Fixed level-assignment crash risk after making `Hero.level` derived;
  6 new growth tests; 143/143 green.

## [3.0.0] - 2026-12-12 — "automation"

### Changed (breaking UX)
- **Manual turret deployment removed**: the bottom build bar (脉冲炮/导弹舱/
  磁暴塔 buttons), placement preview and related input paths are gone.
- Turrets are now **auto-deployed by heroes** (权限 ≥2): cadence scales with
  the hero's automation speed; type selection matures with the wave
  (脉冲 → +导弹@4 → +磁暴@6); respects energy, orbit-slot occupancy and a
  30-turret field cap. Deploy events toast and level the hero.

### Debug notes
- 4 auto-deploy tests (placement, energy, cap, authority gating); 137/137 green.

## [2.8.1] - 2026-12-12 — "curves"

### Fixed (from 15-minute simulation audits)
- **Armor no longer nullifies low-tier weapons**: damage reduction now floors
  at 25% of raw damage (was flat 1-dmg floor) — pulse turrets remained
  relevant against armored ships.
- **Difficulty curve rebalanced** after instrumented sims showed a hard wall
  at wave ~17 for base-only runs: enemy HP growth 0.15→0.12/wave, tank HP
  55→44 and spawn share 22%→16%, line impact 5+w/5 → 4+w/6, shield regen
  1.2→2.0/s, pulse range 420→460, wave count 0.7→0.6/wave, cadence floor
  4.5→5s. Simmed survival moved from ~17-19 to ~20-22 waves (boss walls at
  wave 10/20/… remain by design — they gate meta progression).

### Debug notes
- Simulation harness verified: no NaN positions, entity counts bounded,
  133/133 tests green after tuning.

## [2.8.0] - 2026-12-12 — "playable"

### Added (playability)
- **Sell turrets**: right-click refunds 60% of invested energy (build +
  upgrades tracked via `turret.invested`) — fixes field clutter with no
  downside spiral.
- **Hover range ring**: the turret under the cursor shows its (level-scaled)
  range, making the enhanced shooting logic legible.
- Game-over panel now shows the historical best wave (`meta.bestWave`).

### Tuned
- Shield regen 0.9 → 1.2/s (late-wave survivability was frustrating).

### Debug notes
- 2 sell/investment tests; 133/133 green.

## [2.7.1] - 2026-12-12 — "fieldfix"

Debug audit pass — logic-hole and exploit fixes:

### Fixed
- **Dark-matter reload-farm exploit**: defeated runs were autosaved with
  shield 0; reloading re-triggered the settlement. Now `save()` wipes the
  run save on gameOver, legacy shield-0 saves are discarded on load, and
  gameOver clears the save immediately. (2 regression tests)
- Double-click recenter conflicted with rapid turret-upgrade clicks —
  recenter is suppressed within 500ms of an upgrade.
- Turret click-grab radius was fixed at 20 world units, making upgrades
  nearly impossible at low zoom — radius now scales with camera zoom.
- Open research panel now refreshes when heroes perform automated actions.

### Tuned (unreasonable settings)
- Starter energy 0 → 60 (build a 4th turret immediately); first wave 2s → 5s
  breathing room; boss impact damage now scales with wave (40 + wave/2).

## [2.7.0] - 2026-12-12 — "sovereign"

Personnel-release audit: docs finalized for the hero/automation layer.

### Release audit
- 62/62 modules syntax-clean; 129/129 unit tests green.
- Headless render check: zero console errors; screenshot verified
  (v2.7.0 badge, dark-matter chip, minimal HUD).
- Port 8025 smoke: serving v2.7.0.

## [2.6.0] - 2026-12-12 — "autonomy"

### Added
- `src/game/heroAuto.js`: **HeroManager** executes hero-driven automation —
  higher authority unlocks more powers and faster cadence (automation
  multiplier scales tick speed):
  - 权限≥3 **自动加工**: minerals auto-process the cheapest building.
  - 权限≥5 **资源修盾**: minerals auto-repair Earth's shield
    (`world.repairShield`, gain scales with authority).
  - 权限≥8 **自动抽卡**: auto-pulls the workshop above a 3× cost reserve,
    gated by the 人才-tab master switch.
- Heroes level up from automated work (1 level / 25 tasks) — more automation
  begets stronger bonuses. Action toasts surface what heroes did.

### Debug notes
- 8 automation tests (cheapest-target selection, reserves, authority gating,
  cadence scaling, leveling); 129/129 green.

## [2.5.0] - 2026-12-12 — "personnel"

### Added
- `src/game/hero.js`: **人才系统** — gacha's fourth outcome (13%): heroes with
  grade-driven **权限 authority (1–10)** and automation speed (×1.5 … ×6).
- Authority ladder (enforced in later iterations): 建筑管理 → 自动加工(≥3) →
  指挥发射平台(≥4) → 调用资源修盾(≥5) → 指挥机甲编队(≥6) → 自动抽卡(≥8).
- Hero command bonuses: building output, 发射平台 (orbital) rate ≥auth4,
  机甲 (drone) rate ≥auth6; marshal role specializes in command (+50%).
- 人才 panel tab: roster sorted by authority, per-hero permission list,
  work counter, and the auto-gacha master switch; meta persistence.

### Debug notes
- 8 hero tests + gacha-mix update; 121/121 green.

## [2.4.0] - 2026-12-12 — "meridian"

Estate-release audit: docs finalized for the buildings/resources layer.

### Release audit
- 57/57 modules syntax-clean; 113/113 unit tests green.
- Headless render check: zero console errors; screenshot verified
  (v2.4.0 badge, dark-matter chip, 研发 button, minimal HUD).
- Port 8025 smoke: serving v2.4.0, all assets 200.

## [2.3.0] - 2026-12-12 — "patron"

### Added
- **Resource node processing**: every resource (矿区/采集平台/学院/英雄公会/
  地面基地) can now be leveled with minerals — effective power grows +25% per
  level, scaling its dimension's output (mineral income, tech discount, hero
  talent damage/luck, equipment slots).
- 地产 tab shows processing level and per-node upgrade buttons.

### Debug notes
- 2 new tests (processing gating, ×2 power at Lv.5); 113/113 green.

## [2.2.0] - 2026-12-12 — "industry"

### Added
- Estate bonuses fully wired into the systems:
  - **地面武器基地** resource adds equipment (orbital platform) slots.
  - **英雄公会** talent adds global damage + luck.
  - **学院** education discounts all tech prices (cap 30%), shown in the
    tech tab via `techPrice`.
  - **强化工厂** discounts enhancement costs (`enhanceCostMul`) and boosts
    per-level stat gain (`Weapon.enhPerLevel`, factory-scaled).
- Bonus object now exposes talentDamage/talentLuck for observability.

### Debug notes
- Removed a stray top-level `Weapon.enhPerLevel` assignment that broke module
  init (TDZ); 6 new integration tests; 111/111 green.

## [2.1.0] - 2026-12-12 — "estates"

### Added
- `src/game/estate.js`: buildings & multi-dimensional resources.
  - **建筑**: 强化工厂 / 精炼厂 / 居住环 — gacha-drawn, grade-scaled power,
    upgradeable via **加工** (mineral-funded processing).
  - **资源节点**: 地面武器基地（装备容量）/ 矿区 / 轨道采集平台 / 学院（教育→
    研发折扣）/ 英雄公会（天赋→伤害幸运）— real-world dimensions:
    土地、矿产、教育、英雄天赋.
- Gacha now yields three outcome kinds: 科技 45% / 资源 30% / 建筑 25%.
- Passive mineral income ticks every frame; 矿产 HUD chip; 地产业务面板
  （地产 tab）with dimension overview, building processing and node roster.

### Debug notes
- 8 estate tests (outcome mix, drops, processing, bonuses, land growth, tick);
  104/104 green.

## [2.0.0] - 2026-12-12 — "ascendant" 🎉

Meta-progression release: dark matter economy, tech tree, 创意工坊 gacha,
weapon forging with grade promotion, orbital weapon platforms and drone
formations — all behind a single 研发 button.

### Added
- DESIGN/ARCHITECTURE/README fully document the meta layer and controls.

### Release audit
- 53/53 modules syntax-clean; 96/96 unit tests green.
- Headless render check: zero console errors; screenshot verified
  (version badge, dark-matter chip, 研发 button, minimal HUD).
- Port 8025 smoke test: 200 on all assets, serving v2.0.0.

## [1.9.0] - 2026-12-12 — "wings"

### Added
- `src/game/drone.js`: free-flying drone wingmen patrolling the starfield —
  three formations (**环形卫戍 / 楔形突击 / 远空巡游**) and three styles
  (标准/幽影/棱光), unlocked by 编队学 and 机体涂装 tech; wing size from
  无人机计划 (2 per level).
- Drones auto-engage nearest threats in range with damage-scaled bolts;
  formation geometry recomputed each tick from orbit time.
- 编队 tab in the research panel: locked/unlocked formation & style pickers.
- Drone renderer with per-style colors and engine glow.

### Debug notes
- 6 drone tests (wing build, formation geometry, opposite patrol groups,
  firing + scaling, lock gating); 96/96 green.

## [1.8.0] - 2026-12-12 — "orbitals"

### Added
- `src/game/orbital.js`: orbital weapon platforms on a wide ring (r=430),
  one per equipped weapon slot; threat-first auto-fire with grade-scaled
  damage (attack-type ×2), enhancement-scaled, cooldown modulated by tech.
- `world.setOrbital(slotCount, weapons)` rebuilds platforms whenever R&D or
  loadout changes; slots beyond the 轨道扩展 limit are ignored.
- Platform renderer: faint ring + type-colored diamonds with grade sparkles.

### Debug notes
- 5 orbital tests (slot filtering, range firing, type/grade scaling);
  90/90 green.

## [1.7.0] - 2026-12-12 — "forge"

### Added
- `src/game/weapon.js`: **铸造系统** — random weapons with F→SSSR grades
  (rarity table shared with 工坊) and four types: 攻击/防御/辅助/幸运.
- Random parameters: per-stat ±20% jitter so no two forged weapons match;
  stat magnitude scales with grade (F×0.5 … SSSR×21).
- **暗物质强化**: each enhancement +1% stats with growing cost; **every 100
  enhancements the grade rises one step** (capped at SSSR).
- Equip system: weapons deploy onto orbital platforms (slot count from
  轨道扩展 tech); equipped weapons aggregate into global bonuses.
- 铸造 tab in the research panel: forge button, weapon rows with grade
  badges, stats, enhance and deploy/unequip controls; meta persistence.

### Debug notes
- 10 weapon tests (jitter variety, promotion at 100/300 enhancements, cap,
  equip-only bonuses, serialization); 85/85 green.

## [1.6.0] - 2026-12-12 — "workshop"

### Added
- `src/game/workshop.js`: 创意工坊 gacha — random new-style tech drops with
  grades **F→E→D→C→B→A→S→SR→SSR→SSSR** (weight table 4000:1, higher grades
  strictly rarer; top-tier SSR at 0.09%, SSSR at 0.01%).
- 8 effect templates (伤害/冷却/护盾/再生/收入/击坠/幸运…) scaled by grade
  multiplier (F×0.5 … SSSR×21); 量子幸运 tech and lucky drops shift odds up.
- Workshop tab in the research panel: pull button with growing cost,
  grade-colored drop history; drops aggregate into combat bonuses
  (incl. new bountyMul stat).

### Debug notes
- 7 workshop tests incl. distribution sanity (≈89% low-tier pulls, luck raises
  average grade); 81/81 green.

## [1.5.0] - 2026-12-12 — "techtree"

### Added
- `src/game/tech.js`: 10 basic R&D technologies bought with dark matter —
  火力/护盾/修复/火控/能量/幸运/轨道扩展/无人机计划/编队学/机体涂装,
  geometric cost curves, `computeBonuses` derivation.
- Research panel (single 研发 button, tab shell ready for 工坊/铸造/编队):
  tech list with levels, costs, affordability gating.
- Bonuses wired into combat: turret damage/cooldown, energy income,
  shield cap and regen all scale with tech.

### Debug notes
- 6 new tech tests; 68/68 green.

## [1.4.0] - 2026-12-12 — "darkmatter"

### Added
- `src/game/meta.js`: cross-run Meta state — dark matter balance, tech levels,
  workshop drops, weapon inventory, drone unlocks; separate storage key so
  defeats never wipe R&D progress.
- **Dark matter settlement**: when Earth falls, dm = 8·wave^1.15 + 0.5·kills +
  25·eliteKills + 150·bossKills is awarded and shown on the game-over panel.
- World tracks elite/boss kills separately; dark-matter chip in the HUD;
  meta autosaves with the run.

### Debug notes
- 7 new meta tests; 62/62 green.

## [1.3.0] - 2026-12-12 — "myriad"

### Added
- `src/utils/num.js`: Chinese 4-digit-group number units — 万、亿、兆、京、垓、
  秭、穰、沟、涧、正、载、极、恒河沙、阿僧祇、那由他、不可思议、无量、大数,
  each ×10⁴, with exponential fallback beyond 大数.
- Applied to every counter display: energy HUD, kill/damage floaters,
  game-over stats, offline earnings and upgrade-cost toasts.

### Debug notes
- 9 new formatter tests; 55/55 green.

## [1.2.0] - 2026-12-12 — "bastion"

### Added
- Performance guardrails: enemy field capped at 140 live ships, particles
  capped at 500 — worst-case frame cost stays bounded on deep waves.
- Documentation finalized: ARCHITECTURE reflects audio/events/save modules,
  README lists all v1.x features and the full control table.

### Debug notes
- Final release audit: 32/32 modules syntax-clean, 46/46 tests green,
  headless render check clean, port-8025 smoke test 200 on all assets.

## [1.1.0] - 2026-12-12 — "echo"

### Added
- Procedural WebAudio sound engine (`src/audio/sfx.js`) — zero audio assets:
  pulse/missile blips (throttled), explosion noise bursts, wave/boss alarms,
  build/upgrade confirmations. Mute toggle chip (🔊/🔇) + `M` key, persisted.
- World event bus (`emit`/`drainEvents`, bounded queue) decouples game logic
  from audio/UI feedback.

### Fixed (debug pass)
- Constructor regression from the event-bus edit left core state fields inside
  `drainEvents()` — restored; caught by the existing 43-test suite. 46/46 green.

## [1.0.0] - 2026-12-12 — "sentinel" 🎉

### Added
- **Touch support**: two-finger pinch zoom (zooms around the gesture midpoint)
  alongside mouse wheel/drag; pointer-cancel cleanup.
- Double-click / double-tap re-centers the camera on Earth.
- SVG favicon + meta description.
- GitHub Actions CI workflow (syntax check + unit tests on push/PR).

### Debug notes
- Full regression: 30/30 modules syntax-clean, 43/43 tests green.
- Headless Chrome render check: no console errors, screenshot verified.

## [0.9.0] - 2026-12-12 — "armada"

### Added
- Enemy variety with wave-gated composition:
  - **raider** (wave 3+): fast, fragile, wide drift.
  - **tank** (wave 6+): slow, armored (flat damage reduction, min 1 dmg).
  - **elite** (every 5th wave) and **boss** (every 10th wave, 700+ HP base).
- Kind-based hull colors + double halo for bosses; boss wave banner.
- Balance pass: gentler count scaling (0.7/wave), slower wave cadence floor.

### Debug notes
- 4 new tests (armor clamping, forced kinds, boss/elite cadence, gating);
  43/43 green.

## [0.8.0] - 2026-12-12 — "memory"

### Added
- `game/save.js`: schema-versioned localStorage persistence (turrets with
  type/ring/angle/level, wave, kills, shield, energy).
- Autosave every 10s + on tab hide/unload; corrupt saves fail safe to fresh.
- **Offline idle earnings**: passive reactor trickle accrues while away,
  capped at 8 hours, reported via toast on return.
- Restart after defeat clears the save for a clean run.

### Debug notes
- 4 save tests with a localStorage stub; 39/39 green.

## [0.7.0] - 2026-12-12 — "spark"

### Added
- Particle system: explosion bursts on kills and shield impacts (elite-sized
  purple bursts for elites), decaying velocity, life-based alpha.
- Floating combat text: damage numbers on hits, `+bounty` on kills.
- White hit-flash on damaged enemies.
- Screen shake when the planet is struck, decaying over ~0.6s.

### Debug notes
- 5 new tests (particles, floaters, flash, kill feedback, shake decay);
  35/35 green.

## [0.6.0] - 2026-12-12 — "overdrive"

### Added
- **Click-to-upgrade turrets**: click any built turret (without dragging) to
  spend energy on a level-up (max Lv.5). No extra buttons — upgrades live on
  the turret itself. Level shown as orbiting gold pips.
- Level scaling: +35% damage and +6% range per level (`powerMul`/`rangeMul`),
  escalating upgrade costs.
- Click vs. drag disambiguation (6px threshold) so panning never upgrades.

### Debug notes
- 5 new upgrade tests; 30/30 green.

## [0.5.0] - 2026-12-12 — "stormfront"

### Added
- Wave banner (centered, elite waves styled differently) with per-wave trigger.
- **Elite cruisers** every 5th wave: bigger, slower, heavy HP, pulsing halo,
  large bounty and impact damage.
- Shield regeneration (slow repair between impacts).
- Game-over overlay with run stats and a single restart button; `world.reset()`
  restores the full starting state.

### Debug notes
- 3 new tests (elite spawn, regen, reset); 25/25 green; headless Chrome render
  check clean; server smoke test 200 on all assets.

## [0.4.0] - 2026-12-12 — "arsenal"

### Added
- Two new turret types: **导弹舱 Missile** (slow homing warhead, splash damage)
  and **磁暴塔 Arc** (instant chain lightning, 3 jumps with 30% decay).
- Bottom build bar — the *only* control row in the game (3 buttons):
  select a type, click the canvas to deploy on the snapped 15° orbit slot
  (inner ring 170 / outer ring 300), Esc or right-click to cancel.
- Placement ghost preview: range ring + slot validity coloring.
- Passive energy income (reactor trickle) for idle progression.
- Effects system (`world.effects`) with arc-lightning renderer; per-type
  turret/projectile colors and toast feedback for build outcomes.

### Fixed (debug pass)
- Arc turret had no `projectileSpeed` → lead prediction produced NaN and the
  turret never fired. Instant-hit weapons now aim directly. 22/22 tests green.

## [0.3.0] - 2026-12-12 — "first-blood"

### Added
- `game/turret.js`: orbital turrets with **enhanced shooting logic** —
  threat-first targeting (enemy closest to Earth), lead prediction against
  moving targets, limited barrel turn speed, per-turret cooldown.
- `game/projectile.js`: traveling shots with trails; splash hook ready for missiles.
- Three starting pulse turrets on the inner orbit ring (120° apart).
- Renderers for turrets (hex platform, rotating barrel, muzzle flash) and
  projectiles (glowing tracers); energy chip in the HUD.

### Fixed (debug pass)
- Test isolation: shield/wave tests no longer affected by starter turrets.
- Barrel-alignment and projectile-flight test setups corrected. 16/16 tests green.

## [0.2.0] - 2026-12-12 — "first-contact"

### Added
- `game/world.js`: entity container + simulation step (spawner, shield, kills, energy ledger).
- `game/enemy.js`: enemy ships spawn on a ring, converge on Earth with angular drift,
  take damage, explode on death, impact the shield on arrival.
- `render/enemies.js`: arrowhead hulls, engine glow, HP bars, death-flash rings.
- HUD chips for shield % and wave number (throttled DOM writes).

### Debug notes
- 5 new enemy/world unit tests; 11/11 tests green; syntax check 12/12.

## [0.1.0] - 2026-12-12 — "first-light"

### Added
- GitHub-style project scaffold: README, LICENSE (MIT), CHANGELOG, .gitignore, package.json.
- Static server (`server.mjs`) on port **8025** with MIME handling and path-traversal guard.
- Engine: fixed-timestep `Loop` (60Hz) and `Camera` (zoom-at-cursor 0.25x–4x, drag pan).
- Procedural `Starfield` (420 stars, parallax depth, twinkle) and `Earth` renderer
  (spinning continents, atmosphere glow, shield ring) at world origin.
- Minimal HUD: version badge + status chip, zoom hint that fades after first input.
- Unit tests for camera transform math (`tests/camera.test.mjs`).
- Docs: DESIGN.md, ARCHITECTURE.md, ITERATIONS.md.

### Debug notes
- `node --check` passes on all modules; `node --test` green; server returns 200 for all assets.