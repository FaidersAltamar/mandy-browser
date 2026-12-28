/**
 * A dropped row's flight to its new place, when that's another list or another folder. dnd-kit's own drop animation flies
 * a row to the place it left in its list: for a row going elsewhere that's the wrong place, and once React draws the row in
 * its new list dnd-kit takes that one for the dragged one, and throws it out of the window. So for these drops it's off,
 * and a picture of the row stays where it was let go until main has the move and the row is drawn; then it flies there.
 */
import { durations, springs, springToCss } from '@chord/tokens';
import styles from './App.module.css';

const FLIGHT = springToCss(springs.snappy);
/** On the row while its picture flies: it keeps its place, unseen (App.module.css). */
export const LANDING = 'data-landing';

/** A row dnd-kit still holds, and how many frames to wait for it at most. */
const HELD = '[data-dnd-dragging], [data-dnd-dropping]';
const HELD_FRAMES = 20;

const rowOf = (id: string) => document.querySelector<HTMLElement>(`[data-row][data-id="${CSS.escape(id)}"]:not([data-dnd-placeholder])`);

/** Whether a row shows in its list: a list at its cap scrolls, and clips what's past its edges. */
function showing(row: HTMLElement, at: DOMRect): boolean {
  if (!row.checkVisibility({ visibilityProperty: true })) return false;
  const list = row.closest('[data-edge-scroll]')?.getBoundingClientRect();
  return !list || (at.top + at.height / 2 >= list.top && at.top + at.height / 2 <= list.bottom);
}

/** A folder took something in without showing it (it's closed, or it went out of view): its row lights up for a moment. */
export function received(folderId: string): void {
  rowOf(folderId)?.animate({ backgroundColor: ['color-mix(in oklab, var(--color-accent) 45%, transparent)', 'transparent'] }, { duration: RECEIVED_MS, easing: 'ease-out' });
}
const RECEIVED_MS = 700;

export class Landing {
  private readonly picture: HTMLElement;
  private readonly from: DOMRect;
  private readonly row: HTMLElement;
  private over = false;

  /** `row`: the dragged row's element, still under the pointer. */
  constructor(
    readonly id: string,
    row: HTMLElement,
    /** The folder it goes in, if it was let go on one: where it flies to when it has no place in view there. */
    private readonly into: string | null = null,
  ) {
    this.row = row;
    this.from = row.getBoundingClientRect();
    const picture = row.cloneNode(true) as HTMLElement;
    // Only a picture: not a row to anything looking for one, nor to a screen reader.
    for (const { name } of [...picture.attributes]) if (name !== 'class' && name !== 'data-unloaded') picture.removeAttribute(name);
    for (const el of picture.querySelectorAll('[id]')) el.removeAttribute('id');
    picture.setAttribute('aria-hidden', 'true');
    picture.inert = true;
    picture.classList.add(styles.landing!);
    picture.style.setProperty('--depth', row.style.getPropertyValue('--depth') || '0');
    // The row's own size: it was held a little larger.
    const width = row.offsetWidth;
    const height = row.offsetHeight;
    picture.style.width = `${width}px`;
    picture.style.height = `${height}px`;
    picture.style.left = `${this.from.left + (this.from.width - width) / 2}px`;
    picture.style.top = `${this.from.top + (this.from.height - height) / 2}px`;
    this.picture = picture;
    // Beside the lists, with the window's colors, and over everything in it.
    (row.closest('[data-region="sidebar"]') ?? document.body).append(picture);
    row.setAttribute(LANDING, '');
  }

  /** The move is drawn (before its first paint): off to the row's place. Without it there (its folder closed), it fades. */
  arrive(animate: boolean): void {
    if (this.over) return;
    this.over = true;
    this.fly(animate, HELD_FRAMES);
  }

  private fly(animate: boolean, frames: number): void {
    const row = rowOf(this.id);
    // Main can answer before dnd-kit lets the row go: until then it's drawn under the pointer, not in its place.
    if (row?.matches(HELD) && frames > 0) {
      requestAnimationFrame(() => this.fly(animate, frames - 1));
      return;
    }
    if (this.row !== row) this.row.removeAttribute(LANDING);
    if (!row && this.into) return this.goIn(this.into, animate);
    if (!animate || !row) return this.fade(row, animate);
    // It springs in as any row new to its list does: not under its own picture.
    // Finished, not canceled: dnd-kit waits on its own.
    for (const animation of row.getAnimations()) animation.finish();
    if (!showing(row, row.getBoundingClientRect())) return this.into ? this.goIn(this.into, true) : this.fade(row, true);
    row.setAttribute(LANDING, '');
    this.picture.style.setProperty('--depth', row.style.getPropertyValue('--depth') || '0');
    // Its place can still move on the way (the lists growing and shrinking around it): each frame flies to where it is now.
    // The animation only keeps the spring's time.
    const clock = this.picture.animate({ opacity: [1, 1] }, { duration: FLIGHT.durationMs, easing: FLIGHT.easing });
    const left = Number.parseFloat(this.picture.style.left);
    const top = Number.parseFloat(this.picture.style.top);
    const step = () => {
      const place = row.isConnected ? row : rowOf(this.id);
      const progress = clock.effect?.getComputedTiming().progress;
      if (!place || progress == null || clock.playState !== 'running') return this.end(place);
      const to = place.getBoundingClientRect();
      this.picture.style.transform = `translate(${(to.left - left) * progress}px, ${(to.top - top) * progress}px)`;
      requestAnimationFrame(step);
    };
    step();
  }

  /** Into the folder's row: smaller and fainter on the way, and the row lights up. */
  private goIn(folderId: string, animate: boolean): void {
    received(folderId);
    const folder = rowOf(folderId);
    if (!animate || !folder) return this.fade(null, animate);
    this.row.removeAttribute(LANDING);
    rowOf(this.id)?.removeAttribute(LANDING);
    const y = folder.getBoundingClientRect().top - Number.parseFloat(this.picture.style.top);
    const gone = () => this.picture.remove();
    this.picture.animate({ transform: ['none', `translateY(${y}px) scale(0.85)`], opacity: [1, 0] }, { duration: durations.fadeBase, easing: 'ease-in', fill: 'forwards' }).finished.then(gone, gone);
  }

  private fade(row: HTMLElement | null, animate: boolean): void {
    this.end(animate ? null : row);
    if (!animate) return;
    row?.removeAttribute(LANDING);
    (this.row.closest('[data-region="sidebar"]') ?? document.querySelector('[data-region="sidebar"]') ?? document.body).append(this.picture);
    const gone = () => this.picture.remove();
    this.picture.animate({ opacity: [1, 0] }, { duration: durations.fadeFast, fill: 'forwards' }).finished.then(gone, gone);
  }

  private end(row: HTMLElement | null): void {
    this.row.removeAttribute(LANDING);
    row?.removeAttribute(LANDING);
    // React may have drawn the row anew meanwhile.
    rowOf(this.id)?.removeAttribute(LANDING);
    this.picture.remove();
  }
}
