/**
 * Listen to this page: the voice for each language, the speed, pitch and volume (Settings → Voz), and how a voice is
 * chosen from the computer's own when none is: never one of its sound-effect voices.
 */

export interface ListenSettings {
  /** The voice chosen for a language (`es`, `en`…), by its `voiceURI`; a language with none gets the best one there is. */
  voices: Record<string, string>;
  rate: number;
  pitch: number;
  volume: number;
}

export const DEFAULT_LISTEN: ListenSettings = { voices: {}, rate: 1, pitch: 1, volume: 1 };

export const LISTEN_RATE = { min: 0.5, max: 2, step: 0.05 } as const;
export const LISTEN_PITCH = { min: 0.5, max: 1.5, step: 0.05 } as const;
export const LISTEN_VOLUME = { min: 0.1, max: 1, step: 0.05 } as const;
const VOICES_MAX = 30;

const clampTo = (value: unknown, range: { min: number; max: number; step: number }, fallback: number): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const stepped = Math.round(value / range.step) * range.step;
  return Math.round(Math.min(range.max, Math.max(range.min, stepped)) * 100) / 100;
};

/** A language's key: its base, lowercased (`es-MX` → `es`). */
export const listenLanguage = (lang: string): string => lang.toLowerCase().split(/[-_]/)[0] ?? '';

export function cleanListenSettings(current: ListenSettings, patch: unknown): ListenSettings {
  const p = patch && typeof patch === 'object' ? (patch as Record<string, unknown>) : {};
  let voices = current.voices;
  if (p['voices'] && typeof p['voices'] === 'object') {
    voices = {};
    for (const [lang, uri] of Object.entries(p['voices'] as Record<string, unknown>)) {
      if (!/^[a-z]{2,3}$/.test(lang) || typeof uri !== 'string' || !uri || uri.length > 300) continue;
      if (Object.keys(voices).length >= VOICES_MAX) break;
      voices[lang] = uri;
    }
  }
  return {
    voices,
    rate: clampTo(p['rate'], LISTEN_RATE, current.rate),
    pitch: clampTo(p['pitch'], LISTEN_PITCH, current.pitch),
    volume: clampTo(p['volume'], LISTEN_VOLUME, current.volume),
  };
}

/** What a voice from the Web Speech API carries (core has no DOM types). */
export interface VoiceLike {
  name: string;
  lang: string;
  voiceURI: string;
  localService: boolean;
}

/** macOS's sound-effect and joke voices: whispers, bells, organs, robots. Never chosen for you. */
const EFFECT_VOICES = new Set([
  'albert',
  'bad news',
  'bahh',
  'bells',
  'boing',
  'bubbles',
  'cellos',
  'deranged',
  'good news',
  'hysterical',
  'jester',
  'organ',
  'pipe organ',
  'superstar',
  'trinoids',
  'whisper',
  'wobble',
  'zarvox',
  'fred',
  'junior',
  'ralph',
  'kathy',
  'princess',
]);
/** macOS's older synthetic voices, in every language: understandable, but flat. */
const PLAIN_VOICES = new Set(['eddy', 'flo', 'grandma', 'grandpa', 'reed', 'rocko', 'sandy', 'shelley']);
/** Voices that sound natural, by name. */
const GOOD_VOICES = new Set([
  'paulina',
  'mónica',
  'monica',
  'jorge',
  'juan',
  'diego',
  'francisca',
  'marisol',
  'angélica',
  'angelica',
  'isabela',
  'carlos',
  'soledad',
  'samantha',
  'alex',
  'ava',
  'allison',
  'susan',
  'tom',
  'evan',
  'nathan',
  'zoe',
  'daniel',
  'karen',
  'moira',
  'tessa',
  'serena',
  'luciana',
  'joana',
  'thomas',
  'amélie',
  'anna',
  'alice',
]);

const baseName = (voice: VoiceLike): string =>
  voice.name
    .toLowerCase()
    .replace(/\s*\(.*\)\s*$/, '')
    .trim();

export type VoiceKind = 'natural' | 'plain' | 'effect';

export function voiceKind(voice: VoiceLike): VoiceKind {
  const name = baseName(voice);
  if (EFFECT_VOICES.has(name)) return 'effect';
  if (PLAIN_VOICES.has(name)) return 'plain';
  return 'natural';
}

function score(voice: VoiceLike, lang: string): number {
  const name = voice.name.toLowerCase();
  let points = 0;
  if (/premium|enhanced|mejorad|siri|natural|neural/.test(name)) points += 4;
  if (GOOD_VOICES.has(baseName(voice))) points += 3;
  if (voiceKind(voice) === 'plain') points -= 3;
  if (voice.lang.toLowerCase().replace('_', '-') === lang.toLowerCase()) points += 1;
  if (voice.localService) points += 1;
  return points;
}

/** A language's voices, best first, without the sound-effect ones. */
export function voicesFor(voices: readonly VoiceLike[], lang: string): VoiceLike[] {
  const base = listenLanguage(lang);
  return voices
    .filter((v) => listenLanguage(v.lang) === base && voiceKind(v) !== 'effect')
    .sort((a, b) => score(b, lang) - score(a, lang) || a.name.localeCompare(b.name));
}

/** The voice to read a page in `lang`: the one chosen for its language, else the best there is. */
export function pickVoice(voices: readonly VoiceLike[], lang: string, settings: ListenSettings): VoiceLike | null {
  const chosen = settings.voices[listenLanguage(lang)];
  if (chosen) {
    const voice = voices.find((v) => v.voiceURI === chosen);
    if (voice) return voice;
  }
  return voicesFor(voices, lang)[0] ?? null;
}
