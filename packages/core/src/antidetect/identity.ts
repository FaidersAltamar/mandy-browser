/**
 * An antidetect space's identity (ARCHITECTURE.md §9, *Identidad*): the device it shows. Pure and testable: what's saved,
 * and the values main applies, drawn from a seed so a space's device is the same every run (a changing one is itself a
 * tell).
 *
 * It's a computer-local setting (records.ts `identity: 'computer'`): a device is made to agree with the computer it's
 * shown on, so an identity never travels to another.
 */
import { chromeBrands, machinesFor, MACHINES, screenHolding, SYSTEM_AGENTS, SYSTEM_NAMES, SYSTEMS, type Brand, type Host, type Machine, type SystemId } from './devices';
import { languagesFor, languageTag, validTimezone, type Place } from './place';
import { cleanNotes, isDay, MAX_REMARK, platformOf, tagOf, type ProfileNote } from './labels';
import { isPet, type PetId } from './pets';
import { cleanOptions, DEFAULT_ANTIDETECT_OPTIONS, type AntidetectOptions } from './options';
import { isAntidetectProfile } from './profile';

/** What a space can show of another device; each is on only when it's in `vectors`: left out, this computer's own is shown. */
export const FINGERPRINT_VECTORS = ['ua', 'clock', 'location', 'locale', 'cores', 'memory', 'screen', 'webgl', 'canvas', 'audio', 'fonts'] as const;
export type FingerprintVector = (typeof FINGERPRINT_VECTORS)[number];

/** What you set by hand. Anything left out is chosen for you: from the seed, the proxy's address or this computer. */
export interface IdentityValues {
  cores?: number;
  memory?: number;
  screen?: { width: number; height: number };
  /** A machine's card, by name (devices.ts), of the system chosen. */
  gpu?: string;
  timezone?: string;
  languages?: string[];
  location?: { latitude: number; longitude: number };
  /** How many of each it says it has while no site may use them; `real`: this computer's. Left out: one of each. */
  media?: MediaCounts | 'real';
  /** The sizes of what's drawn, with noise. Left out they're real: an exact size read back changed would tell. */
  rects?: 'noise';
  /** No WebRTC at all. Left out, it never gives this computer's addresses away. */
  webrtc?: 'off';
  /** The ports of this computer no site may knock at; `open`: none. Left out: every one, from sites that aren't on it. */
  ports?: number[] | 'open';
  /** It asks not to be tracked. */
  dnt?: true;
  /** Its tabs open silent. */
  mute?: true;
}

export interface MediaCounts {
  cameras: number;
  microphones: number;
  speakers: number;
}
/** A site with no permission is told of one of each at most, however many there are. */
export const MAX_MEDIA = 1;
export const MAX_PORTS = 100;

/** What's yours to say of a space, which no site is ever told. */
export interface SpaceNotes {
  /** Spaces with the same one are listed together. */
  group?: string;
  notes?: ProfileNote[];
  /** What opens in it when it has no tabs. */
  start?: string;
  /** One of TAGS' ids, or your own words (labels.ts). */
  tag?: string;
  /** One of the states you set up, by id. */
  state?: string;
  /** When it was put in it, the day it should have left it (`2027-01-31`), and what you said of it. They go with the state. */
  since?: number;
  due?: string;
  remark?: string;
  /** One of PLATFORMS' ids. */
  platform?: string;
  /** What it's drawn as (pets.ts). */
  pet?: PetId;
  /** Listed before the others. */
  pinned?: boolean;
  /** When it went to *Eliminados*: it's in no list until it's put back, or gone for good TRASH_DAYS later. */
  trashed?: number;
}

export interface Identity {
  on: boolean;
  /** A system, or 'random': this computer's own, the one that agrees with everything else. */
  preset: string;
  /** Lowercase hex, 8–32 chars. */
  seed: string;
  vectors: FingerprintVector[];
  values?: IdentityValues;
  about?: SpaceNotes;
}

