import { Camera } from './core/camera.js';
import { Loop } from './core/loop.js';
import { Starfield } from './render/starfield.js';
import { Earth } from './render/earth.js';
import { World } from './game/world.js';
import { drawEnemies } from './render/enemies.js';
import { drawTurrets } from './render/turrets.js';
import { drawProjectiles } from './render/projectiles.js';
import { drawEffects } from './render/effects.js';
import { drawParticles } from './render/particles.js';
import { drawOrbitals } from './render/orbital.js';
import { drawDrones } from './render/drones.js';
import { renderDroneTab } from './ui/dronetab.js';
import { renderEstateTab } from './ui/estatetab.js';
import { renderHeroTab } from './ui/herotab.js';
import { layoutEstate, unitAt } from './game/estateLayout.js';
import { drawEstateUnits } from './render/estateUnits.js';
import { UnitPanel } from './ui/unitpanel.js';
import { HeroManager } from './game/heroAuto.js';
import { Toast } from './ui/hud.js';
import { GameOverOverlay, WaveBanner } from './ui/overlay.js';
import { save, load, clearSave } from './game/save.js';
import { Sfx } from './audio/sfx.js';
import { fmt } from './utils/num.js';
import { loadMeta, saveMeta, ensureStarterHero } from './game/meta.js';
import { computeBonuses } from './game/tech.js';
import { ResearchPanel } from './ui/panel.js';
import { renderTechTab } from './ui/techtab.js';
import { renderWorkshopTab } from './ui/workshoptab.js';
import { renderForgeTab } from './ui/forgeTab.js';
import { Weapon, normalizeDeployments } from './game/weapon.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const versionBadge = document.getElementById('version-badge');
const zoomHint = document.getElementById('zoom-hint');
const hudShield = document.getElementById('hud-shield');
const hudWave = document.getElementById('hud-wave');
const hudEnergy = document.getElementById('hud-energy');
const hudDark = document.createElement('span');
hudDark.className = 'chip';
hudDark.id = 'hud-dark';
hudDark.style.color = '#c58cff';
document.getElementById('hud-top').appendChild(hudDark);
const hudMinerals = document.createElement('span');
hudMinerals.className = 'chip';
hudMinerals.id = 'hud-minerals';
hudMinerals.style.color = '#c9a86a';
document.getElementById('hud-top').appendChild(hudMinerals);

// Version is injected from package.json at build/dev time via /version.json;
// fall back to the badge text already in the HTML.
fetch('version.json')
  .then((r) => (r.ok ? r.json() : null))
  .then((v) => {
    if (v && v.version) versionBadge.textContent = `v${v.version}`;
  })
  .catch(() => {});

const camera = new Camera();
const starfield = new Starfield();
const earth = new Earth();
const world = new World();

let viewW = 0;
let viewH = 0;

const toast = new Toast();
const waveBanner = new WaveBanner();
let gameOverVisible = false;
const gameOverOverlay = new GameOverOverlay(() => {
  world.reset();
  clearSave();
  gameOverVisible = false;
  toast.show('轨道防御网重启完成');
});

// ---- Meta progression (dark matter persists across runs) ----------------
const meta = loadMeta(Weapon);
ensureStarterHero(meta); // auto-deploy always has an owner

// ---- Research panel + tech bonuses ---------------------------------------
const panel = new ResearchPanel({
  getMeta: () => meta,
  getBonuses: () => world.bonuses,
  onToast: (msg) => toast.show(msg),
  refresh: () => panel.refresh(),
  onChanged: applyBonuses,
});
panel.addTab('tech', '科技', renderTechTab, '研发');
panel.addTab('workshop', '快乐抽', renderWorkshopTab, '抽卡');
panel.addTab('forge', '铸造', renderForgeTab, '装备');
panel.addTab('drone', '编队', renderDroneTab, '装备');
panel.addTab('estate', '地产', renderEstateTab, '经营');
panel.addTab('hero', '人才', renderHeroTab, '经营');

