/** A profile's card, beside the panel while the pointer is on it: how it's marked, its state, where it goes out by, and its notes. */
import { antidetectOptions, dayKey, dueOf, identityOf, marksUsed, MAX_REMARK, petOf, proxyLabel, tagName } from '@chord/core';
import type { SettingsSnapshot } from '@chord/ipc';
import { ChevronLeft, ChevronRight, Pin, PinOff, Plus } from 'lucide-react';
import { useState } from 'react';
import { api } from '../settings/api';
import styles from './antidetect.module.css';
import { Avatar, StateDot, TagMark } from './look';
import pages from './pages.module.css';
import { markProfiles, Select, TextValue, type ProfileChord } from './profile/shared';

const SMALL = { size: 14, strokeWidth: 2, 'aria-hidden': true } as const;
const NEW = '\n';

const inDays = (days: number) => {
  const day = new Date();
  day.setDate(day.getDate() + days);
  return dayKey(day);
};
const dayText = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });

export function ProfileCard({ snapshot, chord }: { snapshot: SettingsSnapshot; chord: ProfileChord }) {
  const about = identityOf(snapshot.settings, chord).about ?? {};
  const { tag = '', group = '', notes = [], since, due, remark = '' } = about;
  const { states } = antidetectOptions(snapshot.settings);
  const { tags, groups } = marksUsed(snapshot.settings);
  const [kept, setKept] = useState(false);
  const [at, setAt] = useState(notes.length - 1);
  const [now] = useState(() => Date.now());
  const started = snapshot.started.includes(chord.id);
  const open = (view: string) => void api.antidetect.show(view, [chord.id]);
  const mark = (change: Parameters<typeof markProfiles>[2]) => markProfiles(snapshot, [chord], change);
  const state = states.find((s) => s.id === about.state);
  const late = dueOf(about, states, now);
  const shown = Math.max(0, Math.min(at, notes.length - 1));
  const note = notes[shown];
  return (
    <section
      className={pages.card}
      aria-label={chord.name}
      onPointerEnter={() => void api.antidetect.over(true)}
      // What's being chosen or typed in it isn't left halfway.
      onPointerLeave={(e) => !(document.activeElement?.matches('select, input') && e.currentTarget.contains(document.activeElement)) && void api.antidetect.over(false)}
      onBlur={(e) => !e.currentTarget.matches(':hover') && !e.currentTarget.contains(e.relatedTarget) && void api.antidetect.over(false)}
      onKeyDown={(e) => {
        if (states.length === 0 || e.target instanceof HTMLInputElement || !/^\d$/.test(e.key) || e.metaKey || e.ctrlKey || e.altKey) return;
        const wanted = states[Number(e.key) - 1];
        if (e.key !== '0' && !wanted) return;
        e.preventDefault();
        mark({ state: wanted?.id });
      }}
    >
      <header className={pages.cardHead}>
        <Avatar pet={petOf(chord.id, about)} theme={chord.theme} platform={about.platform} started={started} />
        <span className={pages.cardText}>
          <span className={pages.name}>{chord.name}</span>
          <span className={pages.quiet}>{started ? 'Comenzado por ti' : 'En pausa'}</span>
        </span>
        <button
          type="button"
          className={pages.close}
          aria-pressed={kept}
          aria-label={kept ? 'Soltar la ficha' : 'Mantener abierta la ficha'}
          title={kept ? 'Soltar' : 'Mantener abierta'}
          onClick={() => {
            setKept(!kept);
            void api.antidetect.over(true, !kept);
          }}
        >
          {kept ? <PinOff {...SMALL} /> : <Pin {...SMALL} />}
        </button>
      </header>
      <dl className={pages.facts}>
        <dt>Etiqueta</dt>
        <dd>
          {tag && <TagMark tag={tag} own={antidetectOptions(snapshot.settings).tags} theme={chord.theme} />}
          <Select
            label="Etiqueta"
            value={tag}
            options={[{ value: '', label: 'Sin etiqueta' }, ...tags.map((t) => ({ value: t, label: tagName(t) })), { value: NEW, label: 'Crear nueva etiqueta…' }]}
            onChange={(t) => (t === NEW ? open('tag') : mark({ tag: t || undefined }))}
          />
        </dd>
        <dt>Grupo</dt>
        <dd>
          <Select
            label="Grupo"
            value={group}
            options={[{ value: '', label: 'Sin grupo' }, ...groups.map((g) => ({ value: g, label: g })), { value: NEW, label: 'Grupo nuevo…' }]}
            onChange={(g) => (g === NEW ? open('group') : mark({ group: g || undefined }))}
          />
        </dd>
        {states.length > 0 && (
          <>
            <dt>Estado</dt>
            <dd>
              <StateDot color={state?.color ?? null} />
              <Select
                label="Estado"
                value={state?.id ?? ''}
                options={[{ value: '', label: 'Sin estado' }, ...states.map((s) => ({ value: s.id, label: s.name }))]}
                onChange={(s) => mark({ state: s || undefined })}
              />
              {state && since && <span className={pages.quiet}>desde {dayText(dayKey(since))}</span>}
            </dd>
          </>
        )}
        {state && (
          <>
            <dt>Plazo</dt>
            <dd>
              <input
                className={`${styles.port} ${pages.date}`}
                type="date"
                value={due ?? ''}
                min={dayKey(now)}
                aria-label="Fecha límite"
                onChange={(e) => mark({ due: e.target.value || undefined })}
              />
              {due ? (
                <button type="button" className={pages.fact} onClick={() => mark({ due: undefined })}>
                  Quitar
                </button>
              ) : (
                <>
                  <button type="button" className={pages.fact} onClick={() => mark({ due: inDays(1) })}>
                    Mañana
                  </button>
                  <button type="button" className={pages.fact} onClick={() => mark({ due: inDays(7) })}>
                    +7 días
                  </button>
                </>
              )}
            </dd>
            {late && due && (
              <dd className={pages.whole}>
                <span className={late === 'late' ? styles.problem : pages.quiet}>{late === 'late' ? `Venció el ${dayText(due)}` : 'Vence hoy'}</span>
              </dd>
            )}
            <dd className={pages.whole}>
              <TextValue
                wide
                label="Observación del estado"
                value={remark}
                placeholder="Añade una observación"
                max={MAX_REMARK}
                usable={() => true}
                onChange={(text) => mark({ remark: text || undefined })}
              />
            </dd>
          </>
        )}
        <dt>Proxy</dt>
        <dd>
          <button type="button" className={pages.fact} onClick={() => void api.antidetect.show(`${chord.id}/proxy`)}>
            <span className={pages.name}>{chord.proxy ? proxyLabel(chord.proxy) : 'Sin proxy'}</span>
          </button>
        </dd>
      </dl>
      <div className={pages.cardNotes}>
        <span className={pages.cardNotesHead}>
          Notas
          <span className={pages.cardTools}>
            {notes.length > 1 && (
              <>
                <button type="button" className={pages.fact} aria-label="Nota anterior" title="Anterior" disabled={shown === 0} onClick={() => setAt(shown - 1)}>
                  <ChevronLeft {...SMALL} />
                </button>
                <span className={pages.quiet}>
                  {shown + 1}/{notes.length}
                </span>
                <button type="button" className={pages.fact} aria-label="Nota siguiente" title="Siguiente" disabled={shown === notes.length - 1} onClick={() => setAt(shown + 1)}>
                  <ChevronRight {...SMALL} />
                </button>
              </>
            )}
            <button type="button" className={pages.fact} onClick={() => open('note')}>
              {!note && <Plus {...SMALL} />}
              {note ? 'Abrir notas' : 'Añadir'}
            </button>
          </span>
        </span>
        {note?.title && <p className={pages.name}>{note.title}</p>}
        <p className={note ? pages.note : pages.quiet}>{note?.text ?? 'Aún no hay notas.'}</p>
      </div>
    </section>
  );
}
