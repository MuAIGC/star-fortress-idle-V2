/**
 * Toast — single transient message line for build feedback
 * (not enough energy, slot occupied, etc). Reuses one DOM node.
 */
export class Toast {
  constructor() {
    this.el = document.createElement('div');
    this.el.id = 'toast';
    document.getElementById('app').appendChild(this.el);
    this.timer = 0;
  }

  show(text, ms = 1800) {
    this.el.textContent = text;
    this.el.classList.add('visible');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.el.classList.remove('visible'), ms);
  }
}