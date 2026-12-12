/**
 * EstateTab — 地产: resource dimensions overview, buildings with
 * 加工 (mineral-funded processing upgrades), and resource node roster.
 */
import {
  BUILDING_DEFS, RESOURCE_DEFS, computeEstateBonuses, buildingUpgradeCost,
  upgradeBuilding, landCapacity, resourceUpgradeCost, upgradeResource,
  resourcePower, unitGrade,
} from '../game/estate.js';
import { GRADE_COLOR } from '../game/workshop.js';
import { fmt } from '../utils/num.js';
import { saveMeta } from '../game/meta.js';

export function renderEstateTab(container, hooks) {
  const meta = hooks.getMeta();
  const b = computeEstateBonuses(meta);

  // ---- Resource dimension overview -----------------------------------
  const dims = document.createElement('div');
  dims.className = 'est-dims';
  const items = [
    ['土地', `${landCapacity(meta)}（建筑容量）`],
    ['矿产', fmt(Math.floor(meta.res.minerals))],
    ['教育', `${(b.techDiscount * 100).toFixed(0)}% 研发折扣`],
    ['天赋', `+${(b.talentDamage * 100).toFixed(1)}% 伤害`],
    ['矿产产出', `${b.mineralIncome.toFixed(1)}/秒`],
  ];
  for (const [k, v] of items) {
    const cell = document.createElement('div');
    cell.className = 'est-dim';
    cell.innerHTML = `<span class="est-dim-k">${k}</span><span class="est-dim-v">${v}</span>`;
    dims.appendChild(cell);
  }
  container.appendChild(dims);

  // ---- Buildings (with 加工 upgrades) ----------------------------------
  const bh = document.createElement('div');
  bh.className = 'tech-desc';
  bh.textContent = '建筑（消耗矿产增值，每 100 级升 1 评级，评级越高能力越强）';
  container.appendChild(bh);
  const blist = document.createElement('div');
  blist.className = 'ws-list';
  if (meta.buildings.length === 0) {
    blist.innerHTML = '<div class="ws-empty">尚未抽到建筑 — 前往工坊抽取</div>';
  }
  for (const bld of [...meta.buildings].reverse()) {
    const row = document.createElement('div');
    row.className = 'ws-row';
    const badge = document.createElement('span');
    badge.className = 'grade-badge';
    badge.textContent = unitGrade(bld).toUpperCase();
    badge.style.borderColor = GRADE_COLOR[unitGrade(bld)];
    badge.style.color = GRADE_COLOR[unitGrade(bld)];
    row.appendChild(badge);
    const info = document.createElement('div');
    info.className = 'ws-info';
    info.innerHTML =
      `<span class="ws-name" style="color:${BUILDING_DEFS[bld.kind].color}">${bld.name}</span>` +
      `<span class="ws-desc">增值 Lv.${bld.level} · ${BUILDING_DEFS[bld.kind].desc}</span>`;
    row.appendChild(info);
    const up = document.createElement('button');
    up.className = 'tech-buy';
    const cost = buildingUpgradeCost(bld);
    up.textContent = `增值 ⛏${fmt(cost)}`;
    up.disabled = meta.res.minerals < cost;
    up.addEventListener('click', () => {
      const res = upgradeBuilding(meta, bld);
      if (!res.ok) {
        hooks.onToast?.('矿产不足');
        return;
      }
      bld && (bld.lastAction = Date.now());
      hooks.onChanged();
      saveMeta(meta);
      hooks.onToast?.(`【${bld.name}】增值至 Lv.${bld.level}`);
      hooks.refresh();
    });
    row.appendChild(up);
    blist.appendChild(row);
  }
  container.appendChild(blist);

  // ---- Resource nodes ---------------------------------------------------
  const rh = document.createElement('div');
  rh.className = 'tech-desc';
  rh.textContent = '资源节点（土地/矿产/教育/英雄天赋等多维资产，可增值升级）';
  container.appendChild(rh);
  const rlist = document.createElement('div');
  rlist.className = 'ws-list';
  if (meta.resources.length === 0) {
    rlist.innerHTML = '<div class="ws-empty">尚未抽到资源 — 前往工坊抽取</div>';
  }
  for (const r of [...meta.resources].reverse().slice(0, 20)) {
    const row = document.createElement('div');
    row.className = 'ws-row';
    const badge = document.createElement('span');
    badge.className = 'grade-badge';
    badge.textContent = unitGrade(r).toUpperCase();
    badge.style.borderColor = GRADE_COLOR[unitGrade(r)];
    badge.style.color = GRADE_COLOR[unitGrade(r)];
    row.appendChild(badge);
    const info = document.createElement('div');
    info.className = 'ws-info';
    info.innerHTML =
      `<span class="ws-name" style="color:${RESOURCE_DEFS[r.kind].color}">${r.name}</span>` +
      `<span class="ws-desc">${RESOURCE_DEFS[r.kind].desc} · 增值 Lv.${r.level || 1} · 强度 ${resourcePower(r).toFixed(1)}</span>`;
    row.appendChild(info);
    const up = document.createElement('button');
    up.className = 'tech-buy';
    const cost = resourceUpgradeCost(r);
    up.textContent = `增值 ⛏${fmt(cost)}`;
    up.disabled = meta.res.minerals < cost;
    up.addEventListener('click', () => {
      const res = upgradeResource(meta, r);
      if (!res.ok) {
        hooks.onToast?.('矿产不足');
        return;
      }
      hooks.onChanged();
      saveMeta(meta);
      hooks.onToast?.(`【${r.name}】增值至 Lv.${r.level}`);
      hooks.refresh();
    });
    row.appendChild(up);
    rlist.appendChild(row);
  }
  container.appendChild(rlist);
}