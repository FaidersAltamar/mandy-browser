/**
 * Mandy's extension store (chord://home#extensiones): what the Chrome Web Store lists, read from its own pages (the
 * data each page carries for itself), with no cookies of yours. Installing goes through extensions/index.ts, which
 * downloads from the store's update service, checks the package's signatures and asks you first.
 *
 * Pages are untrusted: only what's read field by field, as strings and numbers, comes out; images only from Google's
 * image host, through chord://home/store-image/ (the home page loads nothing from the web itself).
 */
import type { StoreDetail, StoreItem } from '@chord/ipc';

const STORE = 'https://chromewebstore.google.com';
const IMAGE_HOST = 'lh3.googleusercontent.com';
export const STORE_IMAGE_PREFIX = 'chord://home/store-image/';
const PAGE_MAX_BYTES = 6 * 1024 * 1024;
const IMAGE_MAX_BYTES = 4 * 1024 * 1024;
const CACHE_MS = 15 * 60_000;
const CACHE_MAX = 60;
const ID = /^[a-p]{32}$/;

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** An image of the store's, as the home page loads it: `size` is Google's (`s128`, `w1280-h800`). */
export function storeImage(src: unknown, size: string): string | null {
  if (typeof src !== 'string') return null;
  try {
    const url = new URL(src);
    if (url.protocol !== 'https:' || url.hostname !== IMAGE_HOST) return null;
    const sized = `${url.origin}${url.pathname.replace(/=[\w-]*$/, '')}=${size}`;
    return STORE_IMAGE_PREFIX + Buffer.from(sized).toString('base64url');
  } catch {
    return null;
  }
}

/** The image a chord://home/store-image/ address stands for, or null if it isn't one of Google's. */
export function imageSource(chordUrl: string): string | null {
  if (!chordUrl.startsWith(STORE_IMAGE_PREFIX)) return null;
  try {
    const url = new URL(Buffer.from(chordUrl.slice(STORE_IMAGE_PREFIX.length), 'base64url').toString('utf8'));
    return url.protocol === 'https:' && url.hostname === IMAGE_HOST ? url.href : null;
  } catch {
    return null;
  }
}

/** The data a store page carries for itself (`AF_initDataCallback({key: 'ds:1', …, data: […]})`). */
export function pageData(html: string): unknown[] {
  const out: unknown[] = [];
  for (const m of html.matchAll(/AF_initDataCallback\(\{key: '[^']*', hash: '[^']*', data:([\s\S]*?), sideChannel: \{\}\}\);<\/script>/g)) {
    try {
      out.push(JSON.parse(m[1]!));
    } catch {
      // One that isn't JSON: the others still are.
    }
  }
  return out;
}

const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.slice(0, max) : '');
const count = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value) : 0);

/** An extension as the store's lists carry it: `[id, icon, name, rating, ratings, banner, summary, site, …]`. */
const isItem = (a: unknown): a is unknown[] => Array.isArray(a) && typeof a[0] === 'string' && ID.test(a[0]) && typeof a[2] === 'string';

function itemOf(a: unknown[], installed: (id: string) => boolean): StoreItem {
  const id = a[0] as string;
  const rating = typeof a[3] === 'number' && a[3] > 0 ? Math.round(a[3] * 10) / 10 : null;
  const category = Array.isArray(a[11]) && typeof a[11][0] === 'string' ? a[11][0].slice(0, 60) : null;
  return {
    id,
    name: text(a[2], 120),
    icon: storeImage(a[1], 's128'),
    rating,
    ratings: count(a[4]),
    users: count(a[14]),
    summary: text(a[6], 300),
    category,
    installed: installed(id),
  };
}

