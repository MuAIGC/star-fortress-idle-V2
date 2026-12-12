/**
 * Sfx — tiny procedural sound engine on WebAudio. No audio assets.
 * All sounds are synthesized; master gain respects the mute preference.
 * The AudioContext is created lazily and resumed on first user gesture
 * (browser autoplay policy).
 */
export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = localStorage.getItem('sfv2-muted') === '1';
    this._lastShot = 0;
  }

  _ensure() {
    if (this.ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.35;
      this.master.connect(this.ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  /** Call from a user-gesture handler (pointerdown) to unlock audio. */
  unlock() {
    if (this._ensure() && this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem('sfv2-muted', this.muted ? '1' : '0');
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.35;
    return this.muted;
  }

  /** Short filtered blip for pulse shots (throttled to avoid ear-splitting). */
  shot() {
    if (this.muted || !this._ensure()) return;
    const now = this.ctx.currentTime;
    if (now - this._lastShot < 0.06) return;
    this._lastShot = now;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.08);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** Noise burst for explosions; `big` for elites/bosses/planet hits. */
  boom(big = false) {
    if (this.muted || !this._ensure()) return;
    const now = this.ctx.currentTime;
    const dur = big ? 0.5 : 0.25;
    const bufferSize = this.ctx.sampleRate * dur;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize) ** 2;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(big ? 900 : 1600, now);
    filter.frequency.exponentialRampToValueAtTime(120, now + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(big ? 0.5 : 0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(now);
  }

  /** Two-tone alert when a wave (or boss wave) begins. */
  alarm(boss = false) {
    if (this.muted || !this._ensure()) return;
    const now = this.ctx.currentTime;
    const freqs = boss ? [196, 147, 196] : [392, 523];
    freqs.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const t = now + i * 0.14;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.2, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  /** Soft click for build/upgrade confirmations. */
  blip() {
    if (this.muted || !this._ensure()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.setValueAtTime(990, now + 0.05);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.13);
  }
}