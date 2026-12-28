/**
 * What the antidetect version has of its own, whatever the profile (ARCHITECTURE.md §9, *Identidad*): its window's
 * bars, its panel, what every profile's pages are kept from loading, and which of Mandy's actions it doesn't have.
 */
import type { ActionId } from '../shortcuts';
import { cleanEvery, cleanFolders, type EveryFavorite, type FavoriteFolder } from './favorites';
import { cleanLooks, type SiteLook } from './site-look';
import { cleanStates, cleanTags, type OwnTag, type ProfileState } from './labels';

export const MEDIA_LIMITS = ['none', 'video', 'all'] as const;
/** `video`: videos and sound don't load; `all`: images neither. For a proxy or a phone that's paid by the megabyte. */
export type MediaLimit = (typeof MEDIA_LIMITS)[number];

/** How the panel lists the profiles. */
export const PROFILE_ORDERS = ['mine', 'newest', 'oldest', 'az', 'za', 'tag', 'state'] as const;
export type ProfileOrder = (typeof PROFILE_ORDERS)[number];
/** What the panel lists them under. */
export const PROFILE_VIEWS = ['groups', 'states', 'tags'] as const;
export type ProfileView = (typeof PROFILE_VIEWS)[number];
export const MAX_GROUPS = 500;

export interface AntidetectOptions {
  favoritesBar: boolean;
  /** Each profile's note under its name in the panel. */
  notes: boolean;
  /** Pointing at a profile in the panel shows its card, beside it. */
  card: boolean;
  /** The panel's order can't be changed by dragging. */
  locked: boolean;
  media: MediaLimit;
  /** Sites no profile opens, by host: each with its subdomains. */
  blocked: string[];
  order: ProfileOrder;
  view: ProfileView;
  /** The groups you made: one stays with no profile in it. */
  groups: string[];
  /** Every profile's favorites, and the folders of the bar (favorites.ts). */
  every: EveryFavorite[];
  folders: FavoriteFolder[];
  /** How sites are shown, by host (site-look.ts). */
  looks: Record<string, SiteLook>;
  /** The states a profile can be in (labels.ts): none, until you set them up. */
  states: ProfileState[];
  /** The tags you made (labels.ts): one stays with no profile that has it. */
  tags: OwnTag[];
  /** The groups shown closed in the panel, by name. */
  folded: string[];
}

export const DEFAULT_ANTIDETECT_OPTIONS: AntidetectOptions = { favoritesBar: true, notes: false, card: true, locked: false, media: 'none', blocked: [], order: 'mine', view: 'groups', groups: [], every: [], folders: [], looks: {}, states: [], tags: [], folded: [] };
export const MAX_BLOCKED = 500;

const HOST = /^(?=.{1,253}$)([a-z\d]([a-z\d-]*[a-z\d])?\.)+[a-z\d-]{2,}$/;
/** "https://www.Sitio.com/x" is sitio.com; null when it names no site. */
export function blockedHost(text: string): string | null {
  const host = text
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, '')
    .replace(/[/?#:].*$/, '')
    .replace(/^(www|\*)\./, '');
  return HOST.test(host) ? host : null;
}

const names = (value: unknown): string[] => (Array.isArray(value) ? [...new Set(value.filter((g): g is string => typeof g === 'string' && g.trim() !== '' && g.length <= 100))].slice(0, MAX_GROUPS) : []);

/** From anything saved or sent. */
export function cleanOptions(value: unknown): AntidetectOptions {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const base = DEFAULT_ANTIDETECT_OPTIONS;
  const flag = (key: 'favoritesBar' | 'notes' | 'card' | 'locked') => (typeof v[key] === 'boolean' ? v[key] : base[key]);
  const blocked = Array.isArray(v['blocked']) ? v['blocked'].map((h) => (typeof h === 'string' ? blockedHost(h) : null)).filter((h) => h !== null) : [];
  return {
    favoritesBar: flag('favoritesBar'),
    notes: flag('notes'),
    card: flag('card'),
    locked: flag('locked'),
    media: MEDIA_LIMITS.find((m) => m === v['media']) ?? base.media,
    blocked: [...new Set(blocked)].slice(0, MAX_BLOCKED),
    order: PROFILE_ORDERS.find((o) => o === v['order']) ?? base.order,
    view: PROFILE_VIEWS.find((w) => w === v['view']) ?? base.view,
    groups: names(v['groups']),
    every: cleanEvery(v['every']),
    folders: cleanFolders(v['folders']),
    looks: cleanLooks(v['looks']),
    states: cleanStates(v['states']),
    tags: cleanTags(v['tags']),
    folded: names(v['folded']),
  };
}

/** The window's rows over the page, in UI units: the tabs, the address, and the favorites when they show. Main and the shell both go by it. */
export const ANTIDETECT_ROW = 40;
export const ANTIDETECT_FAVORITES_ROW = 32;
export const antidetectTop = (options: AntidetectOptions): number => 2 * ANTIDETECT_ROW + (options.favoritesBar ? ANTIDETECT_FAVORITES_ROW : 0);

/** The normal version's own: in an antidetect window their keys do nothing, and no menu or list has them. */
export const NORMAL_ONLY: ReadonlySet<ActionId> = new Set<ActionId>([
  'assistant.toggle',
  'agents.share',
  'app.agentActivity',
  'app.scheduledTasks',
  'window.newPrivate',
  'folder.new',
  'folder.live',
  'today.clear',
  'today.tidy',
  'tabs.all',
  'split.with',
  'chord.separateSignIns',
  'page.tools',
  'page.point',
  'page.watch',
  'page.listen',
  'page.qr',
  'page.installApp',
  'effects.open',
  'effects.site',
  'effects.everywhere',
  'effects.hide',
  'data.exportBookmarks',
]);
