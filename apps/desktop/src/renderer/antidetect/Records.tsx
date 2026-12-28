/** Historial de actividad, at the right of the window; and what the page's place says while the panel is the trash, or you select. */
import { TRASH_DAYS } from '@chord/core';
import type { AntidetectEvent, SettingsSnapshot } from '@chord/ipc';
import { useEffect, useState } from 'react';
import { api } from '../settings/api';
import { RadioGroup } from '../settings/controls';
import settings from '../settings/Settings.module.css';
import styles from './antidetect.module.css';
import { Dialog } from './Dialog';
import { KINDS, kindOf, type Kind } from './kinds';
import pages from './pages.module.css';
import { Select } from './profile/shared';

const DAY = 24 * 60 * 60 * 1000;
const PERIODS = [
  { value: '0', label: 'Período' },
  { value: '1', label: 'Últimas 24 horas' },
  { value: '7', label: 'Últimos 7 días' },
  { value: '30', label: 'Últimos 30 días' },
];
const dayOf = (at: number) => new Date(at).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export function ActivityDrawer({ snapshot, onClose }: { snapshot: SettingsSnapshot; onClose(): void }) {
  const [events, setEvents] = useState<AntidetectEvent[] | null>(null);
  const [kind, setKind] = useState<Kind>('all');
  const [period, setPeriod] = useState('0');
  const [now] = useState(() => Date.now());
  const [sure, setSure] = useState(false);
  // Something was done meanwhile: listed too.
  useEffect(() => void api.antidetect.activity().then(setEvents, () => setEvents([])), [snapshot.chords, snapshot.settings.identity, snapshot.started]);
  const since = Number(period) ? now - Number(period) * DAY : 0;
  const shown = (events ?? []).filter((e) => e.at >= since && (kind === 'all' || kindOf(e.what) === kind));
  const days = Map.groupBy(shown, (e) => dayOf(e.at));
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
        <Select label="Período" value={period} options={PERIODS} onChange={setPeriod} />
      </div>
      {events && shown.length === 0 && (
        <div className={styles.empty}>
          <p className={styles.fieldLabel}>Sin actividad</p>
          <p className={styles.fieldNote}>{events.length === 0 ? 'Aquí verás lo que haces con tus perfiles, no los sitios que visitan.' : 'Prueba con otro filtro u otro período.'}</p>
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
