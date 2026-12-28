/**
 * Settings → Identidad: the antidetect spaces (ARCHITECTURE.md §9, *Identidad*), and the pages that make and edit them.
 * A normal space always shows this computer: there's nothing to set for it.
 *
 * Pages by address: `identity`, the list; `identity/new`, the wizard; `identity/bulk`; `identity/<space's id>`.
 */
import { chordIconText, identityLabel, identityOf, isAntidetect, proxyLabel } from '@chord/core';
import type { SettingsSnapshot } from '@chord/ipc';
import { useState } from 'react';
import { Row, SectionHeader } from '../settings/controls';
import settings from '../settings/Settings.module.css';
import { BulkSpaces } from './BulkSpaces';
import { NewSpace } from './NewSpace';
import { hostSystem } from './parts';
import { SpaceEditor } from './SpaceEditor';

/** `first`: the page it opens on. */
export function IdentitySection({ snapshot, platform, first }: { snapshot: SettingsSnapshot; platform: string; first: string }) {
  const [view, setView] = useState(first);
  const spaces = snapshot.chords.filter(isAntidetect);
  const host = hostSystem(platform);
  const close = () => setView('');
  const open = spaces.find((c) => c.id === view);
  if (view === 'new') return <NewSpace snapshot={snapshot} host={host} onClose={close} />;
  if (view === 'bulk') return <BulkSpaces snapshot={snapshot} host={host} onClose={close} />;
  if (open) return <SpaceEditor key={open.id} snapshot={snapshot} chord={open} onClose={close} />;

  return (
    <>
      <SectionHeader title="Identidad" description="Los espacios antidetect tienen sus propios inicios de sesión y muestran a los sitios otro dispositivo. Los espacios normales no cambian." />
      <div className={settings.group}>
        <Row
          label="Nuevo espacio antidetect"
          description="Paso a paso: nombre, sistema, proxy y cookies."
          control={
            <button type="button" className={settings.linkButton} onClick={() => setView('new')}>
              Crear
            </button>
          }
        />
        <Row
          label="Crear varios a la vez"
          description="Uno por cada proxy de una lista, o los que digas sin proxy."
          control={
            <button type="button" className={settings.linkButton} onClick={() => setView('bulk')}>
              Crear varios
            </button>
          }
        />
      </div>

      <h2 className={settings.groupTitle}>Tus espacios antidetect</h2>
      <div className={settings.group}>
        {spaces.length === 0 && <Row label="Todavía no hay ninguno" control={null} />}
        {spaces.map((chord) => (
          <Row
            key={chord.id}
            label={`${chordIconText(chord.icon)}  ${chord.name}`}
            description={`${identityLabel(identityOf(snapshot.settings, chord))} · ${chord.proxy ? proxyLabel(chord.proxy) : 'Sin proxy propio'}`}
            control={
              <button type="button" className={settings.linkButton} aria-label={`Editar ${chord.name}`} onClick={() => setView(chord.id)}>
                Editar
              </button>
            }
          />
        ))}
      </div>
      <p className={settings.groupNote}>
        Los SharedWorker se bloquean en estos espacios, porque mostrarían tu dispositivo real: si un sitio falla, puede ser por eso. El historial, las descargas y los Favoritos compartidos son los mismos en los dos modos.
      </p>
    </>
  );
}
