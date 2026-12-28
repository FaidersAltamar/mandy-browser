/**
 * Settings → Identidad (Antidetección; ARCHITECTURE.md §9, *Identidad*). An
 * antidetect space shows a coherent device that isn't this computer: a device
 * preset's user agent and client hints, its timezone, its languages, its
 * hardware, screen and WebGL, and seed-stable noise on canvas, audio and text.
 * Here is each one's device, and what new ones start from. A normal space
 * always shows this computer: there's nothing to set for it.
 *
 * It's per computer (records.ts `identity: 'computer'`): a device's cores,
 * screen and GPU are its own, so an identity never travels to another.
 *
 * A change is for pages made from then on (main's fingerprint.ts arms a page as
 * it's made): a tab already open keeps what it had, reloaded or not.
 */
import {
  chordIconText,
  DEVICE_PRESETS,
  FINGERPRINT_VECTORS,
  generateSeed,
  identityLabel,
  identityOf,
  isAntidetect,
  type FingerprintVector,
  type Identity,
  type IdentitySettings,
} from '@chord/core';
import type { SettingsSnapshot } from '@chord/ipc';
import { useState } from 'react';
import { api } from './api';
import { Row, SectionHeader, Switch } from './controls';
import local from './Identity.module.css';
import styles from './Settings.module.css';
import sites from './Sites.module.css';

/** A page that reads back the fingerprint, opened in the space you're in so it uses that space's identity. */
const TEST_URL = 'https://browserleaks.com/javascript';

/** Each vector, in plain words: what it changes, and why a site reads it. */
const VECTORS: Record<FingerprintVector, { label: string; hint: string }> = {
  ua: { label: 'Agente de usuario y client hints', hint: 'El navegador y el sistema que dices ser, en la cabecera y en navigator.' },
  timezone: { label: 'Zona horaria', hint: 'La hora local que ve la página, como la del dispositivo elegido.' },
  locale: { label: 'Idioma y región', hint: 'Los idiomas que pides y el formato de fechas y números.' },
  hardware: { label: 'Núcleos y memoria', hint: 'Cuántos núcleos de CPU y cuánta memoria dice tener el equipo.' },
  screen: { label: 'Pantalla', hint: 'El tamaño y la densidad de la pantalla, sin cambiar tu ventana.' },
  webgl: { label: 'Tarjeta gráfica (WebGL)', hint: 'El fabricante y el modelo de GPU que reporta el dispositivo. WebGPU se desactiva, porque mostraría la tuya.' },
  noise: { label: 'Ruido en canvas y audio', hint: 'Un ruido imperceptible y estable que rompe la huella de canvas y audio.' },
  fonts: { label: 'Fuentes', hint: 'Un micro-ajuste del ancho del texto que impide enumerar tus fuentes.' },
};

/**
 * The preset choices: a coherent random device, or one by name. Phones and Safari aren't offered: a desktop Chromium has
 * no touch screen and isn't WebKit, which gives them away. One already chosen stays listed.
 */
const PRESET_OPTIONS = [{ id: 'random', label: 'Aleatoria (equipo coherente)', offered: true }, ...DEVICE_PRESETS.map((p) => ({ id: p.id, label: p.label, offered: !p.mobile && p.brands.length > 0 }))];

/** What core takes as a seed (cleanIdentity): anything shorter is still being typed, and isn't saved. */
const SEED = /^[0-9a-f]{8,32}$/;

/** The seed's box: saved when you leave it or press Enter, and put back if it can't be used. */
function SeedInput({ seed, onChange }: { seed: string; onChange(seed: string): void }) {
  const [typed, setTyped] = useState(seed);
  const commit = () => {
    if (!SEED.test(typed)) setTyped(seed);
    else if (typed !== seed) onChange(typed);
  };
  return (
    <input
      className={local.seed}
      value={typed}
      spellCheck={false}
      autoCapitalize="off"
      aria-label="Semilla de la identidad"
      onChange={(e) => setTyped(e.target.value.toLowerCase().replace(/[^0-9a-f]/g, '').slice(0, 32))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
      }}
    />
  );
}

