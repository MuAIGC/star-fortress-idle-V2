/**
 * HeroTab — 人才: roster of drawn personnel, their authority (权限),
 * automation level, and the master switch for hero-driven auto gacha.
 */
import { HERO_ROLES, cultivateHero } from '../game/hero.js';
import { fmt } from '../utils/num.js';
import { GRADE_COLOR } from '../game/workshop.js';
import { saveMeta } from '../game/meta.js';

const AUTH_LADDER = [
  [1, '参与建筑自动化管理'],
  [3, '自动增值建筑'],
  [4, '自主指挥发射平台'],
  [5, '调用资源修复护盾'],
  [6, '自主指挥机甲编队'],
  [8, '自动工坊抽卡'],
];

export function renderHeroTab(container, hooks) {
  const meta = hooks.getMeta();

  // Master switch for auto gacha.
  const sw = document.createElement('div');
  sw.className = 'ws-head';
  sw.innerHTML = `<span class="ws-note">人才自动运行：权限越高自动化程度越高（权限 ≥8 可自动抽卡）</span>`;
  const toggle = document.createElement('button');
  toggle.className = 'tech-buy';
  toggle.textContent = meta.autoGacha ? '自动抽卡：开' : '自动抽卡：关';
  toggle.addEventListener('click', () => {
    meta.autoGacha = !meta.autoGacha;
    saveMeta(meta);
    hooks.refresh();
  });
  sw.appendChild(toggle);
  container.appendChild(sw);

  const list = document.createElement('div');
  list.className = 'ws-list';
  if (meta.heroes.length === 0) {
    list.innerHTML = '<div class="ws-empty">尚未招募人才 — 前往工坊抽取（13% 概率）</div>';
  }
  for (const h of [...meta.heroes].sort((a, b) => b.authority - a.authority)) {
    const row = document.createElement('div');
    row.className = 'ws-row';
    const badge = document.createElement('span');
    badge.className = 'grade-badge';
    badge.textContent = `${h.grade.toUpperCase()} · 权${h.authority}`;
    badge.style.borderColor = GRADE_COLOR[h.grade];
    badge.style.color = GRADE_COLOR[h.grade];
    row.appendChild(badge);
    const role = HERO_ROLES[h.role];
    const unlocked = AUTH_LADDER.filter(([a]) => h.authority >= a).map(([, d]) => d);
    const info = document.createElement('div');
    info.className = 'ws-info';
    info.innerHTML =
      `<span class="ws-name" style="color:${role.color}">${h.name} · ${role.name}</span>` +
      `<span class="ws-desc">${role.desc} · Lv.${h.level} · 自动化 ×${h.automation.toFixed(1)} · 培养 ${h.cultivations} 次</span>` +
      `<span class="ws-desc">权限：${unlocked.join(' / ')}</span>`;
    row.appendChild(info);
    const btn = document.createElement('button');
    btn.className = 'tech-buy';
    const cost = h.cultivateCost();
    btn.textContent = `培养 ⚡暗${fmt(cost)}`;
    btn.disabled = meta.darkMatter < cost;
    btn.addEventListener('click', () => {
      const res = cultivateHero(meta, h);
      if (!res.ok) {
        hooks.onToast?.('暗物质不足');
        return;
      }
      h.lastAction = Date.now();
      hooks.onChanged();
      saveMeta(meta);
      hooks.onToast?.(res.promoted
        ? `【${h.name}】培养突破！评级升至 ${h.grade.toUpperCase()}`
        : `【${h.name}】培养至 Lv.${h.level}`);
      hooks.refresh();
    });
    row.appendChild(btn);
    list.appendChild(row);
  }
  container.appendChild(list);
}