/**
 * Projectile renderer — pulse tracers with short glowing trails.
 */
export function drawProjectiles(ctx, world, camera, viewW, viewH) {
  for (const p of world.projectiles) {
    if (p.dead) continue;
    const { x, y } = camera.toScreen(p.x, p.y, viewW, viewH);
    if (x < -20 || y < -20 || x > viewW + 20 || y > viewH + 20) continue;

    const trailColor = p.kind === 'missile'
      ? 'rgba(255, 180, 84, 0.5)'
      : 'rgba(88, 166, 255, 0.45)';
    // Trail
    ctx.strokeStyle = trailColor;
    ctx.lineWidth = Math.max(1, 1.6 * camera.zoom);
    ctx.beginPath();
    let first = true;
    for (const t of p.trail) {
      const s = camera.toScreen(t.x, t.y, viewW, viewH);
      if (first) {
        ctx.moveTo(s.x, s.y);
        first = false;
      } else {
        ctx.lineTo(s.x, s.y);
      }
    }
    ctx.lineTo(x, y);
    ctx.stroke();

    // Head
    ctx.fillStyle = p.kind === 'missile' ? '#ffd9a0' : '#bcdcff';
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1.4, 2.4 * camera.zoom), 0, Math.PI * 2);
    ctx.fill();
  }
}