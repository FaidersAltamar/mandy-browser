/** The profiles as a list shows them, in Settings and in the sidebar alike. */
import { antidetectOptions, identityOf, tagName, type Chord, type IdentitySettings, type ProfileOrder } from '@chord/core';

export const ORDERS = [
  { value: 'mine', label: 'Mi orden' },
  { value: 'newest', label: 'Más reciente' },
  { value: 'oldest', label: 'Más antiguo' },
  { value: 'az', label: 'De A-Z' },
  { value: 'za', label: 'De Z-A' },
  { value: 'tag', label: 'Por etiquetas' },
  { value: 'state', label: 'Por estado' },
] as const satisfies readonly { value: ProfileOrder; label: string }[];
export type Order = ProfileOrder;

type Profile = Pick<Chord, 'id' | 'name' | 'profileId' | 'createdAt'>;
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** The pinned ones, then by group, those with none first; `search` looks in names, groups, notes, tags and states. */
export function listProfiles<T extends Profile>(profiles: readonly T[], settings: { identity: IdentitySettings }, { order, search }: { order: Order; search: string }): { group: string; pinned: boolean; profiles: T[] }[] {
  const wanted = plain(search.trim());
  const about = (p: T) => identityOf(settings, p).about ?? {};
  const { states } = antidetectOptions(settings);
  const tag = (p: T) => tagName(about(p).tag ?? '');
  const state = (p: T) => states.findIndex((s) => s.id === about(p).state);
  const last = (n: number) => (n < 0 ? states.length : n);
  const found = profiles.filter((p) => !wanted || [p.name, about(p).group ?? '', about(p).notes ?? '', tag(p), states[state(p)]?.name ?? ''].some((text) => plain(text).includes(wanted)));
  const by: Record<Order, ((a: T, b: T) => number) | null> = {
    mine: null,
    newest: (a, b) => b.createdAt - a.createdAt,
    oldest: (a, b) => a.createdAt - b.createdAt,
    az: (a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }),
    za: (a, b) => b.name.localeCompare(a.name, 'es', { numeric: true }),
    // Those with none go last.
    tag: (a, b) => Number(!tag(a)) - Number(!tag(b)) || tag(a).localeCompare(tag(b), 'es'),
    state: (a, b) => last(state(a)) - last(state(b)),
  };
  const sort = by[order];
  if (sort) found.sort(sort);
  const groups = new Map<string, T[]>([['', []]]);
  const pinned = found.filter((p) => about(p).pinned);
  for (const p of found) {
    if (about(p).pinned) continue;
    const group = about(p).group ?? '';
    groups.set(group, [...(groups.get(group) ?? []), p]);
  }
  const rest = [...groups]
    .filter(([, list]) => list.length > 0)
    .sort(([a], [b]) => (a && b ? a.localeCompare(b, 'es', { numeric: true }) : a ? 1 : -1))
    .map(([group, list]) => ({ group, pinned: false, profiles: list }));
  return pinned.length > 0 ? [{ group: '', pinned: true, profiles: pinned }, ...rest] : rest;
}
