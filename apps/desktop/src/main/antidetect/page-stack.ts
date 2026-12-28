/** Which of the antidetect version's pages a window shows, where each goes, and the way back (pages.ts puts them there). */
import { ANTIDETECT_ROW } from '@chord/core';
import type { PagesBar, PagesPlace, PageShown } from '@chord/ipc';
import { space } from '@chord/tokens';

const PLACES: Record<string, PagesPlace> = {
  bulk: 'dialog',
  import: 'dialog',
  states: 'dialog',
  tag: 'dialog',
  group: 'dialog',
  rename: 'dialog',
  note: 'dialog',
  groupname: 'dialog',
  favorite: 'dialog',
  folder: 'dialog',
  site: 'dialog',
  ip: 'dialog',
  trash: 'dialog',
  erase: 'dialog',
  activity: 'drawer',
  deleted: 'beside',
  select: 'beside',
  card: 'card',
};
/** Everything else is a page: the settings, a profile's, the guided creation. */
export const placeOfView = (view: string): PagesPlace => PLACES[view] ?? 'page';

/** What's shown, but for where the page under it goes. */
export type Shown = Omit<PageShown, 'under'>;

const CARD_WIDTH = 336;

interface Size {
  width: number;
  height: number;
}
/** In UI units. `panel`: the profiles' width; `card`: how far down the window it's asked for, and how tall it is. */
export function pagesRect(place: PagesPlace, { width, height }: Size, panel: number, card = { top: 0, height: 0 }): Size & { x: number; y: number } {
  if (place === 'dialog') return { x: 0, y: 0, width, height };
  const top = 2 * ANTIDETECT_ROW;
  if (place === 'card') {
    const y = Math.max(top, Math.min(card.top, height - card.height));
    return { x: panel, y, width: Math.max(0, Math.min(CARD_WIDTH, width - panel)), height: Math.min(card.height, height - y) };
  }
  const x = place === 'beside' ? panel : 0;
  return { x, y: top, width: Math.max(0, width - x), height: Math.max(0, height - top) };
}
/** The card starts a little over the row it's about. */
export const cardTop = (row: number) => row - space[2];

export class PageStack {
  private pages: Shown[] = [];
  private at = -1;
  private over: Shown | null = null;
  private last = 0;

  /** What's in front. */
  get front(): Shown | null {
    return this.over ?? this.page;
  }

  /** The page in place of the tabs, whatever box is over it. */
  get bar(): PagesBar | null {
    const { page } = this;
    return page && (page.place === 'page' || page.place === 'beside') ? { view: page.view, place: page.place, forward: this.at < this.pages.length - 1 } : null;
  }

  /** What's in front, and the page it's over: `panel`, how wide the profiles are. */
  told(panel: number): PageShown | null {
    const { front, page } = this;
    if (!front) return null;
    if (!page || page === front) return { ...front, under: null };
    const [box, under] = [front, page].map((p) => pagesRect(p.place, { width: 0, height: 0 }, panel));
    return { ...front, under: { n: page.n, view: page.view, x: under!.x - box!.x, y: under!.y - box!.y } };
  }

  private get page(): Shown | null {
    return this.pages[this.at] ?? null;
  }

  open(view: string, ids: string[] = []): Shown {
    const place = placeOfView(view);
    const shown: Shown = { n: ++this.last, view, place, ids };
    if (place !== 'page' && place !== 'beside') return (this.over = shown);
    this.over = null;
    const { page } = this;
    if (page?.view === view) return page;
    // The trash and the selection are the panel's: they aren't pages to go back to.
    const before = page?.place === 'page' && place === 'page' ? this.pages.slice(0, this.at + 1) : [];
    this.pages = [...before, shown];
    this.at = before.length;
    return shown;
  }

  /** What's in front goes: a box first, then the page. */
  close(): void {
    if (this.over) this.over = null;
    else this.clear();
  }

  clear(): void {
    this.over = null;
    this.pages = [];
    this.at = -1;
  }

  go(forward: boolean): void {
    if (this.over) this.over = null;
    else if (forward) this.at = Math.min(this.at + 1, this.pages.length - 1);
    else if (this.at > 0) this.at--;
    else this.clear();
  }
}
