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

/* ---------- Platforms ---------- */

export interface PlatformSite {
  title: string;
  url: string;
}
/** What a profile is for: its home offers these, and the first is its start page until you choose another. */
export const PLATFORMS: readonly { id: string; name: string; sites: readonly PlatformSite[] }[] = [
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
    id: 'tiktok',
    name: 'TikTok Ads',
    sites: [
      { title: 'TikTok Ads', url: 'https://ads.tiktok.com/' },
      { title: 'TikTok', url: 'https://www.tiktok.com/' },
      { title: 'TikTok Shop', url: 'https://seller.tiktokglobalshop.com/' },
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
export const platformStart = (id: string | undefined): string | null => platformOf(id)?.sites[0]?.url ?? null;
/** What its home offers. */
export const suggestedSites = (id: string | undefined): readonly PlatformSite[] => [...(platformOf(id)?.sites ?? []), ...CHECK_SITES];
