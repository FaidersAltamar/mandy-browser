import { chordsLike, HOME_URL, isAntidetect, LITE, nodeList, seedState, sortedChords, type State } from '@chord/core';
import { describe, expect, it } from 'vitest';
import { antidetectLook } from '../../src/main/antidetect/look';
import { LiteStore, liteStart } from '../../src/main/lite';

const seeded = (): State => seedState({ now: 1, newId: () => crypto.randomUUID(), theme: antidetectLook(0, 'harbor').theme, homeUrl: 'https://example.com' });
const active = (state: State) => Object.values(state.windows).map((w) => state.chords[w.activeChordId]);
const profiles = (state: State) => sortedChords(state).filter((c) => isAntidetect(c) && chordsLike(state, c).includes(c));

describe('Mandy Ligera', () => {
  it('is off in every other build', () => {
    expect(LITE).toBe(false);
  });

  it('starts in a profile, with no welcome and nothing outside it', () => {
    const state = liteStart(seeded(), true);
    expect(state.settings.onboarded).toBe(true);
    expect(profiles(state).map((c) => c.name)).toEqual(['Perfil 1']);
    expect(active(state).every(isAntidetect)).toBe(true);
    expect(nodeList(state).map((n) => [n.chordId, n.kind === 'tab' && n.url])).toEqual([[profiles(state)[0]!.id, HOME_URL]]);
    expect(state.settings.identity.chords[profiles(state)[0]!.id]?.on).toBe(true);
  });

  it('keeps the profiles it had', () => {
    const before = liteStart(seeded(), true);
    const after = liteStart(before, false);
    expect(profiles(after).map((c) => c.id)).toEqual(profiles(before).map((c) => c.id));
  });

  it('never leaves the antidetect version', () => {
    const store = new LiteStore(liteStart(seeded(), true));
    const windowId = Object.keys(store.state.windows)[0]!;
    const normal = sortedChords(store.state).find((c) => !isAntidetect(c))!;
    store.dispatch({ t: 'window.mode', windowId, antidetect: false });
    store.dispatch({ t: 'chord.activate', windowId, chordId: normal.id });
    expect(active(store.state).every(isAntidetect)).toBe(true);
  });

  it.each(['trash', 'delete'] as const)('makes a profile before the last one goes (%s)', (how) => {
    const store = new LiteStore(liteStart(seeded(), true));
    const last = profiles(store.state)[0]!;
    store.dispatch(how === 'trash' ? { t: 'antidetect.trash', chordIds: [last.id], trashed: true } : { t: 'chord.delete', chordId: last.id });
    expect(profiles(store.state)).toHaveLength(1);
    expect(profiles(store.state)[0]!.id).not.toBe(last.id);
    expect(active(store.state).every(isAntidetect)).toBe(true);
  });
});
