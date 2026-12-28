import { enablePatches } from 'immer';
import { describe, expect, it } from 'vitest';
import { apply, chordsFor, emptyState, identityOf, isAntidetect, nodeList, reopenableIndex, sortedChords, type Command, type Context, type State } from '../src';

enablePatches();

const theme = { stops: [{ l: 0.72, c: 0.12, h: 270 }], grain: 0.2, appearance: 'auto' as const };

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
    run({ t: 'chord.create', windowId: 'w1', name, icon: 'x', theme, ...(antidetect ? { antidetect } : {}) });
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
});
