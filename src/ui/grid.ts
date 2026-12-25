import { BLOCK_BARS, barInRun, blocksOf, labels, type Range, type Song } from '../lib/song';
import { $, escape } from './dom';

const PAGE = 8; // blocks per page = 32 bars

export interface GridView {
  song: Song;
  tracks: { name: string; muted: boolean; silent: boolean; busy: boolean; warn: boolean }[];
  loopBars: number[];
  page: number;
  mode: 'draw' | 'select';
  range: Range | null;
  loop: { on: boolean; from: number; to: number };
  start: number;
}
export interface GridActions {
  /** One continuous stroke: begin, cells, end. */
  strokeStart(): void;
  paint(track: number, block: number, on: boolean): void;
  strokeEnd(): void;
  select(r: Range): void;
  openTrack(i: number): void;
  openLoops(): void;
  mute(i: number): void;
  section(i: number): void;
  jump(block: number): void;
  loopRange(from: number, to: number): void;
}

/** Tracks as rows, 4-bar blocks as columns, one page of 32 bars at a time so that dragging never scrolls. */
export class Grid {
  private view!: GridView;
  private signature = '';

  constructor(private root: HTMLElement, private act: GridActions) {
    root.innerHTML = `
      <div class="top"><div class="corner"></div><div class="lane"><div class="names"></div><div class="ruler"></div></div></div>
      <div class="rows"><div class="heads"></div><div class="cells"></div><div class="playhead" hidden></div></div>
      <div class="empty" hidden><p>No tracks yet.<br>Open Loops and tap + next to a loop.</p><button class="big">Open Loops</button></div>`;
    $('.empty button', root).onclick = () => this.act.openLoops();
    new ResizeObserver(() => this.fit()).observe(root);
    this.bindCells($('.cells', root));
    this.bindRuler($('.ruler', root));
    $('.names', root).onclick = e => {
      const i = (e.target as HTMLElement).closest<HTMLElement>('[data-sec]')?.dataset.sec;
      if (i) this.act.section(Number(i));
    };
    $('.heads', root).onclick = e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      if (b.dataset.open) this.act.openTrack(Number(b.dataset.open));
      else this.act.mute(Number(b.dataset.mute));
    };
  }

  /** Rows share the height that is there: easier to hit with few tracks, and all 8 fit without scrolling. */
  private fit() {
    const n = this.view?.tracks.length;
    if (!n || !this.root.clientHeight) return;
    const room = this.root.clientHeight - $('.top', this.root).offsetHeight;
    this.root.style.setProperty('--row', `${Math.max(46, Math.min(72, Math.floor(room / n)))}px`);
  }

  draw(v: GridView) {
    this.view = v;
    const first = v.page * PAGE;
    const shown = Array.from({ length: PAGE }, (_, i) => first + i);
    const n = v.tracks.length;
    const cells = $('.cells', this.root), heads = $('.heads', this.root), ruler = $('.ruler', this.root);

    // Elements are rebuilt only when the layout changes, so a finger that is down keeps its target.
    $('.empty', this.root).hidden = n > 0;
    $('.top', this.root).hidden = n === 0;
    const signature = String(n);
    if (signature !== this.signature) {
      this.signature = signature;
      cells.innerHTML = v.tracks.map((_, y) => shown.map((_, x) => `<i data-y="${y}" data-x="${x}"></i>`).join('')).join('');
      heads.innerHTML = v.tracks.map((_, y) => `<div class="head t${y % 8}"><button class="open" data-open="${y}"><span></span></button><button class="m" data-mute="${y}" aria-label="Mute">M</button></div>`).join('');
      ruler.innerHTML = shown.map(() => '<i></i>').join('');
    }
    v.tracks.forEach((t, y) => {
      const head = heads.children[y] as HTMLElement;
      $('span', head).textContent = t.name;
      head.classList.toggle('silent', t.silent);
      head.classList.toggle('busy', t.busy);
      head.classList.toggle('flag', t.warn);
      $('.m', head).classList.toggle('on', t.muted);
    });
    const r = v.mode === 'select' ? v.range : null;
    [...cells.children].forEach((c, i) => {
      const y = Math.floor(i / PAGE), x = first + (i % PAGE);
      const on = v.song.rows[y][x];
      const again = on && barInRun(v.song.rows[y], x * BLOCK_BARS) % v.loopBars[y] !== 0;
      c.className = `t${y % 8}${on ? ' on' : x % 4 > 1 ? ' shade' : ''}${again ? ' mid' : ''}${v.tracks[y].silent ? ' silent' : ''}${r && y >= r.top && y <= r.bottom && x >= r.from && x <= r.to ? ' sel' : ''}`;
    });
    [...ruler.children].forEach((c, i) => {
      const x = first + i;
      c.textContent = String(x * BLOCK_BARS + 1);
      c.className = `${v.loop.on && x >= v.loop.from && x < v.loop.to ? 'looped' : ''}${x === v.start ? ' start' : ''}`;
    });
    const names = labels(v.song);
    $('.names', this.root).innerHTML = v.song.sections.map((s, i) => {
      const a = Math.max(s.start, first), b = Math.min(s.start + s.len, first + PAGE, blocksOf(v.song));
      return b <= a ? '' : `<button data-sec="${i}" class="${names[i].alt ? 'alt' : ''}" style="left:${((a - first) / PAGE) * 100}%;width:${((b - a) / PAGE) * 100}%">${escape(names[i].text)}</button>`;
    }).join('');
    this.fit();
  }

  /** Position in blocks, or null to hide. */
  playhead(at: number | null) {
    const p = $('.playhead', this.root);
    const x = at === null ? -1 : (at - this.view.page * PAGE) / PAGE;
    p.hidden = x < 0 || x >= 1;
    if (!p.hidden) p.style.setProperty('--x', String(x));
  }

  private column(e: PointerEvent, el: HTMLElement) {
    const b = el.getBoundingClientRect();
    return this.view.page * PAGE + Math.max(0, Math.min(PAGE - 1, Math.floor(((e.clientX - b.left) / b.width) * PAGE)));
  }

  private bindCells(el: HTMLElement) {
    let from: { x: number; y: number } | null = null, last: { x: number; y: number } | null = null, value = false;
    const at = (e: PointerEvent) => {
      const b = el.getBoundingClientRect(), n = this.view.tracks.length;
      return { x: this.column(e, el), y: Math.max(0, Math.min(n - 1, Math.floor(((e.clientY - b.top) / b.height) * n))) };
    };
    el.onpointerdown = e => {
      if (from || !this.view.tracks.length) return;
      el.setPointerCapture(e.pointerId);
      from = last = at(e);
      if (this.view.mode === 'select') return this.act.select({ top: from.y, bottom: from.y, from: from.x, to: from.x });
      value = !this.view.song.rows[from.y][from.x];
      this.act.strokeStart();
      this.act.paint(from.y, from.x, value);
    };
    el.onpointermove = e => {
      if (!from || !last) return;
      const p = at(e);
      if (p.x === last.x && p.y === last.y) return;
      if (this.view.mode === 'select') {
        this.act.select({ top: Math.min(from.y, p.y), bottom: Math.max(from.y, p.y), from: Math.min(from.x, p.x), to: Math.max(from.x, p.x) });
      } else {
        // Fill in what a fast finger skipped.
        const steps = Math.max(Math.abs(p.x - last.x), Math.abs(p.y - last.y));
        for (let i = 1; i <= steps; i++) this.act.paint(Math.round(last.y + ((p.y - last.y) * i) / steps), Math.round(last.x + ((p.x - last.x) * i) / steps), value);
      }
      last = p;
    };
    el.onpointerup = el.onpointercancel = () => {
      if (from && this.view.mode === 'draw') this.act.strokeEnd();
      from = last = null;
    };
  }

  /** Tap = jump there, drag = loop that range. */
  private bindRuler(el: HTMLElement) {
    let from = -1, moved = false;
    el.onpointerdown = e => { el.setPointerCapture(e.pointerId); from = this.column(e, el); moved = false; };
    el.onpointermove = e => {
      if (from < 0) return;
      const x = this.column(e, el);
      if (x === from && !moved) return;
      moved = true;
      this.act.loopRange(Math.min(from, x), Math.max(from, x) + 1);
    };
    el.onpointerup = () => { if (from >= 0 && !moved) this.act.jump(from); from = -1; };
    el.onpointercancel = () => { from = -1; };
  }
}
