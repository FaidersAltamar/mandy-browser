/**
 * Antidetección (ARCHITECTURE.md §9, *Identidad*): a fingerprint identity for a
 * space, beside its proxy. Pure and testable: the identity a space uses, the
 * device presets, a seeded generator so a space's fingerprint is the same every
 * run (a changing one is itself a tell), and the main-world script main injects.
 *
 * It's a computer-local setting (records.ts `identity: 'computer'`): a device's
 * cores, screen and GPU are its own, so an identity never travels to another.
 */

/** The fingerprint vectors a space can spoof; each is on only when it's in `vectors`. */
export const FINGERPRINT_VECTORS = ['ua', 'timezone', 'locale', 'hardware', 'screen', 'webgl', 'noise', 'fonts'] as const;
export type FingerprintVector = (typeof FINGERPRINT_VECTORS)[number];

/** A space's identity: off, a device preset (or random from the seed), a stable seed, and which vectors apply. */
export interface Identity {
  on: boolean;
  /** A device preset's id, or 'random' to pick one from the seed. */
  preset: string;
  /** Lowercase hex, 8–32 chars: deterministic noise and the random pick. */
  seed: string;
  vectors: FingerprintVector[];
}

/** Identities live per computer: a default for every space, and overrides by space. */
export interface IdentitySettings {
  every: Identity;
  chords: Record<string, Identity>;
}

/** A browser brand, as Client Hints lists it. */
export interface Brand {
  brand: string;
  version: string;
}

/** A device profile: a coherent set of values a real device of that kind reports. */
export interface DevicePreset {
  id: string;
  label: string;
  /** navigator.platform. */
  platform: string;
  ua: string;
  /** Client Hints (Sec-CH-UA-*): the greased brands and the engine's full version. */
  brands: Brand[];
  fullVersionList: Brand[];
  platformName: string;
  platformVersion: string;
  architecture: string;
  bitness: string;
  model: string;
  mobile: boolean;
  locale: string;
  languages: string[];
  timezone: string;
  hardwareConcurrency: number;
  deviceMemory: number;
  screen: { width: number; height: number; dpr: number; colorDepth: number };
  webgl: { vendor: string; renderer: string };
}

const CHROME = '140';
const CHROME_FULL = '140.0.7339.80';
const EDGE_FULL = '140.0.3485.54';
const chromeBrands = (major: string): Brand[] => [
  { brand: 'Chromium', version: major },
  { brand: 'Google Chrome', version: major },
  { brand: 'Not=A?Brand', version: '24' },
];
const edgeBrands = (major: string): Brand[] => [
  { brand: 'Chromium', version: major },
  { brand: 'Microsoft Edge', version: major },
  { brand: 'Not=A?Brand', version: '24' },
];
const chromeFull = (full: string): Brand[] => [
  { brand: 'Chromium', version: full },
  { brand: 'Google Chrome', version: full },
  { brand: 'Not=A?Brand', version: '24.0.0.0' },
];
const edgeFull = (full: string): Brand[] => [
  { brand: 'Chromium', version: full },
  { brand: 'Microsoft Edge', version: full },
  { brand: 'Not=A?Brand', version: '24.0.0.0' },
];

/**
 * A curated library of realistic device profiles. Not the hundreds a paid
 * anti-detect ships, but a coherent spread across the common desktops and
 * phones; "random" draws from these and the seed jitters the rest.
 */
