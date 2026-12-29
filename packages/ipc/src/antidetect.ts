/**
 * The antidetect mode's part of the IPC contract (ARCHITECTURE.md §9, *Identidad*): its own pages only. Their requests can
 * carry a proxy's password or a session's cookies, so main never describes a bad one (ipc.ts, SECRET_CHANNELS).
 */
import {
  cleanProxy,
  FINGERPRINT_VECTORS,
  MAX_BLOCKED,
  MEDIA_LIMITS,
  MAX_GROUP,
  MAX_GROUPS,
  MAX_FOLDER_NAME,
  MAX_FOLDERS,
  MAX_LABEL,
  MAX_MEDIA,
  MAX_NOTE_COUNT,
  MAX_NOTE_TITLE,
  MAX_PORTS,
  MAX_REMARK,
  PROFILE_VIEWS,
  SITE_MODES,
  MAX_NOTES,
  MAX_NEW_SPACES,
  MAX_STATES,
  PROFILE_ORDERS,
  STATE_COLORS,
  TAG_ICONS,
  MAX_TAGS,
  PET_IDS,
  PROXY_LOGIN_MAX,
  type Host,
  type Identity,
  type IdentitySettings,
  type PetId,
  type Place,
  type ProxyLogin,
  type ProxySettings,
  type ResolvedIdentity,
} from '@chord/core';
import { z } from 'zod';

const count = z.number().int().min(0).max(MAX_MEDIA);
const Every = z.array(z.strictObject({ id: z.string().max(64), url: z.string().max(4000), title: z.string().max(200) })).max(100);
const Folders = z.array(z.strictObject({ id: z.string().max(64), name: z.string().max(MAX_FOLDER_NAME), chordId: z.string().max(100).nullable(), items: z.array(z.string().max(64)).max(200) })).max(MAX_FOLDERS);
const Looks = z.record(z.string().min(1).max(253), z.strictObject({ mode: z.enum(SITE_MODES), brightness: z.number(), contrast: z.number(), sepia: z.number() }));

/** Its shape only; core's cleanIdentitySettings settles the values, and drops what it can't read. */
const IdentitySchema = z.strictObject({
  on: z.boolean(),
  preset: z.string().max(60),
  seed: z.string().max(32),
  vectors: z.array(z.enum(FINGERPRINT_VECTORS)).max(FINGERPRINT_VECTORS.length),
  values: z
    .strictObject({
      cores: z.number().optional(),
      memory: z.number().optional(),
      screen: z.strictObject({ width: z.number(), height: z.number() }).optional(),
      gpu: z.string().max(80).optional(),
      timezone: z.string().max(64).optional(),
      languages: z.array(z.string().max(20)).max(8).optional(),
      location: z.strictObject({ latitude: z.number(), longitude: z.number() }).optional(),
      media: z.union([z.literal('real'), z.strictObject({ cameras: count, microphones: count, speakers: count })]).optional(),
      rects: z.literal('noise').optional(),
      webrtc: z.literal('off').optional(),
      ports: z.union([z.literal('open'), z.array(z.number()).max(MAX_PORTS)]).optional(),
      dnt: z.literal(true).optional(),
      mute: z.literal(true).optional(),
    })
    .optional(),
  about: z
    .strictObject({
      group: z.string().max(MAX_GROUP).optional(),
      notes: z.array(z.strictObject({ id: z.string().max(64), title: z.string().max(MAX_NOTE_TITLE), text: z.string().max(MAX_NOTES), at: z.number() })).max(MAX_NOTE_COUNT).optional(),
      start: z.string().max(2000).optional(),
      tag: z.string().max(MAX_LABEL).optional(),
      state: z.string().max(64).optional(),
      since: z.number().optional(),
      due: z.string().max(10).optional(),
      remark: z.string().max(MAX_REMARK).optional(),
      platform: z.string().max(20).optional(),
      pet: z.enum(PET_IDS).optional(),
      pinned: z.boolean().optional(),
      trashed: z.number().optional(),
    })
    .optional(),
});
export const IdentitySettingsSchema = z.strictObject({
  every: IdentitySchema,
  chords: z.record(z.string().min(1).max(100), IdentitySchema),
  options: z
    .strictObject({
      favoritesBar: z.boolean(),
      notes: z.boolean(),
      card: z.boolean(),
      locked: z.boolean(),
      media: z.enum(MEDIA_LIMITS),
      blocked: z.array(z.string().max(300)).max(MAX_BLOCKED),
      order: z.enum(PROFILE_ORDERS),
      view: z.enum(PROFILE_VIEWS),
      groups: z.array(z.string().max(100)).max(MAX_GROUPS),
      every: Every,
      folders: Folders,
      looks: Looks,
      states: z.array(z.strictObject({ id: z.string().max(64), name: z.string().max(MAX_LABEL), color: z.enum(STATE_COLORS) })).max(MAX_STATES),
      tags: z.array(z.strictObject({ name: z.string().max(MAX_LABEL), icon: z.enum(TAG_ICONS) })).max(MAX_TAGS),
      folded: z.array(z.string().max(100)).max(500),
    })
    .optional(),
});

