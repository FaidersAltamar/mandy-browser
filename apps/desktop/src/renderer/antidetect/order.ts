/** The profiles as a list shows them, in Settings and in the sidebar alike. */
import { identityOf, type Chord, type IdentitySettings } from '@chord/core';

export const ORDERS = [
  { value: 'mine', label: 'Mi orden' },
  { value: 'newest', label: 'Más reciente' },
  { value: 'oldest', label: 'Más antiguo' },
  { value: 'az', label: 'De A-Z' },
  { value: 'za', label: 'De Z-A' },
] as const;
export type Order = (typeof ORDERS)[number]['value'];

type Profile = Pick<Chord, 'id' | 'name' | 'profileId' | 'createdAt'>;
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** The pinned ones, then by group, those with none first; `search` looks in names, groups and notes. */
export function listProfiles<T extends Profile>(profiles: readonly T[], settings: { identity: IdentitySettings }, { order, search }: { order: Order; search: string }): { group: string; pinned: boolean; profiles: T[] }[] {
  const wanted = plain(search.trim());
  const about = (p: T) => identityOf(settings, p).about ?? {};
  const found = profiles.filter((p) => !wanted || [p.name, about(p).group ?? '', about(p).notes ?? ''].some((text) => plain(text).includes(wanted)));
  const by: Record<Order, ((a: T, b: T) => number) | null> = {
    mine: null,
    newest: (a, b) => b.createdAt - a.createdAt,
    oldest: (a, b) => a.createdAt - b.createdAt,
    az: (a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }),
    za: (a, b) => b.name.localeCompare(a.name, 'es', { numeric: true }),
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
