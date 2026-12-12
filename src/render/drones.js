/**
 * Drone renderer — small styled wingmen with engine glow.
 */
import { STYLES } from '../game/drone.js';

export function drawDrones(ctx, drones, style, camera, viewW, viewH) {
  const color = (STYLES[style] || STYLES.standard).color;
  for (const d of drones) {
    const { x, y } = camera.toScreen(d.x, d.y, viewW, viewH);
    if (x < -20 || y < -20 || x > viewW + 20 || y > viewH + 20) continue;
    const r = 5 * camera.zoom;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(d.angle);
    // Slim dart hull.
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(r * 1.4, 0);
    ctx.lineTo(-r, r * 0.7);
    ctx.lineTo(-r * 0.4, 0);
    ctx.lineTo(-r, -r * 0.7);
    ctx.closePath();
    ctx.fill();
    // Engine glow.
    ctx.fillStyle = 'rgba(126, 196, 255, 0.7)';
    ctx.beginPath();
    ctx.arc(-r * 0.9, 0, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}