/**
 * Turret renderer — hexagonal platform + rotating barrel + faint range ring
 * for the selected/hovered turret (selection added later; ring omitted now).
 */
export function drawTurrets(ctx, world, camera, viewW, viewH, time) {
  for (const t of world.turrets) {
    const { x, y } = camera.toScreen(t.x, t.y, viewW, viewH);
    const r = 9 * camera.zoom;
    if (x < -40 || y < -40 || x > viewW + 40 || y > viewH + 40) continue;

    // Platform (hexagon), tinted by turret type
    ctx.fillStyle = '#16324f';
    ctx.strokeStyle = t.spec.color;
    ctx.lineWidth = Math.max(1, 1.2 * camera.zoom);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i + Math.PI / 6;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Barrel
    ctx.strokeStyle = t.spec.color;
    ctx.lineWidth = Math.max(1.5, 2.4 * camera.zoom);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(t.barrelAngle) * r * 1.7, y + Math.sin(t.barrelAngle) * r * 1.7);
    ctx.stroke();

    // Level pips: small dots orbiting the platform base.
    if (t.level > 1) {
      ctx.fillStyle = '#ffd479';
      for (let i = 0; i < t.level - 1; i++) {
        const a = (Math.PI * 2 * i) / (t.level - 1) - Math.PI / 2;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * r * 1.35, y + Math.sin(a) * r * 1.35,
          Math.max(1, 1.6 * camera.zoom), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Muzzle glow when cooldown just fired
    const readyFrac = 1 - t.cooldownLeft / t.spec.cooldown;
    if (readyFrac > 0.85) {
      ctx.fillStyle = `rgba(159, 208, 255, ${(readyFrac - 0.85) * 4})`;
      ctx.beginPath();
      ctx.arc(x + Math.cos(t.barrelAngle) * r * 1.7, y + Math.sin(t.barrelAngle) * r * 1.7,
        Math.max(2, 3.5 * camera.zoom), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}