/**
 * Settings → Your data → Sync (docs/decisions/S15-your-data.md §8; DESIGN.md
 * §8.8): your setup the same on each of your computers, through a folder you
 * already sync, encrypted with a passphrase. Off, the card turns it on: pick
 * the folder (the system's picker), then a passphrase for a new one, or the
 * folder's to join it, and, if this computer has its own chords, what to do
 * with them. On, it says how it stands, lists the computers, and offers
 * Pause, Change passphrase and Turn off. A problem that needs you shows one
 * card at a time. Main and chord-data do the work; this page only asks.
 */
import { passphraseProblem, plural, suggestPassphrase, SYNC_FOLDER, type FolderInspection, type SyncComputer } from '@chord/core';
import type { SyncStepResult, SyncView } from '@chord/ipc';
import { Check } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { ProblemCard } from '../shared/ImportPanel';
import { api } from './api';
import { RadioGroup, Row, Switch } from './controls';
import styles from './Settings.module.css';
import local from './YourData.module.css';

/** "2 minutes ago", "just now", "3 hours ago", "on Nov 30". */
function agoText(at: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 45) return 'justo ahora';
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${plural(m, 'minuto')}`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${plural(h, 'hora')}`;
  return `el ${new Date(at).toLocaleDateString('es', { month: 'short', day: 'numeric' })}`;
}

/** "2 hours", "10 minutes": how far ahead a clock runs. */
const aheadBy = (ms: number) => (ms >= 3_600_000 ? plural(Math.round(ms / 3_600_000), 'hora') : plural(Math.max(1, Math.round(ms / 60_000)), 'minuto'));

/** The On row's line: *On · Dropbox › Chord sync · Up to date*, or the last change from another computer. */
function onText(view: SyncView, now = Date.now()): string {
  const where = view.folderName ? `${view.folderName} › ${SYNC_FOLDER}` : SYNC_FOLDER;
  const state = view.pending > 0 ? `${plural(view.pending, 'cambio')} por escribir` : view.lastChange ? `Último cambio desde ${view.lastChange.name}, ${agoText(view.lastChange.at, now)}` : 'Al día';
  return `${view.state === 'paused' ? 'En pausa' : 'Activada'} · ${where} · ${state}`;
}

/** A computer's line in the list: its system, and when it last synced. */
function computerText(c: SyncComputer, now = Date.now()): string {
  const parts = [c.os || 'Mandy', c.app ? `Mandy ${c.app}` : ''].filter(Boolean);
  if (c.self) return `${parts.join(' · ')} · Esta computadora`;
  return `${parts.join(' · ')} · ${c.lastSync ? `Sincronizada ${agoText(c.lastSync, now)}` : 'Aún sin ver'}`;
}

const STEP_PROBLEMS: Record<Exclude<SyncStepResult, { ok: true }>['problem'], string> = {
  wrong: 'Esa frase de contraseña no abre esta carpeta.',
  conflict: 'La sincronización se configuró en esta carpeta desde dos computadoras a la vez. Configúrala primero en una computadora y luego únete desde las demás.',
  newer: 'Esta carpeta es de una versión más reciente de Mandy. Actualiza Mandy para sincronizar con ella.',
  damaged: 'Mandy no puede usar esta carpeta. Elige otra.',
  missing: 'Mandy ya no encuentra esa carpeta. Vuelve a elegirla.',
  io: 'Mandy no pudo escribir en esa carpeta. Elige otra.',
  busy: 'La sincronización está ocupada con otro paso. Inténtalo de nuevo en un momento.',
  full: 'El disco de esta computadora está lleno. Libera algo de espacio y vuelve a intentarlo.',
};

type Flow =
  | { at: 'idle' }
  | { at: 'choosing-folder' }
  | { at: 'new'; folderId: string; name: string }
  | { at: 'join'; folderId: string; name: string; computers: number }
  | { at: 'working'; text: string }
  | { at: 'problem'; text: string; retry: 'folder' | 'join' | 'updates'; join?: { folderId: string; name: string; computers: number } };

