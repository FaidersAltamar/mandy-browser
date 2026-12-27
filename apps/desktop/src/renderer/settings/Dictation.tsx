/** Settings → Assistant → Dictation (S21 slice 4): on or off, and the two ways it writes, each with its speech model. */
import { DEFAULT_SETTINGS, DICTATION_KINDS, formatKeys, languagesOf, type DictationKind, type Platform, type SpeechModelAction, type SpeechModelsView } from '@chord/core';
import type { SettingsSnapshot } from '@chord/ipc';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { arrived, comes, fetching, hasRest, languages, NVIDIA_LICENSE, percent, picksUp, progress, STARTS_WITH, UNHEARD, WAYS, wrongWith } from '../shared/speech-models';
import { still } from '../shared/still';
import { api } from './api';
import { RadioGroup, Row, Switch } from './controls';
import styles from './Settings.module.css';

/** `focus`: goes up each time Settings is opened here. */
export function Dictation({ settings, platform, focus }: { settings: SettingsSnapshot['settings']; platform: Platform; focus: number }) {
  const { dictate, enabled, tidyDictation } = settings.assistant;
  const [view, setView] = useState<SpeechModelsView | null>(null);
  useEffect(() => {
    let later = false;
    const off = api.settings.speechModels.onChanged((next) => {
      later = true;
      setView(next);
    });
    void api.settings.speechModels.view().then((now) => {
      if (!later) setView(now);
    });
    return off;
    // What you choose changes what's used.
  }, [settings.assistant.dictation]);
  const set = (patch: Partial<SettingsSnapshot['settings']['assistant']>) => void api.settings.set({ assistant: patch });
  const title = useRef<HTMLHeadingElement>(null);
  const there = view !== null;
  // Once the ways are there too, and at the one that's chosen. With dictation off there are none, and it's the title.
  useEffect(() => {
    if (focus === 0 || (dictate && !there)) return;
    title.current?.scrollIntoView({ block: 'start' });
    (title.current?.parentElement?.querySelector<HTMLElement>('[data-still] > [aria-checked="true"]') ?? title.current)?.focus({ preventScroll: true });
  }, [focus, there]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <h2 ref={title} tabIndex={-1} className={styles.groupTitle}>
        Dictado
      </h2>
      <div className={styles.group}>
        <Row
          label="Dictar mensajes"
          description={`Un micrófono en el cuadro de mensaje, hasta dos minutos cada vez. Haz clic en él o usa ${formatKeys('Ctrl+Shift+D', platform)}: mantenlo presionado para hablar, o tócalo para empezar y parar. No se envía nada hasta que tú lo envíes.`}
          changed={dictate !== DEFAULT_SETTINGS.assistant.dictate}
          onReset={() => set({ dictate: DEFAULT_SETTINGS.assistant.dictate })}
          control={<Switch label="Dictar mensajes" checked={dictate} onChange={(on) => set({ dictate: on })} />}
        />
      </div>
      {dictate && view && (
        <>
          <RadioGroup className={`${styles.group} ${styles.groupAfter}`} label="Cómo escribe">
            {DICTATION_KINDS.map((kind) => (
              <Way key={kind} kind={kind} view={view} chosen={view.wants === kind} on={enabled} choose={() => set({ dictation: kind })} />
            ))}
          </RadioGroup>
          <div className={`${styles.group} ${styles.groupAfter}`}>
            <Row
              label="Pulir lo que digo"
              description="En inglés: omite “um” y “uh”, y escribe precios, porcentajes y direcciones web como los teclearías."
              changed={tidyDictation !== DEFAULT_SETTINGS.assistant.tidyDictation}
              onReset={() => set({ tidyDictation: DEFAULT_SETTINGS.assistant.tidyDictation })}
              control={<Switch label="Pulir lo que digo" checked={tidyDictation} onChange={(on) => set({ tidyDictation: on })} />}
            />
          </div>
        </>
      )}
    </>
  );
}

