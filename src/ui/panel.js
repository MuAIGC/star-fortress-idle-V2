import { fmt } from '../utils/num.js';

/**
 * ResearchPanel — the single "研发" panel (bottom-right 研发 button opens it).
 * Tab-based so future systems (工坊/铸造/编队) join the same shell without
 * adding top-level buttons.
 *
 * Tabs render via registered renderers: (container, ctx) => void.
 */
export class ResearchPanel {
  /**
   * @param {{ getMeta(): object, getBonuses(): object, onChanged(): void }} hooks
   */
  constructor(hooks) {
    this.hooks = hooks;
    this.tabs = new Map(); // id → { label, render, group }
    this.groups = [];      // ordered group names
    this.activeGroup = null;
    this.activeTab = null;

    this.btn = document.createElement('button');
    this.btn.id = 'research-btn';
    this.btn.className = 'chip';
    this.btn.textContent = '研发';
    this.btn.addEventListener('click', () => this.toggle());
    document.getElementById('app').appendChild(this.btn);

    this.el = document.createElement('div');
    this.el.id = 'panel';
    this.el.innerHTML = `
      <div class="panel-box">
        <div class="panel-head">
          <span id="panel-title">基 地</span>
          <span id="panel-dark"></span>
          <button id="panel-close" aria-label="关闭">×</button>
        </div>
        <div id="panel-groups"></div>
        <div id="panel-tabs"></div>
        <div id="panel-body"></div>
      </div>`;
    document.getElementById('app').appendChild(this.el);
    this.el.querySelector('#panel-close').addEventListener('click', () => this.hide());
    this.el.addEventListener('click', (e) => {
      if (e.target === this.el) this.hide();
    });
    this.groupsEl = this.el.querySelector('#panel-groups');
    this.tabsEl = this.el.querySelector('#panel-tabs');
    this.bodyEl = this.el.querySelector('#panel-body');
    this.darkEl = this.el.querySelector('#panel-dark');
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.visible) this.hide();
    });
  }

  get visible() {
    return this.el.classList.contains('visible');
  }

  addTab(id, label, render, group = '其他') {
    this.tabs.set(id, { label, render, group });
    if (!this.groups.includes(group)) this.groups.push(group);
    if (!this.activeTab) {
      this.activeTab = id;
      this.activeGroup = group;
    }
  }

  toggle() {
    this.visible ? this.hide() : this.show();
  }

  show() {
    this.el.classList.add('visible');
    this.renderTabs();
    this.refresh();
  }

  hide() {
    this.el.classList.remove('visible');
  }

  /** Two-level nav: group row (top) then the active group's tab row. */
  renderTabs() {
    this.groupsEl.innerHTML = '';
    for (const g of this.groups) {
      const b = document.createElement('button');
      b.className = 'panel-group' + (g === this.activeGroup ? ' active' : '');
      b.textContent = g;
      b.addEventListener('click', () => {
        this.activeGroup = g;
        // auto-select the first tab of the group
        for (const [id, tab] of this.tabs) {
          if (tab.group === g) { this.activeTab = id; break; }
        }
        this.renderTabs();
        this.refresh();
      });
      this.groupsEl.appendChild(b);
    }
    this.tabsEl.innerHTML = '';
    for (const [id, tab] of this.tabs) {
      if (tab.group !== this.activeGroup) continue;
      const b = document.createElement('button');
      b.className = 'panel-tab' + (id === this.activeTab ? ' active' : '');
      b.textContent = tab.label;
      b.addEventListener('click', () => {
        this.activeTab = id;
        this.renderTabs();
        this.refresh();
      });
      this.tabsEl.appendChild(b);
    }
  }

  refresh() {
    const meta = this.hooks.getMeta();
    this.darkEl.textContent = `暗物质 ${fmt(meta.darkMatter)}`;
    if (!this.activeTab) return;
    const tab = this.tabs.get(this.activeTab);
    this.bodyEl.innerHTML = '';
    // One broken tab must never take down the panel (or the game loop via
    // the hero-action refresh path): contain render errors per tab.
    try {
      tab.render(this.bodyEl, this.hooks);
    } catch (e) {
      console.error('[panel] tab render failed:', e);
      this.bodyEl.innerHTML =
        `<div class="ws-empty">该页面渲染出错：${e.message}</div>`;
    }
  }
}