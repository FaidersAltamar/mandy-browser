/**
 * How you tell the antidetect profiles apart (ARCHITECTURE.md §9, *Identidad*): each one's tag, its state among those
 * you set up, and the platform it's for. No site is told any of it.
 */

/* ---------- Tags ---------- */

export const TAGS = [
  { id: 'social', name: 'Red social' },
  { id: 'warming', name: 'Calentando' },
  { id: 'ads', name: 'Anunciando' },
  { id: 'waiting', name: 'En espera' },
  { id: 'blocked', name: 'Bloqueado' },
  { id: 'other', name: 'Otro' },
] as const;
export type TagId = (typeof TAGS)[number]['id'];
export const MAX_LABEL = 30;

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** One of TAGS', by its id or its name, or your own words as they are; null when there are none. */
export function tagOf(text: string): string | null {
  const own = text.trim().replace(/\s+/g, ' ').slice(0, MAX_LABEL).trim();
  return TAGS.find((t) => t.id === own || plain(t.name) === plain(own))?.id ?? (own || null);
}
export const tagName = (tag: string): string => TAGS.find((t) => t.id === tag)?.name ?? tag;

/** What a tag of your own can be drawn as. */
export const TAG_ICONS = ['none', 'attention', 'ok', 'info', 'user', 'tag'] as const;
export type TagIcon = (typeof TAG_ICONS)[number];
export interface OwnTag {
  name: string;
  icon: TagIcon;
}
export const MAX_TAGS = 100;

/** From anything saved or sent. */
export function cleanTags(value: unknown): OwnTag[] {
  if (!Array.isArray(value)) return [];
  const out: OwnTag[] = [];
  for (const raw of value as unknown[]) {
    const v = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const name = typeof v['name'] === 'string' ? tagOf(v['name']) : null;
    if (!name || TAGS.some((t) => t.id === name) || out.some((t) => t.name === name)) continue;
    out.push({ name, icon: TAG_ICONS.find((i) => i === v['icon']) ?? 'none' });
    if (out.length === MAX_TAGS) break;
  }
  return out;
}

/* ---------- States ---------- */

export const STATE_COLORS = ['gray', 'blue', 'yellow', 'green', 'orange', 'red', 'purple', 'teal'] as const;
export type StateColor = (typeof STATE_COLORS)[number];
export interface ProfileState {
  id: string;
  name: string;
  color: StateColor;
}
export const MAX_STATES = 12;

export const STATE_TEMPLATES: readonly { id: string; name: string; states: readonly (readonly [string, StateColor])[] }[] = [
  {
    id: 'kanban',
    name: 'Kanban',
    states: [
      ['Por hacer', 'gray'],
      ['En curso', 'blue'],
      ['En revisión', 'yellow'],
      ['Hecho', 'green'],
    ],
  },
  {
    id: 'accounts',
    name: 'Gestión de cuentas',
    states: [
      ['Activa', 'green'],
      ['En análisis', 'yellow'],
      ['Restringida', 'orange'],
      ['Bloqueada', 'red'],
      ['En apelación', 'blue'],
    ],
  },
  {
    id: 'warming',
    name: 'Calentamiento de activos',
    states: [
      ['Nuevo', 'gray'],
      ['Calentando', 'yellow'],
      ['Listo', 'blue'],
      ['En uso', 'green'],
      ['Descansando', 'orange'],
    ],
  },
];

/** From anything saved or sent. */
export function cleanStates(value: unknown): ProfileState[] {
  if (!Array.isArray(value)) return [];
  const out: ProfileState[] = [];
  for (const raw of value as unknown[]) {
    const v = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const name = typeof v['name'] === 'string' ? v['name'].trim().slice(0, MAX_LABEL).trim() : '';
    const { id } = v;
    if (!name || typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id) || out.some((s) => s.id === id)) continue;
    out.push({ id, name, color: STATE_COLORS.find((c) => c === v['color']) ?? 'gray' });
    if (out.length === MAX_STATES) break;
  }
  return out;
}

