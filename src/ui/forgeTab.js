/**
 * ForgeTab — 装备（铸造）: forge random weapons, enhance them (评级 F→SSSR,
 * 每 100 级强化晋升 1 评级并立即放大最终属性), and deploy them onto orbital
 * platforms (占用 空间; 平台数量来自 轨道扩展 研发 + 抽卡建筑/资源).
 *
 * The list is the single place that manages attack equipment: every weapon —
 * deployed or in storage — is shown, and a deployed one carries its platform
 * number so the on-canvas ring and the list can never disagree.
 *
 * v3.6.0: deployment goes through weapon.js (deployWeapon / unequipWeapon /
 * isDeployed) instead of inline slot arithmetic, so a rare weapon can never
 * occupy two slots and a slot beyond capacity can never be taken.
 */
import {
  tryForge, tryEnhance, forgeCost, WEAPON_TYPES,
  deployWeapon, unequipWeapon, isDeployed, promotionInfo,
} from '../game/weapon.js';
import { GRADES, GRADE_COLOR, GRADE_MUL } from '../game/workshop.js';
import { fmt } from '../utils/num.js';

const STAT_LABEL = {
  damageMul: '伤害',
  cooldownMul: '冷却',
  maxShieldBonus: '护盾',
  regenBonus: '再生',
  incomeMul: '收入',
  bountyMul: '击坠',
  luck: '幸运',
};

function statText(stat, value) {
  const pct = stat === 'maxShieldBonus' || stat === 'regenBonus'
    ? `+${value}`
    : `${value >= 0 ? '+' : ''}${(value * 100).toFixed(1)}%`;
  return `${STAT_LABEL[stat] || stat} ${pct}`;
}

export function renderForgeTab(container, hooks) {
  const meta = hooks.getMeta();
  const bonuses = hooks.getBonuses();
  const slots = bonuses.orbitSlots;
  const cost = forgeCost(meta);
  const deployed = (meta.weapons || []).filter((w) => isDeployed(w, slots));

  // Header: forge button + 空间 (platform) summary.
  const head = document.createElement('div');
  head.className = 'ws-head';
  head.innerHTML =
    `<span class="ws-note">装备库 ${meta.weapons.length} 件 · 轨道已部署 ${deployed.length} 件 · 空间 ${deployed.length}/${slots}<br>` +
    `<span class="dim">评级随机 F→SSSR · 每强化100级升1评级（评级越高属性加成越大）· 稀有装备唯一，不可重复部署</span></span>`;
  const btn = document.createElement('button');
  btn.className = 'ws-pull';
  btn.textContent = `铸造 ⚡暗${fmt(cost)}`;
  btn.disabled = meta.darkMatter < cost;
  btn.addEventListener('click', () => {
    const res = tryForge(meta);
    if (!res.ok) {
      hooks.onToast?.('暗物质不足');
      return;
    }
    hooks.onChanged();
    const grade = res.weapon.grade.toUpperCase();
    hooks.onToast?.(`铸造成功：【${res.weapon.name}】${WEAPON_TYPES[res.weapon.type].name}·${grade}`);
    hooks.refresh();
  });
  head.appendChild(btn);
  container.appendChild(head);

  // Weapon list — deployed first, then storage, newest first inside each group.
  const list = document.createElement('div');
  list.className = 'ws-list';
  if (meta.weapons.length === 0) {
    list.innerHTML = '<div class="ws-empty">尚未铸造任何武器</div>';
  }
  const ordered = [...meta.weapons]
    .sort((a, b) => (isDeployed(b, slots) ? 1 : 0) - (isDeployed(a, slots) ? 1 : 0))
    .reverse();
  for (const w of ordered) {
    list.appendChild(renderWeaponRow(w, hooks, slots));
  }
  container.appendChild(list);
}

function renderWeaponRow(w, hooks, slots) {
  const meta = hooks.getMeta();
  const bonuses = hooks.getBonuses();
  const row = document.createElement('div');
  row.className = 'ws-row' + (isDeployed(w, slots) ? ' deployed' : '');

  const badge = document.createElement('span');
  badge.className = 'grade-badge';
  badge.textContent = w.grade.toUpperCase();
  badge.style.borderColor = GRADE_COLOR[w.grade];
  badge.style.color = GRADE_COLOR[w.grade];
  row.appendChild(badge);

  const info = document.createElement('div');
  info.className = 'ws-info';
  const stats = w.currentStats();
  const statLine = Object.entries(stats).map(([k, v]) => statText(k, v)).join(' · ');
  const typeSpec = WEAPON_TYPES[w.type];
  const promo = promotionInfo(w);
  const nextGrade = GRADES[Math.min(GRADES.length - 1, GRADES.indexOf(w.grade) + 1)];
  const gradeGain = Math.round((GRADE_MUL[nextGrade] / GRADE_MUL[w.grade] - 1) * 100);
  const where = isDeployed(w, slots)
    ? `🛰 轨道平台 #${w.orbitSlot + 1}`
    : '📦 库存（未占用空间）';
  info.innerHTML =
    `<span class="ws-name" style="color:${typeSpec.color}">${w.name}</span>` +
    `<span class="ws-desc">${typeSpec.name} · ${where} · 强化 Lv.${w.level} · ${statLine}</span>` +
    `<span class="ws-desc dim">${promo.maxed
      ? '已达最高评级 SSSR'
      : `再过 ${promo.toNext} 级强化晋升 ${nextGrade.toUpperCase()}（属性 +${gradeGain}%）`}</span>`;
  row.appendChild(info);

  // Enhance button.
  const enh = document.createElement('button');
  enh.className = 'tech-buy';
  const enhCost = Math.ceil(w.enhanceCost() * (bonuses.enhanceCostMul ?? 1));
  enh.textContent = `强化 ⚡暗${fmt(enhCost)}`;
  enh.disabled = meta.darkMatter < enhCost;
  enh.addEventListener('click', () => {
    const res = tryEnhance(meta, w, bonuses);
    if (!res.ok) {
      hooks.onToast?.('暗物质不足');
      return;
    }
    hooks.onChanged();
    hooks.onToast?.(res.promoted
      ? `【${w.name}】评级提升至 ${w.grade.toUpperCase()}！`
      : `【${w.name}】强化至 Lv.${w.level}`);
    hooks.refresh();
  });
  row.appendChild(enh);

  // Deploy / recall button — 占用 or 释放 空间.
  const eq = document.createElement('button');
  eq.className = 'tech-buy';
  const on = isDeployed(w, slots);
  eq.textContent = on ? `回收 #${w.orbitSlot + 1}` : '部署';
  eq.addEventListener('click', () => {
    if (on) {
      unequipWeapon(w);
    } else {
      const res = deployWeapon(meta, w, slots);
      if (!res.ok) {
        hooks.onToast?.(res.reason === 'deployed'
          ? '该装备已在轨道上部署（稀有装备唯一，不可重复部署）'
          : '空间不足：研发「轨道扩展」或抽卡获取建筑/资源以增加空间');
        return;
      }
    }
    hooks.onChanged();
    hooks.refresh();
  });
  row.appendChild(eq);

  return row;
}
