/**
 * Settings → Passwords → Import… and Export… (docs/decisions/S17-passwords.md
 * §10, phase 2), as the owner's mock draws them (`passwords-phase2.html`,
 * options 1C and 2A). Main and chord-data do the reading, comparing and
 * writing; these cards show what they say and ask. No password reaches this
 * page: the preview has addresses and usernames only.
 *
 * - **Import** reads like Your data's import: *From*, *What comes in*, a
 *   switch (*Take the file's where they differ*, off: yours are kept) with a
 *   checkbox for each that differs, and *Left out*. A long list folds behind
 *   *Review all*, a search box over a virtual list. No confirm dialog: the
 *   result has Undo, here and in the window's toast (DESIGN.md principle 6).
 * - **Export** offers two kinds: Chord's encrypted file, with a passphrase
 *   of its own (never the vault's, the owner's decision), or a CSV, with its
 *   warning. The vault's passphrase is asked for at the save, as *Show* asks.
 */
import { importChoices, PASSWORD_SOURCE_NAMES, plural, type ImportIssue, type PasswordImportResult, type PasswordImportSummary, type PasswordImportUndone } from '@chord/core';
import type { ExportProgress, PasswordImportProgress, PasswordsView } from '@chord/ipc';
import { size } from '@chord/tokens';
import { Search, TriangleAlert } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ProblemCard, ProgressLine } from '../shared/ImportPanel';
import { EMPTY_PASSPHRASE, PassphraseStep, passphraseReady, type PassphraseValue } from '../shared/PassphraseStep';
import { api } from './api';
import { RadioGroup, Row, Switch } from './controls';
import local from './PasswordTransfer.module.css';
import { PassphraseAsk } from './Passwords';
import styles from './Settings.module.css';
import data from './YourData.module.css';

