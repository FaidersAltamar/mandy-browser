/**
 * Settings → Your data (docs/decisions/S15-your-data.md §8; DESIGN.md §8.8):
 * everything in Chord in one file you can keep, read or bring to another
 * computer, and what comes in: a Chord file (ChordFile.tsx), or another
 * browser's bookmarks and history. Main asks where to save with the system's
 * dialog and a process of its own writes the file; this page only says how
 * it's going.
 */
import { passphraseProblem, plural, suggestPassphrase, type ExportCounts } from '@chord/core';
import type { ExportProgress, SettingsSnapshot, SystemInfo } from '@chord/ipc';
import { useEffect, useId, useRef, useState } from 'react';
import { ProblemCard, ProgressLine } from '../shared/ImportPanel';
import { api } from './api';
import { Row, SectionHeader, Switch } from './controls';
import { exportText } from './export-text';
import { PassphraseAsk } from './Passwords';
import { FromChordFile } from './ChordFile';
import { FromAnotherBrowser } from './Import';
import { SyncSection } from './Sync';
import styles from './Settings.module.css';
import local from './YourData.module.css';

const numbers = new Intl.NumberFormat('es');

/** "6 chords · 214 pinned tabs in 18 folders · 31 Today tabs · … · your settings." */
function whatGoesIn(c: ExportCounts): string {
  const parts = [
    plural(c.chords, 'espacio'),
    c.pinnedTabs ? `${plural(c.pinnedTabs, 'pestaña fijada', 'pestañas fijadas')}${c.folders ? ` en ${plural(c.folders, 'carpeta')}` : ''}` : '',
    c.todayTabs ? plural(c.todayTabs, 'pestaña no fijada', 'pestañas no fijadas') : '',
    c.favorites ? plural(c.favorites, 'favorito') : '',
    c.themes ? plural(c.themes, 'tema') : '',
    c.routes ? plural(c.routes, 'ruta de enlace', 'rutas de enlace') : '',
    c.effects ? `Efectos para ${plural(c.effects, 'sitio')}` : '',
    'tus ajustes',
  ].filter(Boolean);
  return `${parts.join(' · ')}.`;
}

