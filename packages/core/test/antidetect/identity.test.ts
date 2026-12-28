import { describe, expect, it } from 'vitest';
import {
  cleanIdentity,
  cleanIdentitySettings,
  DEFAULT_IDENTITY_SETTINGS,
  fingerprintScript,
  generateSeed,
  identityOf,
  startPage,
  MACHINES,
  newIdentity,
  resolveIdentity,
  SYSTEMS,
  type Host,
  type Identity,
  type Place,
} from '../../src/antidetect';
import { chromeBrands } from '../../src/antidetect/devices';

const CHROME = '156.0.8078.159';
const mac: Host = { system: 'mac', version: '26.7.1', appleSilicon: true, screen: { width: 1728, height: 1117 }, languages: ['es', 'es-419'] };
const bogota: Place = { ip: '190.0.0.1', country: 'CO', city: 'Bogotá', timezone: 'America/Bogota', latitude: 4.6, longitude: -74.1 };
const on = (preset: string, seed = 'a1b2c3d4e5f60718', more: Partial<Identity> = {}): Identity => ({ ...newIdentity(seed), on: true, preset, ...more });
const resolved = (identity: Identity, host = mac, place: Place | null = null) => resolveIdentity(identity, { chrome: CHROME, host, place })!;

describe('a space’s identity', () => {
  it('is off by default, and off changes nothing', () => {
    expect(DEFAULT_IDENTITY_SETTINGS.every.on).toBe(false);
    expect(resolveIdentity(newIdentity(), { chrome: CHROME, host: mac, place: null })).toBeNull();
  });

  it('by default it’s a device of this computer’s own system, with the real screen', () => {
    for (let i = 0; i < 100; i++) {
      const r = resolved(on('random', generateSeed()));
      expect(r).toMatchObject({ system: 'mac', foreign: false, platform: 'MacIntel', screen: null });
      expect(r.metadata).toMatchObject({ platform: 'macOS', platformVersion: '26.7.1', architecture: 'arm' });
      // A 16-inch screen is only ever on a Pro or a Max.
      expect(r.webgl!.renderer).toMatch(/Apple M\d (Pro|Max),/);
    }
    expect(resolved(on('random'), { ...mac, system: 'windows' }).system).toBe('windows');
  });

  it('a Mac with an Intel chip keeps its own card, cores and memory', () => {
    expect(resolved(on('random'), { ...mac, appleSilicon: false })).toMatchObject({ webgl: null, hardwareConcurrency: null, deviceMemory: null });
  });

  it('the cores and memory are ones its machine is sold with', () => {
    for (const system of SYSTEMS)
      for (let i = 0; i < 100; i++) {
        const r = resolved(on(system, generateSeed()));
        const machine = MACHINES[system].find((m) => m.renderer === r.webgl!.renderer)!;
        expect(machine.cores).toContain(r.hardwareConcurrency);
        expect(machine.memory).toContain(r.deviceMemory);
      }
  });

  it('another system’s screen is one this window fits in', () => {
    expect(resolved(on('windows'))).toMatchObject({ foreign: true, screen: { width: 1920, height: 1200, bar: 48 } });
  });

  it('with no proxy the clock, the languages and the location are this computer’s; behind one, its address’s', () => {
    expect(resolved(on('random'))).toMatchObject({ timezone: null, locale: null, languages: null, acceptLanguage: 'es,es-419', location: null });
    expect(resolved(on('random'), mac, bogota)).toMatchObject({
      timezone: 'America/Bogota',
      locale: 'es-CO',
      languages: ['es-CO', 'es', 'en-US', 'en'],
      acceptLanguage: 'es-CO,es,en-US,en',
      location: { latitude: 4.6, longitude: -74.1 },
    });
  });

  it('what’s set by hand goes over everything', () => {
    const values = { cores: 6, memory: 4, screen: { width: 2560, height: 1440 }, gpu: 'Apple M1', timezone: 'Asia/Tokyo', languages: ['ja'], location: { latitude: 35, longitude: 139 } };
    expect(resolved(on('mac', undefined, { values }), mac, bogota)).toMatchObject({
      hardwareConcurrency: 6,
      deviceMemory: 4,
      screen: { width: 2560, height: 1440 },
      webgl: { renderer: expect.stringContaining('Apple M1,') },
      timezone: 'Asia/Tokyo',
      languages: ['ja'],
      location: { latitude: 35, longitude: 139 },
    });
  });

  it('says the Chromium version that’s running, with Chrome’s own brands for it', () => {
    const r = resolved(on('random'));
    expect(r.ua).toContain('Chrome/156.0.0.0');
    expect(r.metadata!.brands).toEqual([
      { brand: 'Not:A-Brand', version: '8' },
      { brand: 'Chromium', version: '156' },
      { brand: 'Google Chrome', version: '156' },
    ]);
    expect(r.metadata!.fullVersionList[1]).toEqual({ brand: 'Chromium', version: CHROME });
    // As Chrome 131 sent it.
    expect(chromeBrands('131.0.0.0').map((b) => `${b.brand} ${b.version}`)).toEqual(['Google Chrome 131', 'Chromium 131', 'Not_A Brand 24']);
  });

  it('a normal space always shows this computer, and an antidetect one never does', () => {
    const settings = { identity: { every: on('windows'), chords: { n: on('windows'), a: { ...on('linux'), on: false } } } };
    expect(identityOf(settings, { id: 'n', profileId: 'default' }).on).toBe(false);
    expect(identityOf(settings, null).on).toBe(false);
    expect(identityOf(settings, { id: 'a', profileId: 'anti-1' })).toMatchObject({ on: true, preset: 'linux' });
    // One from another computer, with nothing saved here: its own, the same each time.
    const other = identityOf(settings, { id: 'b', profileId: 'anti-2' });
    expect(other.on).toBe(true);
    expect(identityOf(settings, { id: 'b', profileId: 'anti-2' })).toEqual(other);
    expect(identityOf(settings, { id: 'c', profileId: 'anti-3' }).seed).not.toBe(other.seed);
  });

  it('a vector that’s off is left alone', () => {
    const r = resolved(on('windows', undefined, { vectors: ['clock', 'location'] }), mac, bogota);
    expect(r).toMatchObject({ timezone: 'America/Bogota', ua: null, metadata: null, languages: null, screen: null, webgl: null, keyboard: false, canvas: false, audio: false, fonts: false });
    expect(r.location).not.toBeNull();
    expect(resolved(on('windows', undefined, { vectors: ['clock'] }), mac, bogota)).toMatchObject({ timezone: 'America/Bogota', location: null });
  });

  it('what one name covered before is still covered, and a new list is taken as it is', () => {
    const vectors = (list: string[]) => cleanIdentity({ on: true, vectors: list }).vectors;
    expect(vectors(['timezone', 'hardware', 'noise'])).toEqual(['clock', 'location', 'cores', 'memory', 'canvas', 'audio']);
    expect(vectors(['clock', 'audio', 'other'])).toEqual(['clock', 'audio']);
    expect(vectors(['ua'])).toEqual(['ua']);
  });

  it('keeps a space’s group, notes and start page, and only a page that can open', () => {
    expect(cleanIdentity({ about: { group: ' Tiendas ', notes: 'hola', start: 'example.com/a' } }).about).toEqual({ group: 'Tiendas', notes: [{ id: 'first', title: '', text: 'hola', at: 0 }], start: 'https://example.com/a' });
    expect(cleanIdentity({ about: { group: ' ', start: 'javascript:alert(1)' } })).not.toHaveProperty('about');
    for (const bad of ['', 'hola', 'file:///etc/passwd', 'chord://settings', 'https://a b.com']) expect(startPage(bad)).toBeNull();
    expect(startPage('http://localhost:3000/x')).toBe('http://localhost:3000/x');
  });

  it('what’s saved comes back whole, and what can’t be read is left out', () => {
    const saved = { every: on('mac'), chords: { c1: on('random', undefined, { values: { cores: 8, timezone: 'America/Bogota' } }) } };
    expect(cleanIdentitySettings(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    expect(cleanIdentitySettings({ every: { on: 'yes', preset: 'nope', seed: '<x>' } })).toEqual(DEFAULT_IDENTITY_SETTINGS);
    expect(cleanIdentity({ on: true, values: { cores: 1e9, memory: 7, gpu: 'x', timezone: 'Mars/Base', languages: ['<b>'], screen: { width: 1, height: 1 } } }).values).toBeUndefined();
  });

  it('a device named before there were systems is its system now', () => {
    const presets = { 'win-edge': 'windows', 'mac-chrome': 'mac', 'linux-chrome': 'linux', 'iphone-safari': 'random', 'mac-safari': 'random' };
    for (const [was, now] of Object.entries(presets)) expect(cleanIdentity({ preset: was }).preset).toBe(now);
  });
});

describe('the page’s script', () => {
  it('parses, for each system', () => {
    for (const system of SYSTEMS) expect(() => new Function(fingerprintScript(resolved(on(system), mac, bogota)))).not.toThrow();
  });

  it('runs in a worker too, where there is no page: its navigator says the same device', () => {
    const r = resolved(on('windows'), mac, bogota);
    // As a browser's: getters on the prototype. One that isn't there isn't made up.
    class WorkerNavigator {
      get userAgent() { return 'real'; }
      get platform() { return 'real'; }
      get language() { return 'real'; }
      get hardwareConcurrency() { return 1; }
    }
    const scope = { WorkerNavigator };
    new Function('self', 'WorkerNavigator', 'Navigator', 'document', 'Screen', fingerprintScript(r))(scope, WorkerNavigator, undefined, undefined, undefined);
    expect(new WorkerNavigator()).toMatchObject({ userAgent: r.ua, platform: r.platform, language: 'es-CO', hardwareConcurrency: r.hardwareConcurrency });
    expect('deviceMemory' in WorkerNavigator.prototype).toBe(false);
  });

  it('takes shared workers out of a page, whichever vectors are on: one would show this computer', () => {
    class Navigator {}
    const page = { SharedWorker: class {} };
    new Function('self', 'WorkerNavigator', 'Navigator', 'document', 'Screen', fingerprintScript(resolved(on('windows', undefined, { vectors: ['clock'] }))))(page, undefined, Navigator, undefined, undefined);
    expect('SharedWorker' in page).toBe(false);
  });

  it('the keyboard is the plain US one, with only the keys this one has', () => {
    const real = new Map([['Semicolon', 'ñ'], ['KeyA', 'a'], ['Backslash', '}'], ['IntlRo', '<']]);
    class KeyboardLayoutMap {
      get size() { return real.size; }
      get(k: string) { return real.get(k); }
      has(k: string) { return real.has(k); }
      keys() { return real.keys(); }
      values() { return real.values(); }
      entries() { return real.entries(); }
      [Symbol.iterator]() { return real.entries(); }
      forEach(fn: (v: string, k: string) => void) { real.forEach(fn); }
    }
    class Navigator {}
    const page = { KeyboardLayoutMap };
    new Function('self', 'WorkerNavigator', 'Navigator', 'document', 'Screen', 'KeyboardLayoutMap', fingerprintScript(resolved(on('random'))))(page, undefined, Navigator, undefined, undefined, KeyboardLayoutMap);
    const map = new KeyboardLayoutMap();
    const us = { Semicolon: ';', KeyA: 'a', Backslash: '\\' };
    expect(Object.fromEntries(map)).toEqual(us);
    expect(Object.fromEntries(map.entries())).toEqual(us);
    expect([map.get('Semicolon'), map.get('IntlRo'), map.get('KeyB'), map.has('IntlRo'), map.size]).toEqual([';', undefined, undefined, false, 3]);
    const seen: string[] = [];
    map.forEach((v) => seen.push(v));
    expect(seen).toEqual(Object.values(us));
  });

  it('a plain color read from a canvas comes back as drawn, and the same place says the same in any read', () => {
    const SIZE = 64;
    // Orange, with a noisy square in it.
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= SIZE || y >= SIZE ? [0, 0, 0, 0] : x >= 20 && x < 52 && y >= 20 && y < 52 ? [(x * 37 + y * 11) % 200, 90, 90, 255] : [255, 102, 0, 255]);
    class CanvasRenderingContext2D {
      getImageData(x: number, y: number, width: number, height: number) {
        const data = new Uint8ClampedArray(width * height * 4);
        for (let i = 0; i < width * height; i++) data.set(at(x + (i % width), y + Math.floor(i / width)), i * 4);
        return { data, width, height };
      }
    }
    class Navigator {}
    new Function('self', 'WorkerNavigator', 'Navigator', 'document', 'Screen', fingerprintScript(resolved(on('random'))))({ CanvasRenderingContext2D }, undefined, Navigator, undefined, undefined);
    const canvas = new CanvasRenderingContext2D();
    const whole = canvas.getImageData(0, 0, SIZE, SIZE).data;
    const changed = Array.from({ length: SIZE * SIZE }, (_, i) => i).filter((i) => at(i % SIZE, Math.floor(i / SIZE)).some((v, c) => whole[i * 4 + c] !== v));
    expect(changed.length).toBeGreaterThan(5);
    for (const i of changed) expect([i % SIZE, Math.floor(i / SIZE)].every((v) => v >= 19 && v <= 52)).toBe(true);
    const part = canvas.getImageData(25, 30, 9, 7).data;
    for (let i = 0; i < 63; i++) for (let c = 0; c < 4; c++) expect(part[i * 4 + c]).toBe(whole[((30 + Math.floor(i / 9)) * SIZE + 25 + (i % 9)) * 4 + c]);
  });
});
