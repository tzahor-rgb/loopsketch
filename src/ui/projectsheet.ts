import type { Project } from '../store';
import { $, escape, fmt } from './dom';
import { Sheet } from './sheet';

export interface ProjectActions {
  current(): string;
  list(): Project[];
  open(id: string): void;
  create(): void;
  rename(name: string): void;
  duplicate(): void;
  remove(id: string): void;
  export(): void;
  backup(): void;
  restore(file: File): void;
}

export class ProjectSheet {
  private armed: string | null = null;
  readonly sheet = new Sheet(`
    <input class="name-in" maxlength="60" autocomplete="off" autocorrect="off" aria-label="Project name">
    <button class="export big">Export audio</button>
    <div class="seg wide"><button class="backup">Back up</button><button class="duplicate">Duplicate</button></div>
    <p class="status" role="status"></p>
    <div class="field"><div class="label"><span>All projects</span></div><div class="projects"></div></div>
    <div class="seg wide"><button class="new">New project</button><button class="restore">Restore backup</button></div>
    <p class="note">Everything is saved as you go. A backup holds one project with its loops, so keep one outside this phone.</p>
    <input class="file" type="file" accept=".zip,application/zip" hidden>`);

  constructor(private readonly act: ProjectActions) {
    const r = this.sheet.body, name = $<HTMLInputElement>('.name-in', r), file = $<HTMLInputElement>('.file', r);
    this.sheet.title = 'Project';
    name.onchange = () => { const v = name.value.trim(); if (v) act.rename(v); this.draw(); };
    name.onkeydown = e => { if (e.key === 'Enter') name.blur(); };
    $('.export', r).onclick = () => act.export();
    $('.backup', r).onclick = () => act.backup();
    $('.duplicate', r).onclick = () => act.duplicate();
    $('.new', r).onclick = () => act.create();
    $('.restore', r).onclick = () => file.click();
    file.onchange = () => { const f = file.files?.[0]; file.value = ''; if (f) act.restore(f); };
    $('.projects', r).onclick = e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (b?.dataset.open) act.open(b.dataset.open);
      if (b?.dataset.trash) {
        const id = b.dataset.trash;
        if (this.armed === id) { this.armed = null; act.remove(id); } else { this.armed = id; this.draw(); }
      }
    };
  }

  show() { this.armed = null; this.status(''); this.sheet.open(); this.draw(); }
  close() { this.sheet.close(); }
  status(text: string) { $('.status', this.sheet.body).textContent = text; }

  draw() {
    const now = this.act.current(), all = this.act.list(), name = $<HTMLInputElement>('.name-in', this.sheet.body);
    if (document.activeElement !== name) name.value = all.find(p => p.id === now)?.name ?? '';
    $('.projects', this.sheet.body).innerHTML = all.map(p => {
      const n = p.tracks.filter(Boolean).length, sure = this.armed === p.id;
      return `<button class="project${p.id === now ? ' on' : ''}${sure ? ' danger' : ''}" data-${sure ? 'trash' : 'open'}="${p.id}"><b>${escape(p.name)}</b>
        <span>${sure ? 'Tap again to delete this project' : `${fmt(p.bpm)} BPM · ${n} ${n === 1 ? 'track' : 'tracks'} · ${new Date(p.updated).toLocaleDateString()}`}</span></button>
        <button class="trash" data-trash="${p.id}" aria-label="Delete ${escape(p.name)}"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg></button>`;
    }).join('');
  }
}
