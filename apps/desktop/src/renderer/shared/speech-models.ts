/**
 * The two ways dictation writes, in words (S21 slice 4; docs/decisions/S21-dictation/live-words.html): what each does for you, what it needs, and
 * what's going on with its model. For the message box's card and Settings → Assistant → Dictation.
 */
import { languagesOf, type DictationKind, type SpeechModelsView, type SpeechModelState, type SpeechStoppedWhy } from '@chord/core';

export const NVIDIA_LICENSE = 'https://www.nvidia.com/en-us/agreements/enterprise-software/nvidia-open-model-license/';

interface Way {
  name: string;
  /** In Settings. */
  does: string;
  /** On the card. */
  card: string;
  size: string;
  memory: string;
  /** Its license has to be accepted before it's fetched. */
  accepts: boolean;
}

export const WAYS: Readonly<Record<DictationKind, Way>> = {
  live: { name: 'Muestra las palabras mientras hablas', does: 'Inglés. Mejor donde hay ruido.', card: 'Tus palabras aparecen mientras hablas, en inglés.', size: '660 MB', memory: '1 GB', accepts: true },
  after: { name: 'Escribe cuando terminas de hablar', does: 'Inglés, alemán, francés, español y otros 21 idiomas europeos. Mejor para textos largos.', card: 'Tus palabras se escriben cuando dejas de hablar, en inglés, alemán, francés, español y otros 21 idiomas europeos.', size: '670 MB', memory: '1.2 GB', accepts: false },
};

const mb = (bytes: number): number => Math.floor(bytes / 1_000_000);
/** *240 of 670 MB*. Never more than that: the size in words is a round one. */
export const arrived = (kind: DictationKind, have: number): string => `${Math.min(mb(have), Number.parseInt(WAYS[kind].size, 10))} de ${WAYS[kind].size}`;
/** *1.5 GB*. */
const gigabytes = (bytes: number): string => `${(Math.ceil(bytes / 100_000_000) / 10).toFixed(1)} GB`;

const WHY: Readonly<Record<SpeechStoppedWhy, string>> = {
  you: '',
  broke: 'Revisa tu conexión a internet.',
  proxy: 'Mandy no puede usar su proxy.',
  no: 'Ahora mismo no está en Hugging Face.',
  wrong: 'Lo que llegó no era correcto, así que Mandy no lo guardó.',
};
/** There's enough of it to be worth saying so: a megabyte and a bit. */
export const picksUp = (state: SpeechModelState): boolean => state.is === 'stopped' && state.have / state.total >= 1 / 600;
/** Under *The download stopped*: why, and what there is. */
export const stopped = (kind: DictationKind, state: Extract<SpeechModelState, { is: 'stopped' }>): string =>
  [WHY[state.why], picksUp(state) ? `Mandy tiene ${arrived(kind, state.have)} y continúa desde ahí.` : ''].filter(Boolean).join(' ') || 'Todavía no se ha descargado nada.';
/** With its card closed, the same in one line: *The speech model’s download stopped. Check your internet connection.* */
export const fell = (state: SpeechModelState): string | null => (state.is === 'stopped' && state.why !== 'you' ? `La descarga del modelo de voz se detuvo. ${WHY[state.why]}` : state.is === 'room' ? wrongWith('live', state) : null);
/** There's some of it that takes up room, and nothing is being done with it: it can be removed. */
export const hasRest = (state: SpeechModelState): boolean => state.is === 'stopped' || (state.is === 'room' && state.have > 0);
/** What's wrong with it, if anything is. */
export function wrongWith(kind: DictationKind, state: SpeechModelState): string | null {
  switch (state.is) {
    case 'stopped':
      return `La descarga se detuvo. ${stopped(kind, state)}`;
    case 'room':
      return `No hay espacio para el modelo de voz. Necesita ${gigabytes(state.needs)}.`;
    case 'damaged':
      return 'El modelo de voz estaba dañado, así que Mandy lo quitó.';
    case 'ready':
      return state.stays ? 'Mandy no pudo quitarlo. Inténtalo de nuevo en un momento.' : null;
    default:
      return null;
  }
}
/** Said before anything is fetched. It may pass, so *Download* still works. */
export const shortOfMemory = (needs: number): string => `Esta computadora no tiene suficiente memoria libre para dictar ahora mismo. Necesita ${gigabytes(needs)}.`;
const nameOf = (language: string): string | undefined => new Intl.DisplayNames('es', { type: 'language', fallback: 'none' }).of(language);
/** All that a way writes, by name: *Bulgarian, Croatian, … and Ukrainian*. */
export const languages = (kind: DictationKind): string => new Intl.ListFormat('es').format(languagesOf(kind).map((language) => nameOf(language)!).sort((a, b) => a.localeCompare(b, 'es')));
/** Codes for no language, or more than one. */
const NO_LANGUAGE = ['und', 'mul', 'zxx'];
/** *Neither of Chord’s speech models writes Japanese.* Null for one there's no name for. */
export function unwritten(language: string): string | null {
  const name = NO_LANGUAGE.includes(language) ? undefined : nameOf(language);
  return name ? `Ninguno de los modelos de voz de Mandy escribe en ${name}.` : null;
}
/** Chosen, or on its way, and the other is used till it's here. */
export const comes = (kind: DictationKind, view: SpeechModelsView): boolean => view.used !== null && view.used !== kind && (view.wants === kind || fetching(view) === kind);
/** Main didn't take it for a press of yours. */
export const UNHEARD = 'Presiónalo una vez más.';
/** What it takes for a moment as it starts, with either. */
export const STARTS_WITH = '1.6 GB';
/** The room on the disk either takes until it's ready, in words: the download, what's made of it, and some left free (`speechRoom`). */
export const ROOM = '1.6 GB';

/** How much of what's going on is done, from 0 to 1; null when nothing is. */
export const progress = (state: SpeechModelState): number | null => (state.is === 'fetching' ? state.have / state.total : state.is === 'making' ? state.done : null);

export const percent = (done: number): number => Math.round(done * 100);

/** For the microphone, with the card closed: how much of its download is done, in percent, and in words. All of it while it's being got ready. */
export function coming(view: SpeechModelsView | null): { percent: number; says: string } | null {
  const kind = view && fetching(view);
  if (!kind) return null;
  const state = view.states[kind];
  if (state.is !== 'fetching') return { percent: 100, says: 'Preparando el modelo de voz.' };
  const done = percent(state.have / state.total);
  return { percent: done, says: `Descargando el modelo de voz: ${done}%.` };
}

/** The model that's being got now, if one is: another has to wait for it. */
export const fetching = ({ states }: SpeechModelsView): DictationKind | null => (['live', 'after'] as const).find((kind) => progress(states[kind]) !== null) ?? null;
