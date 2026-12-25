/** Undo and redo over whole states. A state is anything that survives JSON. */
export class History<T> {
  private past: string[] = [];
  private future: string[] = [];
  private now = '';
  constructor(private readonly limit = 100) {}

  reset(state: T) { this.past = []; this.future = []; this.now = JSON.stringify(state); }

  /** Call after a change, or before the next one. Does nothing when all is as before. */
  mark(state: T) {
    const s = JSON.stringify(state);
    if (s === this.now) return;
    this.past.push(this.now);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
    this.now = s;
  }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  undo(): T | null { return this.step(this.past, this.future); }
  redo(): T | null { return this.step(this.future, this.past); }
  private step(from: string[], to: string[]): T | null {
    const s = from.pop();
    if (s === undefined) return null;
    to.push(this.now);
    this.now = s;
    return JSON.parse(s);
  }
}