function applyBonuses() {
  const b = computeBonuses(meta);
  Weapon.setEnhPerLevel(b.enhPerLevel); // factory-boosted gains, hard-capped
  world.bonuses = b;
  // 空间 bookkeeping: weapons on vanished/duplicated slots go back to storage
  // before the platforms are rebuilt, so the list and the ring always agree.
  normalizeDeployments(meta, b.orbitSlots);
  world.setOrbital(b.orbitSlots, meta.weapons);
  world.setDrones(
    world.bonuses.droneCount,
    meta.drones.formation,
    meta.drones.style,
  );
  world.shield = Math.min(world.shield, world.maxShield);
  saveMeta(meta);
}
applyBonuses();

const heroManager = new HeroManager();
let heroToastTimer = 0;

// ---- Canvas estate units + status popup ---------------------------------
let estateLayout = []; // recomputed once per render frame
const unitPanel = new UnitPanel({
  getMeta: () => meta,
  onToast: (msg) => toast.show(msg),
  onChanged: applyBonuses,
});

// ---- Audio ----------------------------------------------------------------
const sfx = new Sfx();
const muteBtn = document.createElement('button');
muteBtn.id = 'mute-chip';
muteBtn.className = 'chip';
muteBtn.title = '声音开关 (M)';
function refreshMuteBtn() {
  muteBtn.textContent = sfx.muted ? '🔇' : '🔊';
}
muteBtn.addEventListener('click', () => {
  sfx.unlock();
  sfx.toggleMute();
  refreshMuteBtn();
});
refreshMuteBtn();
document.getElementById('app').appendChild(muteBtn);
window.addEventListener('keydown', (e) => {
  if (e.key === 'm' || e.key === 'M') {
    sfx.unlock();
    sfx.toggleMute();
    refreshMuteBtn();
  }
});

function playEvents(events) {
  for (const ev of events) {
    if (ev.type === 'shot') sfx.shot();
    else if (ev.type === 'kill') sfx.boom(ev.elite || ev.kind === 'boss');
    else if (ev.type === 'planetHit') sfx.boom(true);
    else if (ev.type === 'wave') sfx.alarm(ev.boss);
  }
}

// ---- Persistence ---------------------------------------------------------
const restored = load(world);
if (restored.restored && restored.offlineEnergy > 0) {
  toast.show(`离线收益 +⚡${fmt(restored.offlineEnergy)}`, 3200);
}

let autosaveTimer = 8;
window.addEventListener('beforeunload', () => { save(world); saveMeta(meta); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { save(world); saveMeta(meta); }
});

function resize() {
  const dpr = window.devicePixelRatio || 1;
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// ---- Input: wheel zoom, drag pan --------------------------------------
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const factor = Math.exp(-e.deltaY * 0.0012);
  camera.zoomAt(e.clientX, e.clientY, factor, viewW, viewH);
  hideHint();
}, { passive: false });

let dragging = false;
let lastX = 0;
let lastY = 0;

// Multi-pointer tracking for pinch zoom (touch) alongside mouse drag.
const activePointers = new Map();
let pinchDist = 0;

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  // Right-click a turret → sell for 60% refund.
  const w = camera.toWorld(e.clientX, e.clientY, viewW, viewH);
  const turret = world.turretAt(w.x, w.y, Math.max(20, 30 / camera.zoom));
  if (turret) {
    const refund = world.sellTurret(turret);
    sfx.blip();
    toast.show(`已回收【${turret.spec.name}】返还 ⚡${fmt(refund)}`);
  }
});

