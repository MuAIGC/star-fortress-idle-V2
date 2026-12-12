/**
 * TechTab — renders the tech tree list inside the research panel.
 */
import { TECHS, TECH_IDS, buyTech, techPrice } from '../game/tech.js';
import { fmt } from '../utils/num.js';

export function renderTechTab(container, hooks) {
  const meta = hooks.getMeta();
  for (const id of TECH_IDS) {
    const spec = TECHS[id];
    const lv = meta.techLevel(id);
    const maxed = lv >= spec.max;
    const price = maxed ? 0 : techPrice(meta, id);

    const row = document.createElement('div');
    row.className = 'tech-row';
    row.innerHTML = `
      <div class="tech-info">
        <span class="tech-name">${spec.name}</span>
        <span class="tech-lv">Lv.${lv}/${spec.max}</span>
        <span class="tech-desc">${spec.desc}</span>
      </div>`;
    const btn = document.createElement('button');
    btn.className = 'tech-buy';
    btn.textContent = maxed ? '已满级' : `研发 ⚡暗${fmt(price)}`;
    btn.disabled = maxed || meta.darkMatter < price;
    btn.addEventListener('click', () => {
      const res = buyTech(meta, id);
      if (res.ok) {
        hooks.onChanged();
        hooks.onToast?.(`${spec.name} 研发至 Lv.${meta.techLevel(id)}`);
        hooks.refresh();
      }
    });
    row.appendChild(btn);
    container.appendChild(row);
  }
}