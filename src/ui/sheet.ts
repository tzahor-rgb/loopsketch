import { $ } from './dom';

/** Full-screen panel with a title, a Done button and a scrolling body. */
export class Sheet {
  readonly root = document.createElement('dialog');
  readonly body: HTMLElement;
  constructor(html: string) {
    this.root.className = 'sheet';
    this.root.innerHTML = `<div class="sheet-head"><strong class="title"></strong><button class="close">Done</button></div><div class="sheet-body">${html}</div>`;
    document.body.append(this.root);
    this.body = $('.sheet-body', this.root);
    $('.close', this.root).onclick = () => this.close();
  }
  set title(text: string) { $('.title', this.root).textContent = text; }
  get isOpen() { return this.root.open; }
  open() { if (!this.root.open) this.root.showModal(); this.body.scrollTop = 0; }
  close() { if (this.root.open) this.root.close(); }
}
