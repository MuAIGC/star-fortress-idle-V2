/**
 * Fixed-timestep game loop with render interpolation-free update.
 * Updates run at a fixed dt (default 1/60s) accumulated from rAF timing,
 * clamped to avoid spiral-of-death after tab suspension.
 */
export class Loop {
  constructor(update, render, step = 1 / 60) {
    this.update = update;
    this.render = render;
    this.step = step;
    this.accumulator = 0;
    this.last = 0;
    this.running = false;
    this.fps = 60;
    this._fpsAcc = 0;
    this._fpsCount = 0;
    this._frame = this._frame.bind(this);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this._frame);
  }

  stop() {
    this.running = false;
  }

  _frame(now) {
    if (!this.running) return;
    let elapsed = (now - this.last) / 1000;
    this.last = now;
    if (elapsed > 0.25) elapsed = 0.25; // clamp after background tabs

    this.accumulator += elapsed;
    // Isolate each phase: a thrown error in one frame must never kill the
    // rAF chain (which previously froze the game until a manual refresh).
    try {
      while (this.accumulator >= this.step) {
        this.update(this.step);
        this.accumulator -= this.step;
      }
    } catch (e) {
      this.errors = (this.errors || 0) + 1;
      if (this.onError) this.onError(e, this.errors);
      this.accumulator = 0; // drop backlog, keep running
    }
    try {
      this.render();
    } catch (e) {
      this.errors = (this.errors || 0) + 1;
      if (this.onError) this.onError(e, this.errors);
    }

    this._fpsAcc += elapsed;
    this._fpsCount += 1;
    if (this._fpsAcc >= 1) {
      this.fps = Math.round(this._fpsCount / this._fpsAcc);
      this._fpsAcc = 0;
      this._fpsCount = 0;
    }
    requestAnimationFrame(this._frame);
  }
}