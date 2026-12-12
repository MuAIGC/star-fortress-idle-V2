/**
 * WorkshopTab — 创意工坊: gacha pull button + drop history with grade badges.
 */
import { tryPull, gachaCost, GRADE_COLOR, GRADES } from '../game/workshop.js';
import { fmt } from '../utils/num.js';

export function renderWorkshopTab(container, hooks) {
  const meta = hooks.getMeta();
  const cost = gachaCost(meta);

  const head = document.createElement('div');
  head.className = 'ws-head';
  head.innerHTML =
    `<span class="ws-note">快乐抽：科技 / 建筑 / 资源 / 人才 · 属性评分评级 ${GRADES[0]}→${GRADES[GRADES.length - 1]}，越高越稀有</span>`;
  const btn = document.createElement('button');
  btn.className = 'ws-pull';
  btn.textContent = `创意抽取 ⚡暗${fmt(cost)}`;
  btn.disabled = meta.darkMatter < cost;
  btn.addEventListener('click', () => {
    const res = tryPull(meta);
    if (!res.ok) {
      hooks.onToast?.('暗物质不足');
      return;
    }
    hooks.onChanged();
    const label = { building: '建筑', resource: '资源', hero: '人才', weapon: '稀有装备' }[res.estateKind] || '新式科技';
    // 土地已满时建筑抽折算成矿产：res.drop 为 null，不能当对象读。
    hooks.onToast?.(res.drop
      ? `工坊产出【${label}·${res.drop.name}】评级 ${res.drop.grade.toUpperCase()}`
      : `土地已满 · 建筑折算为 ⛏${fmt(res.overflow)}`);
    hooks.refresh();
  });
  head.appendChild(btn);
  container.appendChild(head);

  // 抽卡历史记录（一目了然）
  const histHead = document.createElement('div');
  histHead.className = 'tech-desc';
  histHead.textContent = '抽卡历史';
  container.appendChild(histHead);
  const list = document.createElement('div');
  list.className = 'ws-list';
  const KIND_LABEL = { tech: '科技', building: '建筑', resource: '资源', hero: '人才', weapon: '稀有装备' };
  if (!meta.gachaLog || meta.gachaLog.length === 0) {
    list.innerHTML = '<div class="ws-empty">还没有抽卡记录</div>';
  }
  for (const entry of meta.gachaLog.slice(0, 40)) {
    const row = document.createElement('div');
    row.className = 'ws-row';
    const badge = document.createElement('span');
    badge.className = 'grade-badge';
    badge.textContent = entry.grade.toUpperCase();
    badge.style.borderColor = GRADE_COLOR[entry.grade];
    badge.style.color = GRADE_COLOR[entry.grade];
    row.appendChild(badge);
    const info = document.createElement('div');
    info.className = 'ws-info';
    info.innerHTML = `<span class="ws-name">【${KIND_LABEL[entry.kind] || entry.kind}】${entry.name}</span>`;
    row.appendChild(info);
    list.appendChild(row);
  }
  container.appendChild(list);
}