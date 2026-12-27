/**
 * Settings → General → Links: where links from other apps open (a mini
 * window, or a new tab), and link routes (from Crest) that send a site's links
 * to a chord, from other apps and from the command bar.
 */
import { DEFAULT_SETTINGS, chordIconText, routeKey, type ExternalLinks } from '@chord/core';
import type { SettingsSnapshot } from '@chord/ipc';
import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api } from './api';
import { Row, Segmented, Switch } from './controls';
import local from './Links.module.css';
import styles from './Settings.module.css';
import sites from './Sites.module.css';

const OPEN_IN: { value: ExternalLinks; label: string }[] = [
  { value: 'mini', label: 'Miniventana' },
  { value: 'tab', label: 'Nueva pestaña' },
];

export function Links({ snapshot }: { snapshot: SettingsSnapshot }) {
  const { settings, chords, linkRoutes } = snapshot;
  const [site, setSite] = useState('');
  const [chordId, setChordId] = useState(chords[0]?.id ?? '');
  const host = routeKey(site);
  const target = chords.some((c) => c.id === chordId) ? chordId : (chords[0]?.id ?? '');

  const add = (event: FormEvent) => {
    event.preventDefault();
    if (!host || !target) return;
    void api.settings.linkRoute(host, target);
    setSite('');
  };

  return (
    <>
      <h2 className={styles.groupTitle}>Enlaces</h2>
      <div className={styles.group}>
        <Row
          label="Los enlaces de otras apps se abren en"
          description="Una miniventana es rápida de leer y cerrar; Abrir en mueve la página a un espacio. Un sitio con una ruta abajo siempre va a su espacio."
          changed={settings.externalLinks !== DEFAULT_SETTINGS.externalLinks}
          onReset={() =>
            void api.settings.set({
              externalLinks: DEFAULT_SETTINGS.externalLinks,
            })
          }
          control={
            <Segmented<ExternalLinks>
              label="Los enlaces de otras apps se abren en"
              value={settings.externalLinks}
              options={OPEN_IN}
              onChange={(externalLinks) => void api.settings.set({ externalLinks })}
            />
          }
        />
        <Row
          label="Limpiar enlaces de rastreo"
          description="Quita utm_, fbclid, gclid y otros rastreadores de las direcciones que copias y de los enlaces que llegan de otras apps."
          changed={settings.cleanLinks !== DEFAULT_SETTINGS.cleanLinks}
          onReset={() => void api.settings.set({ cleanLinks: DEFAULT_SETTINGS.cleanLinks })}
          control={<Switch label="Limpiar enlaces de rastreo" checked={settings.cleanLinks} onChange={(cleanLinks) => void api.settings.set({ cleanLinks })} />}
        />
      </div>

      <h2 className={styles.groupTitle}>Rutas de enlaces</h2>
      <div className={styles.group}>
        {linkRoutes.length === 0 && (
          <p className={local.empty}>Aún no hay rutas. Cuando muevas a menudo las páginas de un sitio a un espacio, Mandy te ofrecerá enviar sus enlaces ahí.</p>
        )}
        {linkRoutes.map((route) => (
          <Row
            key={route.host}
            label={route.host}
            control={
              <span className={local.controls}>
                <select
                  className={sites.select}
                  aria-label={`Espacio para ${route.host}`}
                  value={route.chordId}
                  onChange={(e) => void api.settings.linkRoute(route.host, e.target.value)}
                >
                  {chords.map((c) => (
                    <option key={c.id} value={c.id}>
                      {chordIconText(c.icon)} {c.name}
                    </option>
                  ))}
                </select>
                <button type="button" className={local.remove} aria-label={`Quitar la ruta de ${route.host}`} onClick={() => void api.settings.linkRoute(route.host, null)}>
                  <X size={14} strokeWidth={2} aria-hidden />
                </button>
              </span>
            }
          />
        ))}
        <form className={local.add} onSubmit={add}>
          <input
            className={local.input}
            value={site}
            placeholder="github.com o github.com/acme"
            aria-label="Sitio para una ruta nueva"
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => setSite(e.target.value)}
          />
          <select className={sites.select} aria-label="Espacio para la ruta nueva" value={target} onChange={(e) => setChordId(e.target.value)}>
            {chords.map((c) => (
              <option key={c.id} value={c.id}>
                {chordIconText(c.icon)} {c.name}
              </option>
            ))}
          </select>
          <button type="submit" className={styles.linkButton} disabled={!host || !target}>
            Agregar ruta
          </button>
        </form>
      </div>
      <p className={styles.groupNote}>Una ruta también cubre los subdominios del sitio: github.com incluye gist.github.com.</p>
    </>
  );
}