/** Every extension a page lists, in its order, once each. */
export function itemsIn(data: unknown[], installed: (id: string) => boolean): StoreItem[] {
  const seen = new Map<string, StoreItem>();
  const walk = (a: unknown, depth: number) => {
    if (!Array.isArray(a) || depth > 40) return;
    if (isItem(a)) {
      if (!seen.has(a[0] as string)) seen.set(a[0] as string, itemOf(a, installed));
      return;
    }
    for (const x of a) walk(x, depth + 1);
  };
  walk(data, 0);
  return [...seen.values()];
}

/** What a manifest's permissions let it do, in words (the real question comes when you install). */
export function permissionWords(manifestText: unknown): string[] {
  if (typeof manifestText !== 'string') return [];
  let manifest: Record<string, unknown>;
  try {
    manifest = JSON.parse(manifestText.replace(/^\uFEFF/, '')) as Record<string, unknown>;
  } catch {
    return [];
  }
  const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  const permissions = [...list(manifest['permissions']), ...list(manifest['optional_permissions'])];
  const scripts = Array.isArray(manifest['content_scripts']) ? (manifest['content_scripts'] as { matches?: unknown }[]).flatMap((c) => list(c?.matches)) : [];
  const hosts = new Set([...list(manifest['host_permissions']), ...permissions.filter((p) => p.includes('://') || p === '<all_urls>'), ...scripts]);
  const words: string[] = [];
  const everywhere = [...hosts].some((h) => h === '<all_urls>' || /^(\*|https?):\/\/\*\/\*$/.test(h));
  if (everywhere) words.push('Leer y cambiar tus datos en todos los sitios web');
  else if (hosts.size > 0) words.push(hosts.size === 1 ? 'Leer y cambiar tus datos en un sitio' : `Leer y cambiar tus datos en ${hosts.size} sitios`);
  const NAMED: Record<string, string> = {
    tabs: 'Ver tus pestañas y su historial',
    history: 'Leer y cambiar tu historial',
    bookmarks: 'Leer y cambiar tus marcadores',
    cookies: 'Leer y cambiar cookies',
    downloads: 'Gestionar tus descargas',
    clipboardRead: 'Leer lo que copias',
    clipboardWrite: 'Cambiar lo que copias',
    notifications: 'Mostrarte notificaciones',
    geolocation: 'Saber tu ubicación',
    management: 'Gestionar tus extensiones',
    webRequest: 'Ver y bloquear lo que cargan las páginas',
    declarativeNetRequest: 'Bloquear contenido en las páginas',
    declarativeNetRequestWithHostAccess: 'Bloquear contenido en las páginas',
    nativeMessaging: 'Hablar con apps de tu computadora',
    privacy: 'Cambiar ajustes de privacidad',
    proxy: 'Controlar el proxy',
    debugger: 'Usar el depurador en las páginas',
    desktopCapture: 'Capturar tu pantalla',
    tabCapture: 'Capturar lo que muestra una pestaña',
    scripting: 'Ejecutar código en las páginas',
    sidePanel: 'Abrir un panel lateral',
    contextMenus: 'Añadir opciones al menú contextual',
    identity: 'Conocer tu identidad de Google',
    topSites: 'Ver los sitios que más visitas',
    sessions: 'Ver las pestañas que cerraste',
    pageCapture: 'Guardar páginas',
    unlimitedStorage: 'Guardar muchos datos en tu computadora',
  };
  for (const p of new Set(permissions)) {
    const word = NAMED[p];
    if (word && !words.includes(word)) words.push(word);
  }
  return words;
}