const id = z.string().min(1).max(64);
/** A proxy as core cleans it: one it can't read is refused, never left out. */
const Proxy = z.custom<ProxySettings>((value) => cleanProxy(value) !== null);
const Login = z.strictObject({ username: z.string().min(1).max(PROXY_LOGIN_MAX), password: z.string().max(PROXY_LOGIN_MAX) });
/** A cookie file's bytes: more than a request's text may be. */
export const MAX_COOKIE_BYTES = 8 * 1024 * 1024;
const Cookies = z.custom<Uint8Array>((value) => value instanceof Uint8Array && value.byteLength <= MAX_COOKIE_BYTES);

const NewSpaceSchema = z.strictObject({
  name: z.string().max(64),
  /** One of ANTIDETECT_COLORS (Settings' wizard). */
  color: z.string().max(20),
  identity: IdentitySchema,
  proxy: Proxy.nullable(),
  login: Login.nullable(),
  /** One of *Gestionar proxies*, by id, instead of `proxy` and `login`. */
  saved: z.string().min(1).max(64).nullable(),
  cookies: Cookies.nullable(),
});
export type NewSpaceRequest = z.infer<typeof NewSpaceSchema>;

/** Cookies set and left out; null when the file is neither JSON nor cookies.txt. */
export type CookiesResult = { added: number; skipped: number } | null;
/** `unread`: how many brought cookies that couldn't be read. */
export type CreateSpacesResult = { ids: string[]; cookies: CookiesResult; unread: number; problem: string | null };
export type ProxyTest = { ok: true; place: Place | null; ms: number } | { ok: false; message: string };

/** An antidetect space as its editor shows it: what a page made now would be told. */
export interface AntidetectView {
  device: ResolvedIdentity;
  host: Host;
  /** What this computer says itself, where nothing is changed. */
  own: { timezone: string; languages: string[] };
  /** Where it goes out by, once asked; null before that, with no proxy, or when it couldn't be told. */
  place: Place | null;
  /** Why it couldn't be told, the last time it was asked. */
  problem: string | null;
  /** The user saved for its proxy. Never the password. */
  username: string | null;
  /** The host its proxy's IP is changed at, if it has an address for it. Never the address: it has your key in it. */
  changesAt: string | null;
}

/** A proxy kept by name, to give to any profile. Never its password. */
export interface SavedProxy {
  id: string;
  name: string;
  proxy: ProxySettings;
  username: string | null;
  /** As a profile's (AntidetectView). */
  changesAt: string | null;
  /** The profiles that go out by it, by id. */
  usedBy: string[];
}
const Id = z.string().min(1).max(64);
/** Where a proxy's IP is changed; null takes it away, left out it stays. */
const ChangeUrl = z.string().max(2000).regex(/^https?:\/\/\S+$/i).nullable().optional();
const KeptProxy = z.strictObject({
  /** One that's there: changed, and the profiles that go out by it with it. */
  id: Id.nullable(),
  name: z.string().max(80),
  proxy: Proxy,
  login: z.union([Login, z.literal('keep')]).nullable(),
  changeUrl: ChangeUrl,
});
export type KeptProxyRequest = z.infer<typeof KeptProxy>;

