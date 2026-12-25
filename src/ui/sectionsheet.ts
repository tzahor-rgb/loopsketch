import { labels, type Song } from '../lib/song';
import { $ } from './dom';
import { Sheet } from './sheet';

export interface SectionActions {
  song(): Song;
  repeat(i: number): void;
  append(i: number): void;
  loop(i: number): void;
  rename(i: number, name: string): void;
  match(i: number): void;
  drop(i: number): void;
}

/** Actions for one named section. */
export class SectionSheet {
  private i = 0;
  private readonly sheet = new Sheet(`
    <p class="note where"></p>
    <div class="field"><button class="repeat">Duplicate right after</button><button class="append">Duplicate at the end</button>
      <p class="note">Each copy is independent. A copy you change is marked "alt".</p></div>
    <button class="match"></button>
    <button class="loop-it">Loop this section</button>
    <div class="field"><div class="label"><span>Name</span></div><input class="name-in" maxlength="12" autocomplete="off" autocapitalize="words" aria-label="Section name"></div>
    <button class="drop">Remove name, keep the blocks</button>`);

  constructor(private act: SectionActions) {
    const r = this.sheet.body;
    const go = (sel: string, f: (i: number) => void) => { $(sel, r).onclick = () => { this.sheet.close(); f(this.i); }; };
    go('.repeat', act.repeat); go('.append', act.append); go('.loop-it', act.loop); go('.match', act.match); go('.drop', act.drop);
    const input = $<HTMLInputElement>('.name-in', r);
    input.onkeydown = e => { if (e.key === 'Enter') input.blur(); };
    input.onblur = () => {
      const name = input.value.trim(), now = act.song().sections[this.i]?.name;
      if (name && now && name !== now) act.rename(this.i, name);
      this.draw();
    };
  }

  show(i: number) { this.i = i; this.sheet.open(); this.draw(); }

  private draw() {
    const s = this.act.song(), x = s.sections[this.i], r = this.sheet.body;
    if (!x) return this.sheet.close();
    const label = labels(s)[this.i];
    this.sheet.title = `Section ${label.text}`;
    $('.where', r).textContent = `Bars ${x.start * 4 + 1} to ${(x.start + x.len) * 4}`;
    $('.match', r).hidden = !label.alt;
    $('.match', r).textContent = `Make it the same as ${x.name} again`;
    $<HTMLInputElement>('.name-in', r).value = x.name;
  }
}
