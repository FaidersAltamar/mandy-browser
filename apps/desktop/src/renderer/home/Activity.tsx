/**
 * Actividad de agentes: what outside agents did in Mandy, newest first, those at work now on top. Each session shows its
 * last steps and picture; open, it shows every step with its picture. A live one can be watched or stopped.
 */
import type { AgentActivitySession, AgentActivityStatus, AgentActivitySummary } from '@chord/ipc';
import { Bot, ChevronDown, Eye, Search, Square, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import styles from './Home.module.css';

const FILTERS: { id: 'all' | AgentActivityStatus; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'live', label: 'En vivo' },
  { id: 'done', label: 'Terminadas' },
  { id: 'failed', label: 'Con errores' },
];

const STATUS: Record<AgentActivityStatus, string> = { live: 'En vivo', done: 'Terminada', failed: 'Con errores' };

const when = new Intl.DateTimeFormat('es', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const clock = new Intl.DateTimeFormat('es', { hour: 'numeric', minute: '2-digit', second: '2-digit' });

function lasted(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

export function ActivityView({ agentsOn }: { agentsOn: boolean }) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | AgentActivityStatus>('all');
  const [list, setList] = useState<AgentActivitySummary[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    const load = () => {
      const mine = ++seq.current;
      void api.activity.list(query.trim(), status, 200).then((found) => {
        if (mine === seq.current) setList(found);
      });
    };
    const timer = setTimeout(load, query.trim() ? 150 : 0);
    const off = api.activity.onChange(load);
    return () => {
      clearTimeout(timer);
      off();
    };
  }, [query, status]);

  return (
    <main className={styles.column}>
      <header className={styles.sectionHero}>
        <span className={styles.heroIcon}>
          <Bot size={26} strokeWidth={1.75} aria-hidden />
        </span>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>Agentes</p>
          <h1 className={styles.heroTitle}>Actividad de agentes</h1>
          <p className={styles.heroSub}>Lo que los agentes externos hicieron en Mandy, paso a paso y con capturas. Se guarda solo en esta computadora.</p>
        </div>
      </header>
      <div className={styles.toolbar}>
        <label className={styles.search}>
          <Search size={16} strokeWidth={1.75} aria-hidden />
          <input value={query} placeholder="Buscar por agente o sitio" aria-label="Buscar por agente o sitio" spellCheck={false} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className={styles.filters} role="radiogroup" aria-label="Mostrar">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" role="radio" aria-checked={status === f.id} className={styles.filter} onClick={() => setStatus(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
        {list && list.length > 0 && (
          <button type="button" className={styles.quiet} onClick={() => void api.activity.clear()}>
            <Trash2 size={14} strokeWidth={1.75} aria-hidden />
            Borrar todo
          </button>
        )}
      </div>

      {list && list.length === 0 && (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>{query.trim() || status !== 'all' ? 'Ninguna sesión coincide.' : 'Todavía no hay actividad.'}</p>
          <p className={styles.emptyBody}>
            {agentsOn
              ? 'Cuando un agente (Claude Code, Codex, Cursor…) use Mandy, aquí verás cada cosa que haga.'
              : 'Los agentes externos están desactivados. Actívalos en Ajustes → Agentes para que puedan usar Mandy.'}
          </p>
        </div>
      )}

      <ul className={styles.sessions}>
        {list?.map((s) => (
          <SessionCard key={s.id} summary={s} open={open === s.id} toggle={() => setOpen(open === s.id ? null : s.id)} />
        ))}
      </ul>
    </main>
  );
}

function Shot({ id, n, className }: { id: string; n: number; className: string | undefined }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    void api.activity.shot(id, n).then((url) => {
      if (on) setSrc(url);
    });
    return () => {
      on = false;
    };
  }, [id, n]);
  return src ? <img className={className} src={src} alt="" /> : <span className={className} aria-hidden />;
}

function SessionCard({ summary: s, open, toggle }: { summary: AgentActivitySummary; open: boolean; toggle(): void }) {
  const [detail, setDetail] = useState<AgentActivitySession | null>(null);

  useEffect(() => {
    if (!open) return;
    let on = true;
    void api.activity.get(s.id).then((d) => {
      if (on) setDetail(d);
    });
    return () => {
      on = false;
    };
  }, [open, s.id, s.lastAt]);

  return (
    <li className={styles.session} data-status={s.status}>
      <div className={styles.sessionHead}>
        {s.shot !== null ? <Shot id={s.id} n={s.shot} className={styles.thumb} /> : <span className={styles.thumb} aria-hidden />}
        <div className={styles.sessionText}>
          <div className={styles.sessionTop}>
            <span className={styles.agentName}>{s.agent}</span>
            <span className={styles.badge} data-status={s.status}>
              {s.status === 'live' && <span className={styles.liveDot} aria-hidden />}
              {STATUS[s.status]}
            </span>
          </div>
          <p className={styles.sessionMeta}>
            {when.format(s.startedAt)} · {s.count === 1 ? '1 paso' : `${s.count} pasos`} · {lasted((s.endedAt ?? s.lastAt) - s.startedAt)}
            {s.sites.length > 0 && ` · ${s.sites.slice(0, 3).join(', ')}${s.sites.length > 3 ? '…' : ''}`}
          </p>
          <p className={styles.trail}>{s.trail.join(' → ')}</p>
        </div>
        <div className={styles.sessionActions}>
          {s.status === 'live' && s.tab && (
            <button type="button" className={styles.action} onClick={() => void api.activity.watch(s.id)}>
              <Eye size={14} strokeWidth={1.75} aria-hidden />
              Ver
            </button>
          )}
          {s.status === 'live' && (
            <button type="button" className={styles.action} data-danger onClick={() => void api.activity.stop(s.id)}>
              <Square size={12} strokeWidth={2} aria-hidden />
              Detener
            </button>
          )}
          <button
            type="button"
            className={styles.iconButton}
            aria-expanded={open}
            aria-label={open ? 'Ocultar pasos' : 'Ver pasos'}
            title={open ? 'Ocultar pasos' : 'Ver pasos'}
            onClick={toggle}
          >
            <ChevronDown size={16} strokeWidth={1.75} data-open={open || undefined} />
          </button>
          {s.status !== 'live' && (
            <button type="button" className={styles.iconButton} aria-label="Borrar esta sesión" title="Borrar esta sesión" onClick={() => void api.activity.remove(s.id)}>
              <X size={14} strokeWidth={2} />
            </button>
          )}
        </div>
      </div>
      {open && (
        <ol className={styles.steps}>
          {detail?.steps.map((step, i) => (
            <li key={i} className={styles.step} data-ok={step.ok || undefined}>
              <time className={styles.stepTime}>{clock.format(step.at)}</time>
              <div className={styles.stepText}>
                <span className={styles.stepLabel}>{step.label}</span>
                {(step.title || step.site) && <span className={styles.stepSite}>{step.title ? `${step.title} · ${step.site ?? ''}` : step.site}</span>}
                {!step.ok && <span className={styles.stepError}>No salió bien</span>}
              </div>
              {step.shot !== null && <Shot id={s.id} n={step.shot} className={styles.stepShot} />}
            </li>
          ))}
        </ol>
      )}
    </li>
  );
}