/** One way to write: the choice, what you can do with its model now, and under them how far that is or what's wrong. `on`: the assistant is. */
function Way({ kind, view, chosen, on, choose }: { kind: DictationKind; view: SpeechModelsView; chosen: boolean; on: boolean; choose(): void }) {
  const state = view.states[kind];
  const way = WAYS[kind];
  const other = fetching(view);
  const writing = view.writing === kind;
  // One at a time, and for the assistant's own box.
  const waits = other !== null || !on;
  /** What it was at a press that didn't count. */
  const [unheardAt, setUnheardAt] = useState<string | null>(null);
  // The button that had the keys is gone with what it was for: they go to the one that's there now.
  const main = useRef<HTMLButtonElement>(null);
  const choice = useRef<HTMLButtonElement>(null);
  /** The keys are in this row, or were as what had them went: that's no blur, and React hears of none. */
  const had = useRef(false);
  const row = useRef<HTMLDivElement>(null);
  const was = useRef(state.is);
  /** *Remove* was pressed, and asks. */
  const [asks, setAsks] = useState(false);
  useEffect(() => {
    // Not as the page is opened.
    if (was.current !== state.is) still(row.current);
    was.current = state.is;
  }, [state.is]);
  /** The keys go on in this row, if they were with a button of it that has gone, or that's off now: that one has them till the page is next drawn. */
  const keys = () => {
    const at = document.activeElement;
    const off = at instanceof HTMLButtonElement && at.disabled && row.current!.contains(at);
    if (!off && !(had.current && at === document.body)) return;
    // Off while the other is fetched, or with the assistant off: to the choice, in the same row.
    (main.current && !main.current.disabled ? main.current : choice.current)?.focus();
  };
  // Before it's drawn, with what has changed there already. Also as the other is fetched, the assistant is turned off, or you dictate.
  useLayoutEffect(keys, [state.is, asks, waits, writing]);
  /** Another press in the same place does nothing, and the keys stay in this row: a screen reader's press may not bring them. */
  const take = (button: HTMLButtonElement) => {
    still(row.current);
    button.focus();
  };
  const button = (label: string, action: SpeechModelAction, disabled = false) => (
    <button
      ref={label === 'Quitarlo' ? null : main}
      type="button"
      className={styles.linkButton}
      aria-label={`${label}: ${way.name}`}
      aria-describedby={action === 'download' ? `way-${kind}-size way-${kind}-note` : undefined}
      disabled={disabled}
      onClick={(e) => {
        take(e.currentTarget);
        setAsks(false);
        void api.settings.speechModels.act(kind, action).then((heard) => setUnheardAt(heard ? null : state.is));
      }}
    >
      {label}
    </button>
  );
  const ask = (label: string, asked: boolean, disabled = false) => (
    <button
      key={label}
      ref={main}
      type="button"
      className={styles.linkButton}
      aria-label={`${label}: ${way.name}`}
      disabled={disabled}
      onClick={(e) => {
        take(e.currentTarget);
        setAsks(asked);
      }}
    >
      {label}
    </button>
  );
  const actions = () => {
    if (state.is === 'ready' && asks)
      return (
        <>
          {button('Quitarlo', 'remove', writing)}
          {ask('Conservarlo', false)}
        </>
      );
    if (state.is === 'ready') return ask('Quitar', true, writing);
    if (other === kind) return button('Cancelar', 'cancel');
    const again = state.is === 'damaged' ? 'Descargar de nuevo' : state.is === 'room' ? 'Intentar de nuevo' : picksUp(state) ? 'Continuar' : state.is === 'stopped' ? 'Intentar de nuevo' : 'Descargar';
    if (!hasRest(state)) return button(again, 'download', waits);
    return (
      <>
        {button('Quitarlo', 'cancel')}
        {button(again, 'download', waits)}
      </>
    );
  };
  return (
    <div
      ref={row}
      className={styles.way}
      data-still
      onFocus={() => (had.current = true)}
      // Not as the window loses them: they're back here with it.
      onBlur={(e) => (had.current = document.activeElement === e.target)}
    >
      <button ref={choice} type="button" role="radio" aria-checked={chosen} aria-labelledby={`way-${kind}`} aria-describedby={`way-${kind}-does way-${kind}-size`} className={styles.wayChoice} onClick={choose}>
        <span className={styles.radio} data-on={chosen || undefined} aria-hidden />
        <span className={styles.wayText}>
          <span id={`way-${kind}`} className={styles.rowLabel}>
            {way.name}
          </span>
          <span id={`way-${kind}-does`} className={styles.rowDescription}>
            {way.does}
          </span>
          <span id={`way-${kind}-size`} className={styles.rowDescription}>
            {way.size}. Usa {way.memory} de memoria mientras dictas, y {STARTS_WITH} por un momento al iniciar.
          </span>
        </span>
      </button>
      <div className={styles.wayActions}>{actions()}</div>
      {languagesOf(kind).length > 1 && <Languages kind={kind} />}
      <Note kind={kind} view={view} writing={writing} on={on} unheard={unheardAt === state.is} asks={asks && state.is === 'ready'} />
    </div>
  );
}

