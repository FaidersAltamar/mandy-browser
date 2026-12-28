/** The antidetect settings' pages: the profiles and what's for all of them, then the chosen profile's own settings. */
import { isAntidetect, isTrashed } from '@chord/core';
import type { SettingsSnapshot } from '@chord/ipc';
import { Activity, Cable, CircleDot, Cookie, FileSpreadsheet, History, IdCard, Info, Layers, MonitorCog, Network, NotebookPen, Plus, SlidersHorizontal, Trash2, Users } from 'lucide-react';
import settings from '../settings/Settings.module.css';
import styles from './antidetect.module.css';
import { ModeLogo } from './ModeLogo';

export const PROFILE_PAGES = [
  { id: 'info', label: 'Información de perfil', icon: IdCard },
  { id: 'proxy', label: 'Conexión y proxy', icon: Cable },
  { id: 'device', label: 'Parámetros del dispositivo', icon: MonitorCog },
  { id: 'cookies', label: 'Gestionar cookies', icon: Cookie },
  { id: 'history', label: 'Historial de navegación', icon: History },
  { id: 'notes', label: 'Anotaciones', icon: NotebookPen },
] as const;
export type ProfilePage = (typeof PROFILE_PAGES)[number]['id'];

const PAGES = [
  { id: '', label: 'Perfiles', icon: Users },
  { id: 'new', label: 'Añadir nuevo', icon: Plus },
  { id: 'bulk', label: 'Crear varios', icon: Layers },
  { id: 'import', label: 'Importar en masa', icon: FileSpreadsheet },
  { id: 'states', label: 'Estados de perfil', icon: CircleDot },
  { id: 'proxies', label: 'Gestionar proxies', icon: Network },
  { id: 'activity', label: 'Historial de actividad', icon: Activity },
  { id: 'deleted', label: 'Eliminados', icon: Trash2 },
  { id: 'general', label: 'Configuración general', icon: SlidersHorizontal },
  { id: 'about', label: 'Acerca de', icon: Info },
] as const;
const ICON = { size: 16, strokeWidth: 1.75 } as const;

const profilesIn = (snapshot: SettingsSnapshot) => snapshot.chords.filter((c) => isAntidetect(c) && !isTrashed(snapshot.settings, c));

/** `<space's id>/<page>`: which profile, and which of its pages (the first, when it's not said). Null: not a profile that's there. */
export function profileView(view: string, snapshot: SettingsSnapshot) {
  const [id, page] = view.split('/');
  const chord = profilesIn(snapshot).find((c) => c.id === id);
  return chord ? { chord, page: PROFILE_PAGES.find((p) => p.id === page)?.id ?? 'info' } : null;
}

/** Which version's settings these are. */
export function VersionSign({ antidetect }: { antidetect: boolean }) {
  return (
    <p className={styles.version}>
      <ModeLogo antidetect={antidetect} className={styles.versionLogo} />
      {antidetect ? 'Antidetect' : 'Normal'}
    </p>
  );
}

export function AntidetectNav({ snapshot, view, onView }: { snapshot: SettingsSnapshot; view: string; onView(view: string): void }) {
  const profiles = profilesIn(snapshot);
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
      {PAGES.map((p) => item(p.id, p.label, p.icon, !open && p.id === (PAGES.some((x) => x.id === view) ? view : ''), p.id))}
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
