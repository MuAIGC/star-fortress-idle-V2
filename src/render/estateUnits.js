/**
 * Estate unit renderer — heroes/buildings/resources displayed on their
 * rings with activity pulses (bright flash right after acting, gentle
 * breathing glow otherwise).
 */
import { BUILDING_DEFS, RESOURCE_DEFS, unitGrade } from '../game/estate.js';
import { HERO_ROLES } from '../game/hero.js';
import { GRADE_COLOR } from '../game/workshop.js';

const ACTION_FLASH_MS = 1200;

// Defensive lookups: legacy/corrupt meta must never throw inside the render
// loop (a throw there used to freeze the whole game until refresh).
const FALLBACK_ROLE = { color: '#7ec4ff', name: '？' };
const FALLBACK_BUILDING = { color: '#8fa3b8', name: '？' };
const FALLBACK_RESOURCE = { color: '#c9a86a', name: '？' };
const roleOf = (h) => HERO_ROLES[h.role] || FALLBACK_ROLE;
const buildingOf = (b) => BUILDING_DEFS[b.kind] || FALLBACK_BUILDING;
const resourceOf = (r) => RESOURCE_DEFS[r.kind] || FALLBACK_RESOURCE;

export function drawEstateUnits(ctx, layout, camera, viewW, viewH, time) {
  const now = Date.now();
  for (const item of layout) {
    const { x, y } = camera.toScreen(item.x, item.y, viewW, viewH);
    const r = 7 * camera.zoom;
    if (x < -30 || y < -30 || x > viewW + 30 || y > viewH + 30) continue;

    const grade = item.kind === 'hero' ? item.unit.grade : unitGrade(item.unit);
    const gradeColor = GRADE_COLOR[grade];
    const acted = item.unit.lastAction && now - item.unit.lastAction < ACTION_FLASH_MS;
    const flash = acted ? 1 - (now - item.unit.lastAction) / ACTION_FLASH_MS : 0;
    const breathe = 0.5 + 0.5 * Math.sin(time * 2 + item.x * 0.01);

    // Activity glow.
    const glowR = r * (acted ? 2.4 : 1.5 + breathe * 0.3);
    const glow = ctx.createRadialGradient(x, y, r * 0.3, x, y, glowR);
    glow.addColorStop(0, acted ? `rgba(255, 220, 130, ${0.5 * flash + 0.2})` : `rgba(120, 180, 255, ${0.10 + breathe * 0.08})`);
    glow.addColorStop(1, 'rgba(120, 180, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Body shape per kind.
    ctx.lineWidth = Math.max(1, 1.2 * camera.zoom);
    ctx.strokeStyle = gradeColor;
    if (item.kind === 'hero') {
      // Dart, facing travel direction.
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(item.angle);
      ctx.fillStyle = roleOf(item.unit).color;
      ctx.beginPath();
      ctx.moveTo(r * 1.3, 0);
      ctx.lineTo(-r * 0.8, r * 0.7);
      ctx.lineTo(-r * 0.3, 0);
      ctx.lineTo(-r * 0.8, -r * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (item.kind === 'building') {
      // Square facility.
      ctx.fillStyle = '#16324f';
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.strokeRect(x - r, y - r, r * 2, r * 2);
      ctx.fillStyle = BUILDING_DEFS[item.unit.kind].color;
      ctx.fillRect(x - r * 0.4, y - r * 0.4, r * 0.8, r * 0.8);
    } else {
      // Circular resource node.
      ctx.fillStyle = '#101d33';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = resourceOf(item.unit).color;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}