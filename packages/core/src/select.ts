/** Read-only queries over State, shared by main and renderers. */
import { isTrashed } from './antidetect/identity';
import { isAntidetectProfile } from './antidetect/profile';
import { MAX_FAVORITES, type Chord, type ChordId, type Download, type Favorite, type NodeId, type ProfileId, type Section, type SidebarNode, type State, type TabNode, type WindowId } from './model';
import { childrenIndex, hasNode, nodeOf, nodesOfChord } from './nodes';
import { placeKey } from './rank';
import { shownTabs, splitOf } from './split';

/**
 * Every tab of a chord in visual order: pinned (depth-first through folders and splits), then Today. To read (in a draft, see `nodeList`).
 * `closed`: those in closed folders too (the antidetect version's row of tabs has no folders to open).
 */
export function tabsInOrder(state: State, chordId: ChordId, closed = isAntidetect(state.chords[chordId])): TabNode[] {
  const out: TabNode[] = [];
  const childrenOf = childrenIndex(state, chordId);
  const walk = (section: Section, parentId: NodeId | null) => {
    for (const node of childrenOf(section, parentId)) {
      if (node.kind === 'tab') out.push(node);
      // A split's panes are always in order (its row lists them when opened); a closed folder's aren't.
      else if (node.kind === 'split' || closed || !node.collapsed) walk(section, node.id);
    }
  };
  walk('pinned', null);
  walk('today', null);
  return out;
}

/**
 * The tab `tab.open` made with `id` in a window, if it did: not there
 * before, a tab now, in the chord the window showed (where a tab without a
 * route opens). Null otherwise: nothing opened, or the id names some other node.
 */
export function openedTab(before: State, after: State, windowId: WindowId, id: NodeId): TabNode | null {
  if (hasNode(before, id)) return null;
  const node = nodeOf(after, id);
  const chordId = before.windows[windowId]?.activeChordId;
  return node?.kind === 'tab' && chordId !== undefined && node.chordId === chordId ? node : null;
}

/** Everything inside a folder (or a split), at any depth, parents before their children. To read (in a draft, see `nodeList`). */
export function descendants(state: State, folderId: NodeId): SidebarNode[] {
  const folder = nodeOf(state, folderId);
  if (folder?.kind !== 'folder' && folder?.kind !== 'split') return [];
  const out: SidebarNode[] = [];
  const childrenOf = childrenIndex(state, folder.chordId);
  const walk = (parentId: NodeId) => {
    for (const node of childrenOf(folder.section, parentId)) {
      out.push(node);
      if (node.kind !== 'tab') walk(node.id);
    }
  };
  walk(folderId);
  return out;
}

/**
 * Whether `nodeId` is `ancestorId` or somewhere inside it, however deep (#480: a limit of 64 steps let a folder go into
 * a descendant further down, and made a cycle). Parents already in a cycle (damaged state; restore cuts them): counted
 * as within, so a move or a put back that asks is refused, never the cycle made worse. Two walkers up the parents, one
 * twice as fast (Floyd's): no memory per call, and a cycle is found within its length.
 */
export function isWithin(state: State, nodeId: NodeId, ancestorId: NodeId): boolean {
  const up = (id: NodeId): NodeId | null => nodeOf(state, id)?.parentId ?? null;
  let slow: NodeId = nodeId;
  let fast: NodeId | null = nodeId;
  for (;;) {
    if (fast === ancestorId) return true;
    fast = up(fast);
    if (fast === null) return false;
    if (fast === ancestorId) return true;
    fast = up(fast);
    if (fast === null) return false;
    slow = up(slow)!;
    if (fast === slow) return true;
  }
}

/** Every favorite, every chord's and the shared ones, in order. */
export function sortedFavorites(state: State): Favorite[] {
  return Object.values(state.favorites).sort((a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : a.id < b.id ? -1 : 1));
}

/** Whether a favorite shows in a chord's row: shared by every normal chord, or that chord's own. An antidetect one has only its own. */
const favoriteIn = (state: Pick<State, 'chords'>, favorite: Pick<Favorite, 'chordId'>, chordId: ChordId): boolean => (favorite.chordId ? favorite.chordId === chordId : !isAntidetect(state.chords[chordId]));

