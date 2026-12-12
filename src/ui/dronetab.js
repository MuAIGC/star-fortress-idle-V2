/**
 * DroneTab — 编队: choose formation and style (gated by tech), show wing size.
 */
import { FORMATIONS, STYLES } from '../game/drone.js';
import { saveMeta } from '../game/meta.js';

export function renderDroneTab(container, hooks) {
  const meta = hooks.getMeta();
  const bonuses = hooks.getBonuses();

  const summary = document.createElement('div');
  summary.className = 'ws-note';
  summary.textContent = bonuses.droneUnlocked
    ? `无人机已解锁 · 当前 ${bonuses.droneCount} 架（研发「无人机计划」增加）`
    : '研发「无人机计划」Lv.1 解锁无人机编队';
  container.appendChild(summary);

  if (!bonuses.droneUnlocked) return;

  // Formation selector.
  const fHead = document.createElement('div');
  fHead.className = 'tech-desc';
  fHead.textContent = '编队方式（编队学解锁）';
  container.appendChild(fHead);
  const fRow = document.createElement('div');
  fRow.className = 'panel-tabs';
  Object.entries(FORMATIONS).forEach(([id, spec], i) => {
    const locked = i >= bonuses.formationsUnlocked;
    const b = document.createElement('button');
    b.className = 'panel-tab' + (meta.drones.formation === id ? ' active' : '');
    b.textContent = locked ? '🔒 ' + spec.name : spec.name;
    b.title = spec.desc;
    b.disabled = locked;
    b.addEventListener('click', () => {
      meta.drones.formation = id;
      hooks.onChanged();
      saveMeta(meta);
      hooks.refresh();
    });
    fRow.appendChild(b);
  });
  container.appendChild(fRow);

  // Style selector.
  const sHead = document.createElement('div');
  sHead.className = 'tech-desc';
  sHead.textContent = '机体样式（机体涂装解锁）';
  container.appendChild(sHead);
  const sRow = document.createElement('div');
  sRow.className = 'panel-tabs';
  Object.entries(STYLES).forEach(([id, spec], i) => {
    const locked = i >= bonuses.stylesUnlocked;
    const b = document.createElement('button');
    b.className = 'panel-tab' + (meta.drones.style === id ? ' active' : '');
    b.textContent = locked ? '🔒 ' + spec.name : spec.name;
    b.disabled = locked;
    b.addEventListener('click', () => {
      meta.drones.style = id;
      hooks.onChanged();
      saveMeta(meta);
      hooks.refresh();
    });
    sRow.appendChild(b);
  });
  container.appendChild(sRow);
}