/**
 * Settings → Effects (DESIGN.md §7.15; ARCHITECTURE.md §9): Dry or Wet for
 * every site, and the sites you restyled, each with its own switch and
 * Remove, which asks once more in place. A private window's Effects never
 * show here: they go with the window.
 */
import type { SettingsSnapshot } from '@chord/ipc';
import { useEffect, useState } from 'react';
import { api } from './api';
import { Row, SectionHeader, Segmented, Switch } from './controls';
import styles from './Settings.module.css';
import local from './Sites.module.css';

type Mix = 'wet' | 'dry';
const MIXES: { value: Mix; label: string }[] = [
  { value: 'wet', label: 'Con efectos' },
  { value: 'dry', label: 'Original' },
];

export function EffectsSection({ snapshot }: { snapshot: SettingsSnapshot }) {
  const wet = snapshot.settings.effects.wet;
  const sites = snapshot.effects;
  // "Remove?" waits five seconds for the second click.
  const [confirm, setConfirm] = useState<string | null>(null);
  useEffect(() => {
    if (!confirm) return;
    const timer = setTimeout(() => setConfirm(null), 5000);
    return () => clearTimeout(timer);
  }, [confirm]);
  const remove = (host: string) => {
    if (confirm !== host) return setConfirm(host);
    setConfirm(null);
    void api.settings.effects({ do: 'remove', host });
  };
  return (
    <>
      <SectionHeader title="Efectos" description="Tus propios estilos para sitios: tu CSS, los elementos que ocultaste, presets y parches que escribió el asistente. Se quedan en esta computadora." />
      <h2 className={styles.groupTitle}>Todos los sitios</h2>
      <div className={styles.group}>
        <Row
          label="Efectos"
          description="Original muestra cada sitio tal como es y conserva tus Efectos."
          changed={!wet}
          onReset={() => void api.settings.set({ effects: { wet: true } })}
          control={<Segmented<Mix> label="Efectos en todos los sitios" value={wet ? 'wet' : 'dry'} options={MIXES} onChange={(mix) => void api.settings.set({ effects: { wet: mix === 'wet' } })} />}
        />
      </div>
      <h2 className={styles.groupTitle}>Sitios</h2>
      {sites.length === 0 ? (
        <p className={local.empty}>Los sitios que cambies de estilo aparecen aquí. Abre los Efectos de un sitio desde el menú contextual de la página o desde la barra de comandos.</p>
      ) : (
        <div className={styles.group}>
          {sites.map((site) => (
            <Row
              key={site.host}
              label={site.host}
              description={site.summary}
              control={
                <span className={styles.inlineControls}>
                  <button type="button" className={styles.linkButton} onClick={() => remove(site.host)}>
                    {confirm === site.host ? '¿Quitar?' : 'Quitar'}
                  </button>
                  <Switch label={`Con efectos en ${site.host}`} checked={site.wet} onChange={(on) => void api.settings.effects({ do: 'wet', host: site.host, wet: on })} />
                </span>
              }
            />
          ))}
        </div>
      )}
    </>
  );
}
