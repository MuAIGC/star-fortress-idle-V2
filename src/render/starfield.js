/**
 * Parallax starfield rendered in world space so it reacts to camera zoom/pan.
 * Stars are generated deterministically in a ring around Earth.
 */
export class Starfield {
  constructor(count = 420, radius = 4000) {
    this.stars = [];
    const rng = mulberry32(20261212);
    for (let i = 0; i < count; i++) {
      const angle = rng() * Math.PI * 2;
      const dist = 300 + rng() * radius;
      this.stars.push({
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist,
        size: 0.6 + rng() * 1.8,
        depth: 0.3 + rng() * 0.7, // parallax factor
        twinkle: rng() * Math.PI * 2,
      });
    }
  }

  draw(ctx, camera, viewW, viewH, time) {
    for (const s of this.stars) {
      // depth-scaled parallax: deeper stars move less with camera
      const px = (s.x - camera.x * s.depth) * camera.zoom + viewW / 2;
      const py = (s.y - camera.y * s.depth) * camera.zoom + viewH / 2;
      if (px < -4 || py < -4 || px > viewW + 4 || py > viewH + 4) continue;
      const alpha = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.8 + s.twinkle));
      ctx.globalAlpha = alpha * s.depth;
      ctx.fillStyle = '#dfe9ff';
      const r = s.size * Math.min(1.4, camera.zoom * 0.8);
      ctx.fillRect(px - r / 2, py - r / 2, r, r);
    }
    ctx.globalAlpha = 1;
  }
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}