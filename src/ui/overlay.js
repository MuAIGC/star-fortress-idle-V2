import { fmt } from '../utils/num.js';

/**
 * Overlay — game-over screen (single restart button) and helpers.
 * Kept minimal: one panel, one button, stats as text.
 */
export class GameOverOverlay {
  constructor(onRestart) {
    this.el = document.createElement('div');
    this.el.id = 'gameover';
    this.el.innerHTML = `
      <div class="gameover-panel">
        <h2>地球陷落</h2>
        <p id="gameover-stats"></p>
        <button id="restart-btn">再 次 启 动</button>
      </div>`;
    document.getElementById('app').appendChild(this.el);
    this.el.querySelector('#restart-btn').addEventListener('click', () => {
      this.hide();
      onRestart();
    });
  }

  show(stats) {
    const best = stats.bestWave ? ` · 历史最佳 第${fmt(stats.bestWave)}波` : '';
    document.getElementById('gameover-stats').textContent =
      `坚守 ${fmt(stats.wave)} 波 · 拦截 ${fmt(stats.kills)} 架敌舰 · 获得暗物质 ${fmt(stats.darkMatter || 0)}${best}`;
    this.el.classList.add('visible');
  }

  hide() {
    this.el.classList.remove('visible');
  }
}

/**
 * WaveBanner — transient centered text when a new wave arrives.
 */
export class WaveBanner {
  constructor() {
    this.el = document.createElement('div');
    this.el.id = 'wave-banner';
    document.getElementById('app').appendChild(this.el);
    this.shownWave = -1;
  }

  update(world) {
    if (world.waveBanner > 0 && world.wave !== this.shownWave) {
      this.shownWave = world.wave;
      const boss = world.wave % 10 === 0;
      const elite = !boss && world.wave % 5 === 0;
      this.el.textContent = boss
        ? `第 ${world.wave} 波 · ⚠ 旗舰级来袭`
        : elite
          ? `第 ${world.wave} 波 · 精英来袭`
          : `第 ${world.wave} 波`;
      this.el.classList.toggle('elite', elite || boss);
      this.el.classList.add('visible');
    } else if (world.waveBanner <= 0) {
      this.el.classList.remove('visible');
    }
  }
}