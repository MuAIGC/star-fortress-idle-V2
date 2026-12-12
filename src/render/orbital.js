/**
 * Orbital renderer — faint platform ring + diamond platforms holding
 * equipped weapons (colored by type, sparkling by grade).
 */
import { ORBITAL_RADIUS } from '../game/orbital.js';
import { WEAPON_TYPES } from '../game/weapon.js';
import { GRADE_COLOR } from '../game/workshop.js';

export function drawOrbitals(ctx, world, camera, viewW, viewH, time) {
  if (world.platforms.length === 0) return;

  // Faint ring connecting platforms.
  const center = camera.toScreen(0, 0, viewW, viewH);
  ctx.strokeStyle = 'rgba(120, 180, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(center.x, center.y, ORBITAL_RADIUS * camera.zoom, 0, Math.PI * 2);
  ctx.stroke();

  for (const p of world.platforms) {
    const { x, y } = camera.toScreen(p.x, p.y, viewW, viewH);
    const r = 8 * camera.zoom;
    if (x < -30 || y < -30 || x > viewW + 30 || y > viewH + 30) continue;

    // Diamond platform.
    ctx.fillStyle = '#101d33';
    ctx.strokeStyle = WEAPON_TYPES[p.weapon.type].color;
    ctx.lineWidth = Math.max(1, 1.2 * camera.zoom);
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Grade sparkle pulsing at the core.
    const pulse = 0.5 + 0.5 * Math.sin(time * 3 + p.slot);
    ctx.fillStyle = GRADE_COLOR[p.weapon.grade];
    ctx.globalAlpha = 0.4 + 0.6 * pulse;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1.5, 2.5 * camera.zoom), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}