const numbers = new Intl.NumberFormat('es');
const hostOf = (origin: string) => origin.replace(/^[a-z]+:\/\//, '');
const passwords = (n: number) => plural(n, 'contraseña');

/** Lines shown before *Review all* or *Show*. */
const FOLDED = 5;
/** A virtual list's line, in CSS pixels (its CSS sets the same token, `--size-icon-button`), and how many show. */
const LINE_PX = size.iconButton;
const LINES = 7;

/* ---------- The words ---------- */

/** "A Chrome, Edge or Brave export, 412 rows, from Chrome Passwords.csv." */
function fromText(preview: PasswordImportSummary, name: string): string {
  const kind = preview.source ? `Una exportación de ${PASSWORD_SOURCE_NAMES[preview.source]}` : 'Un archivo CSV';
  return `${kind}, ${plural(preview.rows, 'fila')}, de ${name}.`;
}

/** "New: 380 passwords. Same as yours: 20, left as they are. Different from yours: 9." */
export function comesInText(preview: PasswordImportSummary): string {
  if (preview.state === 'locked') return `${passwords(preview.logins)} en el archivo. Desbloquea tus contraseñas para compararlas con las tuyas.`;
  if (preview.logins === 0) return 'Ninguna contraseña que Mandy pueda traer.';
  const parts = [`Nuevas: ${passwords(preview.added)}.`];
  if (preview.same) parts.push(`Iguales a las tuyas: ${numbers.format(preview.same)}, se dejan como están.`);
  if (preview.different) parts.push(`Distintas de las tuyas: ${numbers.format(preview.different)}.`);
  return parts.join(' ');
}

const WHY: Record<ImportIssue['kind'], string> = {
  address: 'sin dirección',
  app: 'una app, no un sitio',
  password: 'sin contraseña',
  long: 'demasiado larga',
  kind: 'no es un inicio de sesión',
  text: 'un nombre de usuario con caracteres que una página no admite',
};

/** "3 rows without a usable address", or, mixed, "4 rows left out". */
function leftOutTitle(issues: readonly ImportIssue[], more: number): string {
  const n = issues.length + more;
  const address = issues.every((i) => i.kind === 'address' || i.kind === 'app');
  return address ? `${plural(n, 'fila')} sin una dirección utilizable` : plural(n, 'fila omitida', 'filas omitidas');
}

/** "Row 57: “Home router”, admin (no address)": what the row says, never its password. */
function issueText(issue: ImportIssue, why = true): string {
  const what = [issue.address || (issue.name ? `“${issue.name}”` : ''), issue.username].filter(Boolean).join(', ');
  return `Fila ${numbers.format(issue.row)}${what ? `: ${what}` : ''}${why ? ` (${WHY[issue.kind]})` : ''}`;
}

/** "Imported 380 passwords, and took the file’s for 4." */
function resultText(r: PasswordImportResult): { title: string; more: string } {
  const title =
    r.added === 0 && r.updated === 0
      ? 'Nada que importar: todas las contraseñas del archivo ya están aquí.'
      : `${r.added === 1 ? 'Se importó' : 'Se importaron'} ${passwords(r.added)}${r.updated ? `, y se tomaron las del archivo en ${numbers.format(r.updated)}` : ''}.`;
  const more = [r.kept ? `Se conservaron las tuyas en ${numbers.format(r.kept)}.` : '', r.stopped ? 'Tus contraseñas se bloquearon a mitad de camino, así que el resto quedó fuera.' : ''].filter(Boolean).join(' ');
  return { title, more };
}

function undoneText(u: PasswordImportUndone): string {
  return `Importación deshecha.${u.restored ? ` ${plural(u.restored, 'contraseña reemplazada', 'contraseñas reemplazadas')} ${u.restored === 1 ? 'volvió a como estaba' : 'volvieron a como estaban'}.` : ''}${u.changed ? ` ${plural(u.changed, 'contraseña')} que cambiaste desde entonces ${u.changed === 1 ? 'se quedó como la dejaste' : 'se quedaron como las dejaste'}.` : ''}`;
}

/** Undo stopped part way: the rest is still the import's, and its button stays. */
const UNDO_FAILED = 'Mandy no pudo deshacer toda la importación. Prueba Deshacer de nuevo.';
const UNDO_GONE = 'Mandy ya no puede deshacer esta importación.';

/* ---------- Import ---------- */

type ImportStep =
  | { at: 'reading' }
  | { at: 'problem'; text: string }
  | { at: 'preview'; stageId: string; name: string; preview: PasswordImportSummary }
  | { at: 'writing'; stageId: string; name: string; preview: PasswordImportSummary; done: number; total: number }
  | { at: 'done'; name: string; preview: PasswordImportSummary; importId: string | null; result: PasswordImportResult }
  | { at: 'undone'; text: string };

/** The import card, under the foot's links. It opens on the file dialog; closing it lets the file go. */
export function ImportCard({ view, onClose }: { view: PasswordsView; onClose(): void }) {
  const [step, setStep] = useState<ImportStep>({ at: 'reading' });
  const [take, setTake] = useState<Set<number>>(new Set());
  const [first, setFirst] = useState<PassphraseValue>(EMPTY_PASSPHRASE);
  const [problem, setProblem] = useState<string | null>(null);
  /** Undo running (its button waits), or what went wrong (its button stays, to try again). */
  const [undoing, setUndoing] = useState(false);
  const [undoProblem, setUndoProblem] = useState<string | null>(null);
  const stage = useRef<string | null>(null);

  const choose = async () => {
    if (stage.current) void api.passwords.importDrop(stage.current);
    stage.current = null;
    setStep({ at: 'reading' });
    setTake(new Set());
    setProblem(null);
    // A failed Undo's line belongs to the import it was for, not the next one.
    setUndoProblem(null);
    setUndoing(false);
    const opened = await api.passwords.importChoose().catch(() => ({ ok: false, problem: 'unreadable' }) as const);
    if (!opened.ok) {
      if (opened.problem === 'cancelled') return onClose();
      return setStep({ at: 'problem', text: opened.problem === 'busy' ? 'Todavía hay otra importación en curso. Inténtalo de nuevo cuando termine.' : 'Mandy no pudo leer ese archivo.' });
    }
    stage.current = opened.stageId;
    setStep({ at: 'preview', stageId: opened.stageId, name: opened.name, preview: opened.preview });
  };
  // Opened: the dialog at once. Closed: the file's passwords leave memory.
  useEffect(() => {
    void choose();
    return () => {
      if (stage.current) void api.passwords.importDrop(stage.current);
    };
  }, []);
  // Unlocked elsewhere (the card's own row, or Settings' Passphrase row): the preview compares now.
  const previewState = step.at === 'preview' ? step.preview.state : null;
  useEffect(() => {
    if (previewState !== 'locked' || view.state !== 'open' || step.at !== 'preview') return;
    const { stageId, name } = step;
    // Null: the lock let the file go (its passwords leave memory at a lock), so it's chosen again.
    void api.passwords.importPreview(stageId).then((preview) =>
      setStep(preview ? { at: 'preview', stageId, name, preview } : { at: 'problem', text: 'Tus contraseñas se bloquearon, así que Mandy soltó el archivo. Vuelve a elegirlo.' }),
    );
  }, [previewState, view.state, step]);
  useEffect(
    () =>
      api.passwords.onImportProgress((p: PasswordImportProgress) => {
        if (p.phase === 'writing') setStep((s) => (s.at === 'writing' && s.stageId === p.stageId ? { ...s, done: p.done, total: p.total } : s));
        else if (p.undone) setStep((s) => (s.at === 'done' && s.importId === p.importId ? { at: 'undone', text: undoneText(p.undone!) } : s));
      }),
    [],
  );

  const start = async () => {
    if (step.at !== 'preview') return;
    const { stageId, name, preview } = step;
    if (preview.state === 'none' && !passphraseReady(first)) return setFirst({ ...first, touched: true });
    // The ticked ones take the file's; the unlisted ones (past 10,000) only with the switch itself on.
    const choices = importChoices(
      preview.conflicts.map((c) => c.at),
      preview.conflictsMore,
      take,
    );
    // With the switch on, the ones past the list take the file's too: the bar counts them.
    const taking = choices.take === 'file' ? preview.conflicts.length + preview.conflictsMore - choices.except.length : choices.except.length;
    setStep({ at: 'writing', stageId, name, preview, done: 0, total: preview.added + taking });
    const run = await api.passwords.importRun(stageId, choices, preview.state === 'none' ? first.passphrase : undefined).catch(() => ({ ok: false, problem: 'io' }) as const);
    setFirst(EMPTY_PASSPHRASE);
    stage.current = null;
    if (run.ok) return setStep({ at: 'done', name, preview, importId: run.importId, result: run.result });
    if (run.problem === 'locked') {
      setProblem('Tus contraseñas se bloquearon. Desbloquéalas y vuelve a importar.');
      const again = await api.passwords.importPreview(stageId);
      if (again) {
        stage.current = stageId;
        return setStep({ at: 'preview', stageId, name, preview: again });
      }
    }
    setStep({ at: 'problem', text: run.problem === 'busy' ? 'Todavía hay otra importación en curso. Inténtalo de nuevo cuando termine.' : 'Mandy no pudo importar ese archivo. Vuelve a elegirlo para intentarlo otra vez.' });
  };

  const chooseAnother = (
    <button type="button" className={styles.linkButton} onClick={() => void choose()}>
      Elegir otro archivo…
    </button>
  );
  return (
    <div className={`${styles.group} ${data.card}`} role="group" aria-label="Importar contraseñas">
      <Row label="Importar contraseñas" description="Un archivo CSV de otro navegador o gestor de contraseñas." control={step.at === 'preview' ? chooseAnother : null} />
      {step.at === 'reading' && (
        <p className={data.note} role="status">
          Leyendo el archivo…
        </p>
      )}
      {step.at === 'problem' && (
        <div className={data.actions}>
          <ProblemCard text={step.text} action={{ label: 'Elegir otro archivo…', run: () => void choose() }} />
        </div>
      )}
      {(step.at === 'preview' || step.at === 'writing') && (
        <ImportPreview
          preview={step.preview}
          name={step.name}
          take={take}
          onTake={setTake}
          writing={step.at === 'writing' ? { done: step.done, total: step.total } : null}
          first={first}
          onFirst={setFirst}
          problem={problem}
          onStart={() => void start()}
        />
      )}
      {step.at === 'done' && (
        <div className={styles.row}>
          <div className={styles.rowText}>
            <span className={styles.rowLabel}>{resultText(step.result).title}</span>
            {(resultText(step.result).more || step.preview.issues.length > 0) && (
              <span className={styles.rowDescription}>
                {[resultText(step.result).more, step.preview.issues.length + step.preview.issuesMore > 0 ? `${leftOutTitle(step.preview.issues, step.preview.issuesMore)}: ${step.preview.issues.length + step.preview.issuesMore === 1 ? 'no se importó' : 'no se importaron'}.` : ''].filter(Boolean).join(' ')}
              </span>
            )}
          </div>
          <div className={styles.inlineControls}>
            {step.importId && (
              <button
                type="button"
                className={styles.linkButton}
                disabled={undoing}
                onClick={() => {
                  const importId = step.importId!;
                  setUndoing(true);
                  setUndoProblem(null);
                  void api.passwords
                    .importUndo(importId)
                    .catch(() => ({ ok: false, problem: 'failed' }) as const)
                    .then((u) => {
                      setUndoing(false);
                      if (u.ok) setStep({ at: 'undone', text: undoneText(u.undone) });
                      // Taken back already (the window's toast): the card hears it through the progress, and says so.
                      else if (u.problem === 'failed') setUndoProblem(UNDO_FAILED);
                      // Not taken back, and chord-data no longer has it (it started again): nothing to try again.
                      else if (u.problem === 'missing') setUndoProblem(UNDO_GONE);
                    });
                }}
              >
                Deshacer
              </button>
            )}
            {chooseAnother}
          </div>
        </div>
      )}
      {step.at === 'done' && undoProblem && (
        <div className={data.actions}>
          <p className={local.problem} role="alert">
            {undoProblem}
          </p>
        </div>
      )}
      {step.at === 'undone' && <Row label={step.text} control={chooseAnother} />}
    </div>
  );
}

function ImportPreview({
  preview,
  name,
  take,
  onTake,
  writing,
  first,
  onFirst,
  problem,
  onStart,
}: {
  preview: PasswordImportSummary;
  name: string;
  take: Set<number>;
  onTake(take: Set<number>): void;
  writing: { done: number; total: number } | null;
  first: PassphraseValue;
  onFirst(value: PassphraseValue): void;
  problem: string | null;
  onStart(): void;
}) {
  const ids = useId();
  const [reviewing, setReviewing] = useState(false);
  const [unlockProblem, setUnlockProblem] = useState<string | null>(null);
  const differ = preview.conflicts.length;
  const all = differ > 0 && take.size === differ;
  const disabled = writing !== null;
  const toggle = (at: number) => {
    const next = new Set(take);
    if (next.has(at)) next.delete(at);
    else next.add(at);
    onTake(next);
  };
  const switchText = all ? `Las ${numbers.format(differ + preview.conflictsMore)}.` : take.size > 0 ? `${numbers.format(take.size)} de ${numbers.format(differ)}. En las demás se conservan las tuyas.` : 'Desactivado: las tuyas se quedan como están. Marca las que quieras tomar.';
  return (
    <>
      {preview.problem ? (
        <div className={data.actions}>
          <ProblemCard
            text={
              preview.problem === 'url'
                ? 'Este archivo no tiene una columna de dirección (url, website o login_uri), así que Mandy no puede saber de qué sitio es cada contraseña.'
                : preview.problem === 'password'
                  ? 'Este archivo no tiene una columna de contraseña.'
                  : preview.problem === 'empty'
                    ? 'Este archivo está vacío.'
                    : 'Mandy no pudo leer todo este archivo.'
            }
          />
        </div>
      ) : (
        <>
          <Row label="Origen" description={fromText(preview, name)} control={null} />
          <Row label="Qué entra" description={comesInText(preview)} control={null} />
          {preview.state === 'locked' && (
            <div className={local.inset}>
              <PassphraseAsk
                text="Escribe tu frase de contraseña para comparar el archivo con tus contraseñas."
                button="Desbloquear"
                problem={unlockProblem}
                onSubmit={(passphrase) => void api.passwords.unlock(passphrase).then((r) => setUnlockProblem(r.ok ? null : 'Esa no es la frase de contraseña.'))}
              />
            </div>
          )}
          {preview.state === 'open' && differ > 0 && (
            <div className={`${styles.row} ${local.top}`}>
              <Switch label="Tomar las del archivo donde difieran" checked={all} disabled={disabled} describedBy={`${ids}-take`} onChange={(on) => onTake(new Set(on ? preview.conflicts.map((c) => c.at) : []))} />
              <div className={styles.rowText}>
                <span className={styles.rowLabel}>Tomar las del archivo donde difieran</span>
                <span id={`${ids}-take`} className={styles.rowDescription}>
                  {switchText}
                </span>
                {reviewing ? (
                  <ReviewAll preview={preview} take={take} disabled={disabled} onToggle={toggle} />
                ) : (
                  <ul className={local.lines} aria-label="Distintas de las tuyas">
                    {preview.conflicts.slice(0, FOLDED).map((c) => (
                      <ConflictLine key={c.at} conflict={c} checked={take.has(c.at)} disabled={disabled} onToggle={toggle} />
                    ))}
                    {differ + preview.conflictsMore > FOLDED && (
                      <li className={local.line}>
                        <span className={local.grow}>{`y ${numbers.format(differ + preview.conflictsMore - FOLDED)} más`}</span>
                        <button type="button" className={local.tiny} onClick={() => setReviewing(true)}>
                          Revisar todas
                        </button>
                      </li>
                    )}
                  </ul>
                )}
              </div>
            </div>
          )}
          {preview.issues.length + preview.issuesMore > 0 && <LeftOut issues={preview.issues} more={preview.issuesMore} />}
        </>
      )}
      {preview.state === 'none' && !preview.problem && preview.logins > 0 && (
        <div className={local.inset}>
          <PassphraseStep value={first} onChange={onFirst} />
        </div>
      )}
      <div className={data.actions}>
        {[
          preview.otp ? `${plural(preview.otp, 'secreto de código de un solo uso', 'secretos de código de un solo uso')} del archivo ${preview.otp === 1 ? 'se ignoró' : 'se ignoraron'}. Mandy no guarda códigos.` : '',
          preview.duplicates ? `${plural(preview.duplicates, 'fila')} ${preview.duplicates === 1 ? 'repetía' : 'repetían'} una contraseña que ya estaba en el archivo; cuenta la última.` : '',
          preview.capped ? `${plural(preview.capped, 'fila')} después de las primeras ${numbers.format(50_000)} ${preview.capped === 1 ? 'quedó' : 'quedaron'} fuera.` : '',
          preview.conflictsMore ? `${plural(preview.conflictsMore, 'contraseña')} más ${preview.conflictsMore === 1 ? 'difiere' : 'difieren'} sin aparecer en la lista: se conservan las tuyas salvo que el interruptor esté activado.` : '',
        ]
          .filter(Boolean)
          .map((line) => (
            <p key={line} className={data.small}>
              {line}
            </p>
          ))}
        {problem && (
          <p className={local.problem} role="alert">
            {problem}
          </p>
        )}
        {writing && (
          <ProgressLine
            label="Importación"
            share={writing.total > 0 ? writing.done / writing.total : 0}
            now={writing.done}
            max={writing.total}
            going
            text={`Agregando contraseñas: ${numbers.format(writing.done)} de ${numbers.format(writing.total)}`}
          />
        )}
        {!writing && !preview.problem && preview.state !== 'locked' && preview.added + preview.different > 0 && (
          <div className={data.buttons}>
            <button type="button" className={styles.linkButton} onClick={onStart}>
              Importar
            </button>
          </div>
        )}
      </div>
    </>
  );
}

function ConflictLine({
  conflict,
  checked,
  disabled,
  onToggle,
  top,
}: {
  conflict: PasswordImportSummary['conflicts'][number];
  checked: boolean;
  disabled: boolean;
  onToggle(at: number): void;
  /** In the virtual list: where it's placed. */
  top?: number;
}) {
  const what = conflict.what.map((w) => (w === 'password' ? 'contraseña' : 'nota')).join(', ');
  const label = `${hostOf(conflict.origin)}${conflict.realm ? ` (${conflict.realm})` : ''} · ${conflict.username || 'sin nombre de usuario'}`;
  return (
    <li className={`${local.line} ${top !== undefined ? local.placed : ''}`} style={top !== undefined ? { insetBlockStart: top } : undefined}>
      <label className={local.check}>
        <input type="checkbox" checked={checked} disabled={disabled} aria-label={`Tomar la del archivo para ${label}: difiere en ${what}`} onChange={() => onToggle(conflict.at)} />
        <span className={local.grow}>{label}</span>
      </label>
      <span className={local.what}>{what}</span>
    </li>
  );
}

/** *Review all*: a search box over every one that differs, in a virtual list (only the lines in view are drawn). */
function ReviewAll({ preview, take, disabled, onToggle }: { preview: PasswordImportSummary; take: Set<number>; disabled: boolean; onToggle(at: number): void }) {
  const [query, setQuery] = useState('');
  const [top, setTop] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.focus(), []);
  const shown = useMemo(() => {
    const words = query.trim().toLowerCase();
    return words ? preview.conflicts.filter((c) => `${hostOf(c.origin)} ${c.username} ${c.realm ?? ''}`.toLowerCase().includes(words)) : preview.conflicts;
  }, [preview.conflicts, query]);
  const from = Math.max(0, Math.floor(top / LINE_PX) - 2);
  const to = Math.min(shown.length, from + LINES + 4);
  const total = preview.conflicts.length;
  return (
    <div className={local.review}>
      <label className={local.search}>
        <Search size={14} strokeWidth={2} aria-hidden />
        <input
          ref={field}
          className={local.searchInput}
          type="search"
          value={query}
          placeholder={`Buscar entre las ${numbers.format(total)}`}
          aria-label={`Buscar entre las ${numbers.format(total)} que difieren`}
          spellCheck={false}
          onChange={(e) => {
            setQuery(e.target.value);
            setTop(0);
          }}
        />
      </label>
      <div className={local.scroll} style={{ maxBlockSize: LINES * LINE_PX }} onScroll={(e) => setTop(e.currentTarget.scrollTop)} tabIndex={-1}>
        <ul className={local.virtual} style={{ blockSize: shown.length * LINE_PX }} aria-label="Distintas de las tuyas">
          {shown.slice(from, to).map((c, i) => (
            <ConflictLine key={c.at} conflict={c} checked={take.has(c.at)} disabled={disabled} onToggle={onToggle} top={(from + i) * LINE_PX} />
          ))}
        </ul>
      </div>
      {query && <p className={data.small}>{shown.length === 0 ? `Ninguna coincide con “${query.trim()}”.` : `${numbers.format(shown.length)} ${shown.length === 1 ? 'coincide' : 'coinciden'}.`}</p>}
    </div>
  );
}

