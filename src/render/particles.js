/**
 * Particles & floaters renderer.
 */
export function drawParticles(ctx, ps, camera, viewW, viewH) {
  for (const p of ps.particles) {
    const { x, y } = camera.toScreen(p.x, p.y, viewW, viewH);
    if (x < -10 || y < -10 || x > viewW + 10 || y > viewH + 10) continue;
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    const s = p.size * camera.zoom;
    ctx.fillRect(x - s / 2, y - s / 2, s, s);
  }
  ctx.globalAlpha = 1;

  ctx.textAlign = 'center';
  ctx.font = `${Math.max(10, 11 * camera.zoom)}px system-ui, sans-serif`;
  for (const f of ps.floaters) {
    const { x, y } = camera.toScreen(f.x, f.y, viewW, viewH);
    ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, x, y);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'start';
}