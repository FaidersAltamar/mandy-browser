/**
 * Pinned put away under the chord's header (after Bark's): which chords have
 * theirs collapsed, kept on this computer only.
 */
import { useSyncExternalStore } from 'react';

const KEY = 'mandy.pinnedCollapsed';
const listeners = new Set<() => void>();

function read(): ReadonlySet<string> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return new Set(Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

let collapsed = read();

export function setPinnedCollapsed(chordId: string, on: boolean): void {
  const next = new Set(collapsed);
  if (on) next.add(chordId);
  else next.delete(chordId);
  collapsed = next;
  try {
    localStorage.setItem(KEY, JSON.stringify([...next]));
  } catch {
    // Storage full or unavailable: it stays collapsed until the window closes.
  }
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function usePinnedCollapsed(chordId: string | undefined): boolean {
  return useSyncExternalStore(subscribe, () => (chordId ? collapsed.has(chordId) : false));
}