/** The Export row, and the card under it once it's opened. */
function Export({ snapshot }: { snapshot: SettingsSnapshot }) {
  const ids = useId();
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState<ExportCounts | null>(null);
  const [history, setHistory] = useState(true);
  const [assistant, setAssistant] = useState(true);
  /** Passwords (S17 decision 6): only into an encrypted file, on to start with; how many there are, counted without the key. */
  const [withPasswords, setWithPasswords] = useState(true);
  const [passwordCount, setPasswordCount] = useState(0);
  /** The vault's passphrase, asked for at the save when it wasn't typed in the last 5 minutes (as *Show* asks). */
  const [vaultAsk, setVaultAsk] = useState<'ask' | 'wrong' | 'locked' | 'same' | null>(null);
  const encrypt = snapshot.settings.encryptExports;
  const [passphrase, setPassphrase] = useState('');
  const [repeat, setRepeat] = useState('');
  /** Suggest one shows what it chose, so it can be written down; typing hides it again. */
  const [shown, setShown] = useState(false);
  const [touched, setTouched] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [busy, setBusy] = useState(false);
  /** The export this card started: '' while it starts, since its first steps can come before `run` answers. */
  const started = useRef<string | null>(null);

  useEffect(() => {
    if (open) void api.exports.counts().then(setCounts);
    // Counted without the key: opening the vault (with the key kept here) would restart *Lock after* just to count.
    if (open) void api.passwords.count().then(setPasswordCount);
  }, [open]);
  useEffect(
    () =>
      api.exports.onProgress((p) => {
        if (started.current === '') started.current = p.exportId;
        if (p.exportId !== started.current) return;
        setProgress(p);
        // The passphrase isn't kept once the file is written.
        if (p.phase === 'done') {
          setPassphrase('');
          setRepeat('');
          setShown(false);
          setTouched(false);
        }
      }),
    [],
  );

  const writing = Boolean(progress && progress.phase !== 'done' && progress.phase !== 'failed');
  const lengthProblem = passphraseProblem(passphrase);
  const mismatch = repeat !== passphrase;
  const ready = !writing && (!encrypt || (!lengthProblem && !mismatch));
  const bringPasswords = encrypt && withPasswords && passwordCount > 0;
  const save = async (vaultPassphrase?: string) => {
    if (!ready) return setTouched(true);
    setBusy(false);
    started.current = '';
    const result = await api.exports
      .run({ history, assistant, passphrase: encrypt ? passphrase : null, ...(bringPasswords ? { passwords: true } : {}), ...(bringPasswords && vaultPassphrase !== undefined ? { vaultPassphrase } : {}) })
      .catch(() => ({ ok: false, problem: 'cancelled' }) as const);
    setVaultAsk(null);
    if (!result.ok && (result.problem === 'passphrase' || result.problem === 'wrong' || result.problem === 'locked' || result.problem === 'vault-passphrase')) {
      started.current = null;
      return setVaultAsk(result.problem === 'passphrase' ? 'ask' : result.problem === 'vault-passphrase' ? 'same' : result.problem);
    }
    if (result.ok) {
      started.current = result.exportId;
      setProgress((p) => (p?.exportId === result.exportId ? p : { exportId: result.exportId, phase: encrypt ? 'key' : 'setup', done: 0, total: 0, share: 0, name: result.name }));
    } else {
      started.current = null;
      setBusy(result.problem === 'busy');
    }
  };
  const suggest = () => {
    const words = suggestPassphrase();
    setPassphrase(words);
    setRepeat(words);
    setShown(true);
  };
  const type = (set: (value: string) => void) => (value: string) => {
    set(value);
    setShown(false);
  };

  const chats = counts ? (counts.chats ? `${plural(counts.chats, 'chat')}${counts.images ? `, ${plural(counts.images, 'imagen', 'imágenes')}` : ''}` : 'Aún no hay chats') : '';
  const saveButton = (
    <button type="button" className={styles.linkButton} disabled={writing || (encrypt && touched && !ready)} onClick={() => void save()}>
      Elegir dónde guardar…
    </button>
  );
  return (
    <div className={styles.group}>
      <Row
        label="Exportar tus datos"
        description="Todo lo que tienes en Mandy en un solo archivo que puedes conservar, leer o llevar a otra computadora."
        control={
          <button type="button" className={styles.linkButton} aria-expanded={open} aria-controls={open ? `${ids}-card` : undefined} onClick={() => setOpen(!open)}>
            Exportar…
          </button>
        }
      />
      {open && (
        <div id={`${ids}-card`} className={local.card} role="group" aria-label="Exportar tus datos">
          <Row label="Qué se incluye" description={counts ? whatGoesIn(counts) : 'Contando…'} control={null} />
          <Row
            label="Historial"
            description={counts ? (counts.pages ? plural(counts.pages, 'página') : 'Aún no hay historial') : ''}
            control={<Switch label="Incluir historial" checked={history} onChange={setHistory} />}
          />
          <Row label="Chats del asistente" description={chats} control={<Switch label="Incluir chats del asistente" checked={assistant} onChange={setAssistant} />} />
          {passwordCount > 0 && (
            <Row
              label="Contraseñas"
              description={encrypt ? `${plural(passwordCount, 'contraseña')}, protegidas en el archivo con su frase de contraseña.` : `Un archivo sin cifrar deja fuera las contraseñas. Cífralo con una frase de contraseña para llevar tus ${numbers.format(passwordCount)}.`}
              control={<Switch label="Incluir contraseñas" checked={encrypt && withPasswords} disabled={!encrypt} onChange={setWithPasswords} />}
            />
          )}
          <Row
            label="Cifrar con una frase de contraseña"
            description={encrypt ? 'Mandy no puede abrir el archivo sin ella ni recuperarla por ti.' : history || assistant ? 'Cualquiera que tenga el archivo puede leerlo.' : undefined}
            control={<Switch label="Cifrar con una frase de contraseña" checked={encrypt} onChange={(encryptExports) => void api.settings.set({ encryptExports })} />}
          />
          {encrypt && (
            <div className={local.fields}>
              <label className={local.field}>
                <span className={styles.rowLabel}>Frase de contraseña</span>
                <input
                  className={`${styles.siteInput} ${local.input}`}
                  type={shown ? 'text' : 'password'}
                  value={passphrase}
                  autoComplete="new-password"
                  spellCheck={false}
                  aria-invalid={(touched && Boolean(lengthProblem)) || undefined}
                  aria-describedby={touched && lengthProblem ? `${ids}-length` : undefined}
                  onChange={(e) => type(setPassphrase)(e.target.value)}
                  onBlur={() => passphrase && setTouched(true)}
                />
              </label>
              {touched && lengthProblem && (
                <span id={`${ids}-length`} className={local.problem}>
                  {lengthProblem}
                </span>
              )}
              <label className={local.field}>
                <span className={styles.rowLabel}>Repítela</span>
                <input
                  className={`${styles.siteInput} ${local.input}`}
                  type={shown ? 'text' : 'password'}
                  value={repeat}
                  autoComplete="new-password"
                  spellCheck={false}
                  aria-invalid={(touched && mismatch) || undefined}
                  aria-describedby={touched && mismatch ? `${ids}-match` : undefined}
                  onChange={(e) => type(setRepeat)(e.target.value)}
                  onBlur={() => repeat && setTouched(true)}
                />
              </label>
              {touched && mismatch && !lengthProblem && (
                <span id={`${ids}-match`} className={local.problem}>
                  No coinciden.
                </span>
              )}
              <div className={local.suggest}>
                <button type="button" className={styles.linkButton} onClick={suggest}>
                  Sugerir una
                </button>
                {shown && <span className={styles.rowDescription}>Cinco palabras al azar. Anótalas o guárdalas en tu administrador de contraseñas.</span>}
              </div>
            </div>
          )}
          {vaultAsk && (
            <div className={local.actions}>
              {vaultAsk === 'same' ? (
                <ProblemCard text="Usa una frase de contraseña distinta de la que protege tus contraseñas." />
              ) : vaultAsk === 'locked' ? (
                <ProblemCard text="Tus contraseñas están bloqueadas. Desbloquéalas en Ajustes → Contraseñas, o desactiva Contraseñas aquí." />
              ) : (
                <PassphraseAsk
                  text="Escribe la frase de contraseña que protege tus contraseñas para incluirlas en el archivo."
                  button="Exportar"
                  problem={vaultAsk === 'wrong' ? 'Esa no es la frase de contraseña.' : null}
                  onSubmit={(typed) => void save(typed)}
                  onCancel={() => setVaultAsk(null)}
                />
              )}
            </div>
          )}
          <div className={local.actions}>
            {busy && <ProblemCard text="Mandy todavía está escribiendo tu última exportación. Inténtalo de nuevo cuando termine." />}
            {progress?.phase === 'failed' ? (
              <ProblemCard text={exportText(progress)} action={{ label: 'Elegir dónde guardar…', run: () => void save() }} />
            ) : (
              progress && (
                <ProgressLine label="Exportación" share={progress.share} now={Math.round(progress.share * 100)} max={100} going={writing} text={exportText(progress)} />
              )
            )}
            <div className={local.buttons}>
              {progress?.phase === 'done' && (
                <button type="button" className={styles.linkButton} onClick={() => void api.exports.show(progress.exportId)}>
                  Mostrar en la carpeta
                </button>
              )}
              {progress?.phase !== 'failed' && saveButton}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function YourDataSection({ snapshot, info, onUpdates }: { snapshot: SettingsSnapshot; info: SystemInfo; onUpdates(): void }) {
  return (
    <>
      <SectionHeader title="Tus datos" description="Llévate todo lo que tienes en Mandy en un solo archivo, trae lo que tenías en otro navegador o mantén la misma configuración en todas tus computadoras." />
      <h2 className={styles.groupTitle}>Exportar</h2>
      <Export snapshot={snapshot} />
      <h2 className={styles.groupTitle}>Importar</h2>
      <FromChordFile onUpdates={onUpdates} />
      <FromAnotherBrowser snapshot={snapshot} info={info} />
      <h2 className={styles.groupTitle}>Sincronización</h2>
      <SyncSection onUpdates={onUpdates} />
    </>
  );
}
