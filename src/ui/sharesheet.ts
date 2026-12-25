import { crcOf, zip } from '../lib/zip';
import { $, escape } from './dom';
import { Sheet } from './sheet';

export interface Ready { file: File; crc?: number }

const size = (n: number) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1e6).toFixed(1)} MB`);

/** Finished files, to be handed to another app or kept on the device. iOS only opens its share menu right after a tap, so making the files comes first. */
export class ShareSheet {
  private readonly sheet = new Sheet(`
    <p class="info"></p>
    <button class="share big">Share to…</button>
    <p class="note">AirDrop, Google Drive, Save to Files and every other app in the share menu.</p>
    <button class="share-zip wide">Share as one ZIP file</button>
    <button class="save wide"></button>
    <p class="status" role="status"></p>
    <div class="field"><div class="label"><span>Files</span><em>Tap to share only one</em></div><div class="files"></div></div>`);
  private files: Ready[] = [];
  private zipName = '';
  private packed: File | null = null;

  constructor() {
    const r = this.sheet.body;
    $('.share', r).onclick = () => void this.share(this.files.map(f => f.file));
    $('.share-zip', r).onclick = () => void this.share([this.packed!]);
    $('.save', r).onclick = () => this.save(this.packed ?? this.files[0].file);
    $('.files', r).onclick = e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-file]');
      if (b) void this.share([this.files[Number(b.dataset.file)].file]);
    };
  }

  /** Several files are also offered as one ZIP. */
  async show(title: string, info: string, files: Ready[], zipName: string) {
    this.files = files;
    this.zipName = zipName;
    this.packed = null;
    if (files.length > 1) {
      const list = [];
      for (const f of files) list.push({ name: f.file.name, data: f.file, crc: f.crc ?? await crcOf(f.file) });
      this.packed = new File([zip(list)], this.zipName, { type: 'application/zip' });
    }
    const r = this.sheet.body, many = files.length > 1;
    $('.info', r).textContent = info;
    $('.status', r).textContent = '';
    $('.share-zip', r).hidden = !many;
    $('.save', r).textContent = many ? 'Save to this device as ZIP' : 'Save to this device';
    $('.files', r).innerHTML = files.map((f, i) => `<button data-file="${i}"><b>${escape(f.file.name)}</b><span>${size(f.file.size)}</span></button>`).join('');
    this.sheet.title = title;
    this.sheet.open();
  }

  private async share(files: File[]) {
    const status = $('.status', this.sheet.body);
    status.textContent = '';
    if (!navigator.canShare?.({ files })) { status.textContent = 'This browser cannot share these files. Use "Save to this device".'; return; }
    try {
      await navigator.share({ files });
    } catch (err) {
      // Closing the share menu also ends up here.
      if ((err as DOMException).name === 'AbortError') return;
      status.textContent = `Sharing did not work (${(err as Error).message || (err as DOMException).name}). ${files.length > 1 ? 'Try one ZIP file, or a single file.' : 'Try "Save to this device".'}`;
    }
  }

  private save(file: File) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    document.body.append(a);
    a.click();
    a.remove();
    // The browser may still be reading, so the address stays valid for a while.
    setTimeout(() => URL.revokeObjectURL(a.href), 600e3);
    $('.status', this.sheet.body).textContent = 'Handed over to the browser. If nothing happened, use Share, then "Save to Files".';
  }
}
