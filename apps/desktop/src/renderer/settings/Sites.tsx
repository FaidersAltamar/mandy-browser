/**
 * Settings → Site permissions (ARCHITECTURE.md §9): what you allowed or
 * blocked, site by site. Change an answer, set it back to "Ask", or forget a
 * site so it asks again for everything. Private windows' answers never show
 * here: they're gone when the window closes.
 */
import { DEFAULT_SETTINGS, type SitePermission } from '@chord/core';
import type { SettingsSnapshot, SystemInfo } from '@chord/ipc';
import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { api } from './api';
import { ResetButton, Row, SectionHeader, Segmented, Switch } from './controls';
import styles from './Settings.module.css';
import local from './Sites.module.css';

const LABELS: Record<SitePermission, string> = {
  camera: 'Cámara',
  microphone: 'Micrófono',
  location: 'Ubicación',
  notifications: 'Notificaciones',
  'clipboard-read': 'Ver lo que copiaste',
  'window-management': 'Administración de ventanas',
};

/** In this order, as in the permission prompt. */
const PERMISSIONS = Object.keys(LABELS) as SitePermission[];

type Answer = 'allow' | 'block' | 'ask';
const ANSWERS: { value: Answer; label: string }[] = [
  { value: 'allow', label: 'Permitir' },
  { value: 'block', label: 'Bloquear' },
  { value: 'ask', label: 'Preguntar' },
];

/** An origin as people read it: no "https://". */
const shownOrigin = (origin: string) => (origin.startsWith('https://') ? origin.slice('https://'.length) : origin);

/** Show the filter once there are more sites than fit at a glance. */
const FILTER_FROM = 6;

export function SitesSection({ snapshot }: { snapshot: SettingsSnapshot }) {
  const [filter, setFilter] = useState('');
  const sites = useMemo(() => {
    // A site with *Always* for a link and nothing else shows up too (#899).
    const origins = new Set([...Object.keys(snapshot.sitePermissions), ...snapshot.appLinksAlways.map((a) => a.origin)]);
    return [...origins]
      .map((origin) => ({ origin, name: shownOrigin(origin), decisions: snapshot.sitePermissions[origin] ?? {}, apps: snapshot.appLinksAlways.filter((a) => a.origin === origin) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [snapshot.sitePermissions, snapshot.appLinksAlways]);
  const query = filter.trim().toLowerCase();
  const shown = query ? sites.filter((s) => s.name.toLowerCase().includes(query)) : sites;
  return (
    <>
      <SectionHeader title="Permisos de sitios" description="Lo que permitiste o bloqueaste. Un sitio que olvides vuelve a preguntar la próxima vez que necesite algo." />
      {sites.length === 0 ? (
        <p className={local.empty}>Los sitios que permitas o bloquees aparecen aquí.</p>
      ) : (
        <>
          {sites.length >= FILTER_FROM && (
            <label className={styles.filter}>
              <Search size={16} strokeWidth={1.75} aria-hidden />
              <input value={filter} placeholder="Buscar un sitio" aria-label="Buscar un sitio" spellCheck={false} onChange={(e) => setFilter(e.target.value)} />
            </label>
          )}
          {shown.map((site) => (
            <section key={site.origin} aria-label={site.name}>
              <h2 className={`${styles.groupTitle} ${local.siteTitle}`}>
                <span className={local.siteName}>{site.name}</span>
                {Object.keys(site.decisions).length > 0 && (
                  <button type="button" className={local.forget} onClick={() => void api.settings.forgetSite(site.origin)}>
                    Olvidar
                  </button>
                )}
              </h2>
              <div className={styles.group}>
                {PERMISSIONS.filter((p) => site.decisions[p]).map((permission) => (
                  <Row
                    key={permission}
                    label={LABELS[permission]}
                    control={
                      <Segmented<Answer>
                        label={`${LABELS[permission]} para ${site.name}`}
                        value={site.decisions[permission]!}
                        options={ANSWERS}
                        onChange={(answer) => void api.settings.sitePermission(site.origin, permission, answer === 'ask' ? null : answer)}
                      />
                    }
                  />
                ))}
                {site.apps.map((app) => (
                  <Row
                    key={`app:${app.kind}`}
                    label={`Siempre abre ${app.program}`}
                    description={`Los enlaces “${app.kind}” abren ${app.program} sin preguntar.`}
                    control={
                      <button type="button" className={local.forget} aria-label={`Quitar: ${site.name} siempre abre ${app.program}`} onClick={() => void api.settings.forgetAppLink(app.origin, app.kind)}>
                        Quitar
                      </button>
                    }
                  />
                ))}
              </div>
            </section>
          ))}
        </>
      )}
    </>
  );
}

/** Settings → General → Spelling. */
export function Spelling({ snapshot, info }: { snapshot: SettingsSnapshot; info: SystemInfo }) {
  const { spellcheck } = snapshot.settings;
  const languages = snapshot.spellcheckLanguages;
  const names = useMemo(() => new Intl.DisplayNames(['es'], { type: 'language' }), []);
  const nameOf = (code: string) => {
    try {
      return names.of(code) ?? code;
    } catch {
      return code;
    }
  };
  const changed = spellcheck.enabled !== DEFAULT_SETTINGS.spellcheck.enabled || spellcheck.language !== DEFAULT_SETTINGS.spellcheck.language;
  return (
    <>
      <h2 className={styles.groupTitle}>
        Ortografía
        <ResetButton label="Restablecer Ortografía al valor predeterminado" visible={changed} onReset={() => void api.settings.set({ spellcheck: { ...DEFAULT_SETTINGS.spellcheck } })} />
      </h2>
      <div className={styles.group}>
        <Row
          label="Revisar la ortografía mientras escribes"
          description="Las sugerencias y Agregar al diccionario están arriba del todo en el menú contextual."
          control={
            <Switch label="Revisar la ortografía mientras escribes" checked={spellcheck.enabled} onChange={(enabled) => void api.settings.set({ spellcheck: { enabled } })} />
          }
        />
        {info.platform === 'darwin' ? (
          <Row label="Idiomas" description="macOS revisa la ortografía en los idiomas que usas, como en sus otras apps." control={null} />
        ) : (
          languages.length > 0 && (
            <Row
              label="Idioma"
              description="La primera vez que uses un idioma, Mandy descargará su diccionario."
              control={
                <select
                  className={local.select}
                  aria-label="Idioma de la ortografía"
                  value={spellcheck.language ?? ''}
                  disabled={!spellcheck.enabled}
                  onChange={(e) => void api.settings.set({ spellcheck: { language: e.target.value || null } })}
                >
                  <option value="">El mismo de tu computadora</option>
                  {languages.map((code) => (
                    <option key={code} value={code}>
                      {nameOf(code)}
                    </option>
                  ))}
                </select>
              }
            />
          )
        )}
      </div>
    </>
  );
}
