/** The line under the message box while you dictate, or when it couldn't (S21; plan.md: *When it can't*). Pure: Dictate.tsx shows it. */
import { DICTATION_SETTINGS, formatKeys, type DictationAction, type DictationKind, type DictationProblem, type DictationSign, type Platform, type SpeechModelState } from '@chord/core';
import { fell, picksUp, UNHEARD } from '../shared/speech-models';

/** What's shown without how loud it is, which only the bars follow. */
export type Shown = { is: 'off' | 'asking' } | { is: 'working'; slow: boolean; long?: boolean } | { is: 'listening'; soon: boolean; slow: boolean; waits: boolean } | Extract<DictationSign, { is: 'failed' }> | { is: 'busy' | 'unheard' | 'slow' | 'left' }
  /** A model you asked for has come. `first`: there was none before. */
  | { is: 'here'; first: boolean }
  /** Its download stopped by itself, with its card closed. `unheard`: main didn't take *Continue* for a press. */
  | { is: 'fell'; kind: DictationKind; state: SpeechModelState; unheard: boolean };

/** It says so this many seconds before it stops by itself. */
export const SOON = 10;
export const SOON_LINE = `Se detiene solo en ${SOON} segundos.`;

export const WAITS_LINE = 'Las palabras aparecen en un momento.';
/** Said once writing it down has taken this long: the model may still load, on a computer with little free memory. */
export const LONG_MS = 8000;
export const LONG_LINE = 'Esto tarda más de lo normal. Lo que dijiste sigue aquí.';
/** *Click, or hold Ctrl+Shift+D.* */
export const toStart = (platform: Platform): string => `Haz clic o mantén presionado ${formatKeys('Ctrl+Shift+D', platform)}.`;

const PROBLEMS: Record<Exclude<DictationProblem, 'part'>, string> = {
  refused: 'Mandy no puede usar tu micrófono.',
  missing: 'No se encontró ningún micrófono.',
  nothing: 'No se oyó nada. ¿Está encendido el micrófono correcto?',
  engine: 'Mandy no pudo transcribir eso. Lo que dijiste sigue aquí.',
  memory: 'No hay suficiente memoria libre para transcribir eso. Lo que dijiste sigue aquí: cierra algo y vuelve a intentarlo.',
};
const REFUSED: Partial<Record<Platform, string>> = { darwin: ' macOS está configurado para no permitirlo.', win32: ' Windows está configurado para no permitirlo.' };

/** As much of them as the line shows. */
const LEFT = 60;

/** Cut between characters, never inside one (an emoji, or a rarer Chinese one, is two of a string's units). */
function short(words: string): string {
  const characters = Array.from(words);
  return characters.length > LEFT ? `${characters.slice(0, LEFT).join('').trimEnd()}…` : words;
}

export interface Line {
  text: string;
  /** `problem`: something went wrong, said at once by a screen reader. `maybe`: good to know, or words to put in or not, said when it's quiet. `soon`: what it's about to do. */
  kind: 'problem' | 'maybe' | 'soon';
  /** The way out, when there's one. */
  button: { label: string; says: DictationAction | 'download' } | null;
}

export function lineFor(shown: Shown, platform: Platform): Line | null {
  if (shown.is === 'listening' && shown.soon) return { text: SOON_LINE, kind: 'soon', button: null };
  // While it goes on, and after: you may have finished before you saw it. Nothing is changed unless you say so.
  if (shown.is === 'slow' || ((shown.is === 'listening' || shown.is === 'working') && shown.slow)) return { text: 'Esta computadora es demasiado lenta para mostrar las palabras mientras hablas.', kind: 'problem', button: { label: 'Mejor escribir cuando termine', says: 'after' } };
  if (shown.is === 'listening' && shown.waits) return { text: WAITS_LINE, kind: 'soon', button: null };
  if (shown.is === 'working' && shown.long) return { text: LONG_LINE, kind: 'soon', button: null };
  if (shown.is === 'here') return { text: shown.first ? `Ya puedes hablar: haz clic en el micrófono o mantén presionado ${formatKeys('Ctrl+Shift+D', platform)}.` : 'Mandy ya usa el modelo que descargaste.', kind: 'maybe', button: null };
  if (shown.is === 'fell') return { text: [fell(shown.state), shown.unheard && UNHEARD].filter(Boolean).join(' '), kind: 'problem', button: { label: picksUp(shown.state) ? 'Continuar' : 'Reintentar', says: 'download' } };
  if (shown.is === 'left') return { text: 'Se detuvo al salir de esta ventana.', kind: 'maybe', button: null };
  if (shown.is === 'busy') return { text: 'Ya estás dictando en otra ventana.', kind: 'problem', button: null };
  if (shown.is === 'unheard') return { text: `Eso no lo inició. Mejor mantén presionado ${formatKeys('Ctrl+Shift+D', platform)} en el cuadro de mensaje.`, kind: 'problem', button: null };
  if (shown.is !== 'failed') return null;
  const { why, kept, left } = shown;
  // The words themselves, so you see at a glance whether you said them.
  if (left || why === 'part') return { text: `${why === 'nothing' ? 'Quizá se oyó' : 'No sé si dijiste'}: “${short(left)}”`, kind: 'maybe', button: { label: 'Insertarlo', says: 'again' } };
  const text = (shown.microphone ? `No se oyó nada de “${shown.microphone}”. ¿Está encendido y es el correcto?` : PROBLEMS[why]) + (why === 'refused' ? (REFUSED[platform] ?? '') : '');
  if (why === 'refused' && DICTATION_SETTINGS[platform]) return { text, kind: 'problem', button: { label: 'Abrir ajustes', says: 'settings' } };
  // What's kept is written down; otherwise you say it again.
  return { text, kind: 'problem', button: { label: 'Reintentar', says: kept ? 'again' : 'start' } };
}