/** Something done to a profile, as *Historial de actividad* lists it. */
export interface AntidetectEvent {
  at: number;
  /** Null: it isn't one profile's (a saved proxy). */
  chordId: string | null;
  /** Its name then. */
  name: string;
  what: string;
}

/** A page a profile has been to. */
export interface VisitedPage {
  url: string;
  title: string;
  at: number;
}

/** A native menu the panel asks for. One with no id and no submenu is a line. */
export interface PanelMenuItem {
  id?: string;
  label?: string;
  checked?: boolean;
  enabled?: boolean;
  submenu?: PanelMenuItem[];
}
const MenuItem: z.ZodType<PanelMenuItem, PanelMenuItem> = z.lazy(() =>
  z.strictObject({ id: z.string().max(200).optional(), label: z.string().max(200).optional(), checked: z.boolean().optional(), enabled: z.boolean().optional(), submenu: z.array(MenuItem).max(600).optional() }),
);

/** What the panel changes of its profiles; null takes it away. */
const label = (max: number) => z.string().max(max).nullable().optional();
/** The panel's own commands, in the shell's table. */
export const antidetectCommands = [
  z.object({
    t: z.literal('antidetect.options'),
    options: z.strictObject({
      favoritesBar: z.boolean().optional(),
      notes: z.boolean().optional(),
      locked: z.boolean().optional(),
      order: z.enum(PROFILE_ORDERS).optional(),
      view: z.enum(PROFILE_VIEWS).optional(),
      every: Every.optional(),
      folders: Folders.optional(),
      looks: Looks.optional(),
      folded: z.array(z.string().max(100)).max(500).optional(),
      groups: z.array(z.string().max(100)).max(MAX_GROUPS).optional(),
    }),
  }),
  z.object({ t: z.literal('antidetect.about'), chordIds: z.array(z.string().min(1).max(64)).max(2000), about: z.strictObject({ group: label(MAX_GROUP), tag: label(MAX_LABEL), state: label(64), due: label(10), remark: label(MAX_REMARK), pinned: z.boolean().nullable().optional() }) }),
  z.object({ t: z.literal('antidetect.group'), from: z.string().max(100).nullable(), to: z.string().max(100).nullable() }),
  z.object({ t: z.literal('antidetect.favorite'), chordId: z.string().min(1).max(64), favorite: z.strictObject({ id: z.string().min(1).max(64), url: z.string().max(4000), title: z.string().max(200), folder: z.string().max(64).nullable(), every: z.boolean() }) }),
  z.object({ t: z.literal('antidetect.unfavorite'), ids: z.array(z.string().min(1).max(64)).max(200) }),
  z.object({ t: z.literal('antidetect.rename'), names: z.record(z.string().min(1).max(64), z.string().max(64)) }),
] as const;
export type AntidetectCommand = z.infer<(typeof antidetectCommands)[number]>;

/**
 * What the antidetect version shows inside its window, over the page (main/antidetect/pages.ts): a page of its own
 * (`page`), one that leaves the panel in use (`beside`), a box over the window (`dialog`), a drawer at the right
 * (`drawer`), or a profile's card by the panel (`card`). `view` names it: `proxies`, `new`, a profile's `<id>/<page>`…
 */
export type PagesPlace = 'page' | 'beside' | 'dialog' | 'drawer' | 'card';
export interface PageShown {
  /** Another each time something is shown. */
  n: number;
  view: string;
  place: PagesPlace;
  /** The profiles it's about, when it's about some; or what else its box is told: a group, a favorite, a site. */
  ids: string[];
  /** The page a box or a drawer is over, still seen: how far into the view it starts. */
  under: { n: number; view: string; x: number; y: number } | null;
}
/** The page in place of the tabs, as the window's bars say it. Null: the tabs. */
export interface PagesBar {
  view: string;
  place: 'page' | 'beside';
  forward: boolean;
}
const View = z.string().regex(/^[\w-]{1,100}(\/[a-z]{1,20})?$/);

