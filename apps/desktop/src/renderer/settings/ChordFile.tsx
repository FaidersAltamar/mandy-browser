/**
 * Settings → Your data → From a Chord file (docs/decisions/S15-your-data.md
 * §8; DESIGN.md §8.8): an export brought back, here or on another computer.
 * Choose the file (the system's open dialog), give its passphrase if it's
 * encrypted, then see what it would bring against what's here, with a switch
 * for each part beyond your setup, and import. Nothing here is removed, and
 * one Undo takes it all back. Main reads the file in a process of its own;
 * this page only says how it's going.
 */
import { IMPORT_LIMITS, importedText, plural, type MergeCapped, type MergeCounts, type PasswordImportSummary } from '@chord/core';
import type { FileImportChoices, FileImportPreview, FileImportProblem, FileImportProgress } from '@chord/ipc';
import { useEffect, useId, useRef, useState } from 'react';
import { ProblemCard, ProgressLine } from '../shared/ImportPanel';
import { api } from './api';
import { Row, Switch } from './controls';
import { comesInText } from './PasswordTransfer';
import { PassphraseAsk } from './Passwords';
import { EMPTY_PASSPHRASE, PassphraseStep, passphraseReady, type PassphraseValue } from '../shared/PassphraseStep';
import styles from './Settings.module.css';
import local from './YourData.module.css';

/** "2 chords, 40 pinned tabs, 3 Favorites, Effects for 2 sites": a part that's zero is left out; Effects only when they'd come in. */
function countsText(c: MergeCounts, effects: boolean): string {
  return [
    c.chords ? plural(c.chords, 'espacio') : '',
    c.pinnedTabs ? plural(c.pinnedTabs, 'pestaña fijada', 'pestañas fijadas') : '',
    c.todayTabs ? plural(c.todayTabs, 'pestaña no fijada', 'pestañas no fijadas') : '',
    c.folders ? plural(c.folders, 'carpeta') : '',
    c.favorites ? plural(c.favorites, 'favorito') : '',
    c.themes ? plural(c.themes, 'tema') : '',
    c.routes ? plural(c.routes, 'ruta de enlace', 'rutas de enlace') : '',
    effects && c.effects ? `Efectos para ${plural(c.effects, 'sitio')}` : '',
    c.zoom ? `zoom de página para ${plural(c.zoom, 'sitio')}` : '',
    c.blocks ? `permisos bloqueados para ${plural(c.blocks, 'sitio')}` : '',
  ]
    .filter(Boolean)
    .join(', ');
}

/** "New: 2 chords, 40 pinned tabs. Newer than yours: 5 tabs. Everything else is here already." */
function whatComesIn(preview: FileImportPreview, effects: boolean): string {
  const fresh = countsText(preview.counts.new, effects);
  const newer = countsText(preview.counts.newer, effects);
  const parts = [fresh ? `Nuevo: ${fresh}.` : '', newer ? `Más reciente que lo tuyo: ${newer}.` : ''].filter(Boolean);
  if (parts.length === 0) return 'Tu configuración ya tiene todo lo que hay en este archivo.';
  if (preview.newProfile && preview.counts.new.chords > 0) parts.push('El espacio con el que empezó Mandy deja su lugar.');
  else parts.push('Todo lo demás ya está aquí.');
  return parts.join(' ');
}