/** Whether two favorites, by where they belong (a chord, or every normal chord: null), would ever share a row. */
const favoritesMeet = (state: Pick<State, 'chords'>, a: ChordId | null | undefined, b: ChordId | null | undefined): boolean => a === b || (a ? !b && !isAntidetect(state.chords[a]) : !b || !isAntidetect(state.chords[b]));

/** A chord's Favorites row in order: the shared ones and its own. */
export function favoritesFor(state: State, chordId: ChordId): Favorite[] {
  return sortedFavorites(state).filter((f) => favoriteIn(state, f, chordId));
}

/**
 * Whether a favorite for `url` can be added for a chord, or for every chord
 * (null): not when a row it would show in has that page already (`taken`), or
 * has no room (`full`). `except`: the favorite being changed, which doesn't count.
 */
export function favoriteFits(state: Pick<State, 'favorites' | 'chords'>, url: string, chordId: ChordId | null, except?: string): 'fits' | 'taken' | 'full' {
  const others = Object.values(state.favorites).filter((f) => f.id !== except);
  if (others.some((f) => f.url === url && favoritesMeet(state, f.chordId, chordId))) return 'taken';
  const shared = chordId && isAntidetect(state.chords[chordId]) ? 0 : others.filter((f) => !f.chordId).length;
  const own = (id: ChordId) => others.filter((f) => f.chordId === id).length;
  // A chord's own goes in its row; a shared one in every row, so the fullest decides.
  const fullest = chordId ? own(chordId) : Math.max(0, ...Object.keys(state.chords).filter((id) => !isAntidetect(state.chords[id])).map(own));
  return shared + fullest >= MAX_FAVORITES ? 'full' : 'fits';
}

/**
 * The tab in a chord that a favorite should switch to instead of opening its
 * page again: one on the very same page, else the most recently used one on
 * the same site.
 */
export function tabForFavorite(state: State, chordId: ChordId, url: string): TabNode | null {
  const tabs = nodesOfChord(state, chordId).filter((n): n is TabNode => n.kind === 'tab');
  const place = placeKey(url);
  const same = place ? tabs.filter((t) => placeKey(t.url) === place) : [];
  const host = siteOf(url);
  const pool = same.length > 0 ? same : host ? tabs.filter((t) => siteOf(t.url) === host) : [];
  // Ties by ID (time-ordered), not by where the nodes happen to sit: their buckets keep no order.
  return pool.sort((a, b) => b.lastActiveAt - a.lastActiveAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0] ?? null;
}

/** The host (and port) a web address is on, without "www.". */
function siteOf(url: string): string | null {
  return placeKey(url)?.split(/[/?]/, 1)[0] ?? null;
}

/** Whether a chord is an antidetect one: its own sign-ins, and a device that isn't this one. */
export const isAntidetect = (chord: Pick<Chord, 'profileId'> | null | undefined): boolean => Boolean(chord && isAntidetectProfile(chord.profileId));

/**
 * Your chords in switcher order, the normal ones first, so the first of them (where what has no chord of its own goes)
 * is never an antidetect one. A private window's own chord is never among them.
 */
export function sortedChords(state: State): Chord[] {
  return Object.values(state.chords)
    .filter((c) => !c.private && !c.agent)
    .sort((a, b) => Number(isAntidetect(a)) - Number(isAntidetect(b)) || (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0));
}

/** The last rank of all your chords, of both modes: a new one goes after it, so no two ever share one. */
export const lastChordRank = (state: State): string | null => sortedChords(state).reduce<string | null>((last, c) => (last === null || c.rank > last ? c.rank : last), null);

/** Your chords of the same mode as this one, in order: none in *Eliminados*. */
export const chordsLike = (state: State, chord: Pick<Chord, 'profileId'> | undefined): Chord[] => sortedChords(state).filter((c) => isAntidetect(c) === isAntidetect(chord) && !isTrashed(state.settings, c));

/**
 * Whose history, archive and downloads a chord's are: an antidetect one's own (its sign-ins' id), kept apart from every
 * other's and never synced; undefined, the ones every normal chord shares.
 */
export const ownRecords = (state: Pick<State, 'chords'>, chordId: ChordId | null | undefined): ProfileId | undefined => {
  const chord = chordId ? state.chords[chordId] : undefined;
  return isAntidetect(chord) ? chord!.profileId : undefined;
};

