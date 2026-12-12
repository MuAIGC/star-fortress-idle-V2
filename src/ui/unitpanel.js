/**
 * UnitPanel — status popup for a canvas unit (hero/building/resource).
 * Shows grade, level, live stats and the unit's upgrade action
 * (培养 for heroes, 增值 for estate units).
 */
import { fmt } from '../utils/num.js';
import { GRADE_COLOR } from '../game/workshop.js';
import { HERO_ROLES, cultivateHero } from '../game/hero.js';
import {
  BUILDING_DEFS, RESOURCE_DEFS, unitGrade, buildingUpgradeCost,
  upgradeBuilding, resourceUpgradeCost, upgradeResource, resourcePower,
  computeEstateBonuses,
} from '../game/estate.js';
import { saveMeta } from '../game/meta.js';

export class UnitPanel {
  constructor(hooks) {
    this.hooks = hooks;
    this.current = null; // { unit, kind }
    this.el = document.createElement('div');
    this.el.id = 'unitpanel';
    this.el.innerHTML = `
      <div class="unit-box">
        <div class="unit-head">
          <span id="unit-badge" class="grade-badge"></span>
          <span id="unit-title"></span>
          <button id="unit-close" aria-label="关闭">×</button>
        </div>
        <div id="unit-body"></div>
        <div id="unit-actions"></div>
      </div>`;
    document.getElementById('app').appendChild(this.el);
    this.el.querySelector('#unit-close').addEventListener('click', () => this.hide());
    this.el.addEventListener('click', (e) => {
      if (e.target === this.el) this.hide();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.visible) this.hide();
    });
  }

  get visible() {
    return this.el.classList.contains('visible');
  }

  show(unit, kind) {
    this.current = { unit, kind };
    this.el.classList.add('visible');
    this.refresh();
  }

  hide() {
    this.current = null;
    this.el.classList.remove('visible');
  }

  refresh() {
    if (!this.current) return;
    const { unit, kind } = this.current;
    const meta = this.hooks.getMeta();
    const badge = this.el.querySelector('#unit-badge');
    const title = this.el.querySelector('#unit-title');
    const body = this.el.querySelector('#unit-body');
    const actions = this.el.querySelector('#unit-actions');
    actions.innerHTML = '';

    if (kind === 'hero') {
      const role = HERO_ROLES[unit.role];
      badge.textContent = unit.grade.toUpperCase();
      badge.style.borderColor = GRADE_COLOR[unit.grade];
      badge.style.color = GRADE_COLOR[unit.grade];
      title.textContent = `${unit.name} · ${role.name}`;
      body.innerHTML = `
        <div class="unit-line">等级 Lv.${unit.level} · 权限 ${unit.authority} · 自动化 ×${unit.automation.toFixed(1)}</div>
        <div class="unit-line">培养 ${unit.cultivations} 次（每 100 次升 1 评级）· 自动任务 ${unit.workDone} 次</div>
        <div class="unit-line dim">${role.desc}</div>`;
      const btn = document.createElement('button');
      btn.className = 'unit-action';
      const cost = unit.cultivateCost();
      btn.textContent = `培养 ⚡暗${fmt(cost)}`;
      btn.disabled = meta.darkMatter < cost;
      btn.addEventListener('click', () => {
        const res = cultivateHero(meta, unit);
        if (!res.ok) { this.hooks.onToast?.('暗物质不足'); return; }
        unit.lastAction = Date.now();
        this.hooks.onChanged();
        saveMeta(meta);
        this.hooks.onToast?.(res.promoted
          ? `【${unit.name}】培养突破！评级 ${unit.grade.toUpperCase()}`
          : `【${unit.name}】培养至 Lv.${unit.level}`);
        this.refresh();
      });
      actions.appendChild(btn);
      return;
    }

    if (kind === 'building') {
      const def = BUILDING_DEFS[unit.kind];
      const g = unitGrade(unit);
      badge.textContent = g.toUpperCase();
      badge.style.borderColor = GRADE_COLOR[g];
      badge.style.color = GRADE_COLOR[g];
      title.textContent = unit.name;
      body.innerHTML = `
        <div class="unit-line">增值 Lv.${unit.level} · 评级 ${g.toUpperCase()}</div>
        <div class="unit-line dim">${def.desc}</div>`;
      const btn = document.createElement('button');
      btn.className = 'unit-action';
      const cost = buildingUpgradeCost(unit);
      btn.textContent = `增值 ⛏${fmt(cost)}`;
      btn.disabled = meta.res.minerals < cost;
      btn.addEventListener('click', () => {
        const res = upgradeBuilding(meta, unit);
        if (!res.ok) { this.hooks.onToast?.('矿产不足'); return; }
        unit.lastAction = Date.now();
        this.hooks.onChanged();
        saveMeta(meta);
        this.hooks.onToast?.(`【${unit.name}】增值至 Lv.${unit.level}`);
        this.refresh();
      });
      actions.appendChild(btn);
      return;
    }

    // resource
    const def = RESOURCE_DEFS[unit.kind];
    const g = unitGrade(unit);
    badge.textContent = g.toUpperCase();
    badge.style.borderColor = GRADE_COLOR[g];
    badge.style.color = GRADE_COLOR[g];
    title.textContent = unit.name;
    const bonuses = computeEstateBonuses(meta);
    body.innerHTML = `
      <div class="unit-line">增值 Lv.${unit.level || 1} · 评级 ${g.toUpperCase()} · 强度 ${resourcePower(unit).toFixed(1)}</div>
      <div class="unit-line dim">${def.desc}</div>
      <div class="unit-line dim">全局：矿产 ${bonuses.mineralIncome.toFixed(1)}/秒 · 研发折扣 ${(bonuses.techDiscount * 100).toFixed(0)}%</div>`;
    const btn = document.createElement('button');
    btn.className = 'unit-action';
    const cost = resourceUpgradeCost(unit);
    btn.textContent = `增值 ⛏${fmt(cost)}`;
    btn.disabled = meta.res.minerals < cost;
    btn.addEventListener('click', () => {
      const res = upgradeResource(meta, unit);
      if (!res.ok) { this.hooks.onToast?.('矿产不足'); return; }
      unit.lastAction = Date.now();
      this.hooks.onChanged();
      saveMeta(meta);
      this.hooks.onToast?.(`【${unit.name}】增值至 Lv.${unit.level}`);
      this.refresh();
    });
    actions.appendChild(btn);
  }
}