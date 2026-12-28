/** Settings' two sides, and the antidetect one's pages: the profiles, then the chosen profile's own settings. */
import { isAntidetect } from '@chord/core';
import type { SettingsSnapshot } from '@chord/ipc';
import { Cable, Cookie, IdCard, Layers, MonitorCog, NotebookPen, Plus, Users } from 'lucide-react';
import settings from '../settings/Settings.module.css';
import styles from './antidetect.module.css';
import { ModeLogo } from './ModeLogo';

export const PROFILE_PAGES = [
  { id: 'info', label: 'Información de perfil', icon: IdCard },
  { id: 'proxy', label: 'Conexión y proxy', icon: Cable },
  { id: 'device', label: 'Parámetros del dispositivo', icon: MonitorCog },
  { id: 'cookies', label: 'Gestionar cookies', icon: Cookie },
  { id: 'notes', label: 'Anotaciones', icon: NotebookPen },
] as const;
export type ProfilePage = (typeof PROFILE_PAGES)[number]['id'];

const PAGES = [
  { id: '', label: 'Perfiles', icon: Users },
  { id: 'new', label: 'Añadir nuevo', icon: Plus },
  { id: 'bulk', label: 'Crear varios', icon: Layers },
] as const;
const ICON = { size: 16, strokeWidth: 1.75 } as const;

/** `<space's id>/<page>`: which profile, and which of its pages (the first, when it's not said). Null: not a profile that's there. */
export function profileView(view: string, snapshot: SettingsSnapshot) {
  const [id, page] = view.split('/');
  const chord = snapshot.chords.find((c) => c.id === id && isAntidetect(c));
  return chord ? { chord, page: PROFILE_PAGES.find((p) => p.id === page)?.id ?? 'info' } : null;
}

export function SideSwitch({ antidetect, onChange }: { antidetect: boolean; onChange(antidetect: boolean): void }) {
  return (
    <div className={styles.sides} role="group" aria-label="Versión de Mandy">
      {[false, true].map((side) => (
        <button key={String(side)} type="button" className={styles.side} aria-pressed={side === antidetect} onClick={() => side !== antidetect && onChange(side)}>
          <ModeLogo antidetect={side} className={styles.sideLogo} />
          <span>{side ? 'Antidetect' : 'Normal'}</span>
        </button>
      ))}
    </div>
  );
}

export function AntidetectNav({ snapshot, view, onView }: { snapshot: SettingsSnapshot; view: string; onView(view: string): void }) {
  const profiles = snapshot.chords.filter(isAntidetect);
  const open = profileView(view, snapshot);
  // With none open, the one you're in is the one its pages are about.
  const chosen = open?.chord ?? profiles.find((c) => c.id === snapshot.chord?.id) ?? profiles[0];
  const item = (key: string, label: string, Icon: typeof Users, current: boolean, to: string) => (
    <button key={key} type="button" className={settings.navItem} aria-current={current ? 'page' : undefined} onClick={() => onView(to)}>
      {current && <span className={settings.navPill} />}
      <Icon {...ICON} aria-hidden />
      <span>{label}</span>
    </button>
  );
  return (
    <>
      {PAGES.map((p) => item(p.id, p.label, p.icon, !open && (view === p.id || (p.id === '' && view !== 'new' && view !== 'bulk')), p.id))}
      {chosen && (
        <>
          <p className={styles.navGroup}>Ajustes de perfil</p>
          <select className={styles.chooser} aria-label="Perfil" value={chosen.id} onChange={(e) => onView(`${e.target.value}/${open?.page ?? 'info'}`)}>
            {profiles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {PROFILE_PAGES.map((p) => item(p.id, p.label, p.icon, open?.page === p.id, `${chosen.id}/${p.id}`))}
        </>
      )}
    </>
  );
}
