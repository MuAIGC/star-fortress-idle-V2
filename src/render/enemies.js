/**
 * Enemy renderer — small triangular warships with engine glow and HP bars.
 */
export function drawEnemies(ctx, world, camera, viewW, viewH, time = 0) {
  for (const e of world.enemies) {
    const { x, y } = camera.toScreen(e.x, e.y, viewW, viewH);
    const r = e.radius * camera.zoom;
    if (x < -60 || y < -60 || x > viewW + 60 || y > viewH + 60) continue;

    if (e.dead) {
      // Brief explosion flash on death.
      const t = 1 - e.deathFlash / 0.35;
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = '#ffb454';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r * (1 + t * 2.2), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      continue;
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(e.angle);

    const KIND_COLOR = {
      raider: '#ff8a5c',
      line: '#e2574c',
      tank: '#8fa3b8',
      elite: '#b58cff',
      boss: '#ff4d6d',
    };

    // Elite/boss halo
    if (e.elite) {
      ctx.strokeStyle = `rgba(255, 77, 109, ${0.5 + 0.3 * Math.sin(time * 4)})`;
      ctx.lineWidth = e.kind === 'boss' ? 3 : 2;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.6, 0, Math.PI * 2);
      ctx.stroke();
      if (e.kind === 'boss') {
        ctx.beginPath();
        ctx.arc(x, y, r * 2.1, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Hull: arrowhead pointing at Earth; flashes white briefly when hit.
    ctx.fillStyle = e.flash > 0 ? '#ffffff' : (KIND_COLOR[e.kind] || '#e2574c');
    ctx.beginPath();
    ctx.moveTo(r * 1.3, 0);
    ctx.lineTo(-r, r * 0.85);
    ctx.lineTo(-r * 0.45, 0);
    ctx.lineTo(-r, -r * 0.85);
    ctx.closePath();
    ctx.fill();

    // Engine glow (behind, opposite of travel direction).
    ctx.fillStyle = 'rgba(255, 170, 80, 0.8)';
    ctx.beginPath();
    ctx.arc(-r * 0.9, 0, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // HP bar when damaged.
    if (e.hp < e.maxHp) {
      const w = r * 2.4;
      const frac = e.hp / e.maxHp;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(x - w / 2, y - r * 1.9, w, 3);
      ctx.fillStyle = frac > 0.4 ? '#4cd97b' : '#e2574c';
      ctx.fillRect(x - w / 2, y - r * 1.9, w * frac, 3);
    }
  }
}