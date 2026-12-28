import { describe, expect, it } from 'vitest';
import { cleanIdentitySettings, DEFAULT_IDENTITY_SETTINGS, DEVICE_PRESETS, fingerprintScript, generateSeed, identityForChord, newIdentity, presetOf, resolveIdentity } from '../src/identity';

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

  it('a space’s own comes before the one for every space', () => {
    const identity = { every: on('win-chrome'), chords: { c1: on('linux-chrome') } };
    expect(identityForChord({ identity }, 'c1').preset).toBe('linux-chrome');
    expect(identityForChord({ identity }, 'c2').preset).toBe('win-chrome');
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
    class WorkerNavigator {}
    const scope = { WorkerNavigator };
    new Function('self', 'WorkerNavigator', 'Navigator', 'document', 'Screen', fingerprintScript(r))(scope, WorkerNavigator, undefined, undefined, undefined);
    expect(new WorkerNavigator()).toMatchObject({ userAgent: r.ua, platform: r.platform, language: r.languages![0], hardwareConcurrency: r.hardwareConcurrency });
  });

  it('takes shared workers out of a page, whichever vectors are on: one would show this computer', () => {
    const r = resolveIdentity({ ...on('win-chrome'), vectors: ['timezone'] })!;
    class Navigator {}
    const page = { SharedWorker: class {} };
    new Function('self', 'WorkerNavigator', 'Navigator', 'document', 'Screen', fingerprintScript(r))(page, undefined, Navigator, undefined, undefined);
    expect('SharedWorker' in page).toBe(false);
  });
});