/** The row names four of them, and how many more. */
function Languages({ kind }: { kind: DictationKind }) {
  const [shown, setShown] = useState(false);
  const list = useId();
  return (
    <div className={styles.wayNote}>
      <button type="button" className={styles.wayLink} aria-expanded={shown} aria-controls={list} onClick={() => setShown(!shown)}>
        Los {languagesOf(kind).length} idiomas
      </button>
      <p id={list} hidden={!shown}>
        {languages(kind)}.
      </p>
    </div>
  );
}

/** Under a model's words: how far it is, what's wrong, why it can't be fetched now, or the license that comes with it. */
function Note({ kind, view, writing, on, unheard, asks }: { kind: DictationKind; view: SpeechModelsView; writing: boolean; on: boolean; unheard: boolean; asks: boolean }) {
  const state = view.states[kind];
  const done = progress(state);
  const what = state.is === 'fetching' ? arrived(kind, state.have) : 'Preparando el modelo de voz';
  const says = [
    unheard ? UNHEARD : null,
    asks ? `¿Quitarlo? Recuperarlo implica una descarga de ${WAYS[kind].size}.` : null,
    wrongWith(kind, state),
    writing ? 'Estás dictando.' : null,
    comes(kind, view) ? 'Se usará cuando se descargue. Mientras tanto, se usa el otro.' : null,
    !on && done === null && state.is !== 'ready' ? 'Activa el asistente para descargarlo.' : null,
  ].filter((line) => line !== null);
  const license = (
    <button type="button" className={styles.wayLink} onClick={() => void api.settings.openUrl(NVIDIA_LICENSE)}>
      Licencia de NVIDIA
    </button>
  );
  return (
    <div id={`way-${kind}-note`} className={styles.wayNote}>
      {done !== null && (
        <>
          <div className={styles.wayBar} role="progressbar" aria-label={`Modelo de voz: ${WAYS[kind].name}`} aria-valuenow={percent(done)} aria-valuetext={state.is === 'fetching' ? what : `${what}, ${percent(done)}%`}>
            <span className={styles.wayDone} style={{ transform: `scaleX(${done})` }} />
          </div>
          {what}
        </>
      )}
      {/* Always there, so a screen reader hears what comes in it. The bar isn't: it would be read at each megabyte. */}
      <div role="status">{says.map((line) => <p key={line}>{line}</p>)}</div>
      {done === null && WAYS[kind].accepts && (state.is === 'ready' ? license : <span>Al descargarlo aceptas la {license}.</span>)}
    </div>
  );
}
