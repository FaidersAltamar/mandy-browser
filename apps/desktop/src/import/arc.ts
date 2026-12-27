/**
 * Arc (macOS): its spaces, pinned tabs, folders and favorites from `StorableSidebar.json`, next to its `User Data`
 * (history is Chromium's, as Chrome's). Each space comes across as a folder named after it (its emoji first), which
 * the import makes a space of Mandy's; its Favorites (the icons at the top) as the bar's links; the tabs open in
 * Today, as open tabs. Arc writes no schema: anything that doesn't read as expected is left out.
 */
import type { BookmarkItem, BookmarkRoot, ImportedTab } from '@chord/core';

const MAX_DEPTH = 32;
/** Open tabs at most, across its spaces. */
const TABS_MAX = 500;

interface ArcItem {
  id?: unknown;
  title?: unknown;
  childrenIds?: unknown;
  data?: { tab?: { savedURL?: unknown; savedTitle?: unknown }; list?: unknown };
}

interface ArcSpace {
  id?: unknown;
  title?: unknown;
  containerIDs?: unknown;
  profile?: { default?: unknown; custom?: { _0?: { directoryBasename?: unknown } } };
  customInfo?: { iconType?: { emoji_v2?: unknown; emoji?: unknown } };
}

const objects = <T>(list: unknown): T[] => (Array.isArray(list) ? list.filter((x): x is T => Boolean(x) && typeof x === 'object') : []);
const text = (v: unknown): string => (typeof v === 'string' ? v : '');

/** The profile folder an Arc space or Favorites container belongs to (`Default`, `Profile 1`…). */
function profileOf(profile: ArcSpace['profile'] | undefined): string {
  return text(profile?.custom?._0?.directoryBasename) || 'Default';
}

/** The id that follows a marker in Arc's alternating lists (`["pinned", "<id>", "unpinned", "<id>"]`). */
function after(list: unknown, marker: (x: unknown) => boolean): string[] {
  if (!Array.isArray(list)) return [];
  const out: string[] = [];
  list.forEach((x, i) => {
    const next = list[i + 1];
    if (marker(x) && typeof next === 'string') out.push(next);
  });
  return out;
}

/** What Arc's sidebar holds for one of its profiles (`profileDir`: the folder's name, `Default` for the first). */
export function arcSidebar(json: string, profileDir: string): { roots: BookmarkRoot[]; tabs: ImportedTab[] } {
  const file = JSON.parse(json) as { sidebar?: { containers?: unknown } };
  const containers = objects<{ spaces?: unknown; items?: unknown; topAppsContainerIDs?: unknown }>(file.sidebar?.containers);
  const items = new Map<string, ArcItem>();
  const spaces: ArcSpace[] = [];
  const topApps: string[] = [];
  for (const c of containers) {
    for (const item of objects<ArcItem>(c.items)) if (typeof item.id === 'string') items.set(item.id, item);
    spaces.push(...objects<ArcSpace>(c.spaces));
    // Favorites: one container per profile, after `{ default: true }` or `{ custom: { _0: { directoryBasename } } }`.
    topApps.push(...after(c.topAppsContainerIDs, (x) => Boolean(x) && typeof x === 'object' && profileOf(x as ArcSpace['profile']) === profileDir));
  }

  const link = (item: ArcItem): BookmarkItem | null => {
    const url = text(item.data?.tab?.savedURL);
    return url ? { kind: 'link', title: text(item.title) || text(item.data?.tab?.savedTitle) || url, url } : null;
  };
  const children = (id: string, depth: number): BookmarkItem[] => {
    const parent = items.get(id);
    if (!parent || depth > MAX_DEPTH || !Array.isArray(parent.childrenIds)) return [];
    const out: BookmarkItem[] = [];
    for (const childId of parent.childrenIds) {
      const child = typeof childId === 'string' ? items.get(childId) : undefined;
      if (!child) continue;
      if (child.data?.tab) {
        const l = link(child);
        if (l) out.push(l);
      } else if (child.data?.list !== undefined || Array.isArray(child.childrenIds)) {
        const inside = children(childId as string, depth + 1);
        if (inside.length) out.push({ kind: 'folder', title: text(child.title) || 'Carpeta', items: inside });
      }
    }
    return out;
  };
  const flat = (list: readonly BookmarkItem[]): ImportedTab[] => list.flatMap((i) => (i.kind === 'link' ? [{ url: i.url, title: i.title }] : flat(i.items)));

  const folders: BookmarkItem[] = [];
  const tabs: ImportedTab[] = [];
  for (const space of spaces) {
    if (profileOf(space.profile) !== profileDir) continue;
    const pinned = after(space.containerIDs, (x) => x === 'pinned').flatMap((id) => children(id, 0));
    tabs.push(...after(space.containerIDs, (x) => x === 'unpinned').flatMap((id) => flat(children(id, 0))));
    const emoji = text(space.customInfo?.iconType?.emoji_v2) || text(space.customInfo?.iconType?.emoji);
    const name = text(space.title) || 'Espacio de Arc';
    if (pinned.length) folders.push({ kind: 'folder', title: emoji ? `${emoji} ${name}` : name, items: pinned });
  }
  const favorites = topApps.flatMap((id) => children(id, 0)).filter((i) => i.kind === 'link');

  const roots: BookmarkRoot[] = [];
  if (favorites.length) roots.push({ kind: 'bar', title: 'Favoritos de Arc', items: favorites });
  if (folders.length) roots.push({ kind: 'other', title: 'Espacios de Arc', items: folders });
  return { roots, tabs: tabs.slice(0, TABS_MAX) };
}
