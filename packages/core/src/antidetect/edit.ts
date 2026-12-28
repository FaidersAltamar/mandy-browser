/** Several antidetect profiles changed at once: what the panel's selection, a profile's menu and Settings do. */
import type { Draft } from 'immer';
import type { State } from '../model';
import { cleanIdentity, identityOf, type SpaceNotes } from './identity';
import { TAGS } from './labels';
import { isAntidetectProfile } from './profile';

/** Null takes it away; what's left out stays. */
export type AboutChange = { [K in 'group' | 'tag' | 'state' | 'platform' | 'start' | 'pinned']?: SpaceNotes[K] | null };

export function changeAbout(draft: Draft<State>, chordIds: readonly string[], change: AboutChange): void {
  for (const id of chordIds) {
    const chord = draft.chords[id];
    if (!chord || !isAntidetectProfile(chord.profileId)) continue;
    const identity = identityOf(draft.settings as State['settings'], chord);
    const about = Object.fromEntries(Object.entries({ ...identity.about, ...change }).filter(([, v]) => v !== null && v !== undefined));
    const next = cleanIdentity({ ...identity, about });
    if (JSON.stringify(next) !== JSON.stringify(identity)) draft.settings.identity.chords[id] = next;
  }
}

export function renameSpaces(draft: Draft<State>, names: Readonly<Record<string, string>>): void {
  for (const [id, name] of Object.entries(names)) {
    const chord = Object.hasOwn(draft.chords, id) ? draft.chords[id] : undefined;
    const next = name.trim().slice(0, 64).trim();
    if (chord && next && isAntidetectProfile(chord.profileId)) chord.name = next;
  }
}

/** "Tienda" from 5 is "Tienda #5", "Tienda #6"…, in the order given. */
export const namesFrom = (base: string, first: number, chordIds: readonly string[]): Record<string, string> => Object.fromEntries(chordIds.map((id, i) => [id, `${base.trim()} #${first + i}`.trim()]));

/** The tags there are to choose from, TAGS and those of your own; and the groups. */
export function marksUsed(settings: State['settings']): { tags: string[]; groups: string[] } {
  const about = Object.values(settings.identity.chords).map((i) => i.about ?? {});
  const said = (list: (string | undefined)[]) => [...new Set(list.filter((v) => v !== undefined))].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
  const own = said(about.map((a) => a.tag)).filter((tag) => !TAGS.some((t) => t.id === tag));
  return { tags: [...TAGS.map((t) => t.id), ...own], groups: said(about.map((a) => a.group)) };
}