/** Two fields and Suggest one: a new passphrase, as the Export card asks for one. */
function NewPassphrase({ ids, value, onChange }: { ids: string; value: { passphrase: string; repeat: string; shown: boolean; touched: boolean }; onChange(next: { passphrase: string; repeat: string; shown: boolean; touched: boolean }): void }) {
  const lengthProblem = passphraseProblem(value.passphrase);
  const mismatch = value.repeat !== value.passphrase;
  const type = (key: 'passphrase' | 'repeat') => (text: string) => onChange({ ...value, [key]: text, shown: false });
  return (
    <div className={local.fields}>
      <label className={local.field}>
        <span className={styles.rowLabel}>Frase de contraseña</span>
        <input
          className={`${styles.siteInput} ${local.input}`}
          type={value.shown ? 'text' : 'password'}
          value={value.passphrase}
          autoComplete="new-password"
          spellCheck={false}
          aria-invalid={(value.touched && Boolean(lengthProblem)) || undefined}
          aria-describedby={value.touched && lengthProblem ? `${ids}-length` : undefined}
          onChange={(e) => type('passphrase')(e.target.value)}
          onBlur={() => value.passphrase && onChange({ ...value, touched: true })}
        />
      </label>
      {value.touched && lengthProblem && (
        <span id={`${ids}-length`} className={local.problem}>
          {lengthProblem}
        </span>
      )}
      <label className={local.field}>
        <span className={styles.rowLabel}>Repítela</span>
        <input
          className={`${styles.siteInput} ${local.input}`}
          type={value.shown ? 'text' : 'password'}
          value={value.repeat}
          autoComplete="new-password"
          spellCheck={false}
          aria-invalid={(value.touched && mismatch) || undefined}
          aria-describedby={value.touched && mismatch ? `${ids}-match` : undefined}
          onChange={(e) => type('repeat')(e.target.value)}
          onBlur={() => value.repeat && onChange({ ...value, touched: true })}
        />
      </label>
      {value.touched && mismatch && !lengthProblem && (
        <span id={`${ids}-match`} className={local.problem}>
          No coinciden.
        </span>
      )}
      <div className={local.suggest}>
        <button
          type="button"
          className={styles.linkButton}
          onClick={() => {
            const words = suggestPassphrase();
            onChange({ passphrase: words, repeat: words, shown: true, touched: false });
          }}
        >
          Sugerir una
        </button>
        {value.shown && <span className={styles.rowDescription}>Cinco palabras al azar. Anótalas o guárdalas en tu administrador de contraseñas.</span>}
      </div>
    </div>
  );
}

const EMPTY = { passphrase: '', repeat: '', shown: false, touched: false };
const ready = (v: typeof EMPTY) => passphraseProblem(v.passphrase) === null && v.repeat === v.passphrase;

/** One passphrase field and its button: joining, unlocking. */
function PassphraseField({ text, button, onSubmit, problem }: { text: string; button: string; onSubmit(passphrase: string): Promise<void>; problem: string | null }) {
  const [passphrase, setPassphrase] = useState('');
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.focus(), []);
  return (
    <form
      className={local.fields}
      onSubmit={(e) => {
        e.preventDefault();
        if (!passphrase) return;
        const typed = passphrase;
        setPassphrase('');
        void onSubmit(typed);
      }}
    >
      <p className={`${styles.rowDescription} ${local.span}`}>{text}</p>
      <label className={local.field}>
        <span className={styles.rowLabel}>Frase de contraseña</span>
        <input ref={field} className={`${styles.siteInput} ${local.input}`} type="password" value={passphrase} autoComplete="off" spellCheck={false} onChange={(e) => setPassphrase(e.target.value)} />
      </label>
      {problem && <span className={local.problem}>{problem}</span>}
      <div className={local.suggest}>
        <button type="submit" className={styles.linkButton} disabled={!passphrase}>
          {button}
        </button>
      </div>
    </form>
  );
}