/** The editor for one identity: a space's, or (`template`) what new ones start from, which has no seed of its own. Changes save at once. */
function IdentityEditor({ identity, onChange, template = false }: { identity: Identity; onChange(next: Identity): void; template?: boolean }) {
  const toggleVector = (vector: FingerprintVector, on: boolean) => {
    const vectors = on ? [...identity.vectors, vector] : identity.vectors.filter((v) => v !== vector);
    onChange({ ...identity, vectors: FINGERPRINT_VECTORS.filter((v) => vectors.includes(v)) });
  };
  return (
    <div className={local.editor}>
      <div className={local.field}>
        <div className={local.fieldHead}>
          <span className={local.fieldLabel}>Dispositivo</span>
          <span className={local.fieldNote}>El perfil que se muestra a los sitios. “Aleatoria” elige un equipo de escritorio coherente a partir de la semilla.</span>
        </div>
        <select
          className={sites.select}
          aria-label="Dispositivo de la identidad"
          value={identity.preset}
          onChange={(e) => onChange({ ...identity, preset: e.target.value })}
        >
          {PRESET_OPTIONS.filter((o) => o.offered || o.id === identity.preset).map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      {!template && (
        <div className={local.field}>
          <div className={local.fieldHead}>
            <span className={local.fieldLabel}>Semilla</span>
            <span className={local.fieldNote}>Fija la huella de este espacio: la misma semilla da la misma huella en cada sesión. De 8 a 32 caracteres, 0-9 y a-f. Cámbiala para empezar de cero.</span>
          </div>
          <div className={local.seedRow}>
            {/* Keyed by the seed in use, so another one made shows. */}
            <SeedInput key={identity.seed} seed={identity.seed} onChange={(seed) => onChange({ ...identity, seed })} />
            <button type="button" className={local.button} onClick={() => onChange({ ...identity, seed: generateSeed() })}>
              Generar otra
            </button>
          </div>
        </div>
      )}

      <div className={local.field}>
        <div className={local.fieldHead}>
          <span className={local.fieldLabel}>Qué falsear</span>
          <span className={local.fieldNote}>Deja activos todos para una huella coherente; desactiva alguno solo si un sitio deja de funcionar.</span>
        </div>
        <div className={local.vectors} role="group" aria-label="Qué falsear">
          {FINGERPRINT_VECTORS.map((vector) => (
            <div key={vector} className={local.vector}>
              <span className={local.vectorText}>
                <span className={local.vectorLabel}>{VECTORS[vector].label}</span>
                <span className={local.vectorHint}>{VECTORS[vector].hint}</span>
              </span>
              <Switch label={VECTORS[vector].label} checked={identity.vectors.includes(vector)} onChange={(on) => toggleVector(vector, on)} />
            </div>
          ))}
        </div>
      </div>

      {!template && (
        <div className={local.field}>
          <div className={local.actions}>
            <button type="button" className={local.button} onClick={() => void api.settings.openUrl(TEST_URL)}>
              Probar la huella
            </button>
            <span className={local.fieldNote}>Abre una página que lee la huella en el espacio en el que estás.</span>
          </div>
        </div>
      )}
    </div>
  );
}

export function IdentitySection({ snapshot }: { snapshot: SettingsSnapshot }) {
  const { settings } = snapshot;
  const chords = snapshot.chords.filter(isAntidetect);
  const identity = settings.identity;
  const [open, setOpen] = useState<string | null>(null);
  const save = (next: IdentitySettings) => void api.settings.set({ identity: next });

  return (
    <>
      <SectionHeader
        title="Identidad"
        description="Los espacios antidetect tienen sus propios inicios de sesión y muestran a los sitios un dispositivo que no es esta computadora. Los espacios normales no cambian. Para que cada uno salga también por otra conexión, dale su propio proxy en Privacidad."
      />

      <h2 className={styles.groupTitle}>Espacios antidetect</h2>
      <div className={styles.group}>
        {chords.length === 0 && <Row label="Todavía no hay ninguno" description="Pulsa el botón de la huella, abajo en la barra lateral, para crear el primero." control={null} />}
        {chords.map((chord) => {
          const own = identityOf(settings, chord);
          const expanded = open === chord.id;
          return (
            <div key={chord.id} className={local.chord}>
              <Row
                label={`${chordIconText(chord.icon)}  ${chord.name}`}
                description={`${identityLabel(own)}${chord.proxy ? ' · Proxy propio' : ' · Sin proxy propio'}`}
                control={
                  <button type="button" className={local.button} aria-expanded={expanded} aria-label={`Editar la identidad de ${chord.name}`} onClick={() => setOpen(expanded ? null : chord.id)}>
                    {expanded ? 'Listo' : 'Editar'}
                  </button>
                }
              />
              {expanded && <IdentityEditor identity={own} onChange={(next) => save({ ...identity, chords: { ...identity.chords, [chord.id]: next } })} />}
            </div>
          );
        })}
      </div>
      <p className={styles.groupNote}>
        Los cambios se aplican a las pestañas que abras desde ahora. También cubren los marcos de otros sitios y los workers. Los compartidos (SharedWorker) se bloquean, porque mostrarían tu dispositivo real: si un sitio falla, puede ser por eso. El historial, las descargas y los Favoritos compartidos son los mismos en los dos modos.
      </p>

      <h2 className={styles.groupTitle}>Espacios antidetect nuevos</h2>
      <div className={styles.group}>
        <IdentityEditor template identity={identity.every} onChange={(every) => save({ ...identity, every })} />
      </div>
      <p className={styles.groupNote}>Con esto empieza cada espacio antidetect que crees, con una huella distinta. Los que ya tienes no cambian.</p>
    </>
  );
}