/** *Left out*: each row with its number and why; past FOLDED, folded behind *Show*. */
function LeftOut({ issues, more }: { issues: readonly ImportIssue[]; more: number }) {
  const [open, setOpen] = useState(false);
  const n = issues.length + more;
  const title = leftOutTitle(issues, more);
  if (n > FOLDED && !open) {
    const rows = issues.slice(0, 3).map((i) => numbers.format(i.row));
    return (
      <Row
        label="Omitidas"
        description={`${title}: filas ${rows.join(', ')} y ${numbers.format(n - rows.length)} más.`}
        control={
          <button type="button" className={local.tiny} onClick={() => setOpen(true)}>
            Mostrar
          </button>
        }
      />
    );
  }
  return (
    <div className={styles.row}>
      <div className={styles.rowText}>
        <span className={styles.rowLabel}>Omitidas</span>
        <span className={styles.rowDescription}>{`${title}:`}</span>
        <ul className={`${local.lines} ${local.issues}`} aria-label="Filas omitidas">
          {issues.map((i) => (
            <li key={i.row} className={local.line}>
              <span className={local.grow}>{issueText(i)}</span>
            </li>
          ))}
          {more > 0 && <li className={local.line}>{`y ${numbers.format(more)} más`}</li>}
        </ul>
      </div>
    </div>
  );
}

