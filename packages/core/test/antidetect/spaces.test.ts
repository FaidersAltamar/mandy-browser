import { enablePatches } from 'immer';
import { describe, expect, it } from 'vitest';
import { antidetectProfileId, apply, chordsFor, emptyState, identityOf, isAntidetect, newIdentity, nodeList, reopenableIndex, seedOf, sortedChords, type Command, type Context, type NewSpace, type State } from '../../src';

enablePatches();

const theme = { stops: [{ l: 0.72, c: 0.12, h: 270 }], grain: 0.2, appearance: 'auto' as const };

/** As main makes one: its ids, and an identity with a seed of its own. */
const space = (name: string, more: Partial<NewSpace> = {}): NewSpace => ({ id: `s-${name}`, profileId: antidetectProfileId(name), name, icon: 'x', theme, identity: newIdentity(seedOf(name)), proxy: null, ...more });

function setup() {
  let n = 0;
  let now = 1_000;
  const ctx: Context = {
    get now() {
      return now++;
    },
    newId: () => `id-${String(++n).padStart(3, '0')}`,
  };
  const box: { state: State } = { state: emptyState() };
  box.state.chords['c1'] = { id: 'c1', profileId: 'default', name: 'Personal', icon: '✦', theme, rank: 'a0', createdAt: 0 };
  box.state.windows['w1'] = { id: 'w1', activeChordId: 'c1', activeTab: { c1: null }, sidebar: 'docked', sidebarWidth: 248, bounds: null };
  const run = (cmd: Command) => {
    const result = apply(box.state, cmd, ctx);
    box.state = result.state;
    return result;
  };
  const create = (name: string, antidetect = false) => {
    if (antidetect) run({ t: 'antidetect.create', windowId: 'w1', spaces: [space(name)] });
    else run({ t: 'chord.create', windowId: 'w1', name, icon: 'x', theme });
    return Object.values(box.state.chords).find((c) => c.name === name)!;
  };
  return { box, run, create, active: () => box.state.windows['w1']!.activeChordId, shown: () => chordsFor(box.state, 'w1').map((c) => c.name) };
}