export const isPrivateWindow = (state: State, windowId: WindowId): boolean => Boolean(state.windows[windowId]?.private);
export const isPrivateChord = (state: State, chordId: ChordId): boolean => Boolean(state.chords[chordId]?.private);
/** An outside agent's chord (S18): in memory only, its tabs shown below your chord's. */
export const isAgentChord = (state: State, chordId: ChordId): boolean => Boolean(state.chords[chordId]?.agent);

/**
 * #592: the chords with a proxy of their own on this computer that sync could carry (never a private window's or an
 * agent's), by id, in order: what this computer's device record says, so the others can tell a chord that has none there.
 */
export const ownProxyChords = (state: State): string[] =>
  Object.values(state.chords)
    .filter((c) => c.proxy && !c.private && !c.agent)
    .map((c) => c.id)
    .sort();
/** The agents' chords, oldest first. */
export const agentChords = (state: State): Chord[] => Object.values(state.chords).filter((c) => c.agent).sort((a, b) => a.createdAt - b.createdAt);

/** The chords a window can see and switch between: a private window only its own, any other those of its mode (normal or antidetect: its chord's). */
export function chordsFor(state: State, windowId: WindowId): Chord[] {
  const win = state.windows[windowId];
  if (win?.private) {
    const own = state.chords[win.activeChordId];
    return own ? [own] : [];
  }
  return chordsLike(state, win ? state.chords[win.activeChordId] : undefined);
}

/** The downloads a window lists: a private window's own, its antidetect space's own, or those of every normal chord. */
export function downloadsFor(state: State, windowId: WindowId): Download[] {
  const win = state.windows[windowId];
  const own = ownRecords(state, win?.activeChordId);
  return Object.values(state.downloads).filter((d) => (win?.private ? d.privateWindow === windowId : !d.privateWindow && d.profileId === own));
}

/**
 * Where ⌘⇧T reopens from in this window: the newest closed tab on its side
 * (a private window's own, or none of any private window's). -1 if none.
 */
export function reopenableIndex(state: State, windowId: WindowId): number {
  const win = state.windows[windowId];
  if (!win) return -1;
  const anti = isAntidetect(state.chords[win.activeChordId]);
  return state.closed.findIndex((c) => (win.private ? c.node.chordId === win.activeChordId : !isPrivateChord(state, c.node.chordId) && isAntidetect(state.chords[c.node.chordId]) === anti));
}

export function activeTabId(state: State, windowId: WindowId): NodeId | null {
  const win = state.windows[windowId];
  if (!win) return null;
  return win.agentTab ?? win.activeTab[win.activeChordId] ?? null;
}

export function activeTab(state: State, windowId: WindowId): TabNode | null {
  const id = activeTabId(state, windowId);
  const node = id ? nodeOf(state, id) : undefined;
  return node?.kind === 'tab' ? node : null;
}

/** Which windows currently show this tab, alone or as a pane of a split (at most one: a tab shows in one window at a time). */
export function windowsShowing(state: State, nodeId: NodeId): WindowId[] {
  return Object.values(state.windows)
    .filter((w) => shownTabs(state, w.id).includes(nodeId))
    .map((w) => w.id);
}

/**
 * Move tab up / down (#562): the window's tab on screen, one place among its siblings in its list (its folder's, or
 * its section's), as the sidebar's keyboard move does (Space, then ↑ ↓). A tab in a split moves with its split, the row
 * it's listed as. Null when there's nothing to move, or it's already first or last.
 */
export function stepOf(state: State, windowId: WindowId, by: 1 | -1): { nodeId: NodeId; section: Section; index: number; parentId: NodeId | null } | null {
  // The tab on screen: an agent's, when the window shows one over its chord (#573 r1, Opus's S1), never your tab hidden
  // behind it. An agent's tab isn't yours to move: nothing.
  const tabId = activeTabId(state, windowId);
  const tab = tabId ? nodeOf(state, tabId) : undefined;
  if (!tab || isAgentChord(state, tab.chordId)) return null;
  const row = splitOf(state, tab.id) ?? tab;
  const siblings = childrenIndex(state, row.chordId)(row.section, row.parentId);
  const at = siblings.findIndex((s) => s.id === row.id);
  const to = at + by;
  if (at < 0 || to < 0 || to >= siblings.length) return null;
  return { nodeId: row.id, section: row.section, index: to, parentId: row.parentId };
}
