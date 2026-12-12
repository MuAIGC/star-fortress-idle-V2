/**
 * Camera — world <-> screen transform with smooth zoom and pan.
 * World origin (0,0) is Earth's center; the camera keeps Earth centered
 * unless the player pans.
 */
export class Camera {
  constructor() {
    this.x = 0;          // world-space center of viewport
    this.y = 0;
    this.zoom = 1;       // pixels per world unit
    this.minZoom = 0.25;
    this.maxZoom = 4;
    this.targetZoom = 1;
  }

  /** Zoom around a screen point, keeping that world point stationary. */
  zoomAt(screenX, screenY, factor, viewW, viewH) {
    const before = this.toWorld(screenX, screenY, viewW, viewH);
    this.targetZoom = clamp(this.targetZoom * factor, this.minZoom, this.maxZoom);
    // instant apply for responsiveness; smoothing happens in update()
    this.zoom = this.targetZoom;
    const after = this.toWorld(screenX, screenY, viewW, viewH);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
  }

  pan(dxScreen, dyScreen) {
    this.x -= dxScreen / this.zoom;
    this.y -= dyScreen / this.zoom;
  }

  /** Re-center on a world point (used for "focus Earth" behavior). */
  focus(wx, wy) {
    this.x = wx;
    this.y = wy;
  }

  toScreen(wx, wy, viewW, viewH) {
    return {
      x: (wx - this.x) * this.zoom + viewW / 2,
      y: (wy - this.y) * this.zoom + viewH / 2,
    };
  }

  toWorld(sx, sy, viewW, viewH) {
    return {
      x: (sx - viewW / 2) / this.zoom + this.x,
      y: (sy - viewH / 2) / this.zoom + this.y,
    };
  }

  /** Visible world-space bounds, with margin for off-screen spawning. */
  worldBounds(viewW, viewH, margin = 0.2) {
    const hw = (viewW / 2 / this.zoom) * (1 + margin);
    const hh = (viewH / 2 / this.zoom) * (1 + margin);
    return { left: this.x - hw, right: this.x + hw, top: this.y - hh, bottom: this.y + hh };
  }
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}