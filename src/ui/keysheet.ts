import { keyName, relative, type Key } from '../lib/keys';
import type { Sample } from '../store';
import { $, escape } from './dom';
import { keyGrid, origin } from './editor';

export interface KeyActions {
  project(): { key: Key | null; from: string | null };
  loops(): Sample[];
  keyOf(s: Sample): Key | null;
  summary(s: Sample): string;
  set(key: Key | null): void;
  useLoop(s: Sample, key: Key): void;
}

/** Sets the project key directly, or from a loop whose key is confirmed first. */
export class KeySheet {
  private loop: Sample | null = null;
  private draft: Key | null = null;
  private readonly root = document.createElement('dialog');

  constructor(private act: KeyActions) {
    this.root.className = 'sheet';
    this.root.innerHTML = `
      <div class="sheet-head"><strong class="title"></strong><button class="close"></button></div>
      <div class="sheet-body">
        <div class="field"><div class="label"><span class="what"></span><em class="src"></em></div>${keyGrid('No key')}<p class="note"></p></div>
        <button class="confirm">Use as project key</button>
        <div class="field from"><div class="label"><span>Or take it from a loop</span></div><div class="loops"></div></div>
      </div>`;
    document.body.append(this.root);
    const r = this.root;
    $('.close', r).onclick = () => { if (this.loop) this.back(); else r.close(); };
    r.querySelectorAll<HTMLElement>('[data-root]').forEach(b => { b.onclick = () => this.pick({ root: Number(b.dataset.root), mode: this.key?.mode ?? 'minor' }); });
    r.querySelectorAll<HTMLElement>('[data-mode]').forEach(b => { b.onclick = () => this.pick({ root: this.key?.root ?? 0, mode: b.dataset.mode as Key['mode'] }); });
    $('.nokey', r).onclick = () => this.pick(null);
    $('.confirm', r).onclick = () => { this.act.useLoop(this.loop!, this.draft!); this.back(); };
    $('.loops', r).onclick = e => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-id]')?.dataset.id;
      const s = this.act.loops().find(x => x.id === id);
      if (!s) return;
      this.loop = s;
      this.draft = this.act.keyOf(s);
      this.draw();
      $('.sheet-body', r).scrollTop = 0;
    };
  }

  show() {
    this.loop = null;
    this.draw();
    this.root.showModal();
    $('.sheet-body', this.root).scrollTop = 0;
  }

  private back() { this.loop = null; this.draw(); }
  private get key() { return this.loop ? this.draft : this.act.project().key; }
  private pick(k: Key | null) {
    if (this.loop) this.draft = k; else this.act.set(k);
    this.draw();
  }

  private draw() {
    const r = this.root, s = this.loop, key = this.key, from = this.act.project().from;
    $('.title', r).textContent = s ? s.name : 'Project key';
    $('.close', r).textContent = s ? 'Back' : 'Done';
    $('.what', r).textContent = s ? 'Is this the right key?' : 'Key';
    const src = $('.src', r);
    const o = !s ? { text: from ? `From ${from}` : '', cls: '' }
      : s.manual.key === undefined && !s.auto.key ? { text: 'Not found', cls: 'warn' }
        : origin(s.auto.keyFrom, s.auto.keyLevel, s.manual.key !== undefined);
    src.textContent = o.text;
    src.className = `src ${o.cls}`;
    r.querySelectorAll<HTMLElement>('[data-root]').forEach(b => b.classList.toggle('on', key?.root === Number(b.dataset.root)));
    r.querySelectorAll<HTMLElement>('[data-mode]').forEach(b => b.classList.toggle('on', key?.mode === b.dataset.mode));
    const none = $('.nokey', r);
    none.hidden = !!s;
    none.classList.toggle('on', !key);
    $('.note', r).textContent = key ? `${keyName(key)}, same notes as ${keyName(relative(key))}`
      : s ? 'Choose the key of this loop.' : 'Locked tracks keep their original pitch.';
    const confirm = $<HTMLButtonElement>('.confirm', r);
    confirm.hidden = !s;
    confirm.disabled = !key;
    confirm.classList.toggle('on', !!key);
    $('.from', r).hidden = !!s;
    $('.loops', r).innerHTML = this.act.loops().map(x => `<button class="loop" data-id="${x.id}"><b>${escape(x.name)}</b><span>${escape(this.act.summary(x))}</span></button>`).join('')
      || '<p class="blank">No tonal loops yet.</p>';
  }
}
