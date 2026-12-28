/**
 * Settings → Identidad (Antidetección; ARCHITECTURE.md §9, *Identidad*). Beside
 * the proxy, a space can show a coherent device that isn't this computer: a
 * device preset's user agent and client hints, its timezone, its languages, its
 * hardware, screen and WebGL, and seed-stable noise on canvas, audio and text.
 *
 * It's per computer (records.ts `identity: 'computer'`): a device's cores,
 * screen and GPU are its own, so an identity never travels to another. There's
 * one for every space, and each space can keep its own, as the proxy does.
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
  newIdentity,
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
  webgl: { label: 'Tarjeta gráfica (WebGL)', hint: 'El fabricante y el modelo de GPU que reporta el dispositivo.' },
  noise: { label: 'Ruido en canvas y audio', hint: 'Un ruido imperceptible y estable que rompe la huella de canvas y audio.' },
  fonts: { label: 'Fuentes', hint: 'Un micro-ajuste del ancho del texto que impide enumerar tus fuentes.' },
};

/** The preset choices: a coherent random device, or one by name. */
const PRESET_OPTIONS = [{ id: 'random', label: 'Aleatoria (equipo coherente)' }, ...DEVICE_PRESETS.map((p) => ({ id: p.id, label: p.label }))];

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

/** The editor for one identity (every space's, or a space's own). Changes save at once. */
function IdentityEditor({ identity, onChange }: { identity: Identity; onChange(next: Identity): void }) {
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
          {PRESET_OPTIONS.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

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

      <div className={local.field}>
        <div className={local.actions}>
          <button type="button" className={local.button} onClick={() => void api.settings.openUrl(TEST_URL)}>
            Probar la huella
          </button>
          <span className={local.fieldNote}>Abre una página que lee la huella en el espacio en el que estás.</span>
        </div>
      </div>
    </div>
  );
}

export function IdentitySection({ snapshot }: { snapshot: SettingsSnapshot }) {
  const { settings, chords } = snapshot;
  const identity = settings.identity;
  const [open, setOpen] = useState<string | null>(null);
  const save = (next: IdentitySettings) => void api.settings.set({ identity: next });

  const setEvery = (every: Identity) => save({ ...identity, every });
  const setChord = (id: string, value: Identity | null) => {
    const chordsNext = { ...identity.chords };
    if (value) chordsNext[id] = value;
    else delete chordsNext[id];
    save({ ...identity, chords: chordsNext });
  };

  return (
    <>
      <SectionHeader
        title="Identidad"
        description="Antidetección: muestra a los sitios un dispositivo coherente que no es esta computadora. Combínalo con un proxy por espacio en Privacidad para separar por completo cada identidad."
      />

      <h2 className={styles.groupTitle}>Identidad de todos los espacios</h2>
      <div className={styles.group}>
        <Row
          label="Falsear la identidad"
          description={identity.every.on ? identityLabel(identity.every) : 'Desactivada: los sitios ven tu dispositivo real.'}
          control={<Switch label="Falsear la identidad en todos los espacios" checked={identity.every.on} onChange={(on) => setEvery({ ...identity.every, on, seed: identity.every.seed === newIdentity().seed ? generateSeed() : identity.every.seed })} />}
        />
        {identity.every.on && <IdentityEditor identity={identity.every} onChange={setEvery} />}
      </div>
      <p className={styles.groupNote}>
        Lo usan todos los espacios sin identidad propia. Los cambios se aplican a las pestañas que abras desde ahora. También cubren los marcos de otros sitios y los workers. Los compartidos (SharedWorker) se bloquean, porque mostrarían tu dispositivo real: si un sitio falla, puede ser por eso. Una huella que cambia en cada visita es, en sí misma, una señal: por eso la semilla la mantiene estable.
      </p>

      <h2 className={styles.groupTitle}>Cada espacio</h2>
      <div className={styles.group}>
        {chords.map((chord) => {
          const own = identity.chords[chord.id];
          const expanded = open === chord.id;
          return (
            <div key={chord.id} className={local.chord}>
              <Row
                label={`${chordIconText(chord.icon)}  ${chord.name}`}
                description={own ? (own.on ? `Propia: ${identityLabel(own)}` : 'Propia: desactivada') : 'Igual que todos los espacios'}
                control={
                  <Switch
                    label={`Identidad propia para ${chord.name}`}
                    checked={Boolean(own)}
                    onChange={(on) => {
                      if (on) {
                        setChord(chord.id, { ...newIdentity(generateSeed()), on: true });
                        setOpen(chord.id);
                      } else {
                        setChord(chord.id, null);
                        if (expanded) setOpen(null);
                      }
                    }}
                  />
                }
              />
              {own && (
                <>
                  <Row
                    label="Dispositivo que muestra"
                    description={own.on ? identityLabel(own) : 'Desactivada: los sitios ven tu dispositivo real.'}
                    control={
                      <button type="button" className={styles.linkButton} aria-expanded={expanded} onClick={() => setOpen(expanded ? null : chord.id)}>
                        {expanded ? 'Listo' : 'Ajustar…'}
                      </button>
                    }
                  />
                  {expanded && <IdentityEditor identity={own} onChange={(next) => setChord(chord.id, next)} />}
                </>
              )}
            </div>
          );
        })}
      </div>
      <p className={styles.groupNote}>
        La identidad de un espacio es de esta computadora: no se sincroniza con tus otros equipos, porque los núcleos, la pantalla y la GPU de cada equipo son suyos.
      </p>
    </>
  );
}