canvas.addEventListener('pointerdown', (e) => {
  sfx.unlock(); // browser autoplay policy: unlock on first gesture
  if (e.button === 2) return; // right-click cancels placement (contextmenu)
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (activePointers.size === 2) {
    // Begin pinch: record initial finger distance.
    const [a, b] = [...activePointers.values()];
    pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    dragging = false;
    return;
  }
  // Click (not drag) on an existing turret → upgrade it.
  const startWorld = camera.toWorld(e.clientX, e.clientY, viewW, viewH);
  // Estate units (heroes/buildings/resources) open their status panel first.
  // Uses the layout computed this frame (single allocation per frame).
  const estateHit = unitAt(
    estateLayout,
    startWorld.x, startWorld.y, Math.max(26, 36 / camera.zoom),
  );
  if (estateHit) {
    unitPanel.show(estateHit.unit, estateHit.kind);
    return; // panel click does not start a drag
  }
  const clickedTurret = world.turretAt(startWorld.x, startWorld.y, Math.max(20, 30 / camera.zoom));
  dragging = true;
  downOnTurret = clickedTurret;
  downX = e.clientX;
  downY = e.clientY;
  lastX = e.clientX;
  lastY = e.clientY;
  canvas.classList.add('dragging');
  canvas.setPointerCapture(e.pointerId);
});

let downOnTurret = null;
let downX = 0;
let downY = 0;

let hoverX = -1;
let hoverY = -1;
canvas.addEventListener('pointerleave', () => { hoverX = -1; hoverY = -1; });

