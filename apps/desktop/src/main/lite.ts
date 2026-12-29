/**
 * Mandy Ligera (core's lite.ts says what it is). Its window is always in an antidetect profile: there's one from the first
 * launch, with no welcome, and one more is made before the last goes to the trash. The normal chord stays in the state,
 * which needs one, but empty: nothing ever loads outside a profile, with this computer's address.
 */
import { randomUUID } from 'node:crypto';
import {
  antidetectOptions,
  antidetectProfileId,
  apply,
  chordsLike,
  deleteNode,
  generateSeed,
  HOME_URL,
  isAntidetect,
  nodeList,
  numberedNames,
  randomPet,
  sortedChords,
  type Chord,
  type Command,
  type NewSpace,
  type State,
} from '@chord/core';
import { antidetectLook } from './antidetect/look';
import { Store } from './store';

/**
 * Its interface moves nothing: over a remote desktop each frame of an animation is a picture to send. As a style of its
 * own pages, never Chromium's reduced motion switch: sites read that one, and every profile would give the same answer.
 */
export const LITE_CSS = `*, *::before, *::after {
  transition-duration: 0s !important;
  transition-delay: 0s !important;
  animation-duration: 0s !important;
  animation-delay: 0s !important;
  animation-iteration-count: 1 !important;
  backdrop-filter: none !important;
  scroll-behavior: auto !important;
}`;

/** The profiles that aren't in the trash. */
const profilesOf = (state: State): Chord[] => sortedChords(state).filter((c) => isAntidetect(c) && chordsLike(state, c).includes(c));

function newProfile(state: State): NewSpace {
  const had = sortedChords(state).filter(isAntidetect);
  return {
    id: randomUUID(),
    profileId: antidetectProfileId(randomUUID()),
    name: numberedNames(
      'Perfil',
      1,
      had.map((c) => c.name),
    )[0]!,
    identity: { ...state.settings.identity.every, on: true, seed: generateSeed(), about: { platform: 'meta', tag: 'social', pet: randomPet([]) } },
    proxy: null,
    ...antidetectLook(had.length, 'harbor'),
  };
}

/** The state to start with. `first`: nothing was saved before. */
export function liteStart(initial: State, first: boolean): State {
  const ctx = { now: Date.now(), newId: () => randomUUID() };
  let state = initial;
  const made = profilesOf(state).length === 0;
  if (made) state = apply(state, { t: 'antidetect.create', spaces: [newProfile(state)], windowId: null }, ctx).state;
  state = structuredClone(state);
  const { settings } = state;
  settings.onboarded = true;
  settings.motion = { followSystem: true, commandBar: false, chordSlide: false, tabMoves: false, sidebar: false, colorBlend: false };
  settings.pagePreviews = false;
  settings.agentsEnabled = false;
  settings.checkForUpdates = false;
  // Yours to turn on again in Configuración general.
  if (first) settings.identity.options = { ...antidetectOptions(settings), card: false };
  for (const node of nodeList(state)) {
    if (isAntidetect(state.chords[node.chordId])) continue;
    deleteNode(state, node.id);
    delete state.live[node.id];
  }
  const [profile] = profilesOf(state);
  for (const window of Object.values(state.windows)) {
    for (const id of Object.keys(window.activeTab)) if (!isAntidetect(state.chords[id])) delete window.activeTab[id];
    if (isAntidetect(state.chords[window.activeChordId])) continue;
    window.activeChordId = profile!.id;
    window.activeTab[profile!.id] ??= null;
  }
  // The new one opens on its start page, as any other does.
  const [windowId] = Object.keys(state.windows);
  return made && windowId ? apply(state, { t: 'tab.open', windowId, url: HOME_URL }, ctx).state : state;
}

export class LiteStore extends Store {
  override dispatch(command: Command): void {
    // No way to the normal version, whatever asks for it.
    if (command.t === 'window.mode' && !command.antidetect) return;
    if (command.t === 'chord.activate' && !isAntidetect(this.state.chords[command.chordId])) return;
    const going = command.t === 'antidetect.trash' && command.trashed ? command.chordIds : command.t === 'chord.delete' ? [command.chordId] : [];
    if (going.length > 0 && profilesOf(this.state).every((c) => going.includes(c.id))) super.dispatch({ t: 'antidetect.create', spaces: [newProfile(this.state)], windowId: null });
    super.dispatch(command);
  }
}
