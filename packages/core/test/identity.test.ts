import { describe, expect, it } from 'vitest';
import { cleanIdentitySettings, DEFAULT_IDENTITY_SETTINGS, DEVICE_PRESETS, fingerprintScript, generateSeed, identityOf, newIdentity, presetOf, resolveIdentity } from '../src/identity';

const on = (preset: string, seed = 'a1b2c3d4e5f60718') => ({ ...newIdentity(seed), on: true, preset });

describe('a space’s identity', () => {
  it('is off by default, and off changes nothing', () => {
    expect(DEFAULT_IDENTITY_SETTINGS.every.on).toBe(false);
    expect(resolveIdentity(newIdentity())).toBeNull();
  });

  it('says the Chromium version that’s running, in the agent and the client hints', () => {
    for (const preset of DEVICE_PRESETS.filter((p) => p.brands.length > 0)) {
      const r = resolveIdentity(on(preset.id), '156.0.8078.159')!;
      expect(r.ua).toContain('Chrome/156.0.0.0');
      expect(JSON.stringify(r)).not.toContain('140.0');
      expect(r.metadata!.brands.find((b) => b.brand === 'Chromium')!.version).toBe('156');
    }
  });

  it('random: the same device for a seed, and only ever a desktop Chromium one', () => {
    for (let i = 0; i < 200; i++) {
      const identity = on('random', generateSeed());
      expect(presetOf(identity)).toBe(presetOf(identity));
      expect(presetOf(identity).mobile).toBe(false);
      expect(presetOf(identity).brands.length).toBeGreaterThan(0);
    }
  });

  it('a normal space always shows this computer, and an antidetect one never does', () => {
    const settings = { identity: { every: on('win-chrome'), chords: { n: on('win-chrome'), a: { ...on('linux-chrome'), on: false } } } };
    expect(identityOf(settings, { id: 'n', profileId: 'default' }).on).toBe(false);
    expect(identityOf(settings, null).on).toBe(false);
    expect(identityOf(settings, { id: 'a', profileId: 'anti-1' })).toMatchObject({ on: true, preset: 'linux-chrome' });
    // One from another computer, with nothing saved here: its own, the same each time.
    const other = identityOf(settings, { id: 'b', profileId: 'anti-2' });
    expect(other.on).toBe(true);
    expect(identityOf(settings, { id: 'b', profileId: 'anti-2' })).toEqual(other);
    expect(identityOf(settings, { id: 'c', profileId: 'anti-3' }).seed).not.toBe(other.seed);
  });

  it('a vector that’s off is left alone', () => {
    const r = resolveIdentity({ ...on('win-chrome'), vectors: ['timezone'] })!;
    expect(r).toMatchObject({ timezone: 'Europe/Madrid', ua: null, metadata: null, languages: null, screen: null, webgl: null, noise: false, fonts: false });
  });

  it('what’s saved comes back whole, and what can’t be read is off', () => {
    const saved = { every: on('mac-chrome'), chords: { c1: on('random') } };
    expect(cleanIdentitySettings(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    expect(cleanIdentitySettings({ every: { on: 'yes', preset: 'nope', seed: '<x>' } })).toEqual(DEFAULT_IDENTITY_SETTINGS);
  });

  it('the page’s script is one that parses', () => {
    for (const p of DEVICE_PRESETS) expect(() => new Function(fingerprintScript(resolveIdentity(on(p.id))!))).not.toThrow();
  });

  it('runs in a worker too, where there is no page: its navigator says the same device', () => {
    const r = resolveIdentity({ ...newIdentity('a1b2c3d4e5f60718'), on: true, preset: 'win-chrome' })!;
    // As a browser's: getters on the prototype. One that isn't there isn't made up.
    class WorkerNavigator {
      get userAgent() { return 'real'; }
      get platform() { return 'real'; }
      get language() { return 'real'; }
      get hardwareConcurrency() { return 1; }
    }
    const scope = { WorkerNavigator };
    new Function('self', 'WorkerNavigator', 'Navigator', 'document', 'Screen', fingerprintScript(r))(scope, WorkerNavigator, undefined, undefined, undefined);
    expect(new WorkerNavigator()).toMatchObject({ userAgent: r.ua, platform: r.platform, language: r.languages![0], hardwareConcurrency: r.hardwareConcurrency });
    expect('deviceMemory' in WorkerNavigator.prototype).toBe(false);
  });

  it('takes shared workers out of a page, whichever vectors are on: one would show this computer', () => {
    const r = resolveIdentity({ ...on('win-chrome'), vectors: ['timezone'] })!;
    class Navigator {}
    const page = { SharedWorker: class {} };
    new Function('self', 'WorkerNavigator', 'Navigator', 'document', 'Screen', fingerprintScript(r))(page, undefined, Navigator, undefined, undefined);
    expect('SharedWorker' in page).toBe(false);
  });
});