/** Turning sync on: the folder, then a passphrase (new, or the folder's), then what to do with this computer's own setup. */
function TurnOn({ onUpdates, removed }: { onUpdates(): void; removed: boolean }) {
  const ids = useId();
  const [flow, setFlow] = useState<Flow>({ at: 'idle' });
  const [fresh, setFresh] = useState(EMPTY);
  const [wrong, setWrong] = useState<string | null>(null);

  const chooseFolder = async () => {
    setFlow({ at: 'choosing-folder' });
    setWrong(null);
    const result = await api.sync.chooseFolder().catch(() => ({ ok: false, problem: 'cancelled' }) as const);
    if (!result.ok) return setFlow({ at: 'idle' });
    const look: FolderInspection = result.inspection;
    if (look.state === 'new') setFlow({ at: 'new', folderId: result.folderId, name: result.name });
    else if (look.state === 'join') setFlow({ at: 'join', folderId: result.folderId, name: result.name, computers: look.computers });
    else setFlow({ at: 'problem', text: STEP_PROBLEMS[look.state], retry: look.state === 'newer' ? 'updates' : 'folder' });
  };
  const answered = (result: SyncStepResult, join?: { folderId: string; name: string; computers: number }) => {
    if (result.ok) return setFlow({ at: 'idle' });
    if (result.problem === 'wrong' && join) {
      setWrong(STEP_PROBLEMS.wrong);
      return setFlow({ at: 'join', ...join });
    }
    setFlow({ at: 'problem', text: STEP_PROBLEMS[result.problem], retry: result.problem === 'newer' ? 'updates' : 'folder' });
  };
  const start = async () => {
    if (flow.at !== 'new') return;
    if (!ready(fresh)) return setFresh({ ...fresh, touched: true });
    const { folderId } = flow;
    setFlow({ at: 'working', text: 'Protegiendo la carpeta con tu frase de contraseña…' });
    const result = await api.sync.setup(folderId, fresh.passphrase).catch(() => ({ ok: false, problem: 'io' }) as const);
    setFresh(EMPTY);
    answered(result);
  };
  const join = async (passphrase: string) => {
    if (flow.at !== 'join') return;
    const where = { folderId: flow.folderId, name: flow.name, computers: flow.computers };
    setWrong(null);
    setFlow({ at: 'working', text: 'Abriendo la carpeta y leyendo tus otras computadoras…' });
    answered(await api.sync.join(where.folderId, passphrase).catch(() => ({ ok: false, problem: 'io' }) as const), where);
  };

  return (
    <div className={styles.group}>
      <Row
        label="Sincronizar tu configuración"
        description="Espacios, pestañas fijadas, favoritos, temas, ajustes, rutas de enlaces y Efectos, iguales en todas tus computadoras, a través de una carpeta que ya sincronizas: iCloud Drive, Dropbox, OneDrive o Syncthing. El historial y las pestañas no fijadas se quedan en cada computadora."
        control={
          <button type="button" className={styles.linkButton} aria-expanded={flow.at !== 'idle'} disabled={flow.at === 'working' || flow.at === 'choosing-folder'} onClick={() => void chooseFolder()}>
            {removed ? 'Volver a activar…' : 'Activar sincronización…'}
          </button>
        }
      />
      {flow.at !== 'idle' && (
        <div className={local.card} role="group" aria-label="Activar sincronización">
          {flow.at === 'choosing-folder' && <p className={local.note}>Elige una carpeta que tu app de sincronización mantenga en todas tus computadoras. Mandy agrega dentro una carpeta “{SYNC_FOLDER}”.</p>}
          {flow.at === 'new' && (
            <>
              <p className={local.note}>
                {`En ${flow.name}. Elige una frase de contraseña. Todo lo que Mandy pone en la carpeta se cifra con ella, y la escribirás una vez en cada computadora. Si la pierdes, la copia sincronizada no se podrá abrir; lo que hay en cada computadora se queda.`}
              </p>
              <NewPassphrase ids={ids} value={fresh} onChange={setFresh} />
              <div className={local.actions}>
                <div className={local.buttons}>
                  <button type="button" className={styles.linkButton} onClick={() => void start()}>
                    Empezar a sincronizar
                  </button>
                </div>
              </div>
            </>
          )}
          {flow.at === 'join' && (
            <PassphraseField
              text={`${flow.name} ya sincroniza ${plural(flow.computers, 'computadora')}. Escribe tu frase de contraseña.`}
              button="Unirse"
              problem={wrong}
              onSubmit={join}
            />
          )}
          {flow.at === 'working' && (
            <p className={local.note} role="status">
              {flow.text}
            </p>
          )}
          {flow.at === 'problem' && (
            <div className={local.actions}>
              <ProblemCard text={flow.text} action={flow.retry === 'updates' ? { label: 'Buscar actualizaciones', run: onUpdates } : { label: 'Elegir otra carpeta…', run: () => void chooseFolder() }} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Joined, with a setup of this computer's own: the synced setup replaces it (with Undo), or both stay. */
function Choose({ view }: { view: SyncView }) {
  const [mode, setMode] = useState<'synced' | 'both'>('synced');
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const here = view.choosing?.here ?? 0;
  const options = [
    { key: 'synced' as const, name: 'Usar la configuración sincronizada', hint: `${here === 1 ? 'El espacio de esta computadora se quita' : `Los ${plural(here, 'espacio')} de esta computadora se quitan`}, y sus pestañas no fijadas pasan a la configuración sincronizada. Puedes deshacerlo.` },
    { key: 'both' as const, name: 'Conservar ambos', hint: 'Todo se queda, lado a lado, y también llega a tus otras computadoras.' },
  ];
  return (
    <div className={local.card} role="group" aria-label="Esta computadora tiene sus propios espacios">
      <p className={local.note}>Esta computadora tiene sus propios espacios.</p>
      {view.cluttered && (
        <p className={local.note}>La carpeta de sincronización tiene archivos que Mandy no reconoce, así que quizá aún no se haya leído parte de la configuración de tus otras computadoras. Seguirá buscando después de que te unas.</p>
      )}
      <RadioGroup className={styles.group} label="Qué hacer con los espacios de esta computadora">
        {options.map((o) => (
          <button key={o.key} type="button" role="radio" aria-checked={mode === o.key} className={styles.choice} onClick={() => setMode(o.key)}>
            <span className={styles.rowText}>
              <span className={styles.rowLabel}>{o.name}</span>
              <span className={styles.rowDescription}>{o.hint}</span>
            </span>
            {mode === o.key && <Check className={styles.check} size={16} strokeWidth={2.25} aria-hidden />}
          </button>
        ))}
      </RadioGroup>
      {problem && <p className={local.problem}>{problem}</p>}
      <div className={local.actions}>
        <div className={local.buttons}>
          <button
            type="button"
            className={styles.linkButton}
            disabled={working}
            onClick={() => {
              setWorking(true);
              setProblem(null);
              void api.sync
                .choose(mode)
                .catch(() => ({ ok: false, problem: 'busy' }) as const)
                .then((result) => setProblem(result.ok ? null : STEP_PROBLEMS[result.problem]))
                .finally(() => setWorking(false));
            }}
          >
            Continuar
          </button>
        </div>
      </div>
    </div>
  );
}

/** Sync on: where it stands, the computers, and Pause, Change passphrase and Turn off. */
function On({ view, onUpdates }: { view: SyncView; onUpdates(): void }) {
  const ids = useId();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const [next, setNext] = useState(EMPTY);
  const [startingOver, setStartingOver] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const unlock = async (passphrase: string) => {
    setProblem(null);
    const result = await api.sync.unlock(passphrase).catch(() => ({ ok: false, problem: 'io' }) as const);
    if (!result.ok) setProblem(STEP_PROBLEMS[result.problem]);
  };
  const change = async () => {
    if (!ready(next)) return setNext({ ...next, touched: true });
    setProblem(null);
    const result = await (startingOver ? api.sync.startOver(next.passphrase) : api.sync.changePassphrase(next.passphrase)).catch(() => ({ ok: false, problem: 'io' }) as const);
    if (result.ok) {
      setNext(EMPTY);
      setChanging(false);
      setStartingOver(false);
    } else setProblem(STEP_PROBLEMS[result.problem]);
  };
  const relocate = async () => {
    setProblem(null);
    const result = await api.sync.relocate().catch(() => ({ ok: false, problem: 'io' }) as const);
    if (!result.ok) setProblem(result.problem === 'wrong' ? 'Esa no es la carpeta de esta sincronización. Elige la carpeta con la que sincronizan tus otras computadoras.' : STEP_PROBLEMS[result.problem]);
  };
  const pending = view.pendingUndo;
  const self = view.computers.find((c) => c.self);
  // Just after launch, the key kept here is still being read: nothing asks for the passphrase yet.
  const locked = view.state === 'locked' && !view.opening;
  const asking = locked || (view.state === 'problem' && view.problem === 'changed');
  return (
    <div className={styles.group}>
      <Row label="Sincronización" description={onText(view, now)} control={null} />
      {locked && !startingOver && <PassphraseField text="La sincronización está en pausa. Escribe tu frase de contraseña." button="Desbloquear" problem={problem} onSubmit={unlock} />}
      {view.state === 'problem' && view.problem === 'changed' && !startingOver && (
        <PassphraseField
          text={
            // Named only when that computer said so under the old passphrase: anyone who can write to the folder could put a new file there.
            view.changedBy ? `La frase de contraseña se cambió en ${view.changedBy}. Escribe la nueva para seguir sincronizando.` : 'La sincronización se volvió a iniciar en esta carpeta con una frase de contraseña nueva. Escríbela para seguir sincronizando.'
          }
          button="Desbloquear"
          problem={problem}
          onSubmit={unlock}
        />
      )}
      {asking && startingOver && (
        <>
          <p className={local.note}>
            Sin la frase de contraseña, la copia sincronizada no se puede abrir. Empezar de nuevo pone la configuración de esta computadora en la carpeta con una frase nueva; tus otras computadoras se pausan hasta que la escribas en ellas. Lo que hay en cada computadora se queda.
          </p>
          <NewPassphrase ids={`${ids}-over`} value={next} onChange={setNext} />
        </>
      )}
      {view.state === 'problem' && view.problem === 'missing' && (
        <div className={local.actions}>
          <ProblemCard text="Mandy no encuentra la carpeta de sincronización. ¿Tu app de sincronización está funcionando?" action={{ label: 'Elegir carpeta…', run: () => void relocate() }} />
        </div>
      )}
      {view.state === 'problem' && view.problem === 'unwritable' && (
        <div className={local.actions}>
          <ProblemCard text={`Mandy no pudo escribir en la carpeta de sincronización. Lo vuelve a intentar cada pocos minutos; ${view.pending > 0 ? `${plural(view.pending, 'cambio')} ${view.pending === 1 ? 'espera' : 'esperan'} aquí` : 'tus cambios esperan aquí'}.`} />
        </div>
      )}
      {view.state === 'problem' && view.problem === 'stalled' && (
        <div className={local.actions}>
          <ProblemCard text={`La carpeta de sincronización no responde. ¿Tu app de sincronización o tu unidad de red funcionan? Mandy lo vuelve a intentar en unos minutos; ${view.pending > 0 ? `${plural(view.pending, 'cambio')} ${view.pending === 1 ? 'espera' : 'esperan'} aquí` : 'tus cambios esperan aquí'}.`} />
        </div>
      )}
      {view.state === 'problem' && view.problem === 'unreadable' && (
        <div className={local.actions}>
          <ProblemCard text="Mandy no pudo recibir cambios de la carpeta de sincronización. Lo vuelve a intentar en unos minutos; mientras tanto no se pierde nada." />
        </div>
      )}
      {view.state === 'problem' && view.problem === 'copies' && (
        <div className={local.actions}>
          <ProblemCard text="Otra computadora sigue escribiendo en la carpeta de sincronización como si fuera esta, así que la sincronización dejó de escribir aquí. Tus cambios esperan. Desactiva y vuelve a activar la sincronización en esta computadora." action={{ label: 'Desactivar', run: () => void api.sync.off() }} />
        </div>
      )}
      {view.state === 'problem' && view.problem === 'newer' && (
        <div className={local.actions}>
          <ProblemCard text="Otra computadora tiene una versión más reciente de Mandy. Actualiza esta para seguir sincronizando." action={{ label: 'Buscar actualizaciones', run: onUpdates }} />
        </div>
      )}
      {view.state === 'problem' && view.problem === 'conflict' && (
        <div className={local.actions}>
          <ProblemCard text="La sincronización se configuró en dos computadoras a la vez, y la carpeta conservó la de la otra. Desactiva la sincronización aquí y luego únete." action={{ label: 'Desactivar', run: () => void api.sync.off() }} />
        </div>
      )}
      {view.ahead.map((a) => (
        <p key={a.name} className={local.note}>{`El reloj de ${a.name} va ${aheadBy(a.ms)} adelantado. Sus cambios podrían imponerse a otros más recientes.`}</p>
      ))}
      {view.capped > 0 && <p className={local.note}>{`${plural(view.capped, 'elemento')} de otra computadora ${view.capped === 1 ? 'superó' : 'superaron'} lo que guarda la sincronización y ${view.capped === 1 ? 'quedó' : 'quedaron'} fuera.`}</p>}
      {view.refused > 0 && <p className={local.note}>{`${plural(view.refused, 'parte')} de los cambios de otra computadora ${view.refused === 1 ? 'superó' : 'superaron'} lo que lee la sincronización y ${view.refused === 1 ? 'quedó' : 'quedaron'} fuera.`}</p>}
      {view.tooMany && <p className={local.note}>Más de 64 computadoras sincronizan con esta carpeta. Mandy lee 64 de ellas; quita las que no uses.</p>}
      {view.cluttered && (
        <p className={local.note}>La carpeta de sincronización tiene archivos que Mandy no reconoce, así que deja de buscar ahí computadoras que aún no conoce. Quítalos o vuelve a iniciar la sincronización en una carpeta nueva.</p>
      )}
      {view.blocked.length > 0 && (
        <p className={local.note}>{`Los cambios de ${view.blocked.slice(0, 3).join(', ')} tardan en llegar: ${view.blocked.length === 1 ? 'su carpeta tiene' : 'sus carpetas tienen'} archivos que Mandy no reconoce.`}</p>
      )}
      {view.stuck.length > 0 && <p className={local.note}>{`El reloj de otra computadora está muy adelantado, así que algunos cambios de aquí no se pueden sincronizar: ${view.stuck.slice(0, 3).join(', ')}${view.stuck.length > 3 ? ' y más' : ''}.`}</p>}
      <ul className={local.computers} aria-label="Computadoras que se sincronizan">
        {view.computers.map((c) => (
          <li key={c.id} className={styles.row}>
            {c.self && renaming !== null ? (
              <form
                className={local.rename}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (renaming.trim()) void api.sync.rename(renaming.trim());
                  setRenaming(null);
                }}
              >
                <label className={local.field}>
                  <span className={styles.rowLabel}>Nombre</span>
                  <input className={`${styles.siteInput} ${local.input}`} value={renaming} maxLength={100} autoFocus onChange={(e) => setRenaming(e.target.value)} />
                </label>
                <button type="submit" className={styles.linkButton}>
                  Listo
                </button>
              </form>
            ) : (
              <>
                <div className={styles.rowText}>
                  <span className={styles.rowLabel}>{c.name}</span>
                  <span className={styles.rowDescription}>{computerText(c, now)}</span>
                </div>
                {c.self ? (
                  <button type="button" className={styles.linkButton} onClick={() => setRenaming(c.name)}>
                    Cambiar nombre
                  </button>
                ) : (
                  <button type="button" className={styles.linkButton} aria-label={`Quitar ${c.name}`} disabled={pending !== null} onClick={() => void api.sync.remove(c.id)}>
                    Quitar
                  </button>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      {view.computers.length > 1 && <p className={local.note}>Quitar una computadora detiene su sincronización; conserva lo que tiene. Para bloquear una que perdiste, cambia también la frase de contraseña.</p>}
      {self && view.state !== 'locked' && (!view.keyKept || view.keyWeak) && (
        // S15 question 6: asking after each launch, with remembering it anyway behind a plain warning.
        <Row
          label="Recordar la clave en esta computadora"
          description={
            view.keyWeak
              ? 'Guardada sin llavero: cualquier programa que ejecutes podría leerla, y también cualquiera que tenga esta computadora.'
              : 'Esta computadora no tiene un lugar seguro para la clave, así que Mandy pide la frase de contraseña cada vez que se inicia. Si la recuerdas de todos modos, cualquier programa que ejecutes podría leerla.'
          }
          control={<Switch label="Recordar la clave en esta computadora" checked={view.keyWeak} onChange={(on) => void api.sync.rememberKey(on)} />}
        />
      )}
      {changing && (
        <>
          <p className={local.note}>Tus otras computadoras se pausan hasta que escribas la nueva frase de contraseña en cada una.</p>
          <NewPassphrase ids={ids} value={next} onChange={setNext} />
        </>
      )}
      <div className={local.actions}>
        {pending && (
          <ProblemCard
            text={
              pending.what === 'off'
                ? `La sincronización se desactivará en esta computadora en un momento. Lo que hay aquí se queda.${view.pending > 0 ? ` ${plural(view.pending, 'cambio')} que aún no ${view.pending === 1 ? 'está' : 'están'} en la carpeta ${view.pending === 1 ? 'espera' : 'esperan'} aquí, y se ${view.pending === 1 ? 'enviará' : 'enviarán'} cuando vuelvas a activar la sincronización.` : ''}`
                : `${view.computers.find((c) => c.id === pending.device)?.name ?? 'Esa computadora'} se quitará de la sincronización en un momento.`}
            action={{ label: 'Deshacer', run: () => void api.sync.undo(pending.token) }}
          />
        )}
        {problem && (startingOver || !asking) && <ProblemCard text={problem} />}
        <div className={local.buttons}>
          {changing || startingOver ? (
            <>
              <button
                type="button"
                className={styles.linkButton}
                onClick={() => {
                  setChanging(false);
                  setStartingOver(false);
                  setNext(EMPTY);
                  setProblem(null);
                }}
              >
                Cancelar
              </button>
              <button type="button" className={styles.linkButton} onClick={() => void change()}>
                {startingOver ? 'Empezar de nuevo' : 'Cambiar frase de contraseña'}
              </button>
            </>
          ) : (
            <>
              {asking && (
                <button
                  type="button"
                  className={styles.linkButton}
                  onClick={() => {
                    setProblem(null);
                    setStartingOver(true);
                  }}
                >
                  ¿La perdiste? Empezar de nuevo…
                </button>
              )}
              {(view.state === 'on' || view.state === 'paused') && (
                <button type="button" className={styles.linkButton} onClick={() => void api.sync.pause(view.state === 'on')}>
                  {view.state === 'on' ? 'Pausar' : 'Reanudar'}
                </button>
              )}
              {view.state === 'on' && (
                <button
                  type="button"
                  className={styles.linkButton}
                  onClick={() => {
                    setProblem(null);
                    setChanging(true);
                  }}
                >
                  Cambiar frase de contraseña…
                </button>
              )}
              <button type="button" className={styles.linkButton} disabled={pending !== null} onClick={() => void api.sync.off()}>
                Desactivar
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Settings → Your data → Sync. */
export function SyncSection({ onUpdates }: { onUpdates(): void }) {
  const [view, setView] = useState<SyncView | null>(null);
  useEffect(() => {
    void api.sync.status().then(setView);
    return api.sync.onStatus(setView);
  }, []);
  if (!view) return null;
  if (view.state === 'off' || (view.state === 'problem' && view.problem === 'removed')) {
    return (
      <>
        {view.problem === 'removed' && view.removedAt !== null && (
          <p className={styles.groupNote}>{`Esta computadora se quitó de la sincronización ${agoText(view.removedAt)}. Lo que hay aquí se queda.`}</p>
        )}
        {view.pending > 0 && <p className={styles.groupNote}>{`${plural(view.pending, 'cambio')} hecho${view.pending === 1 ? '' : 's'} mientras la sincronización estaba activa no ${view.pending === 1 ? 'llegó' : 'llegaron'} a la carpeta. Se ${view.pending === 1 ? 'enviará' : 'enviarán'} cuando vuelvas a activar la sincronización.`}</p>}
        <TurnOn onUpdates={onUpdates} removed={view.problem === 'removed'} />
      </>
    );
  }
  if (view.state === 'choosing') return <Choose view={view} />;
  return <On view={view} onUpdates={onUpdates} />;
}
