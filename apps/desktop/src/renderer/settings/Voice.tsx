/**
 * Settings → Voz: how Listen to this page reads. A voice for each language from the computer's own (the sound-effect
 * ones left out), and the speed, pitch and volume, each tried out with Probar.
 */
import { DEFAULT_SETTINGS, LISTEN_PITCH, LISTEN_RATE, LISTEN_VOLUME, listenLanguage, pickVoice, voiceKind, voicesFor, type ListenSettings } from '@chord/core';
import type { SettingsSnapshot } from '@chord/ipc';
import { Play, Square } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { Row, SectionHeader } from './controls';
import styles from './Settings.module.css';
import sites from './Sites.module.css';
import local from './Voice.module.css';

const SAMPLES: Record<string, string> = {
  es: 'Hola. Así te leeré las páginas en Mandy: con esta voz, a esta velocidad y con este volumen.',
  en: 'Hello. This is how I will read pages to you in Mandy: with this voice, at this speed and volume.',
  pt: 'Olá. É assim que vou ler as páginas para você no Mandy.',
  fr: 'Bonjour. Voici comment je lirai les pages pour vous dans Mandy.',
  de: 'Hallo. So lese ich dir in Mandy die Seiten vor.',
  it: 'Ciao. Ecco come ti leggerò le pagine in Mandy.',
};

const languageName = (lang: string): string => {
  try {
    const name = new Intl.DisplayNames(['es'], { type: 'language' }).of(lang) ?? lang;
    return name.charAt(0).toUpperCase() + name.slice(1);
  } catch {
    return lang;
  }
};

/** The computer's voices, as they arrive: Chromium lists them a moment after the page loads. */
function useVoices(): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => window.speechSynthesis.getVoices());
  useEffect(() => {
    const update = () => setVoices(window.speechSynthesis.getVoices());
    window.speechSynthesis.addEventListener('voiceschanged', update);
    update();
    return () => window.speechSynthesis.removeEventListener('voiceschanged', update);
  }, []);
  return voices;
}

export function Slider({ label, value, range, text, onChange }: { label: string; value: number; range: { min: number; max: number; step: number }; text: string; onChange(value: number): void }) {
  return (
    <span className={local.slider}>
      <input type="range" aria-label={label} min={range.min} max={range.max} step={range.step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <output className={local.value}>{text}</output>
    </span>
  );
}

export function VoiceSection({ snapshot }: { snapshot: SettingsSnapshot }) {
  const listen = snapshot.settings.listen;
  const voices = useVoices();
  const set = (patch: Partial<ListenSettings>) => void api.settings.set({ listen: patch });
  const languages = useMemo(() => {
    const bases = new Set(voices.filter((v) => voiceKind(v) !== 'effect').map((v) => listenLanguage(v.lang)));
    return [...bases].sort((a, b) => languageName(a).localeCompare(languageName(b), 'es'));
  }, [voices]);
  const [lang, setLang] = useState(() => listenLanguage(navigator.language) || 'es');
  const shown = languages.includes(lang) ? lang : (languages.find((l) => l === 'es') ?? languages[0] ?? lang);
  const forLang = useMemo(() => voicesFor(voices, shown), [voices, shown]);
  const best = forLang[0];
  const chosen = listen.voices[shown] ?? '';
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => () => window.speechSynthesis.cancel(), []);

  const chooseVoice = (uri: string) => {
    const next = { ...listen.voices };
    if (uri) next[shown] = uri;
    else delete next[shown];
    set({ voices: next });
  };
  const tryOut = () => {
    const synth = window.speechSynthesis;
    synth.cancel();
    if (speaking) return setSpeaking(false);
    const utterance = new SpeechSynthesisUtterance(SAMPLES[shown] ?? SAMPLES['en']!);
    const voice = pickVoice(voices, shown, listen);
    const match = voices.find((v) => v === voice);
    if (match) {
      utterance.voice = match;
      utterance.lang = match.lang;
    } else utterance.lang = shown;
    utterance.rate = listen.rate;
    utterance.pitch = listen.pitch;
    utterance.volume = listen.volume;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    synth.speak(utterance);
  };

  const percent = (v: number) => `${Math.round(v * 100)} %`;
  const times = (v: number) => `${v.toLocaleString('es', { maximumFractionDigits: 2 })}×`;
  const defaults = DEFAULT_SETTINGS.listen;
  return (
    <>
      <SectionHeader title="Voz" description="Cómo te lee Mandy las páginas con «Escuchar esta página». Usa las voces de tu computadora: nada sale de ella." />
      <div className={styles.group}>
        <Row
          label="Idioma"
          description="Cada idioma tiene su voz: una página en inglés se lee con la voz de inglés."
          control={
            <select className={sites.select} aria-label="Idioma" value={shown} onChange={(e) => setLang(e.target.value)}>
              {languages.map((l) => (
                <option key={l} value={l}>
                  {languageName(l)}
                  {listen.voices[l] ? ' · elegida' : ''}
                </option>
              ))}
            </select>
          }
        />
        <Row
          label="Voz"
          description={best ? `Automática usa la más natural que tienes: ${best.name}.` : 'Tu computadora no tiene voces para este idioma.'}
          changed={Boolean(chosen)}
          onReset={() => chooseVoice('')}
          control={
            <span className={local.controls}>
              <select className={sites.select} aria-label={`Voz para ${languageName(shown)}`} value={chosen} onChange={(e) => chooseVoice(e.target.value)}>
                <option value="">Automática</option>
                {forLang.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name}
                    {voiceKind(v) === 'plain' ? ' · sintética' : ''}
                  </option>
                ))}
              </select>
              <button type="button" className={local.try} onClick={tryOut} aria-pressed={speaking}>
                {speaking ? <Square size={12} strokeWidth={2} fill="currentColor" aria-hidden /> : <Play size={12} strokeWidth={2} fill="currentColor" aria-hidden />}
                {speaking ? 'Detener' : 'Probar'}
              </button>
            </span>
          }
        />
      </div>
      <div className={`${styles.group} ${styles.groupAfter}`}>
        <Row
          label="Velocidad"
          changed={listen.rate !== defaults.rate}
          onReset={() => set({ rate: defaults.rate })}
          control={<Slider label="Velocidad" value={listen.rate} range={LISTEN_RATE} text={times(listen.rate)} onChange={(rate) => set({ rate })} />}
        />
        <Row
          label="Tono"
          description="Más grave o más agudo."
          changed={listen.pitch !== defaults.pitch}
          onReset={() => set({ pitch: defaults.pitch })}
          control={<Slider label="Tono" value={listen.pitch} range={LISTEN_PITCH} text={times(listen.pitch)} onChange={(pitch) => set({ pitch })} />}
        />
        <Row
          label="Volumen"
          changed={listen.volume !== defaults.volume}
          onReset={() => set({ volume: defaults.volume })}
          control={<Slider label="Volumen" value={listen.volume} range={LISTEN_VOLUME} text={percent(listen.volume)} onChange={(volume) => set({ volume })} />}
        />
      </div>
      <p className={local.tip}>
        ¿Quieres voces más naturales? En el Mac abre Ajustes del Sistema → Accesibilidad → Contenido leído → Voz del sistema → Administrar voces, y descarga una voz «Mejorada» o «Premium» (por ejemplo Paulina, Mónica o Jorge). Aparecerá aquí al
        volver a abrir Ajustes.
      </p>
    </>
  );
}
