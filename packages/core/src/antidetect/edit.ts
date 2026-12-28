/** Several antidetect profiles changed at once: what the panel's selection, a profile's menu and Settings do. */
import type { Draft } from 'immer';
import type { State } from '../model';
import { antidetectOptions, cleanIdentity, identityOf, type Identity, type IdentitySettings, type SpaceNotes } from './identity';
import { TAGS, type OwnTag } from './labels';
import { isAntidetectProfile } from './profile';

/** Null takes it away; what's left out stays. */
export type AboutChange = { [K in 'group' | 'tag' | 'state' | 'platform' | 'start' | 'pinned' | 'due' | 'remark' | 'pet']?: SpaceNotes[K] | null };

/** Another state starts from now, with no day to leave it nor anything said of it. */
export function changedAbout(was: SpaceNotes | undefined, change: AboutChange, now: number): SpaceNotes {
  const moved = change.state !== undefined && (change.state ?? undefined) !== was?.state;
  const said = { ...was, ...(moved ? { since: change.state ? now : null, due: null, remark: null } : {}), ...change };
  return Object.fromEntries(Object.entries(said).filter(([, v]) => v !== null && v !== undefined));
}

export function changeAbout(draft: Draft<State>, chordIds: readonly string[], change: AboutChange, now: number): void {
  for (const id of chordIds) {
    const chord = draft.chords[id];
    if (!chord || !isAntidetectProfile(chord.profileId)) continue;
    const identity = identityOf(draft.settings as State['settings'], chord);
    const next = cleanIdentity({ ...identity, about: changedAbout(identity.about, change, now) });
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
  const own = said([...antidetectOptions(settings).tags.map((t) => t.name), ...about.map((a) => a.tag)]).filter((tag) => !TAGS.some((t) => t.id === tag));
  return { tags: [...TAGS.map((t) => t.id), ...own], groups: said([...antidetectOptions(settings).groups, ...about.map((a) => a.group)]) };
}

/** A tag of your own, made or drawn another way. */
export function putTag(identity: IdentitySettings, tag: OwnTag): IdentitySettings {
  const options = antidetectOptions({ identity });
  const has = options.tags.some((t) => t.name === tag.name);
  return { ...identity, options: { ...options, tags: has ? options.tags.map((t) => (t.name === tag.name ? tag : t)) : [...options.tags, tag] } };
}
/** Gone, from the profiles that had it too. */
export function dropTag(identity: IdentitySettings, name: string): IdentitySettings {
  const options = antidetectOptions({ identity });
  const without = (own: Identity): Identity => {
    if (own.about?.tag !== name) return own;
    const { tag: _, ...about } = own.about;
    return { ...own, about };
  };
  return {
    ...identity,
    options: { ...options, tags: options.tags.filter((t) => t.name !== name) },
    chords: Object.fromEntries(Object.entries(identity.chords).map(([id, own]) => [id, without(own)])),
  };
}

/** A group by another name, or gone (null): its profiles go with the name, or are left in none. */
export function renameGroup(draft: Draft<State>, from: string, to: string | null, now: number): string[] {
  const settings = draft.settings as State['settings'];
  const inIt = Object.values(draft.chords).filter((c) => isAntidetectProfile(c.profileId) && identityOf(settings, c).about?.group === from);
  changeAbout(
    draft,
    inIt.map((c) => c.id),
    { group: to },
    now,
  );
  const { groups } = antidetectOptions(settings);
  return to === null ? groups.filter((g) => g !== from) : [...new Set([...groups.map((g) => (g === from ? to : g)), to])];
}