/** Identities live per computer: what new antidetect spaces start from, and each antidetect space's own. */
export interface IdentitySettings {
  every: Identity;
  chords: Record<string, Identity>;
  /** The antidetect version's own settings (options.ts); left out, as they come. */
  options?: AntidetectOptions;
}

export const antidetectOptions = (settings: { identity: IdentitySettings }): AntidetectOptions => settings.identity.options ?? DEFAULT_ANTIDETECT_OPTIONS;

/** The default's seed: fixed, so the default is the same in every process and run. */
const NO_SEED = '0000000000000000';

export function newIdentity(seed: string = NO_SEED): Identity {
  return { on: false, preset: 'random', seed, vectors: [...FINGERPRINT_VECTORS] };
}

export const DEFAULT_IDENTITY_SETTINGS: IdentitySettings = { every: newIdentity(), chords: {} };

/** A random seed: 16 hex characters. */
export function generateSeed(): string {
  let s = '';
  for (let i = 0; i < 16; i++) s += Math.floor(Math.random() * 16).toString(16);
  return s;
}

/** FNV-1a, as an unsigned 32-bit number. */
function hashSeed(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const isSystem = (value: unknown): value is SystemId => SYSTEMS.includes(value as SystemId);

export const systemOf = (identity: Identity, host: Pick<Host, 'system'>): SystemId => (isSystem(identity.preset) ? identity.preset : host.system);

/** The values main applies; null in each where this computer's own is shown. */
export interface ResolvedIdentity {
  seedNum: number;
  system: SystemId;
  /** Another system than this computer's: what's the real one's own (voices, WebGPU) is taken away. */
  foreign: boolean;
  platform: string | null;
  ua: string | null;
  /** Languages alone, in order: Chromium adds the `q` values itself. */
  acceptLanguage: string | null;
  metadata: {
    brands: Brand[];
    fullVersion: string;
    fullVersionList: Brand[];
    platform: string;
    platformVersion: string;
    architecture: string;
    bitness: string;
    model: string;
    mobile: boolean;
    wow64: boolean;
  } | null;
  timezone: string | null;
  location: { latitude: number; longitude: number } | null;
  locale: string | null;
  languages: string[] | null;
  /** The keyboard says the plain US one: its layout names a country, whatever the languages say. */
  keyboard: boolean;
  hardwareConcurrency: number | null;
  deviceMemory: number | null;
  screen: { width: number; height: number; bar: number } | null;
  webgl: { vendor: string; renderer: string } | null;
  canvas: boolean;
  audio: boolean;
  fonts: boolean;
  rects: boolean;
  media: MediaCounts | null;
  webrtc: boolean;
  /** Null: every port is kept from sites. */
  ports: readonly number[] | null;
  dnt: boolean;
}

/** What an identity is resolved against: the browser running, this computer, and (behind a proxy) where it goes out. */
export interface IdentityContext {
  chrome: string;
  host: Host;
  place: Place | null;
}

/** What the system's own bar takes of the screen (points), so the space left for windows says the same system. */
const BARS: Record<SystemId, number> = { mac: 33, windows: 48, linux: 32 };

/** The values to apply for an identity, or null when it's off. */
export function resolveIdentity(identity: Identity, { chrome, host, place }: IdentityContext): ResolvedIdentity | null {
  if (!identity.on) return null;
  const has = (v: FingerprintVector) => identity.vectors.includes(v);
  const values = identity.values ?? {};
  // Its own draw for each thing chosen, so changing how one is chosen never moves another.
  const pick = <T>(list: readonly T[], what: string): T => list[hashSeed(`${identity.seed}/${what}`) % list.length]!;

  const system = systemOf(identity, host);
  const foreign = system !== host.system;
  const agent = SYSTEM_AGENTS[system];
  const major = chrome.split('.')[0]!;

  const size = values.screen ?? (foreign ? screenHolding(host.screen) : null);
  // A Mac with an Intel chip draws nothing like one of Apple's: it stays itself.
  const machine: Machine | null =
    MACHINES[system].find((m) => m.name === values.gpu) ?? (system === 'mac' && !foreign && !host.appleSilicon ? null : pick(machinesFor(system, size ?? host.screen), 'machine'));
  const languages = values.languages ?? (place ? languagesFor(place.country) : null);
  const timezone = values.timezone ?? place?.timezone ?? null;
  const location = values.location ?? (place ? { latitude: place.latitude, longitude: place.longitude } : null);

  return {
    seedNum: hashSeed(identity.seed),
    system,
    foreign,
    platform: has('ua') ? agent.platform : null,
    ua: has('ua') ? `Mozilla/5.0 (${agent.agent}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36` : null,
    // This computer's own too: left to itself, the header says fewer than the page's `navigator.languages` (measured).
    acceptLanguage: has('locale') ? (languages ?? host.languages).join(',') || null : null,
    metadata: has('ua')
      ? {
          brands: chromeBrands(chrome),
          fullVersion: chrome,
          fullVersionList: chromeBrands(chrome, true),
          platform: agent.hint,
          platformVersion: foreign ? agent.version : host.version,
          architecture: system === 'mac' && !foreign && !host.appleSilicon ? 'x86' : agent.architecture,
          bitness: '64',
          model: '',
          mobile: false,
          wow64: false,
        }
      : null,
    timezone: has('clock') ? timezone : null,
    location: has('location') ? location : null,
    locale: has('locale') ? (languages?.[0] ?? null) : null,
    languages: has('locale') ? languages : null,
    keyboard: has('locale'),
    hardwareConcurrency: has('cores') ? (values.cores ?? (machine ? pick(machine.cores, 'cores') : null)) : null,
    deviceMemory: has('memory') ? (values.memory ?? (machine ? pick(machine.memory, 'memory') : null)) : null,
    screen: has('screen') && size ? { ...size, bar: BARS[system] } : null,
    webgl: has('webgl') && machine ? { vendor: machine.vendor, renderer: machine.renderer } : null,
    canvas: has('canvas'),
    audio: has('audio'),
    fonts: has('fonts'),
    rects: values.rects === 'noise',
    media: values.media === 'real' ? null : (values.media ?? { cameras: 1, microphones: 1, speakers: 1 }),
    webrtc: values.webrtc !== 'off',
    ports: values.ports === 'open' ? [] : (values.ports ?? null),
    dnt: values.dnt === true,
  };
}

/** A seed from an id, the same on every computer. */
export function seedOf(id: string): string {
  return [id, `${id}~`].map((s) => hashSeed(s).toString(16).padStart(8, '0')).join('');
}

/**
 * The identity a space shows. A normal one always shows this computer. An antidetect one never does: one that came
 * from another computer, with no identity saved here, gets its own from its sign-ins' id.
 */
export function identityOf(settings: { identity: IdentitySettings }, chord: { id: string; profileId: string } | null | undefined): Identity {
  if (!chord || !isAntidetectProfile(chord.profileId)) return newIdentity();
  return { ...(settings.identity.chords[chord.id] ?? newIdentity(seedOf(chord.profileId))), on: true };
}

export const TRASH_DAYS = 30;
/** Whether an antidetect space is in *Eliminados*. */
export const isTrashed = (settings: { identity: IdentitySettings }, chord: { id: string; profileId: string }): boolean => isAntidetectProfile(chord.profileId) && Boolean(settings.identity.chords[chord.id]?.about?.trashed);

/** A short label for a space's identity, for menus and Settings' rows. */
export function identityLabel(identity: Identity): string {
  if (!identity.on) return 'Identidad real';
  return `${isSystem(identity.preset) ? SYSTEM_NAMES[identity.preset] : 'El sistema de esta computadora'} · Chrome`;
}

/* ---------- Cleaning (from anything saved or sent) ---------- */

const HEX = /^[0-9a-f]{8,32}$/;
export const isSeed = (value: string): boolean => HEX.test(value);

export const MEMORY_SIZES = [4, 8, 16, 32] as const;

const whole = (value: unknown, min: number, max: number): number | undefined => (typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : undefined);
const within = (value: unknown, limit: number): value is number => typeof value === 'number' && Math.abs(value) <= limit;

/** What was set by hand, each kept only if a real device could say it; nothing at all when none can. */
function cleanValues(value: unknown): IdentityValues | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const v = value as Record<string, unknown>;
  const out: IdentityValues = {};
  const cores = whole(v['cores'], 2, 64);
  if (cores) out.cores = cores;
  const memory = MEMORY_SIZES.find((m) => m === v['memory']);
  if (memory) out.memory = memory;
  const screen = v['screen'] as Record<string, unknown> | null | undefined;
  const width = whole(screen?.['width'], 800, 7680);
  const height = whole(screen?.['height'], 600, 4320);
  if (width && height) out.screen = { width, height };
  if (typeof v['gpu'] === 'string' && Object.values(MACHINES).some((list) => list.some((m) => m.name === v['gpu']))) out.gpu = v['gpu'];
  if (typeof v['timezone'] === 'string' && validTimezone(v['timezone'])) out.timezone = v['timezone'];
  if (Array.isArray(v['languages'])) {
    const tags = v['languages'].map((x) => (typeof x === 'string' ? languageTag(x) : null)).filter((x) => x !== null);
    if (tags.length > 0) out.languages = [...new Set(tags)].slice(0, 8);
  }
  const location = v['location'] as Record<string, unknown> | null | undefined;
  const latitude = location?.['latitude'];
  const longitude = location?.['longitude'];
  if (within(latitude, 90) && within(longitude, 180)) out.location = { latitude, longitude };
  if (v['media'] === 'real') out.media = 'real';
  else if (v['media'] && typeof v['media'] === 'object') {
    const said = v['media'] as Record<string, unknown>;
    const [cameras, microphones, speakers] = ['cameras', 'microphones', 'speakers'].map((k) => whole(said[k], 0, MAX_MEDIA));
    if (cameras !== undefined && microphones !== undefined && speakers !== undefined) out.media = { cameras, microphones, speakers };
  }
  if (v['rects'] === 'noise') out.rects = 'noise';
  if (v['webrtc'] === 'off') out.webrtc = 'off';
  if (v['ports'] === 'open') out.ports = 'open';
  else if (Array.isArray(v['ports'])) {
    const ports = [...new Set(v['ports'].map((p) => whole(p, 1, 65_535)).filter((p) => p !== undefined))].slice(0, MAX_PORTS);
    if (ports.length > 0) out.ports = ports;
  }
  if (v['dnt'] === true) out.dnt = true;
  if (v['mute'] === true) out.mute = true;
  return Object.keys(out).length > 0 ? out : undefined;
}