const numbers = new Intl.NumberFormat('es');
const andList = (items: readonly string[]) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} y ${items.at(-1)}` : (items[0] ?? ''));

/**
 * The preview's small print on what one import's limits leave out: "3 chords
 * and 40 tabs will be left out: one import brings at most 100 new chords,
 * 10,000 tabs and 2,000 folders." Empty when nothing is.
 */
function cappedText(capped: MergeCapped): string {
  const left = [capped.chords ? plural(capped.chords, 'espacio') : '', capped.tabs ? plural(capped.tabs, 'pestaña') : '', capped.folders ? plural(capped.folders, 'carpeta') : ''].filter(Boolean);
  const lines: string[] = [];
  if (left.length > 0) {
    const limits = andList([`${numbers.format(IMPORT_LIMITS.chords)} espacios nuevos`, `${numbers.format(IMPORT_LIMITS.tabs)} pestañas`, `${numbers.format(IMPORT_LIMITS.folders)} carpetas`]);
    lines.push(`${andList(left)} ${capped.chords + capped.tabs + capped.folders === 1 ? 'quedará' : 'quedarán'} fuera: una importación trae como máximo ${limits}.`);
  }
  if (capped.deep > 0) lines.push(`${plural(capped.deep, 'carpeta')} con más de ${IMPORT_LIMITS.depth} niveles de anidación ${capped.deep === 1 ? 'llegará' : 'llegarán'} al inicio de su sección.`);
  if (capped.neverSites > 0) lines.push(`${plural(capped.neverSites, 'sitio')} de su lista de sitios que el asistente nunca lee ${capped.neverSites === 1 ? 'quedará' : 'quedarán'} fuera, así que el asistente ${capped.neverSites === 1 ? 'lo' : 'los'} podrá leer: la lista acepta ${numbers.format(IMPORT_LIMITS.neverSites)} de un archivo.`);
  return lines.join(' ');
}

/** "From this computer, exported Nov 30, 2026." */
function fromText(preview: FileImportPreview): string {
  const when = preview.created ? new Date(preview.created).toLocaleDateString('es', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  const from = preview.thisComputer ? 'De esta computadora' : 'De otra computadora';
  return `${from}${when ? `, exportado el ${when}` : ''}${preview.app ? ` con Mandy ${preview.app}` : ''}.`;
}

/** "nytimes.com, github.com and 3 more". */
function sitesText(sites: readonly { host: string }[], shown = 8): string {
  const hosts = sites.map((s) => s.host);
  if (hosts.length <= shown) return hosts.length > 1 ? `${hosts.slice(0, -1).join(', ')} y ${hosts.at(-1)}` : (hosts[0] ?? '');
  return `${hosts.slice(0, shown).join(', ')} y ${hosts.length - shown} más`;
}

/** What the line under the bar says. */
function importText(p: FileImportProgress): string {
  switch (p.phase) {
    case 'setup':
      return 'Agregando tu configuración…';
    case 'history':
      return `Agregando historial: ${new Intl.NumberFormat('es').format(p.done)} de ${plural(p.total, 'página')}`;
    case 'assistant':
      return 'Agregando chats del asistente…';
    case 'done':
      return `${importedText(p.counts)}.`;
    case 'failed':
      return `${importedText(p.counts)}, pero Mandy no pudo importarlo todo.`;
    case 'undone':
      return 'Importación deshecha.';
  }
}

const PROBLEMS: Record<Exclude<FileImportProblem, 'needs-passphrase'>, string> = {
  'not-chord': 'Ese no es un archivo de Mandy.',
  newer: 'Este archivo es de una versión más reciente de Mandy. Actualiza Mandy para importarlo.',
  'wrong-passphrase': 'Esa frase de contraseña no abre este archivo.',
  unreadable: 'Mandy no pudo leer ese archivo.',
  missing: 'Ese archivo ya no está abierto. Vuelve a elegirlo.',
  busy: 'Todavía hay otra importación en curso. Inténtalo de nuevo cuando termine.',
};

type Step =
  | { at: 'idle' }
  | { at: 'reading'; fileId: string; name: string; unlocking: boolean }
  | { at: 'locked'; fileId: string; name: string }
  | { at: 'problem'; fileId: string | null; name: string; problem: Exclude<FileImportProblem, 'needs-passphrase'> }
  | { at: 'preview'; preview: FileImportPreview };

/** The row, and the card under it once a file is chosen. `onUpdates` goes to where updates are checked. */
export function FromChordFile({ onUpdates }: { onUpdates(): void }) {
  const ids = useId();
  const [step, setStep] = useState<Step>({ at: 'idle' });
  const [passphrase, setPassphrase] = useState('');
  const [choices, setChoices] = useState<FileImportChoices | null>(null);
  const [progress, setProgress] = useState<FileImportProgress | null>(null);
  /** The import this card started: '' while it starts, since its first steps can come before `run` answers. */
  const started = useRef<string | null>(null);
  const field = useRef<HTMLInputElement>(null);

  useEffect(
    () =>
      api.files.onProgress((p) => {
        if (started.current === '') started.current = p.importId;
        if (p.importId === started.current) setProgress(p);
      }),
    [],
  );

  /** Each read's number: a slow read of a file you've since moved off is dropped. */
  const reads = useRef(0);
  const going = Boolean(progress && progress.phase !== 'done' && progress.phase !== 'failed' && progress.phase !== 'undone');
  const read = async (fileId: string, name: string, key: string | null) => {
    const n = ++reads.current;
    setStep({ at: 'reading', fileId, name, unlocking: key !== null });
    const result = await api.files.open(fileId, key).catch(() => ({ ok: false, problem: 'unreadable' }) as const);
    // The passphrase isn't kept once it's been tried.
    setPassphrase('');
    if (n !== reads.current) return;
    if (result.ok) {
      const { preview } = result;
      setChoices({
        history: preview.history.pages > 0,
        assistant: preview.assistant.chats > 0,
        effects: preview.effects.length > 0,
        settings: preview.newProfile,
        // An encrypted file's passwords come in, yours kept where they differ (S17 §10).
        passwords: preview.passwordStage ? { take: 'yours', except: [] } : null,
      });
      setStep({ at: 'preview', preview });
    } else if (result.problem === 'needs-passphrase') setStep({ at: 'locked', fileId, name });
    else setStep({ at: 'problem', fileId, name, problem: result.problem });
  };
  const choose = async () => {
    const result = await api.files.choose().catch(() => ({ ok: false, problem: 'cancelled' }) as const);
    if (!result.ok) {
      if (result.problem === 'busy') setStep({ at: 'problem', fileId: null, name: '', problem: 'busy' });
      return;
    }
    started.current = null;
    setProgress(null);
    setChoices(null);
    await read(result.fileId, result.name, null);
  };
  const start = async () => {
    if (step.at !== 'preview' || !choices || started.current !== null) return;
    started.current = '';
    const result = await api.files.run(step.preview.fileId, choices).catch(() => ({ ok: false, problem: 'missing' }) as const);
    if (result.ok) started.current = result.importId;
    else {
      started.current = null;
      setStep({ at: 'problem', fileId: null, name: step.preview.name, problem: result.problem });
    }
  };
  useEffect(() => {
    if (step.at === 'locked') field.current?.focus();
  }, [step]);

  const chooseButton = (label: string) => (
    <button type="button" className={styles.linkButton} disabled={going} onClick={() => void choose()}>
      {label}
    </button>
  );
  return (
    <div className={styles.group}>
      <Row label="Desde un archivo de Mandy" description="Recupera una exportación, aquí o en otra computadora. No se elimina nada de lo que hay aquí." control={chooseButton('Elegir un archivo…')} />
      {step.at !== 'idle' && (
        <div id={`${ids}-card`} className={local.card} role="group" aria-label="Desde un archivo de Mandy">
          {step.at === 'reading' && (
            <p className={local.note} role="status">
              {step.unlocking ? `Abriendo ${step.name}…` : `Leyendo ${step.name}…`}
            </p>
          )}
          {step.at === 'locked' && (
            <form
              className={local.fields}
              onSubmit={(e) => {
                e.preventDefault();
                if (passphrase) void read(step.fileId, step.name, passphrase);
              }}
            >
              <p className={`${styles.rowDescription} ${local.span}`}>Este archivo está cifrado. Escribe su frase de contraseña.</p>
              <label className={local.field}>
                <span className={styles.rowLabel}>Frase de contraseña</span>
                <input
                  ref={field}
                  className={`${styles.siteInput} ${local.input}`}
                  type="password"
                  value={passphrase}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(e) => setPassphrase(e.target.value)}
                />
              </label>
              <div className={local.suggest}>
                <button type="submit" className={styles.linkButton} disabled={!passphrase}>
                  Abrir
                </button>
              </div>
            </form>
          )}
          {step.at === 'problem' && (
            <div className={local.actions}>
              {step.problem === 'wrong-passphrase' && step.fileId ? (
                <ProblemCard text={PROBLEMS[step.problem]} action={{ label: 'Intentar de nuevo', run: () => setStep({ at: 'locked', fileId: step.fileId!, name: step.name }) }} />
              ) : step.problem === 'newer' ? (
                <ProblemCard text={PROBLEMS[step.problem]} action={{ label: 'Buscar actualizaciones', run: onUpdates }} />
              ) : step.problem === 'busy' ? (
                <ProblemCard text={PROBLEMS[step.problem]} />
              ) : (
                <ProblemCard text={PROBLEMS[step.problem]} action={{ label: 'Elegir otro archivo…', run: () => void choose() }} />
              )}
            </div>
          )}
          {step.at === 'preview' && choices && <Preview preview={step.preview} choices={choices} onChoose={setChoices} progress={progress} onStart={() => void start()} onChooseAnother={() => void choose()} />}
        </div>
      )}
    </div>
  );
}

function Preview({
  preview,
  choices,
  onChoose,
  progress,
  onStart,
  onChooseAnother,
}: {
  preview: FileImportPreview;
  choices: FileImportChoices;
  onChoose(choices: FileImportChoices): void;
  progress: FileImportProgress | null;
  onStart(): void;
  onChooseAnother(): void;
}) {
  const changesId = useId();
  const locked = progress !== null;
  const set = (key: keyof FileImportChoices) => (value: boolean) => !locked && onChoose({ ...choices, [key]: value });
  const { history, assistant } = preview;
  // Every page here already can still bring visits Chord doesn't have.
  const pages =
    history.pages === 0 ? '' : history.newPages > 0 ? `${plural(history.newPages, 'página nueva', 'páginas nuevas')}, para buscar en todos los espacios` : `${plural(history.pages, 'página')}, ${history.pages === 1 ? 'también visitada' : 'todas visitadas también'} aquí. Solo se importan las visitas que Mandy no tiene.`;
  const chats = assistant.newChats > 0 ? `${plural(assistant.newChats, 'chat nuevo', 'chats nuevos')}${assistant.images ? `, ${plural(assistant.images, 'imagen', 'imágenes')}` : ''}. No se envía nada a ningún sitio hasta que escribas en uno.` : `${plural(assistant.chats, 'chat')}, ${assistant.chats === 1 ? 'ya está aquí' : 'todos ya están aquí'}`;
  const finished = progress?.phase === 'done' || progress?.phase === 'failed';
  const readable = countsText(sum(preview.counts.new, preview.counts.newer), false);
  return (
    <>
      <Row label="Origen" description={fromText(preview)} control={null} />
      <Row label="Qué se importa" description={whatComesIn(preview, choices.effects)} control={null} />
      {pages && <Row label="Historial" description={pages} control={<Switch label="Importar historial" checked={choices.history} onChange={set('history')} />} />}
      {assistant.chats > 0 && <Row label="Chats del asistente" description={chats} control={<Switch label="Importar chats del asistente" checked={choices.assistant} onChange={set('assistant')} />} />}
      {preview.effects.length > 0 && (
        <Row
          label="Efectos"
          description={`${sitesText(preview.effects)}. Mandy vuelve a revisar cada hoja de estilos antes de usarla.`}
          control={<Switch label="Importar Efectos" checked={choices.effects} onChange={set('effects')} />}
        />
      )}
      {preview.passwordStage && preview.passwords > 0 && (
        <FilePasswords stageId={preview.passwordStage} count={preview.passwords} on={Boolean(choices.passwords)} locked={locked} onChange={(on) => !locked && onChoose({ ...choices, passwords: on ? { take: 'yours', except: [] } : null })} />
      )}
      {preview.settings.length > 0 && (
        <>
          <Row
            label="Ajustes del archivo"
            description={choices.settings ? `${plural(preview.settings.length, 'cambio')}:` : `Desactivado: los tuyos se quedan como están. ${plural(preview.settings.length, 'cambio')} si lo activas:`}
            control={<Switch label="Importar ajustes del archivo" checked={choices.settings} onChange={set('settings')} describedBy={changesId} />}
          />
          <ul id={changesId} className={local.changes} aria-label="Qué cambian los ajustes del archivo">
            {preview.settings.map((c) => (
              <li key={c.field}>{`${c.label}: ${c.from} → ${c.to}`}</li>
            ))}
          </ul>
        </>
      )}
      <div className={local.actions}>
        <p className={local.small}>Las pestañas no se cargan hasta que las abres. Los sitios a los que habías permitido usar tu cámara, micrófono o ubicación vuelven a preguntar.</p>
        {preview.skipped > 0 && <p className={local.small}>{`Se omitirá${preview.skipped === 1 ? '' : 'n'} ${plural(preview.skipped, 'elemento')} de una versión más reciente de Mandy.`}</p>}
        {cappedText(preview.capped) && <p className={local.small}>{cappedText(preview.capped)}</p>}
        {progress && <ProgressLine label="Importación" share={progress.phase === 'history' && progress.total > 0 ? progress.done / progress.total : progress.phase === 'setup' ? 0 : 1} now={progress.done} max={progress.total} going={!finished && progress.phase !== 'undone'} text={importText(progress)} />}
        {!progress && preview.damaged && (
          <ProblemCard text={`Parte de este archivo está dañada. Mandy puede traer lo que pudo leer${readable ? `: ${readable}` : ''}.`} action={{ label: 'Importar lo que se pueda leer', run: onStart }} />
        )}
        <div className={local.buttons}>
          {!progress && !preview.damaged && (
            <button type="button" className={styles.linkButton} onClick={onStart}>
              Importar
            </button>
          )}
          {finished && (
            <button type="button" className={styles.linkButton} onClick={() => void api.files.undo(progress.importId)}>
              Deshacer
            </button>
          )}
          {(finished || progress?.phase === 'undone') && (
            <button type="button" className={styles.linkButton} onClick={onChooseAnother}>
              Elegir otro archivo…
            </button>
          )}
        </div>
      </div>
    </>
  );
}

/** Two counts added up: what a damaged file can still bring, new or newer. */
function sum(a: MergeCounts, b: MergeCounts): MergeCounts {
  const out = { ...a };
  for (const key of Object.keys(out) as (keyof MergeCounts)[]) out[key] += b[key];
  return out;
}

/**
 * An encrypted file's passwords (S17 decision 6): what they'd do against the vault, compared once it's open (unlock
 * here, or choose the first passphrase here), and a switch. Where one differs from yours, yours is kept.
 */
function FilePasswords({ stageId, count, on, locked, onChange }: { stageId: string; count: number; on: boolean; locked: boolean; onChange(on: boolean): void }) {
  const [summary, setSummary] = useState<PasswordImportSummary | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [first, setFirst] = useState<PassphraseValue>(EMPTY_PASSPHRASE);
  const look = () => void api.passwords.importPreview(stageId).then(setSummary);
  useEffect(look, [stageId]);
  const state = summary?.state ?? 'locked';
  const description = !summary
    ? plural(count, 'contraseña')
    : state === 'none'
      ? `${plural(count, 'contraseña')}. Elige aquí una frase de contraseña para protegerlas.`
      : `${comesInText(summary)}${summary.different ? ' Donde difieran, se conservan las tuyas.' : ''}`;
  return (
    <>
      <Row label="Contraseñas" description={description} control={<Switch label="Importar contraseñas" checked={on && state === 'open'} disabled={locked || state !== 'open'} onChange={onChange} />} />
      {summary && state === 'locked' && (
        <div className={local.actions}>
          <PassphraseAsk
            text="Escribe tu frase de contraseña para traer las contraseñas del archivo."
            button="Desbloquear"
            problem={problem}
            onSubmit={(passphrase) =>
              void api.passwords.unlock(passphrase).then((r) => {
                setProblem(r.ok ? null : 'Esa no es la frase de contraseña.');
                if (r.ok) look();
              })
            }
          />
        </div>
      )}
      {summary && state === 'none' && (
        <form
          className={local.actions}
          onSubmit={(e) => {
            e.preventDefault();
            if (!passphraseReady(first)) return setFirst({ ...first, touched: true });
            void api.passwords.setup(first.passphrase).then((r) => {
              setFirst(EMPTY_PASSPHRASE);
              if (r.ok) look();
              else setProblem('Mandy no pudo usar esa frase de contraseña.');
            });
          }}
        >
          <PassphraseStep value={first} onChange={setFirst} />
          {problem && <p className={local.small}>{problem}</p>}
          <div className={local.buttons}>
            <button type="submit" className={styles.linkButton}>
              Usarla
            </button>
          </div>
        </form>
      )}
    </>
  );
}
