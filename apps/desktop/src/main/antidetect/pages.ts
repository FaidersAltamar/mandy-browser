/**
 * The antidetect version's own pages, inside its window (ARCHITECTURE.md §9, *Identidad*): one view over the page, which
 * is a page in place of the tabs, a box, a drawer or a profile's card. It never opens a window. page-stack.ts says what
 * shows; this puts it there once it's drawn, so nothing of what was there before is ever seen.
 */
import type { PagesBar, PageShown } from '@chord/ipc';
import type { WebContents } from 'electron';
import { send } from '../ipc';
import type { AppWindow } from '../window';
import { cardTop, PageStack, pagesRect } from './page-stack';

const CARD_OPENS_MS = 450;
/** Time for the pointer to reach the card from its row. */
const CARD_LEAVES_MS = 220;

export interface PagesHost {
  /** As its view is made. */
  wire(contents: WebContents): void;
  /** The profile and the tab the window is on: a page goes as they change. */
  where(): string;
  showPanel(): void;
}

export class ProfilePages {
  private readonly stack = new PageStack();
  private where = '';
  /** The last one put on screen. */
  private drawn = 0;
  private card = { top: 0, height: 0 };
  private onCard = false;
  /** *Mantener abierta*: another row's card doesn't take its place, nor does it go with the pointer. */
  private kept = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly w: AppWindow,
    private readonly host: PagesHost,
  ) {}

  get open(): boolean {
    return this.stack.front !== null && this.stack.front.place !== 'card';
  }

  shown(): PageShown | null {
    return this.stack.told(this.w.panelWidth);
  }

  show(view: string, ids: string[] = []): void {
    clearTimeout(this.timer);
    if (!this.open) this.where = this.host.where();
    if (this.stack.open(view, ids).place === 'beside') this.host.showPanel();
    this.changed();
  }

  /** What's in front goes. */
  hide(): void {
    this.stack.close();
    this.changed();
  }

  /** All of it. */
  clear(): void {
    clearTimeout(this.timer);
    if (!this.stack.front) return;
    this.stack.clear();
    this.changed();
  }

  go(forward: boolean): void {
    this.stack.go(forward);
    this.changed();
  }

  /** The window went to another profile or tab: that's what it shows. */
  moved(): void {
    if (this.stack.front && this.host.where() !== this.where) this.clear();
  }

  ready({ n, height }: { n: number; height: number }): void {
    const { front } = this.stack;
    if (front?.n !== n) return;
    const { place } = front;
    if (this.drawn === n && place !== 'card') return;
    this.drawn = n;
    this.card.height = height;
    this.w.showOwn((size, panel) => pagesRect(place, size, panel, this.card), place === 'card' ? null : place === 'beside' ? 'shell' : 'own');
  }

  /* ---------- A profile's card, by its row ---------- */

  point(at: { chordId: string; top: number } | null): void {
    if (this.open || this.kept) return;
    clearTimeout(this.timer);
    const { front } = this.stack;
    if (!at) {
      this.timer = setTimeout(() => !this.onCard && this.stack.front?.place === 'card' && this.clear(), CARD_LEAVES_MS);
      return;
    }
    if (front?.ids[0] === at.chordId) return;
    this.timer = setTimeout(
      () => {
        this.card = { top: cardTop(at.top), height: 0 };
        this.show('card', [at.chordId]);
      },
      front ? CARD_LEAVES_MS : CARD_OPENS_MS,
    );
  }

  over(over: boolean, keep?: boolean): void {
    if (keep !== undefined) this.kept = keep;
    this.onCard = over;
    if (over) clearTimeout(this.timer);
    else this.point(null);
  }

  private changed(): void {
    const { front, bar } = this.stack;
    if (front?.place !== 'card') this.onCard = this.kept = false;
    if (front) this.w.ownPage((contents) => this.host.wire(contents));
    else this.w.showOwn(null);
    if (!front) this.drawn = 0;
    this.tellBar(bar);
    if (this.w.ownContents) send(this.w.ownContents, 'antidetect:page', this.shown());
  }

  private tellBar(bar: PagesBar | null): void {
    if (!this.w.window.isDestroyed()) send(this.w.shell.webContents, 'antidetect:bar', bar);
  }
}
