/**
 * The antidetect mode's part of the IPC contract (ARCHITECTURE.md §9, *Identidad*): Settings only. Their requests can
 * carry a proxy's password or a session's cookies, so main never describes a bad one (ipc.ts, SECRET_CHANNELS).
 */
import {
  cleanProxy,
  FINGERPRINT_VECTORS,
  MAX_BLOCKED,
  MEDIA_LIMITS,
  MAX_GROUP,
  MAX_NOTES,
  MAX_NEW_SPACES,
  PROXY_LOGIN_MAX,
  type Host,
  type Identity,
  type IdentitySettings,
  type Place,
  type ProxyLogin,
  type ProxySettings,
  type ResolvedIdentity,
} from '@chord/core';
import { z } from 'zod';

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
    })
    .optional(),
  about: z.strictObject({ group: z.string().max(MAX_GROUP).optional(), notes: z.string().max(MAX_NOTES).optional(), start: z.string().max(2000).optional(), pinned: z.boolean().optional(), trashed: z.number().optional() }).optional(),
});
/** One of the antidetect side's pages in Settings: `identity/bulk`, or a space's (`identity/<id>/<page>`). */
export const AntidetectPage = z.templateLiteral(['identity/', z.string().regex(/^[\w-]{1,100}(\/[a-z]{1,20})?$/)]);
export const IdentitySettingsSchema = z.strictObject({
  every: IdentitySchema,
  chords: z.record(z.string().min(1).max(100), IdentitySchema),
  options: z
    .strictObject({ favoritesBar: z.boolean(), notes: z.boolean(), locked: z.boolean(), media: z.enum(MEDIA_LIMITS), blocked: z.array(z.string().max(300)).max(MAX_BLOCKED) })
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
export type CreateSpacesResult = { ids: string[]; cookies: CookiesResult; problem: string | null };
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
}

/** A proxy kept by name, to give to any profile. Never its password. */
export interface SavedProxy {
  id: string;
  name: string;
  proxy: ProxySettings;
  username: string | null;
  /** The profiles that go out by it, by id. */
  usedBy: string[];
}
const Id = z.string().min(1).max(64);
const KeptProxy = z.strictObject({
  /** One that's there: changed, and the profiles that go out by it with it. */
  id: Id.nullable(),
  name: z.string().max(80),
  proxy: Proxy,
  login: z.union([Login, z.literal('keep')]).nullable(),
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
  'antidetect:proxy': { roles: ['internal'], request: z.strictObject({ chordId: id, proxy: Proxy.nullable(), login: z.union([Login, z.literal('keep')]).nullable() }), response: z.void() },
  /** The space's own name and color. */
  'antidetect:look': { roles: ['internal'], request: z.strictObject({ chordId: id, name: z.string().max(64).optional(), color: z.string().max(20).optional() }), response: z.void() },
  /** The window goes to the space. */
  'antidetect:open': { roles: ['internal'], request: z.strictObject({ chordId: id }), response: z.void() },
  'antidetect:delete': { roles: ['internal'], request: z.strictObject({ chordId: id }), response: z.void() },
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
  'antidetect:pause': { roles: ['internal'], request: z.strictObject({ chordIds: z.array(id).max(2000) }), response: z.void() },
  'antidetect:trash': { roles: ['internal'], request: z.strictObject({ chordIds: z.array(id).max(2000), trashed: z.boolean() }), response: z.void() },
  /** Every profile's cache. */
  'antidetect:clearCaches': { roles: ['internal'], request: z.void(), response: z.void() },
  'antidetect:cookies': { roles: ['internal'], request: z.strictObject({ chordId: id, cookies: Cookies }), response: z.custom<CookiesResult>(), maxBinaryBytes: MAX_COOKIE_BYTES },
} as const;

/** What Settings' page is given (preload/internal.ts). */
export interface AntidetectApi {
  create(spaces: NewSpaceRequest[]): Promise<CreateSpacesResult>;
  test(proxy: ProxySettings, login: ProxyLogin | null): Promise<ProxyTest>;
  view(chordId: string, check?: boolean): Promise<AntidetectView | null>;
  proxy(chordId: string, proxy: ProxySettings | null, login: ProxyLogin | 'keep' | null): Promise<void>;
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
}

/** Compile-time: what the page builds with core's types is what the channels take. */
const _match = (identity: Identity, settings: IdentitySettings): [z.input<typeof IdentitySchema>, z.input<typeof IdentitySettingsSchema>] => [identity, settings];
void _match;
