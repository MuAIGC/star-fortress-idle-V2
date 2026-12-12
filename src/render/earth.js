/**
 * Earth renderer — stylized planet drawn procedurally at world origin.
 * No image assets needed; continents are simple blobs, atmosphere is a glow.
 */
const EARTH_RADIUS = 90; // world units

// Simplified continent blobs (angle, radius fraction, size fraction)
const CONTINENTS = [
  { a: 0.3, r: 0.45, s: 0.30 },
  { a: 1.1, r: 0.55, s: 0.22 },
  { a: 2.0, r: 0.35, s: 0.34 },
  { a: 2.9, r: 0.60, s: 0.18 },
  { a: 3.8, r: 0.40, s: 0.26 },
  { a: 4.6, r: 0.62, s: 0.15 },
  { a: 5.5, r: 0.30, s: 0.20 },
];

export class Earth {
  constructor() {
    this.radius = EARTH_RADIUS;
    this.rotation = 0; // slow spin, radians
    this.spinSpeed = 0.02; // rad/s
    this.shield = 100;
    this.maxShield = 100;
  }

  update(dt) {
    this.rotation += this.spinSpeed * dt;
  }

  draw(ctx, camera, viewW, viewH, time) {
    const { x, y } = camera.toScreen(0, 0, viewW, viewH);
    const r = this.radius * camera.zoom;
    if (r < 2) return;

    // Atmosphere glow
    const glow = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 1.5);
    glow.addColorStop(0, 'rgba(80, 160, 255, 0.35)');
    glow.addColorStop(1, 'rgba(80, 160, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Planet body
    const body = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    body.addColorStop(0, '#3a7bd5');
    body.addColorStop(0.55, '#1d4e9e');
    body.addColorStop(1, '#0a1f4d');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    // Continents (clip to planet, rotate with spin)
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.995, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(64, 190, 120, 0.85)';
    for (const c of CONTINENTS) {
      const a = c.a + this.rotation;
      const cx = x + Math.cos(a) * r * c.r;
      const cy = y + Math.sin(a) * r * c.r * 0.75;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * c.s, r * c.s * 0.62, a * 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Shield ring (fades with shield loss)
    const shieldFrac = this.shield / this.maxShield;
    if (shieldFrac > 0.01) {
      ctx.strokeStyle = `rgba(120, 200, 255, ${0.15 + 0.45 * shieldFrac})`;
      ctx.lineWidth = Math.max(1, 2.5 * camera.zoom);
      ctx.beginPath();
      ctx.arc(x, y, r * 1.18, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

export { EARTH_RADIUS };