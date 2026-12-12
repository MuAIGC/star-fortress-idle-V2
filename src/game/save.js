/**
 * Save/load — localStorage persistence + offline idle earnings.
 * Schema-versioned so future iterations can migrate old saves.
 */
const SAVE_KEY = 'sfv2-save';
const SAVE_VERSION = 1;
const OFFLINE_CAP_H = 8; // max offline earnings hours
const OFFLINE_RATE = 1.2; // energy/s, matches reactor trickle

export function serialize(world) {
  return {
    v: SAVE_VERSION,
    t: Date.now(),
    wave: world.wave,
    kills: world.kills,
    shield: world.shield,
    energy: world.energy,
    turrets: world.turrets.map((t) => ({
      type: t.type,
      ring: t.orbitRadius,
      angle: t.orbitAngle,
      level: t.level,
    })),
  };
}

export function save(world) {
  try {
    // A defeated run is never persisted: prevents reload-farming the
    // dark-matter settlement by re-loading a shield-0 save.
    if (world.gameOver) {
      localStorage.removeItem(SAVE_KEY);
      return;
    }
    localStorage.setItem(SAVE_KEY, JSON.stringify(serialize(world)));
  } catch { /* storage unavailable — ignore */ }
}

export function load(world) {
  let data = null;
  try {
    data = JSON.parse(localStorage.getItem(SAVE_KEY));
  } catch { /* corrupt save — start fresh */ }
  if (!data || data.v !== SAVE_VERSION) return { restored: false, offlineEnergy: 0 };
  // Legacy/corrupt defeated saves: discard instead of re-triggering settlement.
  if ((data.shield ?? 100) <= 0) {
    try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
    return { restored: false, offlineEnergy: 0 };
  }

  // Rebuild world state.
  world.turrets.length = 0;
  for (const t of data.turrets || []) {
    const turret = world.addTurret(t.ring, t.angle, t.type);
    turret.level = Math.max(1, Math.min(5, t.level || 1));
  }
  world.wave = data.wave || 0;
  world.kills = data.kills || 0;
  world.shield = Math.min(world.maxShield, data.shield ?? world.maxShield);
  world.energy = data.energy || 0;
  world.spawnTimer = 4;
  world.gameOver = false;

  // Offline earnings: passive trickle since last save, capped.
  const elapsedS = Math.min(
    (Date.now() - (data.t || Date.now())) / 1000,
    OFFLINE_CAP_H * 3600,
  );
  const offlineEnergy = Math.floor(Math.max(0, elapsedS) * OFFLINE_RATE);
  world.energy += offlineEnergy;
  return { restored: true, offlineEnergy };
}

export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch { /* ignore */ }
}