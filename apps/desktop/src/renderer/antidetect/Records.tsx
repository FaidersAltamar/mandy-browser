/** Historial de actividad, at the right of the window; and what the page's place says while the panel is the trash, or you select. */
import { dayKey, TRASH_DAYS } from '@chord/core';
import type { AntidetectEvent, SettingsSnapshot } from '@chord/ipc';
import { useEffect, useState } from 'react';
import { api } from '../settings/api';
import { RadioGroup } from '../settings/controls';
import settings from '../settings/Settings.module.css';
import styles from './antidetect.module.css';
import { Dialog } from './Dialog';
import { KINDS, kindOf, type Kind } from './kinds';
import pages from './pages.module.css';
import { daysOf, isWithin, PERIODS, type Period } from './periods';
import { Select } from './profile/shared';

const dayOf = (at: number) => new Date(at).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export function ActivityDrawer({ snapshot, onClose }: { snapshot: SettingsSnapshot; onClose(): void }) {
  const [events, setEvents] = useState<AntidetectEvent[] | null>(null);
  const [kind, setKind] = useState<Kind>('all');
  const [period, setPeriod] = useState<Period>('all');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [now] = useState(() => Date.now());
  const [sure, setSure] = useState(false);
  // Something was done meanwhile: listed too.
  useEffect(() => void api.antidetect.activity().then(setEvents, () => setEvents([])), [snapshot.chords, snapshot.settings.identity, snapshot.started]);
  const days = daysOf(period, now, custom);
  const shown = (events ?? []).filter((e) => isWithin(e.at, days) && (kind === 'all' || kindOf(e.what) === kind));
  const byDay = Map.groupBy(shown, (e) => dayOf(e.at));
  return (
    <Dialog drawer title="Historial de actividad" onClose={onClose}>
      <div className={pages.filters}>
        <RadioGroup className={pages.chips} label="Qué se muestra">
          {KINDS.map((k) => (
            <button key={k.id} type="button" role="radio" aria-checked={k.id === kind} className={pages.chip} onClick={() => setKind(k.id)}>
              {k.label}
            </button>
          ))}
        </RadioGroup>
        <Select label="Período" value={period} options={PERIODS} onChange={(p) => setPeriod(PERIODS.find((o) => o.value === p)?.value ?? 'all')} />
        {period === 'custom' && (
          <span className={styles.inline}>
            <input
              className={`${styles.port} ${pages.date}`}
              type="date"
              value={custom.from}
              max={custom.to || dayKey(now)}
              aria-label="Desde"
              onChange={(e) => setCustom({ ...custom, from: e.target.value })}
            />
            <input
              className={`${styles.port} ${pages.date}`}
              type="date"
              value={custom.to}
              min={custom.from}
              max={dayKey(now)}
              aria-label="Hasta"
              onChange={(e) => setCustom({ ...custom, to: e.target.value })}
            />
          </span>
        )}
      </div>
      {events && shown.length === 0 && (
        <div className={styles.empty}>
          <p className={styles.fieldLabel}>Sin actividad</p>
          <p className={styles.fieldNote}>{events.length === 0 ? 'Aquí verás lo que haces con tus perfiles, no los sitios que visitan.' : 'Prueba con otro filtro u otro período.'}</p>
        </div>
      )}
      {[...byDay].map(([day, list]) => (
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
                  {new Date(e.at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}
                </time>
              </div>
            ))}
          </div>
        </section>
      ))}
      {events && events.length > 0 && (
        <div className={styles.footer}>
          <button
            type="button"
            className={styles.danger}
            onBlur={() => setSure(false)}
            onClick={() => (sure ? void api.antidetect.clearActivity().then(() => (setEvents([]), setSure(false))) : setSure(true))}
          >
            {sure ? 'Confirmar: borrar' : 'Borrar historial'}
          </button>
        </div>
      )}
    </Dialog>
  );
}

function Beside({ title, text, back, onClose }: { title: string; text: string; back: string; onClose(): void }) {
  return (
    <main className={pages.beside}>
      <h1 className={pages.question}>{title}</h1>
      <p className={pages.lead}>{text}</p>
      <button type="button" className={styles.primary} onClick={onClose}>
        {back}
      </button>
    </main>
  );
}

export const DeletedPage = ({ onClose }: { onClose(): void }) => (
  <Beside
    title="Recientemente eliminado"
    text={`Estás viendo los perfiles eliminados. Se guardan ${TRASH_DAYS} días con sus cookies y pestañas: restáuralos desde la papelera de la izquierda, o vuelve para seguir navegando.`}
    back="Volver a la navegación"
    onClose={onClose}
  />
);

export const SelectPage = ({ onClose }: { onClose(): void }) => (
  <Beside title="Modo de selección" text="Estás seleccionando varios perfiles. No podrás navegar hasta que termines o canceles la selección." back="Cancelar selección" onClose={onClose} />
);
