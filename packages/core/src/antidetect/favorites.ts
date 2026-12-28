/**
 * The antidetect version's favorites bar (ARCHITECTURE.md §9, *Identidad*): each profile's own favorites are the
 * browser's (`State.favorites`, by chord); those every profile has, and the folders, are the version's options.
 */
import type { Draft } from 'immer';
import type { Favorite, State } from '../model';
import { favoriteFits, favoritesFor } from '../select';
import { hostOf } from '../links';
import { isAntidetectProfile } from './profile';

/** In every profile's bar. */
export interface EveryFavorite {
  id: string;
  url: string;
  title: string;
}
export interface FavoriteFolder {
  id: string;
  name: string;
  /** Whose bar it's in; null: every profile's. */
  chordId: string | null;
  /** The favorites in it, by id, in order. */
  items: string[];
}
export const MAX_FOLDERS = 200;
export const MAX_FOLDER_NAME = 40;
const MAX_EVERY = 100;
const ID = /^[\w-]{1,64}$/;

/** What's typed as a page's address; `https` unless it says. */
export const favoriteUrl = (text: string): string | null => {
  const typed = text.trim();
  const url = /^[a-z][a-z\d+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`;
  return typed && !/\s/.test(url) && url.length <= 4000 && hostOf(url) ? url : null;
};

const list = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? (value as unknown[]).filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === 'object') : []);
const unique = <T extends { id: string }>(all: T[], max: number): T[] => [...new Map(all.map((v) => [v.id, v])).values()].slice(0, max);

export const cleanEvery = (value: unknown): EveryFavorite[] =>
  unique(
    list(value).flatMap(({ id, url, title }) => {
      const page = typeof url === 'string' ? favoriteUrl(url) : null;
      return page && typeof id === 'string' && ID.test(id) ? [{ id, url: page, title: typeof title === 'string' ? title.trim().slice(0, 200) : '' }] : [];
    }),
    MAX_EVERY,
  );

export const cleanFolders = (value: unknown): FavoriteFolder[] =>
  unique(
    list(value).flatMap(({ id, name, chordId, items }) => {
      const said = typeof name === 'string' ? name.trim().slice(0, MAX_FOLDER_NAME).trim() : '';
      if (!said || typeof id !== 'string' || !ID.test(id) || (chordId !== null && typeof chordId !== 'string')) return [];
      return [{ id, name: said, chordId, items: Array.isArray(items) ? [...new Set(items.filter((i): i is string => typeof i === 'string' && ID.test(i)))].slice(0, 200) : [] }];
    }),
    MAX_FOLDERS,
  );

export type BarFavorite = Pick<Favorite, 'id' | 'url' | 'title' | 'favicon'> & { every: boolean };
export interface FavoritesBar {
  loose: BarFavorite[];
  folders: { id: string; name: string; every: boolean; items: BarFavorite[] }[];
}

/** A profile's bar: what's in no folder, then its folders. */
export function favoritesBar(state: State, chordId: string): FavoritesBar {
  const options = state.settings.identity.options;
  const all: BarFavorite[] = [
    ...(options?.every ?? []).map((f) => ({ ...f, favicon: null, every: true })),
    ...favoritesFor(state, chordId).map(({ id, url, title, favicon }) => ({ id, url, title, favicon, every: false })),
  ];
  const folders = (options?.folders ?? []).filter((f) => f.chordId === null || f.chordId === chordId);
  const kept = new Set(folders.flatMap((f) => f.items));
  return {
    loose: all.filter((f) => !kept.has(f.id)),
    folders: folders.map(({ id, name, chordId: whose, items }) => ({ id, name, every: whose === null, items: items.flatMap((item) => all.find((f) => f.id === item) ?? []) })),
  };
}

/** The folders once a favorite is put in one of them (`into`), before another or last; or in none (null). */
export function arrangeFolders(folders: readonly FavoriteFolder[], id: string, into: string | null, before: string | null): FavoriteFolder[] {
  return folders.map((f) => {
    if (f.id !== into && !f.items.includes(id)) return f;
    const items = f.items.filter((i) => i !== id);
    if (f.id === into) {
      const at = before === null ? -1 : items.indexOf(before);
      items.splice(at < 0 ? items.length : at, 0, id);
    }
    return { ...f, items };
  });
}

export interface FavoriteChange {
  id: string;
  url: string;
  title: string;
  folder: string | null;
  every: boolean;
}

type Options = NonNullable<State['settings']['identity']['options']>;

/** Made, or changed if there's one with its id. One that's every profile's and stops being so is `chordId`'s. */
export function putFavorite(
  draft: Draft<State>,
  options: Options,
  chordId: string,
  { id, url, title, folder, every }: FavoriteChange,
  now: number,
  rankAfter: (last: string | null) => string,
): Options {
  const page = favoriteUrl(url);
  const chord = draft.chords[chordId];
  if (!page || !chord || !isAntidetectProfile(chord.profileId) || !ID.test(id)) return options;
  const name = title.trim().slice(0, 200) || hostOf(page)!;
  const was = draft.favorites[id];
  if (every) delete draft.favorites[id];
  else if (was?.chordId === chordId) {
    if (was.url !== page && favoriteFits(draft as State, page, chordId, id) !== 'fits') return options;
    if (hostOf(was.url) !== hostOf(page)) was.favicon = null;
    Object.assign(was, { url: page, title: name });
  } else {
    if (was || favoriteFits(draft as State, page, chordId) !== 'fits') return options;
    draft.favorites[id] = { id, url: page, title: name, favicon: null, rank: rankAfter(favoritesFor(draft as State, chordId).at(-1)?.rank ?? null), createdAt: now, chordId };
  }
  const shared = options.every.some((f) => f.id === id);
  const to = options.folders.find((f) => f.id === folder && (f.chordId === null || f.chordId === chordId));
  return {
    ...options,
    every: every
      ? shared
        ? options.every.map((f) => (f.id === id ? { id, url: page, title: name } : f))
        : [...options.every, { id, url: page, title: name }]
      : options.every.filter((f) => f.id !== id),
    folders: options.folders.map((f) => {
      const has = f.items.includes(id);
      if (f.id === to?.id) return has ? f : { ...f, items: [...f.items, id] };
      return has ? { ...f, items: f.items.filter((i) => i !== id) } : f;
    }),
  };
}

export function dropFavorites(draft: Draft<State>, options: Options, ids: readonly string[]): Options {
  for (const id of ids) if (isAntidetectProfile(draft.chords[draft.favorites[id]?.chordId ?? '']?.profileId ?? '')) delete draft.favorites[id];
  return { ...options, every: options.every.filter((f) => !ids.includes(f.id)), folders: options.folders.map((f) => ({ ...f, items: f.items.filter((i) => !ids.includes(i)) })) };
}