describe('antidetect spaces', () => {
  it('one is made with sign-ins and a device of its own, and the window goes to its mode', () => {
    const t = setup();
    const a = t.create('A', true);
    const b = t.create('B', true);
    expect(isAntidetect(a) && isAntidetect(b)).toBe(true);
    expect(a.profileId).not.toBe(b.profileId);
    expect(t.active()).toBe(b.id);
    const settings = t.box.state.settings;
    expect(identityOf(settings, a).on).toBe(true);
    expect(identityOf(settings, a).seed).not.toBe(identityOf(settings, b).seed);
    expect(identityOf(settings, t.box.state.chords['c1']).on).toBe(false);
  });

  it('a window lists and switches among those of its mode, and goes back to the last one of the other', () => {
    const t = setup();
    const work = t.create('Work');
    t.run({ t: 'tab.open', windowId: 'w1', url: 'https://work.test/' });
    const a = t.create('A', true);
    expect(t.shown()).toEqual(['A']);
    t.run({ t: 'chord.activate', windowId: 'w1', chordId: 'c1' });
    t.run({ t: 'chord.cycle', windowId: 'w1', direction: 1 });
    expect(t.active()).toBe(a.id);
    t.run({ t: 'window.mode', windowId: 'w1', antidetect: false });
    expect(t.active()).toBe(work.id);
    expect(t.shown()).toEqual(['Personal', 'Work']);
    t.run({ t: 'window.mode', windowId: 'w1', antidetect: true });
    expect(t.active()).toBe(a.id);
  });

  it('with no antidetect space, there’s none to go to', () => {
    const t = setup();
    t.run({ t: 'window.mode', windowId: 'w1', antidetect: true });
    expect(t.active()).toBe('c1');
  });

  it('its sign-ins are its own for good, and no other space can take them', () => {
    const t = setup();
    const a = t.create('A', true);
    t.run({ t: 'chord.profile', chordId: a.id, profileId: 'default' });
    t.run({ t: 'chord.profile', chordId: 'c1', profileId: a.profileId });
    t.run({ t: 'chord.proxy', chordId: a.id, proxy: null, profileId: 'default' });
    expect(t.box.state.chords[a.id]!.profileId).toBe(a.profileId);
    expect(t.box.state.chords['c1']!.profileId).toBe('default');
  });

  it('an outside agent never gets them', () => {
    const t = setup();
    const a = t.create('A', true);
    t.run({ t: 'agent.chord.add', chordId: 'agent', name: 'Codex', profileId: a.profileId });
    expect(t.box.state.chords['agent']!.profileId).toBe('default');
  });

  it('the last normal space can’t be deleted; the last antidetect one can, and comes back with Undo', () => {
    const t = setup();
    const a = t.create('A', true);
    t.run({ t: 'chord.delete', chordId: 'c1' });
    expect(t.box.state.chords['c1']).toBeDefined();
    t.run({ t: 'chord.delete', chordId: a.id });
    expect(t.box.state.chords[a.id]).toBeUndefined();
    expect(t.active()).toBe('c1');
    t.run({ t: 'chord.restore', windowId: 'w1', chordId: a.id });
    expect(t.active()).toBe(a.id);
  });

  it('a normal space is always first, and no two share a rank', () => {
    const t = setup();
    t.create('A', true);
    t.create('B', true);
    t.run({ t: 'window.mode', windowId: 'w1', antidetect: false });
    t.create('Work');
    expect(sortedChords(t.box.state).map((c) => c.name)).toEqual(['Personal', 'Work', 'A', 'B']);
    expect(new Set(sortedChords(t.box.state).map((c) => c.rank)).size).toBe(4);
  });

  it('reopening a closed tab stays in the window’s mode', () => {
    const t = setup();
    t.create('A', true);
    t.run({ t: 'tab.open', windowId: 'w1', url: 'https://anti.test/' });
    t.run({ t: 'tab.close', windowId: 'w1', nodeId: nodeList(t.box.state)[0]!.id });
    expect(reopenableIndex(t.box.state, 'w1')).toBe(0);
    t.run({ t: 'window.mode', windowId: 'w1', antidetect: false });
    expect(reopenableIndex(t.box.state, 'w1')).toBe(-1);
  });

  it('many are made at once, each with its proxy, and no window goes to them', () => {
    const t = setup();
    const proxy = { mode: 'server' as const, server: { scheme: 'http' as const, host: 'proxy.example', port: 8080, bypass: [] }, pac: null };
    t.run({ t: 'antidetect.create', windowId: null, spaces: [space('A', { proxy }), space('B')] });
    expect(t.active()).toBe('c1');
    expect(sortedChords(t.box.state).map((c) => [c.name, c.proxy ?? null])).toEqual([['Personal', null], ['A', proxy], ['B', null]]);
  });

  it('one is never made with another’s sign-ins, nor without the proxy it was asked with', () => {
    const t = setup();
    const broken = { mode: 'server', server: null, pac: null } as never;
    t.run({ t: 'antidetect.create', windowId: 'w1', spaces: [space('A', { profileId: 'default' }), space('B', { proxy: broken })] });
    expect(Object.keys(t.box.state.chords)).toEqual(['c1']);
    expect(t.active()).toBe('c1');
  });

  it('the identity of a space gone for good goes; one that Undo can bring back stays', () => {
    const t = setup();
    const a = t.create('A', true);
    t.run({ t: 'chord.delete', chordId: a.id });
    t.create('B', true);
    expect(Object.keys(t.box.state.settings.identity.chords)).toEqual([a.id, 's-B']);
    t.box.state = { ...t.box.state, deletedChords: [] };
    t.create('C', true);
    expect(Object.keys(t.box.state.settings.identity.chords)).toEqual(['s-B', 's-C']);
  });
});
