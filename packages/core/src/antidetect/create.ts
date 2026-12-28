/**
 * New antidetect spaces, one or many at once. Main makes their ids, so it has each one's proxy sign-in and cookies in
 * place before a page of it can load; the reducer takes them whole from here, apart from how a normal space is made.
 */
import { generateKeyBetween } from 'fractional-indexing';
import type { Draft } from 'immer';
import type { Chord, ChordThemeSpec, State } from '../model';
import { cleanProxy, type ProxySettings } from '../proxy';
import { lastChordRank } from '../select';
import { cleanIdentity, type Identity } from './identity';
import { isAntidetectProfile } from './profile';

export const MAX_NEW_SPACES = 100;
const MAX_NAME = 64;

export interface NewSpace {
  id: string;
  /** antidetectProfileId's: anything else is refused, as it'd be someone's sign-ins. */
  profileId: string;
  name: string;
  icon: string;
  theme: ChordThemeSpec;
  identity: Identity;
  proxy: ProxySettings | null;
}

export function createSpaces(draft: Draft<State>, spaces: readonly NewSpace[], now: number): void {
  const { identity } = draft.settings;
  // Those of spaces gone for good (one that Undo can still bring back keeps its own).
  const kept = new Set([...Object.keys(draft.chords), ...draft.deletedChords.map((d) => d.chord.id)]);
  for (const id of Object.keys(identity.chords)) if (!kept.has(id)) delete identity.chords[id];

  for (const space of spaces.slice(0, MAX_NEW_SPACES)) {
    if (!isAntidetectProfile(space.profileId) || draft.chords[space.id]) continue;
    const proxy = space.proxy && cleanProxy(space.proxy);
    // One asked for and unreadable: never made without it, which would show this computer's address.
    if (space.proxy && !proxy) continue;
    identity.chords[space.id] = { ...cleanIdentity(space.identity), on: true };
    const chord: Chord = {
      id: space.id,
      profileId: space.profileId,
      name: space.name.trim().slice(0, MAX_NAME) || 'Espacio antidetect',
      icon: space.icon,
      theme: space.theme,
      rank: generateKeyBetween(lastChordRank(draft as State), null),
      createdAt: now,
      ...(proxy ? { proxy } : {}),
    };
    draft.chords[space.id] = chord;
  }
}

/** "Tienda" and 3 make "Tienda 1", "Tienda 2", "Tienda 3", past the numbers already used. */
export function numberedNames(base: string, count: number, taken: readonly string[]): string[] {
  const name = base.trim() || 'Espacio';
  const used = new Set(taken);
  const out: string[] = [];
  for (let n = 1; out.length < count; n++) if (!used.has(`${name} ${n}`)) out.push(`${name} ${n}`);
  return out;
}