/* ---------- Export ---------- */

type ExportStep =
  | { at: 'choosing' }
  /** The vault's passphrase, asked for at the save (S17 §7). */
  | { at: 'asking'; wrong: boolean }
  | { at: 'writing'; exportId: string | null }
  | { at: 'saved'; name: string; count: number; show(): void }
  | { at: 'problem'; text: string };

const EXPORT_PROBLEMS: Record<string, string> = {
  locked: 'Tus contraseñas están bloqueadas. Desbloquéalas primero.',
  none: 'No hay contraseñas para exportar.',
  empty: 'No hay contraseñas para exportar.',
  busy: 'Mandy todavía está escribiendo tu última exportación. Inténtalo de nuevo cuando termine.',
  io: 'Mandy no pudo guardar ahí. Elige otro lugar.',
  write: 'Mandy no pudo guardar ahí. Elige otro lugar.',
  read: 'Mandy no pudo leer tus contraseñas para escribir el archivo.',
};

/** The export card (option 2A): the kind, then the save, with the passphrase check there when it's due. */
export function ExportCard({ view }: { view: PasswordsView }) {
  const ids = useId();
  const [kind, setKind] = useState<'chord' | 'csv'>('chord');
  const [file, setFile] = useState<PassphraseValue>(EMPTY_PASSPHRASE);
  const [step, setStep] = useState<ExportStep>({ at: 'choosing' });
  const started = useRef<string | null>(null);

  useEffect(
    () =>
      api.exports.onProgress((p: ExportProgress) => {
        if (started.current === '') started.current = p.exportId;
        if (p.exportId !== started.current) return;
        if (p.phase === 'done') {
          setFile(EMPTY_PASSPHRASE);
          setStep({ at: 'saved', name: p.name, count: p.passwords ?? 0, show: () => void api.exports.show(p.exportId) });
        } else if (p.phase === 'failed') setStep({ at: 'problem', text: p.problem === 'locked' ? 'Tus contraseñas se bloquearon mientras se escribía el archivo, así que no se guardó.' : (EXPORT_PROBLEMS[p.problem ?? 'write'] ?? EXPORT_PROBLEMS['write']!) });
      }),
    [],
  );

  const save = async (vaultPassphrase?: string) => {
    if (kind === 'chord' && !passphraseReady(file)) return setFile({ ...file, touched: true });
    if (kind === 'csv') {
      setStep({ at: 'writing', exportId: null });
      const result = await api.passwords.exportCsv(vaultPassphrase).catch(() => ({ ok: false, problem: 'io' }) as const);
      if (result.ok) return setStep({ at: 'saved', name: result.name, count: result.count, show: () => void api.passwords.exportShow(result.exportId) });
      if (result.problem === 'passphrase' || result.problem === 'wrong') return setStep({ at: 'asking', wrong: result.problem === 'wrong' });
      if (result.problem === 'cancelled') return setStep({ at: 'choosing' });
      return setStep({ at: 'problem', text: EXPORT_PROBLEMS[result.problem] ?? EXPORT_PROBLEMS['io']! });
    }
    started.current = '';
    setStep({ at: 'writing', exportId: null });
    const result = await api.exports
      .run({ history: false, assistant: false, passwords: true, only: 'passwords', passphrase: file.passphrase, ...(vaultPassphrase !== undefined ? { vaultPassphrase } : {}) })
      .catch(() => ({ ok: false, problem: 'cancelled' }) as const);
    if (result.ok) {
      started.current = result.exportId;
      return;
    }
    started.current = null;
    if (result.problem === 'passphrase' || result.problem === 'wrong') return setStep({ at: 'asking', wrong: result.problem === 'wrong' });
    if (result.problem === 'cancelled') return setStep({ at: 'choosing' });
    setStep({ at: 'problem', text: EXPORT_PROBLEMS[result.problem] ?? EXPORT_PROBLEMS['io']! });
  };

  if (step.at === 'saved') {
    return (
      <div className={`${styles.group} ${data.card}`} role="group" aria-label="Exportar contraseñas">
        <Row
          label={`Se guardó ${step.name}, ${passwords(step.count)}`}
          description={kind === 'csv' ? 'Elimínalo cuando lo hayas importado donde lo necesites.' : 'Solo Mandy lo abre, con la frase de contraseña que elegiste para él.'}
          control={
            <button type="button" className={styles.linkButton} onClick={step.show}>
              Mostrar en la carpeta
            </button>
          }
        />
      </div>
    );
  }
  const writing = step.at === 'writing';
  return (
    <div className={`${styles.group} ${data.card}`} role="group" aria-label="Exportar contraseñas">
      <Row label="Exportar contraseñas" description={`${passwords(view.count)}, para guardarlas o llevarlas a otro lugar.`} control={null} />
      <RadioGroup label="Exportar como" className={local.kinds}>
        <button type="button" role="radio" aria-checked={kind === 'chord'} disabled={writing} className={`${styles.choice} ${local.kind}`} onClick={() => setKind('chord')} aria-describedby={`${ids}-chord`}>
          <span className={local.radio} aria-hidden />
          <span className={styles.rowText}>
            <span className={styles.rowLabel}>Archivo de Mandy, cifrado</span>
            <span id={`${ids}-chord`} className={styles.rowDescription}>
              Solo Mandy lo abre, con una frase de contraseña que eliges para él.
            </span>
          </span>
        </button>
        <button type="button" role="radio" aria-checked={kind === 'csv'} disabled={writing} className={`${styles.choice} ${local.kind}`} onClick={() => setKind('csv')} aria-describedby={`${ids}-csv ${ids}-warn`}>
          <span className={local.radio} aria-hidden />
          <span className={styles.rowText}>
            <span className={styles.rowLabel}>CSV</span>
            <span id={`${ids}-csv`} className={styles.rowDescription}>
              Cualquier navegador o gestor de contraseñas puede importarlo.
            </span>
            <span id={`${ids}-warn`} className={local.warn}>
              <TriangleAlert size={14} strokeWidth={2} aria-hidden />
              Cualquiera que tenga el archivo puede leer tus contraseñas.
            </span>
          </span>
        </button>
      </RadioGroup>
      {kind === 'chord' && step.at !== 'asking' && (
        <div className={local.inset}>
          {/* The file's own passphrase, never the vault's (the owner's decision, S17). */}
          <PassphraseStep value={file} onChange={setFile} note="Mandy no puede abrir el archivo sin ella, ni recuperarla por ti." />
        </div>
      )}
      {step.at === 'asking' && (
        <div className={local.inset}>
          <PassphraseAsk
            text={kind === 'csv' ? 'Escribe tu frase de contraseña para exportar tus contraseñas.' : 'Escribe la frase de contraseña con la que están bloqueadas tus contraseñas para exportarlas.'}
            button="Exportar"
            problem={step.wrong ? 'Esa no es la frase de contraseña.' : null}
            onSubmit={(passphrase) => void save(passphrase)}
            onCancel={() => setStep({ at: 'choosing' })}
          />
        </div>
      )}
      <div className={data.actions}>
        {step.at === 'problem' && <ProblemCard text={step.text} />}
        {writing && <ProgressLine label="Exportación" share={0} now={0} max={1} going text="Escribiendo tus contraseñas…" />}
        {step.at !== 'asking' && (
          <div className={data.buttons}>
            <button type="button" className={styles.linkButton} disabled={writing} onClick={() => void save()}>
              Elegir dónde guardar…
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
