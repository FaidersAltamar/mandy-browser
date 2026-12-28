/** Configuración general: what the antidetect version does whatever the profile. The normal version has none of this. */
import { antidetectOptions, blockedHost, DEFAULT_ANTIDETECT_OPTIONS, MAX_BLOCKED, type AntidetectOptions, type ColorScheme, type MediaLimit } from '@chord/core';
import type { SettingsSnapshot } from '@chord/ipc';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../settings/api';
import { Row, SectionHeader, Segmented, Switch } from '../settings/controls';
import settings from '../settings/Settings.module.css';
import styles from './antidetect.module.css';
import { Field } from './parts';

const MEDIA: { value: MediaLimit; label: string }[] = [
  { value: 'none', label: 'Todo' },
  { value: 'video', label: 'Sin videos' },
  { value: 'all', label: 'Sin imágenes ni videos' },
];
const SCHEMES: { value: ColorScheme; label: string }[] = [
  { value: 'system', label: 'Automático' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Oscuro' },
];

export function GeneralPage({ snapshot }: { snapshot: SettingsSnapshot }) {
  const { identity, sleepTabs, colorScheme } = snapshot.settings;
  const options = antidetectOptions(snapshot.settings);
  const set = (change: Partial<AntidetectOptions>) =>
    void api.settings.set({
      identity: { ...identity, options: { ...options, ...change } },
    });
  const [site, setSite] = useState('');
  const [said, setSaid] = useState('');
  const [login, setLogin] = useState<{ open: boolean; available: boolean } | null>(null);
  const [sure, setSure] = useState(false);
  useEffect(() => void api.antidetect.atLogin(null).then(setLogin, () => undefined), []);
  const host = blockedHost(site);
  const add = () => {
    if (!host) return;
    set({ blocked: [...new Set([...options.blocked, host])] });
    setSite('');
  };
  const flag = (key: 'favoritesBar' | 'notes' | 'locked', label: string, description: string) => (
    <Row
      label={label}
      description={description}
      changed={options[key] !== DEFAULT_ANTIDETECT_OPTIONS[key]}
      onReset={() => set({ [key]: DEFAULT_ANTIDETECT_OPTIONS[key] })}
      control={<Switch label={label} checked={options[key]} onChange={(on) => set({ [key]: on })} />}
    />
  );
  return (
    <>
      <SectionHeader title="Configuración general" description="Para todos los perfiles antidetect. La versión normal tiene sus propios ajustes." />

      <h2 className={settings.groupTitle}>Restricciones de descarga de medios</h2>
      <div className={settings.group}>
        <Row
          label="Qué cargan las páginas"
          description="Guarda datos de tu proxy o de tu móvil. Se aplica a lo que se cargue desde ahora."
          control={<Segmented label="Qué cargan las páginas" value={options.media} options={MEDIA} onChange={(media) => set({ media })} />}
        />
      </div>

      <h2 className={settings.groupTitle}>Limitar acceso a sitios web</h2>
      <div className={settings.group}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <Field label="Sitio" problem={site.trim() && !host ? 'Escribe una dirección, como ejemplo.com.' : null} note="Ningún perfil podrá abrirlo, tampoco sus subdominios.">
            <div className={styles.inline}>
              <input
                className={styles.input}
                value={site}
                placeholder="ejemplo.com"
                aria-label="Sitio que se bloquea"
                spellCheck={false}
                autoCapitalize="off"
                onChange={(e) => setSite(e.target.value)}
              />
              <button type="submit" className={styles.button} disabled={!host || options.blocked.length >= MAX_BLOCKED}>
                Bloquear
              </button>
            </div>
          </Field>
        </form>
        {options.blocked.map((blocked) => (
          <Row
            key={blocked}
            label={blocked}
            control={
              <button type="button" className={styles.button} aria-label={`Permitir ${blocked}`} title="Permitir" onClick={() => set({ blocked: options.blocked.filter((h) => h !== blocked) })}>
                <X size={13} strokeWidth={2} aria-hidden />
              </button>
            }
          />
        ))}
      </div>

      <h2 className={settings.groupTitle}>Rendimiento</h2>
      <div className={settings.group}>
        <Row
          label="Borrar caché del navegador"
          description={said || 'La de todos los perfiles. Las sesiones siguen iniciadas.'}
          control={
            <button
              type="button"
              className={styles.button}
              onClick={() =>
                void api.antidetect.clearCaches().then(
                  () => setSaid('Caché borrada.'),
                  () => setSaid('No se pudo borrar.'),
                )
              }
            >
              Borrar caché
            </button>
          }
        />
        <Row
          label="Recuperar rendimiento"
          description="Vuelve a crear la caché de todos los perfiles y reinicia Mandy. Las sesiones y las pestañas se conservan."
          control={
            <button type="button" className={styles.button} onBlur={() => setSure(false)} onClick={() => (sure ? void api.antidetect.recover().catch(() => undefined) : setSure(true))}>
              {sure ? 'Confirmar: reiniciar' : 'Recuperar'}
            </button>
          }
        />
        <Row
          label="Ahorro inteligente de memoria"
          description="Las pestañas que no miras durante una hora liberan su memoria. Vale también para la versión normal."
          control={<Switch label="Ahorro inteligente de memoria" checked={sleepTabs} onChange={(on) => void api.settings.set({ sleepTabs: on })} />}
        />
      </div>

      <h2 className={settings.groupTitle}>Modo de visualización</h2>
      <div className={settings.group}>
        <Row
          label="Colores"
          description="Vale también para la versión normal."
          control={<Segmented label="Colores" value={colorScheme} options={SCHEMES} onChange={(next) => void api.settings.set({ colorScheme: next })} />}
        />
      </div>

      <h2 className={settings.groupTitle}>Preferencias de uso</h2>
      <div className={settings.group}>
        <Row
          label="Abrir al iniciar el ordenador"
          description={login?.available === false ? 'Solo funciona en la aplicación instalada, no en la de desarrollo.' : 'Mandy se abre cuando inicias sesión en el equipo.'}
          control={<Switch label="Abrir al iniciar el ordenador" checked={login?.open ?? false} disabled={!login?.available} onChange={(open) => void api.antidetect.atLogin(open).then(setLogin, () => undefined)} />}
        />
        {flag('favoritesBar', 'Barra de favoritos', 'Debajo de la dirección, con los favoritos del perfil abierto.')}
        {flag('notes', 'Notas en la lista de perfiles', 'La primera línea de la nota de cada perfil, debajo de su nombre.')}
        {flag('locked', 'Proteger organización', 'Los perfiles no se pueden arrastrar en la lista.')}
      </div>
    </>
  );
}
