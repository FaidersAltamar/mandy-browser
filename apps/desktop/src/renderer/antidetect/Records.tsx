/** Historial de actividad, and Eliminados: what was done to the profiles, and those put away. */
import { identityOf, isAntidetect, isTrashed, TRASH_DAYS } from '@chord/core';
import type { AntidetectEvent, SettingsSnapshot } from '@chord/ipc';
import { useEffect, useState } from 'react';
import { api } from '../settings/api';
import { SectionHeader } from '../settings/controls';
import settings from '../settings/Settings.module.css';
import styles from './antidetect.module.css';
import { Avatar } from './look';

const DAY = 24 * 60 * 60 * 1000;
const dayOf = (at: number) =>
  new Date(at).toLocaleDateString('es', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

export function ActivityPage({ snapshot }: { snapshot: SettingsSnapshot }) {
  const [events, setEvents] = useState<AntidetectEvent[] | null>(null);
  const [search, setSearch] = useState('');
  const [sure, setSure] = useState(false);
  // Something was done meanwhile: listed too.
  useEffect(() => void api.antidetect.activity().then(setEvents, () => setEvents([])), [snapshot.chords, snapshot.settings.identity]);
  const wanted = search.trim().toLowerCase();
  const shown = (events ?? []).filter((e) => `${e.name} ${e.what}`.toLowerCase().includes(wanted));
  const days = Map.groupBy(shown, (e) => dayOf(e.at));
  return (
    <>
      <SectionHeader title="Historial de actividad" description="Lo que se hizo con tus perfiles: creados, cambiados, eliminados. No incluye los sitios que visitan. Solo está en esta computadora." />
      <div className={styles.toolbar}>
        <input className={styles.input} type="search" value={search} placeholder="Buscar por perfil o acción" aria-label="Buscar en la actividad" onChange={(e) => setSearch(e.target.value)} />
        <button
          type="button"
          className={styles.danger}
          disabled={!events?.length}
          onBlur={() => setSure(false)}
          onClick={() => (sure ? void api.antidetect.clearActivity().then(() => (setEvents([]), setSure(false))) : setSure(true))}
        >
          {sure ? 'Confirmar: borrar' : 'Borrar historial'}
        </button>
      </div>
      {events && shown.length === 0 && (
        <div className={styles.empty}>
          <p className={styles.fieldLabel}>{events.length === 0 ? 'Todavía no hay actividad' : 'Nada coincide con la búsqueda'}</p>
        </div>
      )}
      {[...days].map(([day, list]) => (
        <section key={day}>
          <h2 className={settings.groupTitle}>{day}</h2>
          <div className={settings.group}>
            {list.map((e, i) => (
              <div key={i} className={styles.profile}>
                <span className={`${styles.profileText} ${styles.grow}`}>
                  <span className={styles.fieldLabel}>{e.name}</span>
                  <span className={styles.fieldNote} title={e.what}>
                    {e.what}
                  </span>
                </span>
                <time className={styles.fieldNote} dateTime={new Date(e.at).toISOString()}>
                  {new Date(e.at).toLocaleTimeString('es', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </time>
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

export function DeletedPage({ snapshot }: { snapshot: SettingsSnapshot }) {
  const [sure, setSure] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const at = (c: { id: string; profileId: string }) => identityOf(snapshot.settings, c).about?.trashed ?? 0;
  const trashed = snapshot.chords.filter((c) => isAntidetect(c) && isTrashed(snapshot.settings, c)).sort((a, b) => at(b) - at(a));
  const daysLeft = (since: number) => Math.max(0, Math.ceil(TRASH_DAYS - (now - since) / DAY));
  const remove = async (id: string) => {
    if (sure !== id) return setSure(id);
    setSure(null);
    await api.antidetect.remove(id).catch(() => undefined);
  };
  return (
    <>
      <SectionHeader title="Eliminados" description={`Los perfiles eliminados se guardan ${TRASH_DAYS} días con sus cookies y pestañas. Después se borran para siempre.`} />
      {trashed.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.fieldLabel}>No hay perfiles eliminados</p>
        </div>
      ) : (
        <>
          <div className={styles.toolbar}>
            <span className={`${styles.fieldNote} ${styles.grow}`}>
              {trashed.length} {trashed.length === 1 ? 'perfil' : 'perfiles'}
            </span>
            <button
              type="button"
              className={styles.button}
              onClick={() =>
                void api.antidetect.trash(
                  trashed.map((c) => c.id),
                  false,
                )
              }
            >
              Restaurar todos
            </button>
          </div>
          <div className={`${settings.group} ${styles.after}`}>
            {trashed.map((c) => (
              <div key={c.id} className={styles.profile}>
                <Avatar name={c.name} theme={c.theme} />
                <span className={`${styles.profileText} ${styles.grow}`}>
                  <span className={styles.fieldLabel}>{c.name}</span>
                  <span className={styles.fieldNote}>{daysLeft(at(c)) === 1 ? 'Queda 1 día' : `Quedan ${daysLeft(at(c))} días`}</span>
                </span>
                <button type="button" className={styles.button} onClick={() => void api.antidetect.trash([c.id], false)}>
                  Restaurar
                </button>
                <button type="button" className={styles.danger} onBlur={() => setSure(null)} onClick={() => void remove(c.id)}>
                  {sure === c.id ? 'Confirmar' : 'Eliminar para siempre'}
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