export const DEVICE_PRESETS: DevicePreset[] = [
  {
    id: 'win-chrome',
    label: 'Windows 11 · Chrome',
    platform: 'Win32',
    ua: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME}.0.0.0 Safari/537.36`,
    brands: chromeBrands(CHROME),
    fullVersionList: chromeFull(CHROME_FULL),
    platformName: 'Windows',
    platformVersion: '15.0.0',
    architecture: 'x86',
    bitness: '64',
    model: '',
    mobile: false,
    locale: 'es-ES',
    languages: ['es-ES', 'es', 'en'],
    timezone: 'Europe/Madrid',
    hardwareConcurrency: 16,
    deviceMemory: 8,
    screen: { width: 1920, height: 1080, dpr: 1, colorDepth: 24 },
    webgl: { vendor: 'Google Inc. (NVIDIA)', renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
  },
  {
    id: 'win-edge',
    label: 'Windows 11 · Edge',
    platform: 'Win32',
    ua: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME}.0.0.0 Safari/537.36 Edg/${CHROME}.0.0.0`,
    brands: edgeBrands(CHROME),
    fullVersionList: edgeFull(EDGE_FULL),
    platformName: 'Windows',
    platformVersion: '15.0.0',
    architecture: 'x86',
    bitness: '64',
    model: '',
    mobile: false,
    locale: 'en-US',
    languages: ['en-US', 'en'],
    timezone: 'America/New_York',
    hardwareConcurrency: 12,
    deviceMemory: 16,
    screen: { width: 1536, height: 864, dpr: 1.25, colorDepth: 24 },
    webgl: { vendor: 'Google Inc. (Intel)', renderer: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)' },
  },
  {
    id: 'win-chrome-laptop',
    label: 'Windows 10 · Chrome (portátil)',
    platform: 'Win32',
    ua: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME}.0.0.0 Safari/537.36`,
    brands: chromeBrands(CHROME),
    fullVersionList: chromeFull(CHROME_FULL),
    platformName: 'Windows',
    platformVersion: '10.0.0',
    architecture: 'x86',
    bitness: '64',
    model: '',
    mobile: false,
    locale: 'en-GB',
    languages: ['en-GB', 'en'],
    timezone: 'Europe/London',
    hardwareConcurrency: 8,
    deviceMemory: 8,
    screen: { width: 1366, height: 768, dpr: 1, colorDepth: 24 },
    webgl: { vendor: 'Google Inc. (AMD)', renderer: 'ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)' },
  },
  {
    id: 'mac-chrome',
    label: 'macOS · Chrome',
    platform: 'MacIntel',
    ua: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME}.0.0.0 Safari/537.36`,
    brands: chromeBrands(CHROME),
    fullVersionList: chromeFull(CHROME_FULL),
    platformName: 'macOS',
    platformVersion: '15.1.0',
    architecture: 'arm',
    bitness: '64',
    model: '',
    mobile: false,
    locale: 'es-ES',
    languages: ['es-ES', 'es', 'en'],
    timezone: 'Europe/Madrid',
    hardwareConcurrency: 10,
    deviceMemory: 8,
    screen: { width: 1512, height: 982, dpr: 2, colorDepth: 30 },
    webgl: { vendor: 'Google Inc. (Apple)', renderer: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)' },
  },
  {
    id: 'mac-safari',
    label: 'macOS · Safari',
    platform: 'MacIntel',
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
    brands: [],
    fullVersionList: [],
    platformName: 'macOS',
    platformVersion: '15.1.0',
    architecture: 'arm',
    bitness: '64',
    model: '',
    mobile: false,
    locale: 'en-US',
    languages: ['en-US', 'en'],
    timezone: 'America/Los_Angeles',
    hardwareConcurrency: 8,
    deviceMemory: 8,
    screen: { width: 1512, height: 982, dpr: 2, colorDepth: 30 },
    webgl: { vendor: 'Apple', renderer: 'Apple GPU' },
  },
  {
    id: 'linux-chrome',
    label: 'Linux · Chrome',
    platform: 'Linux x86_64',
    ua: `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME}.0.0.0 Safari/537.36`,
    brands: chromeBrands(CHROME),
    fullVersionList: chromeFull(CHROME_FULL),
    platformName: 'Linux',
    platformVersion: '6.8.0',
    architecture: 'x86',
    bitness: '64',
    model: '',
    mobile: false,
    locale: 'en-US',
    languages: ['en-US', 'en'],
    timezone: 'America/Chicago',
    hardwareConcurrency: 12,
    deviceMemory: 16,
    screen: { width: 1920, height: 1080, dpr: 1, colorDepth: 24 },
    webgl: { vendor: 'Google Inc. (Intel)', renderer: 'ANGLE (Intel, Mesa Intel(R) UHD Graphics 630 (CFL GT2), OpenGL 4.6)' },
  },
  {
    id: 'android-pixel',
    label: 'Android · Chrome (Pixel)',
    platform: 'Linux armv8l',
    ua: `Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME}.0.0.0 Mobile Safari/537.36`,
    brands: chromeBrands(CHROME),
    fullVersionList: chromeFull(CHROME_FULL),
    platformName: 'Android',
    platformVersion: '15.0.0',
    architecture: '',
    bitness: '',
    model: 'Pixel 9',
    mobile: true,
    locale: 'en-US',
    languages: ['en-US', 'en'],
    timezone: 'America/New_York',
    hardwareConcurrency: 8,
    deviceMemory: 8,
    screen: { width: 412, height: 915, dpr: 2.625, colorDepth: 24 },
    webgl: { vendor: 'Google Inc. (Qualcomm)', renderer: 'ANGLE (Qualcomm, Adreno (TM) 735, OpenGL ES 3.2)' },
  },
  {
    id: 'android-samsung',
    label: 'Android · Chrome (Samsung)',
    platform: 'Linux armv8l',
    ua: `Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME}.0.0.0 Mobile Safari/537.36`,
    brands: chromeBrands(CHROME),
    fullVersionList: chromeFull(CHROME_FULL),
    platformName: 'Android',
    platformVersion: '14.0.0',
    architecture: '',
    bitness: '',
    model: 'SM-S921B',
    mobile: true,
    locale: 'es-ES',
    languages: ['es-ES', 'es', 'en'],
    timezone: 'Europe/Madrid',
    hardwareConcurrency: 8,
    deviceMemory: 8,
    screen: { width: 384, height: 832, dpr: 2.8125, colorDepth: 24 },
    webgl: { vendor: 'Google Inc. (ARM)', renderer: 'ANGLE (ARM, Mali-G720 Immortalis MC12, OpenGL ES 3.2)' },
  },
  {
    id: 'iphone-safari',
    label: 'iPhone · Safari',
    platform: 'iPhone',
    ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
    brands: [],
    fullVersionList: [],
    platformName: 'iOS',
    platformVersion: '18.1.0',
    architecture: '',
    bitness: '',
    model: 'iPhone',
    mobile: true,
    locale: 'en-US',
    languages: ['en-US', 'en'],
    timezone: 'America/Los_Angeles',
    hardwareConcurrency: 6,
    deviceMemory: 4,
    screen: { width: 393, height: 852, dpr: 3, colorDepth: 24 },
    webgl: { vendor: 'Apple Inc.', renderer: 'Apple GPU' },
  },
];

