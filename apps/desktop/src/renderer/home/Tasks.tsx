/**
 * Tareas programadas: questions for the assistant that it asks on its own, about a page or not, every day at a time
 * or every few hours or minutes; and what each run found, newest first. Your open chat is never touched.
 */
import type { ScheduledResult, ScheduledTask, ScheduleEvery, SchedulesView } from '@chord/ipc';
import { BellRing, CalendarClock, CheckCheck, Globe, Pencil, Play, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Prose } from '../shared/Prose';
import { api } from './api';
import styles from './Home.module.css';

const when = new Intl.DateTimeFormat('es', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

const EXAMPLES: { name: string; prompt: string; url: string; every: ScheduleEvery }[] = [
  {
    name: 'Noticias de la mañana',
    prompt: 'Resume en 5 puntos las noticias más importantes de esta portada.',
    url: 'https://news.google.com/?hl=es',
    every: { kind: 'daily', at: '08:00' },
  },
  { name: 'Vigilar un precio', prompt: 'Dime el precio actual del producto y si ha bajado respecto a lo habitual.', url: '', every: { kind: 'hours', n: 6 } },
  { name: 'Idea del día', prompt: 'Dame una idea breve y práctica para ser más productivo hoy.', url: '', every: { kind: 'daily', at: '09:00' } },
];

function everyText(every: ScheduleEvery): string {
  if (every.kind === 'daily') return `Cada día a las ${every.at}`;
  if (every.kind === 'hours') return every.n === 1 ? 'Cada hora' : `Cada ${every.n} horas`;
  return `Cada ${every.n} minutos`;
}

interface Draft {
  id: string | null;
  name: string;
  prompt: string;
  url: string;
  kind: ScheduleEvery['kind'];
  at: string;
  n: number;
  enabled: boolean;
}

const EMPTY: Draft = { id: null, name: '', prompt: '', url: '', kind: 'daily', at: '08:00', n: 6, enabled: true };

function draftOf(task: Pick<ScheduledTask, 'name' | 'prompt' | 'every'> & { id?: string | null; url: string | null; enabled?: boolean }): Draft {
  return {
    id: task.id ?? null,
    name: task.name,
    prompt: task.prompt,
    url: task.url ?? '',
    kind: task.every.kind,
    at: task.every.kind === 'daily' ? task.every.at : '08:00',
    n: task.every.kind === 'daily' ? 6 : task.every.n,
    enabled: task.enabled ?? true,
  };
}

function everyOf(d: Draft): ScheduleEvery {
  if (d.kind === 'daily') return { kind: 'daily', at: d.at };
  if (d.kind === 'hours') return { kind: 'hours', n: Math.min(24, Math.max(1, Math.round(d.n))) };
  return { kind: 'minutes', n: Math.min(720, Math.max(15, Math.round(d.n))) };
}

export function TasksView() {
  const [view, setView] = useState<SchedulesView | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(() => {
    const load = () => void api.schedules.view().then(setView);
    load();
    return api.schedules.onChange(load);
  }, []);

  const unseen = view?.results.some((r) => !r.seen) ?? false;

  return (
    <main className={styles.column}>
      <header className={styles.sectionHero}>
        <span className={styles.heroIcon}>
          <CalendarClock size={26} strokeWidth={1.75} aria-hidden />
        </span>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>Automatización</p>
          <h1 className={styles.heroTitle}>Tareas programadas</h1>
          <p className={styles.heroSub}>
            Pídele a Mandy que haga algo por su cuenta cada cierto tiempo: leer una página y resumirla, vigilar un precio, prepararte el día. Mientras Mandy esté abierto.
          </p>
        </div>
        {!draft && (
          <button type="button" className={styles.primary} onClick={() => setDraft({ ...EMPTY })}>
            <Plus size={16} strokeWidth={2} aria-hidden />
            Nueva tarea
          </button>
        )}
      </header>
      {view?.blocked && <p className={styles.banner}>{view.blocked}</p>}

      {draft && <TaskForm draft={draft} setDraft={setDraft} />}

      {view && view.tasks.length === 0 && !draft && (
        <section>
          <h2 className={styles.sectionTitle}>Ideas para empezar</h2>
          <div className={styles.examples}>
            {EXAMPLES.map((ex) => (
              <button key={ex.name} type="button" className={styles.example} onClick={() => setDraft(draftOf({ ...ex, url: ex.url || null }))}>
                <span className={styles.exampleName}>{ex.name}</span>
                <span className={styles.exampleBody}>{ex.prompt}</span>
                <span className={styles.exampleEvery}>
                  <CalendarClock size={13} strokeWidth={1.75} aria-hidden />
                  {everyText(ex.every)}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {view && view.tasks.length > 0 && (
        <ul className={styles.tasks}>
          {view.tasks.map((task) => (
            <TaskRow key={task.id} task={task} running={view.running.includes(task.id)} blocked={view.blocked !== null} edit={() => setDraft(draftOf(task))} />
          ))}
        </ul>
      )}

      {view && view.results.length > 0 && (
        <section aria-labelledby="results-title">
          <div className={styles.sectionHead}>
            <h2 id="results-title" className={styles.sectionTitle}>
              Resultados
            </h2>
            {unseen && (
              <button type="button" className={styles.quiet} onClick={() => void api.schedules.seen(null)}>
                <CheckCheck size={14} strokeWidth={1.75} aria-hidden />
                Marcar todo como leído
              </button>
            )}
          </div>
          <ul className={styles.results}>
            {view.results.map((r) => (
              <ResultCard key={r.id} result={r} />
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

function TaskForm({ draft, setDraft }: { draft: Draft; setDraft(d: Draft | null): void }) {
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const ready = draft.name.trim() && draft.prompt.trim();
  const save = () => {
    if (!ready) return;
    void api.schedules
      .save({
        id: draft.id,
        name: draft.name.trim().slice(0, 80),
        prompt: draft.prompt.trim().slice(0, 4000),
        url: draft.url.trim() || null,
        every: everyOf(draft),
        enabled: draft.enabled,
      })
      .then(() => setDraft(null));
  };
  return (
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label className={styles.field}>
        <span className={styles.label}>Nombre</span>
        <input
          className={styles.input}
          value={draft.name}
          maxLength={80}
          placeholder="Por ejemplo: Noticias de la mañana"
          onChange={(e) => set({ name: e.target.value })}
          autoFocus
        />
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Qué tiene que hacer Mandy</span>
        <textarea
          className={styles.textarea}
          value={draft.prompt}
          maxLength={4000}
          rows={3}
          placeholder="Por ejemplo: Resume en 5 puntos lo más importante de esta página."
          onChange={(e) => set({ prompt: e.target.value })}
        />
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Página que debe leer (opcional)</span>
        <input className={styles.input} value={draft.url} maxLength={2048} placeholder="https://…" spellCheck={false} onChange={(e) => set({ url: e.target.value })} />
      </label>
      <div className={styles.field}>
        <span className={styles.label}>Cuándo</span>
        <div className={styles.row2}>
          <select className={styles.input} value={draft.kind} aria-label="Frecuencia" onChange={(e) => set({ kind: e.target.value as Draft['kind'] })}>
            <option value="daily">Cada día a las</option>
            <option value="hours">Cada tantas horas</option>
            <option value="minutes">Cada tantos minutos</option>
          </select>
          {draft.kind === 'daily' ? (
            <input className={styles.input} type="time" value={draft.at} aria-label="Hora" onChange={(e) => set({ at: e.target.value || '08:00' })} />
          ) : (
            <input
              className={styles.input}
              type="number"
              min={draft.kind === 'hours' ? 1 : 15}
              max={draft.kind === 'hours' ? 24 : 720}
              value={draft.n}
              aria-label={draft.kind === 'hours' ? 'Horas' : 'Minutos'}
              onChange={(e) => set({ n: Number(e.target.value) || 1 })}
            />
          )}
        </div>
      </div>
      <label className={styles.check}>
        <input type="checkbox" checked={draft.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
        Activada
      </label>
      <div className={styles.formActions}>
        <button type="button" className={styles.quiet} onClick={() => setDraft(null)}>
          Cancelar
        </button>
        <button type="submit" className={styles.primary} disabled={!ready}>
          {draft.id ? 'Guardar cambios' : 'Crear tarea'}
        </button>
      </div>
    </form>
  );
}

function TaskRow({ task, running, blocked, edit }: { task: ScheduledTask; running: boolean; blocked: boolean; edit(): void }) {
  const toggle = () => void api.schedules.save({ id: task.id, name: task.name, prompt: task.prompt, url: task.url, every: task.every, enabled: !task.enabled });
  return (
    <li className={styles.task} data-off={!task.enabled || undefined}>
      <div className={styles.taskText}>
        <span className={styles.taskName}>{task.name}</span>
        <span className={styles.taskPrompt}>
          {task.watch && <BellRing size={12} strokeWidth={1.75} aria-hidden />} {task.watch ? 'Te aviso cuando cambie' : task.prompt}
        </span>
        <span className={styles.taskMeta}>
          {everyText(task.every)}
          {task.url && (
            <>
              {' · '}
              <Globe size={12} strokeWidth={1.75} aria-hidden /> {hostOf(task.url)}
            </>
          )}
          {running ? ' · Ejecutándose…' : task.enabled && task.nextRunAt ? ` · Próxima: ${when.format(task.nextRunAt)}` : !task.enabled ? ' · En pausa' : ''}
        </span>
      </div>
      <div className={styles.sessionActions}>
        <label className={styles.switch} title={task.enabled ? 'Pausar' : 'Activar'}>
          <input type="checkbox" role="switch" checked={task.enabled} aria-label={task.enabled ? `Pausar ${task.name}` : `Activar ${task.name}`} onChange={toggle} />
        </label>
        <button
          type="button"
          className={styles.iconButton}
          aria-label={task.watch ? 'Revisar ahora' : 'Ejecutar ahora'}
          title={task.watch ? 'Revisar ahora' : 'Ejecutar ahora'}
          disabled={running || (blocked && !task.watch)}
          onClick={() => void api.schedules.run(task.id)}
        >
          <Play size={14} strokeWidth={1.75} />
        </button>
        <button type="button" className={styles.iconButton} aria-label="Editar" title="Editar" onClick={edit}>
          <Pencil size={14} strokeWidth={1.75} />
        </button>
        <button type="button" className={styles.iconButton} aria-label="Borrar" title="Borrar" onClick={() => void api.schedules.remove(task.id)}>
          <Trash2 size={14} strokeWidth={1.75} />
        </button>
      </div>
    </li>
  );
}

function ResultCard({ result: r }: { result: ScheduledResult }) {
  return (
    <li className={styles.result} data-unseen={!r.seen || undefined} data-failed={!r.ok || undefined}>
      <div className={styles.resultHead}>
        <span className={styles.taskName}>{r.name}</span>
        <time className={styles.taskMeta}>{when.format(r.at)}</time>
        <span className={styles.spacer} />
        {!r.seen && (
          <button type="button" className={styles.quiet} onClick={() => void api.schedules.seen(r.id)}>
            Marcar como leído
          </button>
        )}
        <button type="button" className={styles.iconButton} aria-label="Quitar resultado" title="Quitar" onClick={() => void api.schedules.dismiss(r.id)}>
          <X size={14} strokeWidth={2} />
        </button>
      </div>
      <div className={styles.resultBody}>{r.ok ? <Prose text={r.text} className={styles.prose} /> : <p className={styles.stepError}>No se pudo completar: {r.text}</p>}</div>
    </li>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