/** Taken whole by the table in index.ts. */
export const antidetectChannels = {
  'antidetect:create': {
    roles: ['internal'],
    request: z.strictObject({ spaces: z.array(NewSpaceSchema).min(1).max(MAX_NEW_SPACES) }),
    response: z.custom<CreateSpacesResult>(),
    maxBinaryBytes: MAX_COOKIE_BYTES,
  },
  'antidetect:test': { roles: ['internal'], request: z.strictObject({ proxy: Proxy, login: Login.nullable() }), response: z.custom<ProxyTest>() },
  /** `check`: asks again where the space goes out by. */
  'antidetect:view': { roles: ['internal'], request: z.strictObject({ chordId: id, check: z.boolean() }), response: z.custom<AntidetectView | null>() },
  /** `keep`: the login it has, while its proxy's address is the same. */
  'antidetect:proxy': { roles: ['internal'], request: z.strictObject({ chordId: id, proxy: Proxy.nullable(), login: z.union([Login, z.literal('keep')]).nullable(), changeUrl: ChangeUrl }), response: z.void() },
  /** Another IP, asked of its proxy's seller; and where it goes out by then. */
  'antidetect:changeIp': { roles: ['internal'], request: z.strictObject({ chordId: id }), response: z.strictObject({ problem: z.string().nullable(), place: z.custom<Place | null>() }) },
  /** One of the panel's commands, from one of the version's own pages. */
  'antidetect:edit': { roles: ['internal'], request: z.strictObject({ command: z.discriminatedUnion('t', antidetectCommands) }), response: z.void() },
  /** These pages, out of its history. */
  'antidetect:forgetPages': { roles: ['internal'], request: z.strictObject({ chordId: id, urls: z.array(z.string().max(10_000)).min(1).max(1000) }), response: z.void() },
  /** The space's own name and color. */
  'antidetect:look': { roles: ['internal'], request: z.strictObject({ chordId: id, name: z.string().max(64).optional(), color: z.string().max(20).optional() }), response: z.void() },
  /** The window goes to the space. */
  'antidetect:open': { roles: ['internal'], request: z.strictObject({ chordId: id }), response: z.void() },
  'antidetect:delete': { roles: ['internal', 'shell'], request: z.strictObject({ chordId: id }), response: z.void() },
  /** To a file you choose; how many, or null when you didn't choose one. */
  'antidetect:export': { roles: ['internal'], request: z.strictObject({ chordId: id }), response: z.number().nullable() },
  /** `all`: cookies and what sites keep; `cache`: what loads again by itself. */
  'antidetect:clear': { roles: ['internal'], request: z.strictObject({ chordId: id, what: z.enum(['all', 'cache']) }), response: z.void() },
  'antidetect:proxies': { roles: ['internal'], request: z.void(), response: z.custom<SavedProxy[]>() },
  'antidetect:keepProxies': { roles: ['internal'], request: z.strictObject({ proxies: z.array(KeptProxy).min(1).max(500) }), response: z.strictObject({ problem: z.string().nullable() }) },
  'antidetect:forgetProxies': { roles: ['internal'], request: z.strictObject({ ids: z.array(Id).max(1000) }), response: z.void() },
  /** The profile goes out by a saved one, with its login. */
  'antidetect:useProxy': { roles: ['internal'], request: z.strictObject({ chordId: id, proxyId: Id }), response: z.void() },
  'antidetect:testSaved': { roles: ['internal'], request: z.strictObject({ id: Id }), response: z.custom<ProxyTest>() },
  'antidetect:activity': { roles: ['internal'], request: z.void(), response: z.custom<AntidetectEvent[]>() },
  'antidetect:clearActivity': { roles: ['internal'], request: z.void(), response: z.void() },
  /** A new profile like it, with another device's seed and no cookies. */
  'antidetect:duplicate': { roles: ['internal'], request: z.strictObject({ chordId: id }), response: z.void() },
  /** Their pages close, their tabs stay. */
  'antidetect:pause': { roles: ['internal', 'shell'], request: z.strictObject({ chordIds: z.array(id).max(2000) }), response: z.void() },
  'antidetect:trash': { roles: ['internal', 'shell'], request: z.strictObject({ chordIds: z.array(id).max(2000), trashed: z.boolean() }), response: z.void() },
  /** A profile made at once, as every new one is, and the window goes to it; `settings`: and to its settings. `look`: first run's, where you name it (empty: numbered). */
  'antidetect:quick': { roles: ['shell'], request: z.strictObject({ settings: z.boolean(), group: z.string().max(MAX_GROUP).optional(), look: z.strictObject({ name: z.string().max(64), color: z.string().max(20), pet: z.enum(PET_IDS) }).optional() }), response: z.void() },
  'antidetect:rename': { roles: ['internal'], request: z.strictObject({ names: z.record(id, z.string().max(64)) }), response: z.void() },
  /** Shows one of the version's pages in the window that asks. */
  'antidetect:show': { roles: ['shell', 'internal'], request: z.strictObject({ view: View, ids: z.array(z.string().min(1).max(4000)).max(2000) }), response: z.void() },
  /** What's in front goes: a box, a drawer, or the page. */
  'antidetect:hide': { roles: ['shell', 'internal'], request: z.void(), response: z.void() },
  'antidetect:go': { roles: ['shell'], request: z.strictObject({ forward: z.boolean() }), response: z.void() },
  /** The pointer is on a profile in the panel, this far down the window; null as it leaves. */
  'antidetect:point': { roles: ['shell'], request: z.strictObject({ chordId: id, top: z.number() }).nullable(), response: z.void() },
  'antidetect:shown': { roles: ['internal'], request: z.void(), response: z.custom<PageShown | null>() },
  /** It has been drawn; `height`: the card's. */
  'antidetect:ready': { roles: ['internal'], request: z.strictObject({ n: z.number(), height: z.number() }), response: z.void() },
  /** The pointer is on the profile's card, or left it. */
  'antidetect:over': { roles: ['internal'], request: z.strictObject({ over: z.boolean(), keep: z.boolean().optional() }), response: z.void() },
  /** The profile in a window of its own. */
  'antidetect:window': { roles: ['shell'], request: z.strictObject({ chordId: id }), response: z.void() },
  /** Below this rect, or at this point; the id of what was chosen, or null. */
  'antidetect:menu': {
    roles: ['shell'],
    request: z.strictObject({ items: z.array(MenuItem).max(100), at: z.strictObject({ x: z.number(), y: z.number(), width: z.number(), height: z.number() }) }),
    response: z.string().nullable(),
  },
  /** Null takes the key away. Never given back. */
  'antidetect:twoFactor': { roles: ['internal'], request: z.strictObject({ chordId: id, key: z.string().max(1000).nullable() }), response: z.strictObject({ problem: z.string().nullable() }) },
  /** The 2FA code now, and when it changes; null with no key. */
  'antidetect:code': { roles: ['internal'], request: z.strictObject({ chordId: id }), response: z.strictObject({ code: z.string(), until: z.number() }).nullable() },
  /** The newest pages it's been to, or those that match. */
  'antidetect:history': { roles: ['internal'], request: z.strictObject({ chordId: id, query: z.string().max(1000) }), response: z.custom<VisitedPage[]>() },
  'antidetect:clearHistory': { roles: ['internal'], request: z.strictObject({ chordId: id }), response: z.void() },
  /** One of its pages again, in a tab of the profile. */
  'antidetect:visit': { roles: ['internal'], request: z.strictObject({ chordId: id, url: z.string().max(10_000) }), response: z.void() },
  /** The spreadsheet to fill in, saved where you choose; whether it was. */
  'antidetect:template': { roles: ['internal'], request: z.strictObject({ sheet: Cookies }), response: z.boolean(), maxBinaryBytes: MAX_COOKIE_BYTES },
  /** Mandy as you sign in to the computer. `available`: it can be here. */
  'antidetect:atLogin': { roles: ['internal'], request: z.strictObject({ open: z.boolean().nullable() }), response: z.strictObject({ open: z.boolean(), available: z.boolean() }) },
  /** Every profile's cache goes and Mandy starts again, once its pages may close. */
  'antidetect:recover': { roles: ['internal'], request: z.void(), response: z.void() },
  /** Every profile's cache. */
  'antidetect:clearCaches': { roles: ['internal'], request: z.void(), response: z.void() },
  'antidetect:cookies': { roles: ['internal'], request: z.strictObject({ chordId: id, cookies: Cookies }), response: z.custom<CookiesResult>(), maxBinaryBytes: MAX_COOKIE_BYTES },
} as const;