canvas.addEventListener('pointermove', (e) => {
  hoverX = e.clientX;
  hoverY = e.clientY;
  if (activePointers.has(e.pointerId)) {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  // Pinch zoom: two fingers.
  if (activePointers.size === 2) {
    const [a, b] = [...activePointers.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchDist > 0) {
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      camera.zoomAt(midX, midY, dist / pinchDist, viewW, viewH);
    }
    pinchDist = dist;
    hideHint();
    return;
  }
  if (!dragging) return;
  camera.pan(e.clientX - lastX, e.clientY - lastY);
  lastX = e.clientX;
  lastY = e.clientY;
  hideHint();
});

canvas.addEventListener('pointerup', (e) => {
  activePointers.delete(e.pointerId);
  pinchDist = 0;
  dragging = false;
  canvas.classList.remove('dragging');
  if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  // Treat as a click (not a drag) only if the pointer barely moved.
  const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
  if (downOnTurret && moved < 6) {
    lastUpgradeAt = performance.now();
    const res = world.upgradeTurret(downOnTurret);
    if (res.ok) {
      sfx.blip();
      toast.show(`${downOnTurret.spec.name} 升至 Lv.${downOnTurret.level}（⚡${res.cost}）`);
    } else if (res.reason === 'energy') {
      toast.show(`升级需要 ⚡${fmt(downOnTurret.upgradeCost())}`);
    } else if (res.reason === 'max') {
      toast.show('已达最高等级');
    }
  }
  downOnTurret = null;
});

canvas.addEventListener('pointercancel', (e) => {
  activePointers.delete(e.pointerId);
  pinchDist = 0;
  dragging = false;
});

// Double-click (or double-tap) re-centers the camera on Earth,
// unless it immediately followed a turret-upgrade click (avoid conflict).
let lastUpgradeAt = 0;
canvas.addEventListener('dblclick', () => {
  if (performance.now() - lastUpgradeAt < 500) return;
  camera.focus(0, 0);
  toast.show('视角已回中地球');
});

let hintHidden = false;
function hideHint() {
  if (hintHidden) return;
  hintHidden = true;
  zoomHint.classList.add('hidden');
}

// ---- Main loop ----------------------------------------------------------
let time = 0;

function update(dt) {
  time += dt;
  earth.update(dt);
  world.update(dt);
  // Estate passive income (minerals), hero-scaled once per frame by the
  // bonuses computed in applyBonuses — never re-applied inside the cache.
  meta.update(dt, world.bonuses.mineralIncome);
  // Hero-driven automation (auto processing / shield repair / auto gacha).
  const heroActions = heroManager.tick(meta, dt, {
    world,
    onMetaChanged: applyBonuses,
  });
  if (heroActions.length > 0) {
    if (heroToastTimer <= 0) {
      heroToastTimer = 2.5;
      toast.show(heroActions[heroActions.length - 1], 2400);
    }
    if (panel.visible) panel.refresh();
  }
  heroToastTimer -= dt;
  playEvents(world.drainEvents());
  earth.shield = world.shield; // Earth visual mirrors world state
  updateHud(dt);
  waveBanner.update(world);
  if (world.gameOver && !gameOverVisible) {
    gameOverVisible = true;
    const dm = meta.awardRun({
      wave: world.wave,
      kills: world.kills,
      eliteKills: world.eliteKills,
      bossKills: world.bossKills,
    });
    saveMeta(meta);
    clearSave(); // defeat wipes the run save immediately
    gameOverOverlay.show({
      wave: world.wave,
      kills: world.kills,
      darkMatter: dm,
      bestWave: meta.bestWave,
    });
  }
}

let hudTimer = 0;
function updateHud(dt) {
  hudTimer -= dt;
  if (hudTimer > 0) return;
  autosaveTimer -= dt;
  if (autosaveTimer <= 0) {
    autosaveTimer = 10;
    save(world);
  }
  hudTimer = 0.25; // throttle DOM writes
  const pct = Math.round((world.shield / world.maxShield) * 100);
  hudShield.textContent = `护盾 ${pct}%`;
  hudWave.textContent = `第 ${world.wave} 波`;
  hudEnergy.textContent = `⚡ ${fmt(world.energy)}`;
  hudDark.textContent = `暗物质 ${fmt(meta.darkMatter)}`;
  const mineralStock = Math.floor(meta.res.minerals);
  hudMinerals.textContent = mineralStock > 0 ? `⛏ ${fmt(mineralStock)}` : '';
  hudMinerals.style.display = mineralStock > 0 ? '' : 'none';
}

/** Faint range ring for the turret under the cursor (shooting-logic visibility). */
function drawHoverRange(ctx) {
  if (dragging || hoverX < 0) return;
  const w = camera.toWorld(hoverX, hoverY, viewW, viewH);
  const turret = world.turretAt(w.x, w.y, Math.max(20, 30 / camera.zoom));
  if (!turret) return;
  const c = camera.toScreen(turret.x, turret.y, viewW, viewH);
  const range = turret.spec.range * turret.rangeMul * camera.zoom;
  ctx.strokeStyle = 'rgba(88, 166, 255, 0.25)';
  ctx.setLineDash([5, 7]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(c.x, c.y, range, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

function render() {
  ctx.clearRect(0, 0, viewW, viewH);
  // Screen shake: translate the whole scene by a decaying random offset.
  ctx.save();
  if (world.shake > 0.05) {
    ctx.translate(
      (Math.random() - 0.5) * world.shake,
      (Math.random() - 0.5) * world.shake,
    );
  }
  starfield.draw(ctx, camera, viewW, viewH, time);
  earth.draw(ctx, camera, viewW, viewH, time);
  estateLayout = layoutEstate(meta, time); // one layout per frame
  drawEstateUnits(ctx, estateLayout, camera, viewW, viewH, time);
  drawOrbitals(ctx, world, camera, viewW, viewH, time);
  drawDrones(ctx, world.drones, world.droneStyle, camera, viewW, viewH);
  drawTurrets(ctx, world, camera, viewW, viewH, time);
  drawEnemies(ctx, world, camera, viewW, viewH, time);
  drawProjectiles(ctx, world, camera, viewW, viewH);
  drawEffects(ctx, world, camera, viewW, viewH);
  drawParticles(ctx, world.ps, camera, viewW, viewH);
  drawHoverRange(ctx);
  ctx.restore();
}

const loop = new Loop(update, render);
// Surface frame errors instead of dying silently (freeze-until-refresh).
loop.onError = (e, count) => {
  console.error(`[loop] frame error #${count}:`, e);
  if (count <= 3) toast.show(`运行异常已自动恢复（${e.message}）`, 2600);
};
loop.start();

// Dev/QA hook: open the research panel on a given tab via #tab=<id>.
const hashTab = (location.hash.match(/tab=([a-z]+)/) || [])[1];
if (hashTab && panel.tabs.has(hashTab)) {
  panel.activeTab = hashTab;
  panel.activeGroup = panel.tabs.get(hashTab).group;
  panel.show();
}