/** One extension's page: its item, then screenshots, description, developer, version, update, size, languages, related. */
export function detailIn(data: unknown[], id: string, installed: (id: string) => boolean): StoreDetail | null {
  let found: unknown[] | null = null;
  const walk = (a: unknown, depth: number) => {
    if (found || !Array.isArray(a) || depth > 30) return;
    if (isItem(a[0]) && (a[0] as unknown[])[0] === id && a.length > 10) {
      found = a;
      return;
    }
    for (const x of a) walk(x, depth + 1);
  };
  walk(data, 0);
  if (!found) return null;
  const d = found as unknown[];
  const item = d[0] as unknown[];
  const developer = Array.isArray(d[10]) ? text(d[10][7], 120) || text(d[10][5], 120) || null : null;
  const updated = Array.isArray(d[14]) && typeof d[14][0] === 'number' ? d[14][0] * 1000 : null;
  const website = text(item[7], 300);
  return {
    ...itemOf(item, installed),
    description: text(d[6], 12_000),
    banner: storeImage(item[16] ?? item[5], 'w1280-h400'),
    screenshots: (Array.isArray(d[5]) ? d[5] : [])
      .map((s) => (Array.isArray(s) ? storeImage(s[1], 'w1280-h800') : null))
      .filter((s): s is string => s !== null)
      .slice(0, 8),
    developer,
    website: /^https?:\/\//i.test(website) ? website : null,
    version: text(d[13], 40) || null,
    updated,
    size: text(d[15], 20) || null,
    languages: Array.isArray(d[16]) ? d[16].filter((l): l is string => typeof l === 'string').slice(0, 60) : [],
    permissions: permissionWords(item[18]),
    related: (Array.isArray(d[22]) ? d[22] : [])
      .filter(isItem)
      .map((a) => itemOf(a, installed))
      .slice(0, 8),
  };
}

export interface ExtensionStoreOptions {
  /** The default session's fetch, through its proxy (as the update service's). */
  fetch: Fetch;
}

export class ExtensionStore {
  private readonly cache = new Map<string, { at: number; html: Promise<string> }>();

  constructor(private readonly options: ExtensionStoreOptions) {}

  /** `installed`: whether the asking page's profile has it. */
  async list(query: string, category: string | null, installed: (id: string) => boolean): Promise<StoreItem[]> {
    const q = query.trim();
    const path = q ? `/search/${encodeURIComponent(q)}` : category ? `/category/extensions/${category}` : '/';
    return itemsIn(pageData(await this.page(path)), installed).slice(0, 60);
  }

  async detail(id: string, installed: (id: string) => boolean): Promise<StoreDetail | null> {
    if (!ID.test(id)) return null;
    return detailIn(pageData(await this.page(`/detail/${id}`)), id, installed);
  }

  /** An image of the store's, for chord://home/store-image/. */
  async image(chordUrl: string): Promise<Response> {
    const src = imageSource(chordUrl);
    if (!src) return new Response('Not found', { status: 404 });
    try {
      const response = await this.options.fetch(src, { credentials: 'omit', signal: AbortSignal.timeout(20_000) });
      const type = response.headers.get('content-type') ?? '';
      if (!response.ok || !type.startsWith('image/')) return new Response('Not found', { status: 404 });
      const body = await response.arrayBuffer();
      if (body.byteLength > IMAGE_MAX_BYTES) return new Response('Too large', { status: 413 });
      return new Response(body, { status: 200, headers: { 'Content-Type': type, 'Cache-Control': 'max-age=86400' } });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  }

  private page(path: string): Promise<string> {
    const now = Date.now();
    const hit = this.cache.get(path);
    if (hit && now - hit.at < CACHE_MS) return hit.html;
    const html = this.fetchPage(path);
    this.cache.set(path, { at: now, html });
    html.catch(() => this.cache.delete(path));
    if (this.cache.size > CACHE_MAX) this.cache.delete(this.cache.keys().next().value!);
    return html;
  }

  private async fetchPage(path: string): Promise<string> {
    const response = await this.options.fetch(`${STORE}${path}?hl=es`, {
      credentials: 'omit',
      headers: { 'Accept-Language': 'es-419,es;q=0.9,en;q=0.7' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error(`Chrome Web Store no respondió (${response.status})`);
    const body = await response.arrayBuffer();
    if (body.byteLength > PAGE_MAX_BYTES) throw new Error('La página de la tienda es demasiado grande');
    return new TextDecoder().decode(body);
  }
}