export const DEFAULT_PRESET = DEVICE_PRESETS[0]!.id;

/** The default's seed: fixed, so the default is the same in every process and run. */
const NO_SEED = '0000000000000000';

/**
 * What "random" draws from: desktop Chromium only. The engine here is desktop Chromium, so a phone or Safari is given
 * away by its window, its touch and what its engine can do; those are only ever chosen by name.
 */
const RANDOM_PRESETS = DEVICE_PRESETS.filter((p) => !p.mobile && p.brands.length > 0);

/** A fresh identity, off, with every vector ready. Turning one on gives it a seed of its own (generateSeed). */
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

/** FNV-1a over the seed, as an unsigned 32-bit number, for the generators. */
function hashSeed(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The preset an identity uses: its own, or (random) one chosen from the seed. */
export function presetOf(identity: Identity): DevicePreset {
  if (identity.preset !== 'random') {
    const found = DEVICE_PRESETS.find((p) => p.id === identity.preset);
    if (found) return found;
  }
  return RANDOM_PRESETS[hashSeed(identity.seed) % RANDOM_PRESETS.length]!;
}

/** The concrete values main applies, honoring which vectors are on; null when the identity is off. */
export interface ResolvedIdentity {
  seedNum: number;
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
  locale: string | null;
  languages: string[] | null;
  hardwareConcurrency: number | null;
  deviceMemory: number | null;
  screen: { width: number; height: number; dpr: number; colorDepth: number } | null;
  webgl: { vendor: string; renderer: string } | null;
  noise: boolean;
  fonts: boolean;
}

const has = (identity: Identity, v: FingerprintVector) => identity.vectors.includes(v);

/** A preset saying the Chromium version that's really running: another one is given away by what the engine can do. */
function atVersion(preset: DevicePreset, chromeVersion: string): DevicePreset {
  const major = chromeVersion.split('.')[0]!;
  const versions: Record<string, string> = { [CHROME]: major, [CHROME_FULL]: chromeVersion, [EDGE_FULL]: `${major}.0.0.0` };
  const brand = (b: Brand): Brand => ({ brand: b.brand, version: versions[b.version] ?? b.version });
  return {
    ...preset,
    ua: preset.ua.replace(`Chrome/${CHROME}.`, `Chrome/${major}.`).replace(`Edg/${CHROME}.`, `Edg/${major}.`),
    brands: preset.brands.map(brand),
    fullVersionList: preset.fullVersionList.map(brand),
  };
}

/** The values to apply for an identity, or null when it's off. `chromeVersion`: the one running (process.versions.chrome). */
export function resolveIdentity(identity: Identity, chromeVersion: string = CHROME_FULL): ResolvedIdentity | null {
  if (!identity.on) return null;
  const preset = atVersion(presetOf(identity), chromeVersion);
  const seedNum = hashSeed(identity.seed);
  const languages = preset.languages;
  return {
    seedNum,
    platform: has(identity, 'ua') ? preset.platform : null,
    ua: has(identity, 'ua') ? preset.ua : null,
    acceptLanguage: has(identity, 'locale') ? languages.join(',') : null,
    metadata: has(identity, 'ua')
      ? {
          brands: preset.brands,
          fullVersion: preset.fullVersionList[0]?.version ?? `${CHROME}.0.0.0`,
          fullVersionList: preset.fullVersionList,
          platform: preset.platformName,
          platformVersion: preset.platformVersion,
          architecture: preset.architecture,
          bitness: preset.bitness,
          model: preset.model,
          mobile: preset.mobile,
          wow64: false,
        }
      : null,
    timezone: has(identity, 'timezone') ? preset.timezone : null,
    locale: has(identity, 'locale') ? preset.locale : null,
    languages: has(identity, 'locale') ? languages : null,
    hardwareConcurrency: has(identity, 'hardware') ? preset.hardwareConcurrency : null,
    deviceMemory: has(identity, 'hardware') ? preset.deviceMemory : null,
    screen: has(identity, 'screen') ? preset.screen : null,
    webgl: has(identity, 'webgl') ? preset.webgl : null,
    noise: has(identity, 'noise'),
    fonts: has(identity, 'fonts'),
  };
}

/** The identity a space uses: its own override, or the default for every space. */
export function identityForChord(settings: { identity?: IdentitySettings }, chordId: string | null): Identity {
  const all = settings.identity ?? DEFAULT_IDENTITY_SETTINGS;
  return (chordId && all.chords[chordId]) || all.every;
}

/** A short label for a space's identity, for menus and Settings' rows. */
export function identityLabel(identity: Identity): string {
  if (!identity.on) return 'Identidad real';
  const preset = presetOf(identity);
  return identity.preset === 'random' ? `Aleatoria · ${preset.label}` : preset.label;
}

/* ---------- Cleaning (from anything saved or sent) ---------- */

const HEX = /^[0-9a-f]{8,32}$/;

/** An identity from anything saved or sent, with safe values; the default where a value can't be read. */
export function cleanIdentity(value: unknown): Identity {
  const base = newIdentity();
  if (!value || typeof value !== 'object') return base;
  const v = value as Record<string, unknown>;
  const seed = typeof v['seed'] === 'string' && HEX.test(v['seed']) ? v['seed'] : base.seed;
  const preset = typeof v['preset'] === 'string' && (v['preset'] === 'random' || DEVICE_PRESETS.some((p) => p.id === v['preset'])) ? v['preset'] : 'random';
  const vectors = Array.isArray(v['vectors']) ? FINGERPRINT_VECTORS.filter((x) => (v['vectors'] as unknown[]).includes(x)) : base.vectors;
  return { on: v['on'] === true, preset, seed, vectors: [...vectors] };
}

const MAX_IDENTITY_CHORDS = 500;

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
  return { every, chords };
}

