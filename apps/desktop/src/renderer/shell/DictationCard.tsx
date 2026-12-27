/**
 * The card the microphone opens while there's no speech model, and *Write when I stop instead* while that way's own isn't here (S21 slice 4; the
 * approved looks are in docs/decisions/S21-dictation). Nothing
 * is fetched before *Download*. It can be closed while it's going on, and the microphone opens it again.
 *
 * The keyboard stays in the message box as it opens: what you type then is yours, and never an answer to it. Tab, or the microphone once more,
 * goes to the card itself, and no key held down, nor any press in its first moment, downloads anything.
 */
import type { DictationKind, SpeechModelsView } from '@chord/core';
import { durations } from '@chord/tokens';
import { Mic, X } from 'lucide-react';
import { useEffect, useEffectEvent, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { arrived, fetching, hasRest, NVIDIA_LICENSE, percent, picksUp, progress, ROOM, shortOfMemory, STARTS_WITH, stopped, UNHEARD, unwritten, WAYS, wrongWith } from '../shared/speech-models';
import { changing, still } from '../shared/still';
import { announce } from './announce';
import { api } from './api';
import styles from './Assistant.module.css';

/** The models, while the card is there. `changed`: for once the card shows what's new (still.ts). */
function useModels(card: RefObject<HTMLElement | null>): { view: SpeechModelsView | null; changed(): void } {
  const [view, setView] = useState<SpeechModelsView | null>(null);
  const changed = useRef<(() => void) | null>(null);
  useEffect(() => {
    let later = false;
    const off = api.dictation.models.onChanged((next) => {
      later = true;
      // The panel as it is until now. (With no card yet, it's as when it opens.)
      changed.current = card.current && changing(card.current);
      setView(next);
    });
    void api.dictation.models.view().then((now) => {
      if (!later) setView(now);
    });
    return off;
  }, [card]);
  // As it opens: the press that opened it has had its own.
  return {
    view,
    changed: () => {
      const once = changed.current ?? (() => still(card.current));
      changed.current = null;
      once();
    },
  };
}

/** The keys are in this card, or nowhere. */
const nobodys = (card: HTMLElement | null): boolean => {
  const at = document.activeElement;
  return !at || at === document.body || !!card?.contains(at);
};

/** `go`: goes up as the keyboard is to go to the card. */
export function DictationCard({ go, close, onLink }: { go: number; close(focus?: boolean): void; onLink(url: string): void }) {
  const card = useRef<HTMLDivElement>(null);
  const { view, changed: settled } = useModels(card);
  const what = useId();
  const agree = useId();
  const here = view !== null && view.used === view.wants;
  /** You can dictate already, with the other one. */
  const second = view !== null && !here && view.used !== null;
  // It's here, which the line in its place says: the microphone is what you wanted. What you're typing meanwhile isn't interrupted.
  const arrivedNow = useEffectEvent(() => {
    settled();
    close(nobodys(card.current));
  });
  useEffect(() => {
    if (here) arrivedNow();
  }, [here]);
  // The one that's being got, whoever asked; else the one you chose, or that suits this computer.
  const kind: DictationKind | null = view && (fetching(view) ?? view.wants);
  const state = view && kind && view.states[kind];
  const shown = state !== null && !here;
  const doing = state !== null && progress(state) !== null;
  const opened = useEffectEvent(() => announce(`${doing ? 'Obteniendo el modelo de voz.' : (kind && state && wrongWith(kind, state)) || (second && kind ? `${WAYS[kind].name} necesita su propio modelo de voz.` : 'El dictado necesita primero un modelo de voz.')} Presiona Tab para ir a él.`));
  useEffect(() => {
    if (shown) opened();
  }, [shown]);
  useEffect(() => {
    if (shown && go > 0) card.current?.focus();
  }, [shown, go]);
  const is = state?.is;
  // Another model's is another card too.
  const which = `${kind} ${is}`;
  // Its first moment, and each time it changes: no press counts (still.ts), and *Download* looks it.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!shown || doing) return;
    const timer = setTimeout(() => setReady(true), durations.promptInputDelay);
    return () => {
      clearTimeout(timer);
      setReady(false);
    };
  }, [shown, doing, which]);
  /** What it was at a press that didn't count. */
  const [unheardAt, setUnheardAt] = useState<string | null>(null);
  // The button you pressed is gone with what it was for: the keys go to the card, and not to what's there now.
  const before = useRef({ which, is });
  const changed = useEffectEvent(() => {
    settled();
    if (shown && before.current.which !== which && document.activeElement === document.body) card.current?.focus();
    // It stopped by itself.
    if (state && before.current.which.startsWith(kind!) && (before.current.is === 'fetching' || before.current.is === 'making') && (is === 'stopped' || is === 'room')) announce(wrongWith(kind, state) ?? '');
    before.current = { which, is };
  });
  useEffect(() => changed(), [which, shown]);
  if (!view || !kind || !state || here) return null;
  const way = WAYS[kind];
  const memory = `Mientras dictas usa unos ${way.memory} de memoria, y ${STARTS_WITH} por un momento al iniciar.`;
  const disk = `Tu disco necesita ${ROOM} libres para él.`;
  const act = (action: 'download' | 'cancel') => void api.dictation.models.act(kind, action).then((heard) => setUnheardAt(heard ? null : which));
  const button = (label: string, look: string | undefined, press: () => void) => (
    <button
      type="button"
      className={look}
      onClick={(e) => {
        still(e.currentTarget);
        press();
      }}
    >
      {label}
    </button>
  );
  const removeIt = () => button('Quitarlo', `${styles.quiet} ${styles.speechLeft}`, () => act('cancel'));
  const notNow = button('Ahora no', styles.secondary, () => close());
  const download = (label: string) => (
    <button type="button" className={styles.primary} data-waiting={!ready || undefined} aria-disabled={!ready || undefined} aria-describedby={`${what} ${agree}`} onClick={(e) => {
      still(e.currentTarget);
      act('download');
    }}>
      {label}
    </button>
  );
  /** What *Download* takes you into: beside the buttons, and never scrolled away from them. */
  const terms = (size: boolean) =>
    (size || way.accepts) && (
      <p id={agree} className={styles.speechTerms} data-low={!way.accepts || undefined}>
        {/* In a low panel, where the words above scroll away. */}
        {size && (
          <span data-low>
            Una descarga de <b>{way.size}</b>.{' '}
          </span>
        )}
        {way.accepts && (
          <>
            Al descargarlo aceptas{' '}
            <button type="button" className={styles.link} onClick={() => onLink(NVIDIA_LICENSE)}>
              la licencia de NVIDIA
            </button>
            .<span className={styles.speechLicensed}>Con licencia de NVIDIA Corporation bajo la NVIDIA Open Model License</span>
          </>
        )}
      </p>
    );
  /** `away`: a ✕, where no other button puts it away. */
  const part = (title: string, body: ReactNode, actions: ReactNode, { away = false, under = null }: { away?: boolean; under?: ReactNode } = {}) => (
    <div
      ref={card}
      className={styles.speechCard}
      role="group"
      aria-label={title}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        close();
      }}
    >
      <div className={styles.speechTitle}>
        <Mic size={16} strokeWidth={1.75} aria-hidden />
        <span>{title}</span>
        {away && (
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Cerrar"
            title="Cerrar"
            onClick={(e) => {
              still(e.currentTarget);
              close();
            }}
          >
            <X size={14} strokeWidth={1.75} />
          </button>
        )}
      </div>
      <div className={styles.speechText}>
        {body}
        {unheardAt === which && <p role="alert">{UNHEARD}</p>}
      </div>
      {under}
      {/* New ones each time: none of them has the keyboard because another had. */}
      <div key={which} className={styles.speechActions}>
        {actions}
      </div>
    </div>
  );
  const done = progress(state);
  if (done !== null)
    return part(
      state.is === 'making' ? 'Preparando el modelo de voz' : 'Obteniendo el modelo de voz',
      <>
        <div className={styles.speechBar} role="progressbar" aria-label="Modelo de voz" aria-valuenow={percent(done)} aria-valuetext={state.is === 'fetching' ? arrived(kind, state.have) : `${percent(done)}%`}>
          <span style={{ transform: `scaleX(${done})` }} />
        </div>
        {state.is === 'fetching' && <p>{arrived(kind, state.have)}. Puedes seguir navegando.</p>}
      </>,
      button('Cancelar', styles.secondary, () => act('cancel')),
      { away: true },
    );
  if (state.is === 'stopped')
    return part(
      'La descarga se detuvo',
      <p id={what}>{stopped(kind, state)}</p>,
      <>
        {removeIt()}
        {download(picksUp(state) ? 'Continuar' : 'Reintentar')}
      </>,
      { away: true, under: terms(false) },
    );
  const wrong = wrongWith(kind, state);
  if (wrong)
    return part(
      'Habla en lugar de escribir',
      <p id={what}>{wrong}</p>,
      <>
        {hasRest(state) ? removeIt() : notNow}
        {download(state.is === 'room' ? 'Reintentar' : 'Descargar de nuevo')}
      </>,
      { away: hasRest(state), under: terms(state.is === 'damaged') },
    );
  if (second)
    return part(
      way.name,
      <>
        <p>{way.card}</p>
        <p id={what}>
          Necesita su propio modelo de voz: una descarga de <b>{way.size}</b> desde Hugging Face, una sola vez. {disk} {memory} Hasta que llegue, el dictado sigue como está.
        </p>
      </>,
      <>
        {notNow}
        {download('Descargar')}
      </>,
      { under: terms(true) },
    );
  const neither = view.unwritten && unwritten(view.unwritten);
  return part(
    'Habla en lugar de escribir',
    <>
      <p>{way.card} Todo ocurre en esta computadora: tu voz nunca sale de ella y no se guarda nada.</p>
      <p id={what}>
        Primero necesita un modelo de voz: una descarga de <b>{way.size}</b> desde Hugging Face, una sola vez. {disk} {memory}
      </p>
      {neither && <p>{neither}</p>}
      {view.short !== null && <p>{shortOfMemory(view.short)}</p>}
    </>,
    <>
      {button('Otras opciones', `${styles.quiet} ${styles.speechLeft}`, () => void api.dictation.act('choices'))}
      {notNow}
      {download('Descargar')}
    </>,
    { under: terms(true) },
  );
}