export const MAX_GROUP = 40;

const PAGE = /^(https?:\/\/)?((?:[\p{L}\d-]+\.)+[\p{L}\d-]{2,}|localhost|(?:\d{1,3}\.){3}\d{1,3})(:\d{1,5})?([/?#]\S*)?$/iu;
/** A start page as it's kept: http or https (https when it isn't said), or nothing. */
export function startPage(text: string): string | null {
  const typed = text.trim();
  const page = typed.length <= 2000 ? PAGE.exec(typed) : null;
  return page ? (page[1] ? typed : `https://${typed}`) : null;
}

function cleanAbout(value: unknown): SpaceNotes | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const v = value as Record<string, unknown>;
  const out: SpaceNotes = {};
  const group = typeof v['group'] === 'string' ? v['group'].trim().slice(0, MAX_GROUP) : '';
  if (group) out.group = group;
  const notes = cleanNotes(v['notes']);
  if (notes.length > 0) out.notes = notes;
  const start = typeof v['start'] === 'string' ? startPage(v['start']) : null;
  if (start) out.start = start;
  const tag = typeof v['tag'] === 'string' ? tagOf(v['tag']) : null;
  if (tag) out.tag = tag;
  if (typeof v['state'] === 'string' && /^[\w-]{1,64}$/.test(v['state'])) {
    out.state = v['state'];
    if (typeof v['since'] === 'number' && Number.isFinite(v['since']) && v['since'] > 0) out.since = v['since'];
    if (isDay(v['due'])) out.due = v['due'];
    const remark = typeof v['remark'] === 'string' ? v['remark'].trim().slice(0, MAX_REMARK) : '';
    if (remark) out.remark = remark;
  }
  const platform = typeof v['platform'] === 'string' ? platformOf(v['platform']) : null;
  if (platform) out.platform = platform.id;
  if (isPet(v['pet'])) out.pet = v['pet'];
  if (v['pinned'] === true) out.pinned = true;
  if (typeof v['trashed'] === 'number' && Number.isFinite(v['trashed']) && v['trashed'] > 0) out.trashed = v['trashed'];
  return Object.keys(out).length > 0 ? out : undefined;
}

/** What one name covered before each thing had its own (0.9). None of the three is a name now, so a saved list says which it is. */
const WERE: Record<string, readonly FingerprintVector[]> = { timezone: ['clock', 'location'], hardware: ['cores', 'memory'], noise: ['canvas', 'audio'] };
function cleanVectors(value: unknown): FingerprintVector[] {
  if (!Array.isArray(value)) return [...FINGERPRINT_VECTORS];
  const named = new Set<unknown>((value as unknown[]).flatMap((v): readonly unknown[] => (typeof v === 'string' && Object.hasOwn(WERE, v) ? WERE[v]! : [v])));
  return FINGERPRINT_VECTORS.filter((v) => named.has(v));
}

/** Devices were named one by one before systems were (0.9): each is its system now. Phones and Safari could never pass. */
function cleanPreset(value: unknown): string {
  if (isSystem(value)) return value;
  if (typeof value !== 'string') return 'random';
  return value.startsWith('win-') ? 'windows' : value === 'mac-chrome' ? 'mac' : value === 'linux-chrome' ? 'linux' : 'random';
}

/** An identity from anything saved or sent, with safe values; the default where a value can't be read. */
export function cleanIdentity(value: unknown): Identity {
  const base = newIdentity();
  if (!value || typeof value !== 'object') return base;
  const v = value as Record<string, unknown>;
  const seed = typeof v['seed'] === 'string' && isSeed(v['seed']) ? v['seed'] : base.seed;
  const vectors = cleanVectors(v['vectors']);
  const values = cleanValues(v['values']);
  const about = cleanAbout(v['about']);
  return { on: v['on'] === true, preset: cleanPreset(v['preset']), seed, vectors, ...(values ? { values } : {}), ...(about ? { about } : {}) };
}

const MAX_IDENTITY_CHORDS = 2000;

/** The whole identity setting from anything saved or sent. */
export function cleanIdentitySettings(value: unknown): IdentitySettings {
  if (!value || typeof value !== 'object') return { every: newIdentity(), chords: {} };
  const v = value as Record<string, unknown>;
  const every = cleanIdentity(v['every']);
  const chords: Record<string, Identity> = {};
  if (v['chords'] && typeof v['chords'] === 'object') {
    for (const [id, raw] of Object.entries(v['chords'] as Record<string, unknown>)) {
      if (Object.keys(chords).length >= MAX_IDENTITY_CHORDS) break;
      if (id.length > 0 && id.length <= 100) chords[id] = cleanIdentity(raw);
    }
  }
  return { every, chords, ...(v['options'] ? { options: cleanOptions(v['options']) } : {}) };
}