/** A day as it's kept: `2027-01-31`. */
export function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const at = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(value);
}
/** This computer's day. */
export function dayKey(at: number | Date): string {
  const d = new Date(at);
  return [String(d.getFullYear()).padStart(4, '0'), ...[d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0'))].join('-');
}
export const MAX_REMARK = 200;
/** Whether a profile should have left its state by now. One in no state has no day to keep. */
export function dueOf(about: { state?: string; due?: string } | undefined, states: readonly ProfileState[], now: number): 'late' | 'today' | null {
  if (!about?.due || !states.some((s) => s.id === about.state)) return null;
  const today = dayKey(now);
  return about.due < today ? 'late' : about.due === today ? 'today' : null;
}

/* ---------- Notes ---------- */

export interface ProfileNote {
  id: string;
  title: string;
  text: string;
  /** Last written. */
  at: number;
}
export const MAX_NOTES = 4000;
export const MAX_NOTE_TITLE = 80;
export const MAX_NOTE_COUNT = 50;

/** From anything saved or sent. A profile had one, of text alone, before it could have several. */
export function cleanNotes(value: unknown): ProfileNote[] {
  if (typeof value === 'string') return value.trim() ? [{ id: 'first', title: '', text: value.slice(0, MAX_NOTES), at: 0 }] : [];
  if (!Array.isArray(value)) return [];
  const out: ProfileNote[] = [];
  for (const raw of value as unknown[]) {
    const v = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const title = typeof v['title'] === 'string' ? v['title'].trim().slice(0, MAX_NOTE_TITLE) : '';
    const text = typeof v['text'] === 'string' ? v['text'].slice(0, MAX_NOTES) : '';
    const { id, at } = v;
    if ((!title && !text.trim()) || typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id) || out.some((n) => n.id === id)) continue;
    out.push({ id, title, text, at: typeof at === 'number' && Number.isFinite(at) ? at : 0 });
    if (out.length === MAX_NOTE_COUNT) break;
  }
  return out;
}
/** What a list shows of it, in one line. */
export const noteLine = (note: ProfileNote | undefined): string => note?.title || (note?.text.trim().split('\n')[0] ?? '');

/* ---------- Platforms ---------- */

export interface PlatformSite {
  title: string;
  url: string;
}
/** What a profile is for: its home offers these, and the first is its start page until you choose another. */
export const PLATFORMS: readonly { id: string; name: string; sites: readonly PlatformSite[] }[] = [
  {
    id: 'tiktok',
    name: 'TikTok Ads',
    sites: [
      { title: 'TikTok Ads', url: 'https://ads.tiktok.com/' },
      { title: 'TikTok', url: 'https://www.tiktok.com/' },
      { title: 'TikTok Shop', url: 'https://seller.tiktokglobalshop.com/' },
    ],
  },
  {
    id: 'meta',
    name: 'Meta Ads',
    sites: [
      { title: 'Facebook', url: 'https://www.facebook.com/' },
      { title: 'Calidad', url: 'https://www.facebook.com/accountquality' },
      { title: 'Anuncios', url: 'https://www.facebook.com/adsmanager/manage/campaigns' },
      { title: 'Business', url: 'https://business.facebook.com/select' },
      { title: 'Marketplace', url: 'https://www.facebook.com/marketplace/' },
      { title: 'Instagram', url: 'https://www.instagram.com/' },
    ],
  },
  {
    id: 'google',
    name: 'Google Ads',
    sites: [
      { title: 'Google Ads', url: 'https://ads.google.com/' },
      { title: 'Gmail', url: 'https://mail.google.com/' },
      { title: 'Analytics', url: 'https://analytics.google.com/' },
      { title: 'Merchant', url: 'https://merchants.google.com/' },
      { title: 'YouTube', url: 'https://www.youtube.com/' },
    ],
  },
  {
    id: 'x',
    name: 'X Ads',
    sites: [
      { title: 'X Ads', url: 'https://ads.x.com/' },
      { title: 'X', url: 'https://x.com/' },
    ],
  },
  { id: 'kwai', name: 'Kwai for Business', sites: [{ title: 'Kwai for Business', url: 'https://business.kwai.com/' }] },
];
/** Any profile's: what a site can tell of it. */
export const CHECK_SITES: readonly PlatformSite[] = [
  { title: 'Iphey', url: 'https://iphey.com/' },
  { title: 'Pixelscan', url: 'https://pixelscan.net/' },
];
export const platformOf = (id: string | undefined) => PLATFORMS.find((p) => p.id === id) ?? null;
/** What its home offers. */
export const suggestedSites = (id: string | undefined): readonly PlatformSite[] => [...(platformOf(id)?.sites ?? []), ...CHECK_SITES];
