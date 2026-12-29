/** The profiles as a list shows them, in Settings and in the sidebar alike. */
import { antidetectOptions, dueOf, identityOf, tagName, type Chord, type IdentitySettings, type ProfileOrder, type ProfileView } from '@chord/core';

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

export const VIEWS = [
  { value: 'groups', label: 'Grupos' },
  { value: 'states', label: 'Estado' },
  { value: 'tags', label: 'Etiquetas' },
] as const satisfies readonly { value: ProfileView; label: string }[];

export interface Listed<T> {
  /** What it's folded by. */
  key: string;
  group: string;
  pinned: boolean;
  profiles: T[];
}

type Profile = Pick<Chord, 'id' | 'name' | 'profileId' | 'createdAt'>;
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** What those in no group are folded by, among the groups. */
export const LOOSE = 'groups:';

/** The pinned ones, then by group, those with none last; the groups go in the order you gave them, or by name when the profiles are sorted. `search` looks in names, groups, notes, tags and states. */
export function listProfiles<T extends Profile>(profiles: readonly T[], settings: { identity: IdentitySettings }, { order, search, view = 'groups', empty = [] }: { order: Order; search: string; view?: ProfileView; empty?: readonly string[] }): Listed<T>[] {
  const wanted = plain(search.trim());
  const about = (p: T) => identityOf(settings, p).about ?? {};
  const { states, groups: arranged } = antidetectOptions(settings);
  const tag = (p: T) => tagName(about(p).tag ?? '');
  const state = (p: T) => states.findIndex((s) => s.id === about(p).state);
  const last = (n: number) => (n < 0 ? states.length : n);
  const found = profiles.filter((p) => !wanted || [p.name, about(p).group ?? '', ...(about(p).notes ?? []).flatMap((n) => [n.title, n.text]), about(p).remark ?? '', tag(p), states[state(p)]?.name ?? ''].some((text) => plain(text).includes(wanted)));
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
  if (view !== 'groups') {
    const names = view === 'states' ? states.map((s) => s.name) : [...new Set(found.map(tag).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
    const of = view === 'states' ? (p: T) => states[state(p)]?.name ?? '' : tag;
    return [...new Set(names), ''].map((group) => ({ key: `${view}:${group}`, group: group || (view === 'states' ? 'Sin estado' : 'Sin etiqueta'), pinned: false, profiles: found.filter((p) => of(p) === group) })).filter((g) => g.profiles.length > 0);
  }
  const groups = new Map<string, T[]>([['', []], ...empty.map((g): [string, T[]] => [g, []])]);
  const pinned = found.filter((p) => about(p).pinned);
  for (const p of found) {
    if (about(p).pinned) continue;
    const group = about(p).group ?? '';
    groups.set(group, [...(groups.get(group) ?? []), p]);
  }
  // One that came with a profile, not made here, goes after yours.
  const place = (group: string) => (arranged.includes(group) ? arranged.indexOf(group) : arranged.length);
  const rest = [...groups]
    .filter(([group, list]) => list.length > 0 || empty.includes(group))
    .sort(([a], [b]) => (a && b ? (order === 'mine' ? place(a) - place(b) : 0) || a.localeCompare(b, 'es', { numeric: true }) : a ? -1 : 1))
    .map(([group, list]) => ({ key: group || LOOSE, group, pinned: false, profiles: list }));
  return pinned.length > 0 ? [{ key: '', group: '', pinned: true, profiles: pinned }, ...rest] : rest;
}

/** How many of them should have left their state by now, and today. */
export function dueAmong(profiles: readonly Profile[], settings: { identity: IdentitySettings }, now: number): { late: number; today: number } {
  const { states } = antidetectOptions(settings);
  const due = profiles.map((p) => dueOf(identityOf(settings, p).about, states, now));
  return { late: due.filter((d) => d === 'late').length, today: due.filter((d) => d === 'today').length };
}