/* ---------- The page script (main injects it in the page's own world) ---------- */

/**
 * The script main runs in a page's main world before its own scripts (CDP
 * `Page.addScriptToEvaluateOnNewDocument`), in each of its frames', and in its
 * workers as they start (`Runtime.evaluate`), so it asks what's there first. It overrides the JS a site reads
 * for its fingerprint — hardware, screen, WebGL, languages — and farbles
 * canvas, audio and text metrics with imperceptible, seed-stable noise. It
 * never throws: every override is wrapped, so a page keeps working.
 */
export function fingerprintScript(r: ResolvedIdentity): string {
  const cfg = JSON.stringify({
    seed: r.seedNum,
    ua: r.ua,
    metadata: r.metadata,
    platform: r.platform,
    languages: r.languages,
    hardwareConcurrency: r.hardwareConcurrency,
    deviceMemory: r.deviceMemory,
    screen: r.screen,
    webgl: r.webgl,
    noise: r.noise,
    fonts: r.fonts,
  });
  // Wrapped so it runs once, in the page's world, and never breaks the page.
  return `(() => { try {
  const C = ${cfg};
  const def = (obj, prop, get) => { try { Object.defineProperty(obj, prop, { get, configurable: true, enumerable: true }); } catch {} };

  const worker = typeof WorkerNavigator !== 'undefined' && typeof Navigator === 'undefined';
  const N = worker ? WorkerNavigator.prototype : Navigator.prototype;
  // No page's debugger holds a shared worker as it starts, so one would show this computer: there are none. Taken out, not
  // refused, so a site that asks whether there are goes its other way.
  if (!worker) try { delete self.SharedWorker; } catch {}
  const langs = C.languages && Object.freeze(C.languages.slice());
  if (C.platform != null) def(N, 'platform', () => C.platform);
  if (langs) { def(N, 'languages', () => langs); def(N, 'language', () => langs[0]); }
  if (C.hardwareConcurrency != null) def(N, 'hardwareConcurrency', () => C.hardwareConcurrency);
  if (C.deviceMemory != null && 'deviceMemory' in N) def(N, 'deviceMemory', () => C.deviceMemory);
  // A page's agent and client hints are the browser's own (setUserAgentOverride); a service worker's aren't reached by it.
  if (worker && C.ua != null) {
    def(N, 'userAgent', () => C.ua); def(N, 'appVersion', () => C.ua.replace(/^Mozilla\\//, ''));
    if (C.metadata && self.NavigatorUAData) { const U = NavigatorUAData.prototype, M = C.metadata; const low = () => ({ brands: M.brands.map((b) => ({ ...b })), mobile: M.mobile, platform: M.platform });
      def(U, 'brands', () => low().brands); def(U, 'mobile', () => M.mobile); def(U, 'platform', () => M.platform); U.toJSON = function toJSON() { return low(); };
      U.getHighEntropyValues = function getHighEntropyValues(hints) { const all = { architecture: M.architecture, bitness: M.bitness, formFactors: [M.mobile ? 'Mobile' : 'Desktop'], fullVersionList: M.fullVersionList.map((b) => ({ ...b })), model: M.model, platformVersion: M.platformVersion, uaFullVersion: M.fullVersion, wow64: M.wow64 };
        const out = low(); for (const h of hints) if (h in all) out[h] = all[h]; return Promise.resolve(out); }; }
  }

  if (C.screen && typeof Screen !== 'undefined') {
    const sc = C.screen;
    def(Screen.prototype, 'width', () => sc.width); def(Screen.prototype, 'height', () => sc.height);
    def(Screen.prototype, 'availWidth', () => sc.width); def(Screen.prototype, 'availHeight', () => sc.height);
    def(Screen.prototype, 'colorDepth', () => sc.colorDepth); def(Screen.prototype, 'pixelDepth', () => sc.colorDepth);
    try { def(window, 'devicePixelRatio', () => sc.dpr); } catch {}
  }

  if (C.webgl) {
    const patch = (proto) => { if (!proto) return; const gp = proto.getParameter; if (!gp) return;
      proto.getParameter = function(p) { if (p === 37445) return C.webgl.vendor; if (p === 37446) return C.webgl.renderer; return gp.call(this, p); }; };
    try { patch(self.WebGLRenderingContext && WebGLRenderingContext.prototype); } catch {}
    try { patch(self.WebGL2RenderingContext && WebGL2RenderingContext.prototype); } catch {}
  }

  if (C.noise) {
    // By place and seed alone, never a running generator: the same canvas or sound read twice says the same.
    const at = (n) => { let t = Math.imul((n + C.seed) ^ 0x9e3779b9, 0x85ebca6b); t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35); return (t ^ (t >>> 16)) >>> 0; };
    const reads = [];
    // One step of one color in about one pixel of 32, and only in what's drawn (a clear pixel stays clear).
    const farble = (img, x0, y0) => { const a = img.data, w = img.width; for (let i = 0, p = 0; i < a.length; i += 4, p++) { if (a[i + 3] !== 255) continue;
      const h = at(Math.imul(y0 + ((p / w) | 0), 65537) + x0 + (p % w)); if (h & 31) continue; const c = i + ((h >>> 5) % 3); a[c] += a[c] === 255 || (a[c] > 0 && (h & 1024)) ? -1 : 1; } return img; };
    for (const K of [self.CanvasRenderingContext2D, self.OffscreenCanvasRenderingContext2D]) { if (!K) continue; const read = K.prototype.getImageData; reads.push([K, read]);
      K.prototype.getImageData = function(x, y, w, h, ...rest) { const img = read.call(this, x, y, w, h, ...rest); try { farble(img, (w < 0 ? x + w : x) | 0, (h < 0 ? y + h : y) | 0); } catch {} return img; }; }
    // Saved from a copy: the page's own canvas is never drawn on. One that can't be read fails as it would have.
    const copy = (c) => { try { if (!c.width || !c.height) return c; const off = self.OffscreenCanvas && c instanceof OffscreenCanvas; const to = off ? new OffscreenCanvas(c.width, c.height) : document.createElement('canvas'); to.width = c.width; to.height = c.height; const x = to.getContext('2d'); x.drawImage(c, 0, 0);
      const read = reads.find(([K]) => x instanceof K)[1]; x.putImageData(farble(read.call(x, 0, 0, c.width, c.height), 0, 0), 0, 0); return to; } catch { return c; } };
    try { const url = HTMLCanvasElement.prototype.toDataURL; HTMLCanvasElement.prototype.toDataURL = function(...args) { return url.apply(copy(this), args); }; } catch {}
    try { const blob = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function(...args) { return blob.apply(copy(this), args); }; } catch {}
    try { const blob = OffscreenCanvas.prototype.convertToBlob; OffscreenCanvas.prototype.convertToBlob = function(...args) { return blob.apply(copy(this), args); }; } catch {}
    // A sound's samples, once for each channel: far below what's heard.
    try { const get = AudioBuffer.prototype.getChannelData, from = AudioBuffer.prototype.copyFromChannel, done = new WeakMap();
      const own = (b, ch) => { const d = get.call(b, ch); let seen = done.get(b); if (!seen) done.set(b, (seen = new Set())); if (!seen.has(ch)) { seen.add(ch); for (let i = 0; i < d.length; i += 7) d[i] *= 1 + (at(i) / 4294967296 - 0.5) * 1e-5; } return d; };
      AudioBuffer.prototype.getChannelData = function(ch) { return own(this, ch); };
      AudioBuffer.prototype.copyFromChannel = function(to, ch, ...rest) { try { own(this, ch); } catch {} return from.call(this, to, ch, ...rest); }; } catch {}
    try { const gcd = AnalyserNode.prototype.getFloatFrequencyData; AnalyserNode.prototype.getFloatFrequencyData = function(a) { gcd.call(this, a); for (let i = 0; i < a.length; i += 50) a[i] += (at(i) / 4294967296 - 0.5) * 1e-4; }; } catch {}
  }

  if (C.fonts) {
    // Font enumeration measures text width; an imperceptible, text-stable sub-pixel jitter defeats it without moving layout.
    for (const K of [self.CanvasRenderingContext2D, self.OffscreenCanvasRenderingContext2D]) try { const mt = K.prototype.measureText; K.prototype.measureText = function(t) {
      const m = mt.call(this, t); try { let hs = C.seed >>> 0; const str = String(t) + (this.font || ''); for (let i = 0; i < str.length; i++) { hs = Math.imul(hs ^ str.charCodeAt(i), 0x01000193) >>> 0; }
        const w = m.width + ((hs / 4294967296) - 0.5) * 0.0002; def(m, 'width', () => w); } catch {} return m; }; } catch {}
  }
} catch {} })();`;
}