/** What Settings' page is given (preload/internal.ts). */
export interface AntidetectApi {
  create(spaces: NewSpaceRequest[]): Promise<CreateSpacesResult>;
  test(proxy: ProxySettings, login: ProxyLogin | null): Promise<ProxyTest>;
  view(chordId: string, check?: boolean): Promise<AntidetectView | null>;
  proxy(chordId: string, proxy: ProxySettings | null, login: ProxyLogin | 'keep' | null, changeUrl?: string | null): Promise<void>;
  changeIp(chordId: string): Promise<{ problem: string | null; place: Place | null }>;
  edit(command: AntidetectCommand): Promise<void>;
  forgetPages(chordId: string, urls: string[]): Promise<void>;
  cookies(chordId: string, cookies: Uint8Array): Promise<CookiesResult>;
  look(chordId: string, look: { name?: string; color?: string }): Promise<void>;
  open(chordId: string): Promise<void>;
  remove(chordId: string): Promise<void>;
  exportCookies(chordId: string): Promise<number | null>;
  clear(chordId: string, what: 'all' | 'cache'): Promise<void>;
  proxies(): Promise<SavedProxy[]>;
  keepProxies(proxies: KeptProxyRequest[]): Promise<{ problem: string | null }>;
  forgetProxies(ids: string[]): Promise<void>;
  useProxy(chordId: string, proxyId: string): Promise<void>;
  testSaved(id: string): Promise<ProxyTest>;
  activity(): Promise<AntidetectEvent[]>;
  clearActivity(): Promise<void>;
  duplicate(chordId: string): Promise<void>;
  pause(chordIds: string[]): Promise<void>;
  trash(chordIds: string[], trashed: boolean): Promise<void>;
  clearCaches(): Promise<void>;
  twoFactor(chordId: string, key: string | null): Promise<{ problem: string | null }>;
  code(chordId: string): Promise<{ code: string; until: number } | null>;
  history(chordId: string, query: string): Promise<VisitedPage[]>;
  clearHistory(chordId: string): Promise<void>;
  visit(chordId: string, url: string): Promise<void>;
  saveTemplate(sheet: Uint8Array): Promise<boolean>;
  /** Null only asks. */
  atLogin(open: boolean | null): Promise<{ open: boolean; available: boolean }>;
  recover(): Promise<void>;
  rename(names: Record<string, string>): Promise<void>;
  show(view: string, ids?: string[]): Promise<void>;
  hide(): Promise<void>;
  shown(): Promise<PageShown | null>;
  onShown(listener: (shown: PageShown | null) => void): () => void;
  ready(n: number, height: number): Promise<void>;
  /** `keep`: it stays open, or no longer. */
  over(over: boolean, keep?: boolean): Promise<void>;
}

/** What the window's panel is given (preload/shell.ts). */
export interface AntidetectShellApi {
  quick(settings: boolean, group?: string, look?: { name: string; color: string; pet: PetId }): Promise<void>;
  show(view: string, ids?: string[]): Promise<void>;
  hide(): Promise<void>;
  go(forward: boolean): Promise<void>;
  onPages(listener: (bar: PagesBar | null) => void): () => void;
  point(at: { chordId: string; top: number } | null): Promise<void>;
  remove(chordId: string): Promise<void>;
  openWindow(chordId: string): Promise<void>;
  menu(items: PanelMenuItem[], at: { x: number; y: number; width: number; height: number }): Promise<string | null>;
  pause(chordIds: string[]): Promise<void>;
  trash(chordIds: string[], trashed: boolean): Promise<void>;
}

/** Compile-time: what the page builds with core's types is what the channels take. */
const _match = (identity: Identity, settings: IdentitySettings): [z.input<typeof IdentitySchema>, z.input<typeof IdentitySettingsSchema>] => [identity, settings];
void _match;
