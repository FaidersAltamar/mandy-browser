import { enablePatches } from 'immer';
import { describe, expect, it } from 'vitest';
import { antidetectOptions, antidetectTop, DEFAULT_ANTIDETECT_OPTIONS, DEFAULT_PASSWORD_SETTINGS, passwordsOnIn, tabsInOrder, antidetectProfileId, apply, chordsFor, downloadsFor, favoritesFor, emptyState, identityOf, isAntidetect, newIdentity, nodeList, reopenableIndex, seedOf, sortedChords, type Command, type Context, type NewSpace, type State } from '../../src';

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

describe('what an antidetect space keeps for itself', () => {
  const tab = (t: ReturnType<typeof setup>, url: string) => {
    t.run({ t: 'tab.open', windowId: 'w1', url });
    return nodeList(t.box.state).find((n) => n.kind === 'tab' && n.url === url)!.id;
  };

  it('its favorites: never the shared ones, and never shared', () => {
    const t = setup();
    t.run({ t: 'settings.set', settings: { sharedFavorites: true } });
    t.run({ t: 'favorite.add', favoriteId: 'f1', nodeId: tab(t, 'https://a.test/') });
    t.create('one', true);
    expect(favoritesFor(t.box.state, 's-one')).toEqual([]);
    // The same page, which a normal chord's row has already.
    t.run({ t: 'favorite.add', favoriteId: 'f2', nodeId: tab(t, 'https://a.test/#2') });
    t.run({ t: 'favorite.scope', favoriteId: 'f2', chordId: null });
    expect(favoritesFor(t.box.state, 's-one').map((f) => f.id)).toEqual(['f2']);
    expect(favoritesFor(t.box.state, 'c1').map((f) => f.id)).toEqual(['f1']);
  });

  it('its downloads, and clearing them leaves everyone else’s', () => {
    const t = setup();
    t.create('one', true);
    const download = { url: 'https://a.test/f', filename: 'f', path: '/f', mime: '', state: 'completed' as const, received: 1, total: 1, speed: 0, startedAt: 1, endedAt: 2 };
    t.run({ t: 'download.update', download: { ...download, id: 'd1' } });
    t.run({ t: 'download.update', download: { ...download, id: 'd2', profileId: t.box.state.chords['s-one']!.profileId } });
    expect(downloadsFor(t.box.state, 'w1').map((d) => d.id)).toEqual(['d2']);
    t.run({ t: 'download.clear', windowId: 'w1' });
    expect(Object.keys(t.box.state.downloads)).toEqual(['d1']);
  });

  it('pausing closes its pages and keeps its tabs', () => {
    const t = setup();
    t.create('one', true);
    const id = tab(t, 'https://a.test/');
    const { effects } = t.run({ t: 'antidetect.pause', chordIds: ['s-one', 'c1'] });
    expect(effects).toContainEqual({ e: 'view.sleep', nodeId: id });
    expect(t.box.state.live[id]).toBeUndefined();
    expect(t.box.state.windows['w1']!.activeTab['s-one']).toBeNull();
    expect(nodeList(t.box.state).some((n) => n.id === id)).toBe(true);
  });

  it('in Eliminados it is in no list, and comes back whole; from there it can go for good', () => {
    const t = setup();
    t.create('one', true);
    t.create('two', true);
    const id = tab(t, 'https://a.test/');
    t.run({ t: 'antidetect.trash', chordIds: ['s-two', 'c1'], trashed: true });
    expect(t.box.state.windows['w1']!.activeChordId).toBe('s-one');
    expect(chordsFor(t.box.state, 'w1').map((c) => c.id)).toEqual(['s-one']);
    t.run({ t: 'antidetect.trash', chordIds: ['s-two'], trashed: false });
    expect(chordsFor(t.box.state, 'w1').map((c) => c.id)).toEqual(['s-one', 's-two']);
    expect(nodeList(t.box.state).some((n) => n.id === id)).toBe(true);
    t.run({ t: 'antidetect.trash', chordIds: ['s-one', 's-two'], trashed: true });
    // None left: the normal version, and its button has no profile to go to.
    expect(t.box.state.windows['w1']!.activeChordId).toBe('c1');
    t.run({ t: 'window.mode', windowId: 'w1', antidetect: true });
    expect(t.box.state.windows['w1']!.activeChordId).toBe('c1');
    t.run({ t: 'chord.delete', chordId: 's-two' });
    expect(t.box.state.chords['s-two']).toBeUndefined();
  });

  it('a closed group stays closed by its new name, and nothing of it is kept once it’s gone', () => {
    const t = setup();
    t.create('A', true);
    t.run({ t: 'antidetect.options', options: { groups: ['Ventas', 'Anuncios'], folded: ['Ventas'] } });
    t.run({ t: 'antidetect.group', from: 'Ventas', to: 'Tiendas' });
    expect(antidetectOptions(t.box.state.settings)).toMatchObject({ groups: ['Tiendas', 'Anuncios'], folded: ['Tiendas'] });
    t.run({ t: 'antidetect.group', from: 'Tiendas', to: null });
    expect(antidetectOptions(t.box.state.settings)).toMatchObject({ groups: ['Anuncios'], folded: [] });
  });

  it('one is moved before another, and joins its group', () => {
    const t = setup();
    const [a, b, c] = ['A', 'B', 'C'].map((name) => t.create(name, true));
    t.run({ t: 'settings.set', settings: { identity: { ...t.box.state.settings.identity, chords: { ...t.box.state.settings.identity.chords, [a!.id]: { ...identityOf(t.box.state.settings, a), about: { group: 'Ventas' } } } } } });
    t.run({ t: 'antidetect.move', chordId: c!.id, beforeId: a!.id });
    expect(t.shown()).toEqual(['C', 'A', 'B']);
    expect(identityOf(t.box.state.settings, c).about?.group).toBe('Ventas');
    t.run({ t: 'antidetect.move', chordId: c!.id, beforeId: null });
    expect(t.shown()).toEqual(['A', 'B', 'C']);
    // Never among the normal ones.
    t.run({ t: 'antidetect.move', chordId: b!.id, beforeId: 'c1' });
    expect(t.shown()).toEqual(['A', 'B', 'C']);
  });

  it('its row of tabs has those in closed folders, and a normal space’s doesn’t', () => {
    const t = setup();
    const a = t.create('A', true);
    for (const [windowChord, url] of [[a.id, 'https://a.test/'], ['c1', 'https://n.test/']] as const) {
      t.run({ t: 'window.mode', windowId: 'w1', antidetect: windowChord !== 'c1' });
      t.run({ t: 'tab.open', windowId: 'w1', url });
      const tab = nodeList(t.box.state).find((n) => n.kind === 'tab' && n.url === url)!;
      t.run({ t: 'folder.create', folderId: `f-${windowChord}`, chordId: windowChord, title: 'F', tabId: tab.id });
      const folder = nodeList(t.box.state).find((n) => n.kind === 'folder' && n.chordId === windowChord);
      if (folder) t.run({ t: 'folder.toggle', nodeId: folder.id, collapsed: true });
      expect(Boolean(folder)).toBe(true);
      expect(tabsInOrder(t.box.state, windowChord).map((n) => n.url)).toEqual(windowChord === 'c1' ? [] : [url]);
    }
  });

  it('the options change one by one, and what can’t be read is left out', () => {
    const t = setup();
    t.run({ t: 'antidetect.options', options: { notes: true } });
    t.run({ t: 'antidetect.options', options: { blocked: ['https://www.Sitio.com/x', 'no es', 'sitio.com'] } });
    expect(antidetectOptions(t.box.state.settings)).toEqual({ ...DEFAULT_ANTIDETECT_OPTIONS, notes: true, blocked: ['sitio.com'] });
    expect(antidetectTop({ ...DEFAULT_ANTIDETECT_OPTIONS, favoritesBar: false })).toBe(80);
  });

  it('the normal version’s passwords are never offered in one', () => {
    const t = setup();
    const a = t.create('A', true);
    const passwords = { ...DEFAULT_PASSWORD_SETTINGS, onChords: [a.id] };
    expect(passwordsOnIn(passwords, a, {})).toBe(false);
    expect(passwordsOnIn(passwords, t.box.state.chords['c1']!, {})).toBe(true);
  });

  it('several are marked and renamed at once, and a normal space never', () => {
    const t = setup();
    for (const name of ['one', 'two']) t.create(name, true);
    const about = (id: string) => identityOf(t.box.state.settings, t.box.state.chords[id]).about;
    t.run({ t: 'antidetect.about', chordIds: ['s-one', 's-two', 'c1', 'gone'], about: { group: 'Ventas', tag: 'ads' } });
    expect([about('s-one'), about('s-two')]).toEqual([{ group: 'Ventas', tag: 'ads' }, { group: 'Ventas', tag: 'ads' }]);
    expect(t.box.state.settings.identity.chords['c1']).toBeUndefined();
    t.run({ t: 'antidetect.about', chordIds: ['s-one'], about: { group: null } });
    expect([about('s-one'), about('s-two')]).toEqual([{ tag: 'ads' }, { group: 'Ventas', tag: 'ads' }]);
    t.run({ t: 'antidetect.rename', names: { 's-one': 'Tienda #1', 's-two': '  ', c1: 'Otro' } });
    expect(['s-one', 's-two', 'c1'].map((id) => t.box.state.chords[id]!.name)).toEqual(['Tienda #1', 'two', 'Personal']);
  });
});
