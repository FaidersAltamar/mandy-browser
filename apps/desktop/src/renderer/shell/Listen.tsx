/**
 * Listen to this page (Meridian's "Listen to this page"): main sends the page's article, and the shell reads it aloud with
 * the computer's own voices (the Web Speech API: nothing leaves the computer), with Settings → Voz's voice, speed, pitch
 * and volume. A card above the sidebar's footer, like Now playing's, pauses, skips a passage either way, changes the speed
 * for this reading and stops.
 */
import { pickVoice, type ListenSettings } from '@chord/core';
import type { ListenStart } from '@chord/ipc';
import { durations, space } from '@chord/tokens';
import { AudioLines, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import { AnimatePresence, motion, type Transition } from 'motion/react';
import { useEffect, useState } from 'react';
import { api } from './api';
import styles from './App.module.css';

const ICON = { size: 16, strokeWidth: 1.75 } as const;
/** The longest passage spoken at once: Chromium's voices can stop partway through a long one. */
const PASSAGE_MAX = 240;
const RATES = [0.75, 1, 1.25, 1.5, 2] as const;

interface Job extends ListenStart {
  key: number;
  passages: string[];
  at: number;
}

/** The text in passages of whole sentences, each short enough to be spoken in one go. */
export function passagesOf(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split(/\n+/)) {
    let current = '';
    for (const sentence of line.split(/(?<=[.!?…:;])\s+/)) {
      const words = sentence.trim();
      if (!words) continue;
      if (current && current.length + words.length + 1 > PASSAGE_MAX) {
        out.push(current);
        current = '';
      }
      if (words.length <= PASSAGE_MAX) {
        current = current ? `${current} ${words}` : words;
        continue;
      }
      // A sentence longer than a passage: cut at spaces.
      let rest = words;
      while (rest.length > PASSAGE_MAX) {
        const cut = rest.lastIndexOf(' ', PASSAGE_MAX);
        const at = cut > PASSAGE_MAX / 2 ? cut : PASSAGE_MAX;
        out.push(rest.slice(0, at).trim());
        rest = rest.slice(at).trim();
      }
      current = rest;
    }
    if (current) out.push(current);
  }
  return out;
}

/** The voice for a language: the one chosen in Settings → Voz, else the best of the computer's (never a sound effect). */
function voiceFor(lang: string, settings: ListenSettings): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  const picked = pickVoice(voices, lang, settings);
  return voices.find((v) => v === picked) ?? null;
}

/** Shows how fast it reads: 1.25 → "1,25×". */
const rateText = (rate: number) => `${rate.toLocaleString('es', { maximumFractionDigits: 2 })}×`;

export function ListenCard({ enter, settings }: { enter: Transition; settings: ListenSettings }) {
  const [job, setJob] = useState<Job | null>(null);
  const [paused, setPaused] = useState(false);
  /** This reading's speed from the card; null follows Settings → Voz. */
  const [cardRate, setCardRate] = useState<number | null>(null);
  const rate = cardRate ?? settings.rate;
  const { pitch, volume } = settings;
  const chosen = settings.voices;

  useEffect(
    () =>
      api.listen.onStart((event) => {
        window.speechSynthesis.cancel();
        setPaused(false);
        setCardRate(null);
        const passages = passagesOf(event.text);
        setJob(passages.length ? { ...event, key: Date.now(), passages, at: 0 } : null);
      }),
    [],
  );

  const key = job?.key;
  const passage = job ? job.passages[job.at] : undefined;
  const lang = job?.lang || navigator.language || 'es';
  useEffect(() => {
    if (key === undefined || passage === undefined) return;
    const synth = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(passage);
    const voice = voiceFor(lang, { voices: chosen, rate, pitch, volume });
    utterance.lang = voice?.lang ?? lang;
    if (voice) utterance.voice = voice;
    utterance.rate = rate;
    utterance.pitch = pitch;
    utterance.volume = volume;
    utterance.onend = () => setJob((j) => (j?.key !== key ? j : j.at + 1 < j.passages.length ? { ...j, at: j.at + 1 } : null));
    utterance.onerror = (event) => {
      if (event.error !== 'interrupted' && event.error !== 'canceled') setJob((j) => (j?.key === key ? null : j));
    };
    // Skipping or a new speed while paused goes on speaking: a paused queue would hold the new passage too.
    if (synth.paused) synth.resume();
    synth.speak(utterance);
    return () => {
      utterance.onend = null;
      utterance.onerror = null;
      synth.cancel();
    };
  }, [key, passage, lang, rate, pitch, volume, chosen]);

  const stop = () => {
    window.speechSynthesis.cancel();
    setJob(null);
    setPaused(false);
  };
  const skip = (by: number) => {
    setPaused(false);
    setJob((j) => (j ? { ...j, at: Math.max(0, Math.min(j.passages.length - 1, j.at + by)) } : j));
  };
  const togglePause = () => {
    if (paused) window.speechSynthesis.resume();
    else window.speechSynthesis.pause();
    setPaused(!paused);
  };
  const nextRate = () => {
    setPaused(false);
    setCardRate(RATES.find((r) => r > rate + 0.01) ?? RATES[0]);
  };

  const exit = { opacity: 0, y: space[1], transition: { duration: durations.fadeFast / 1000 } };
  return (
    <AnimatePresence initial={false}>
      {job && (
        <motion.div
          key="listen"
          role="group"
          aria-label="Escuchando esta página"
          className={styles.nowPlaying}
          data-playing={!paused || undefined}
          initial={{ opacity: 0, y: space[2] }}
          animate={{ opacity: 1, y: 0 }}
          exit={exit}
          transition={enter}
        >
          <div className={styles.nowPlayingTrack}>
            <AudioLines {...ICON} aria-hidden />
            <div className={styles.nowPlayingText}>
              <span className={`${styles.nowPlayingTitle} ${styles.ellipsis}`}>{job.title || 'Esta página'}</span>
              <span className={`${styles.nowPlayingByline} ${styles.ellipsis}`}>
                Escuchando · {job.at + 1} de {job.passages.length}
              </span>
            </div>
          </div>
          <div className={styles.nowPlayingBar}>
            <button type="button" className={styles.iconButton} aria-label="Pasaje anterior" title="Pasaje anterior" disabled={job.at === 0} onClick={() => skip(-1)}>
              <SkipBack {...ICON} />
            </button>
            <button
              type="button"
              className={styles.nowPlayingPlay}
              aria-label={paused ? 'Seguir leyendo' : 'Pausar'}
              title={paused ? 'Seguir leyendo' : 'Pausar'}
              onClick={togglePause}
            >
              {paused ? <Play {...ICON} fill="currentColor" /> : <Pause {...ICON} fill="currentColor" />}
            </button>
            <button
              type="button"
              className={styles.iconButton}
              aria-label="Pasaje siguiente"
              title="Pasaje siguiente"
              disabled={job.at + 1 >= job.passages.length}
              onClick={() => skip(1)}
            >
              <SkipForward {...ICON} />
            </button>
            <button type="button" className={styles.nowPlayingTab} aria-label={`Velocidad: ${rateText(rate)}`} title="Cambiar la velocidad (la de siempre está en Ajustes → Voz)" onClick={nextRate}>
              <span className={styles.ellipsis}>{rateText(rate)}</span>
            </button>
            <button type="button" className={styles.iconButton} aria-label="Dejar de escuchar" title="Dejar de escuchar" onClick={stop}>
              <X {...ICON} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
