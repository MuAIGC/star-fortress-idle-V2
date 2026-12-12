/**
 * Effects renderer — chain-lightning arcs and explosion rings.
 */
export function drawEffects(ctx, world, camera, viewW, viewH) {
  for (const fx of world.effects) {
    const t = fx.life / fx.maxLife; // 1 → 0
    if (fx.kind === 'arc') {
      const a = camera.toScreen(fx.from.x, fx.from.y, viewW, viewH);
      const b = camera.toScreen(fx.to.x, fx.to.y, viewW, viewH);
      ctx.strokeStyle = `rgba(181, 140, 255, ${t})`;
      ctx.lineWidth = Math.max(1, 2 * camera.zoom * t + 0.5);
      // Jagged polyline between endpoints.
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      const segs = 5;
      for (let i = 1; i < segs; i++) {
        const f = i / segs;
        const mx = a.x + (b.x - a.x) * f + (Math.random() - 0.5) * 10;
        const my = a.y + (b.y - a.y) * f + (Math.random() - 0.5) * 10;
        ctx.lineTo(mx, my);
      }
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
}