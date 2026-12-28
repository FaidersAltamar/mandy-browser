/**
 * Parámetros del dispositivo: what sites are told, thing by thing. Each is hidden (another device's, chosen by the
 * seed or the proxy's place), this computer's own, or set by hand. Saved at once, for pages made from then on.
 */
import { generateSeed, isSeed, languageTag, MAX_PORTS, MACHINES, MEMORY_SIZES, SCREENS, SYSTEM_NAMES, SYSTEMS, systemOf, validTimezone, type FingerprintVector, type IdentityValues } from '@chord/core';
import type { ReactNode } from 'react';
import { api } from '../../settings/api';
import { Row, SectionHeader, Switch } from '../../settings/controls';
import settings from '../../settings/Settings.module.css';
import styles from '../antidetect.module.css';
import { Info } from '../Hints';
import { Select, Shield, TextValue, useIdentity, useView, withValues, withVector, type PageProps } from './shared';

/** A page that reads the fingerprint back. */
const TEST_URL = 'https://browserleaks.com/javascript';

type Mode = 'hide' | 'real' | 'manual';
const MODES: { value: Mode; label: string }[] = [
  { value: 'hide', label: 'Ocultar' },
  { value: 'real', label: 'Real' },
  { value: 'manual', label: 'Manual' },
];

const LOCATION = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/;
const readLocation = (text: string) => {
  const [, latitude, longitude] = LOCATION.exec(text) ?? [];
  return latitude && longitude && Math.abs(Number(latitude)) <= 90 && Math.abs(Number(longitude)) <= 180 ? { latitude: Number(latitude), longitude: Number(longitude) } : null;
};
const readLanguages = (text: string) => {
  const tags = text.split(/[\s,]+/).filter(Boolean).map(languageTag);
  return tags.length > 0 && tags.length <= 8 && tags.every((t) => t !== null) ? tags : null;
};
const sizeText = (s: { width: number; height: number }) => `${s.width} × ${s.height}`;
const numbers = (list: readonly number[], has: number | undefined, unit = '') => [...new Set(has ? [...list, has] : list)].sort((a, b) => a - b).map((n) => ({ value: String(n), label: `${n}${unit}` }));

const readPorts = (text: string) => {
  const ports = text.split(/[\s,]+/).filter(Boolean).map(Number);
  return ports.length > 0 && ports.length <= MAX_PORTS && ports.every((p) => Number.isInteger(p) && p > 0 && p <= 65_535) ? [...new Set(ports)] : null;
};
const KINDS = [
  { key: 'cameras', label: 'Cámara' },
  { key: 'microphones', label: 'Micrófono' },
  { key: 'speakers', label: 'Altavoces' },
] as const;

/** What each thing is, for who doesn't know its name. */
const ABOUT: Record<string, string> = {
  'Navegador (User-Agent)': 'El texto con el que el navegador dice a cada sitio qué programa y qué sistema usas.',
  'Núcleos de CPU': 'Cuántos núcleos dice tener el procesador. Junto con lo demás, ayuda a reconocer un equipo.',
  'Memoria RAM': 'Los sitios solo ven una cifra redondeada, de 8 GB como mucho en la mayoría de los navegadores.',
  'Resolución de pantalla': 'El tamaño de tu pantalla. Uno poco común te distingue de los demás.',
  Idioma: 'Los idiomas en los que pides las páginas, por orden de preferencia.',
  'Zona horaria': 'La hora de tu computadora. Si no es la del país de la IP, el sitio puede notarlo.',
  Geolocalización: 'Las coordenadas que recibe un sitio cuando le das permiso para ver tu ubicación.',
  Canvas: 'El sitio dibuja una imagen oculta. Cada equipo la pinta con diferencias mínimas, y con ellas te reconoce.',
  'Tarjeta gráfica (WebGL)': 'El nombre de tu tarjeta gráfica, que las páginas con gráficos 3D pueden leer.',
  Audio: 'El sitio procesa un sonido que no se oye. El resultado cambia un poco de un equipo a otro.',
  Fuentes: 'Las tipografías instaladas. La lista suele ser distinta en cada computadora.',
  'Dispositivos de medios': 'Cuántas cámaras, micrófonos y altavoces hay conectados.',
  'Client Rects': 'Las medidas exactas de los textos y las cajas de una página, que varían un poco según el equipo.',
  WebRTC: 'Lo que usan las videollamadas. Sin protección, puede mostrar tu IP real aunque uses un proxy.',
  'Bloquear puertos': 'Un sitio puede probar puertos de tu computadora para saber qué programas tienes abiertos.',
  Semilla: 'De este código salen el dispositivo y el ruido del perfil: con el mismo, siempre se ve igual.',
};

function Param({ label, mode, manual = true, modes, note, onMode, children }: { label: string; mode: Mode; manual?: boolean; modes?: { value: Mode; label: string }[]; note: ReactNode; onMode(mode: Mode): void; children?: ReactNode }) {
  return (
    <div className={styles.param} role="group" aria-label={label}>
      <span className={styles.fieldLabel}>
        {label} {ABOUT[label] && <Info>{`${label}\n${ABOUT[label]}`}</Info>}
      </span>
      <div className={styles.paramControls}>
        <Select label={`${label}: modo`} value={mode} options={modes ?? (manual ? MODES : MODES.slice(0, 2))} onChange={(m) => onMode(m as Mode)} />
        {children}
      </div>
      <Shield real={mode === 'real'}>{note}</Shield>
    </div>
  );
}

export function DevicePage(props: PageProps) {
  const { chord } = props;
  const { identity, save } = useIdentity(props);
  const { view } = useView(props);
  if (!view) return null;

  const { device, own } = view;
  const values = identity.values ?? {};
  const set = (change: { [K in keyof IdentityValues]: IdentityValues[K] | undefined }) => save(withValues(identity, change));
  const modeOf = (vector: FingerprintVector, key?: keyof IdentityValues): Mode => (!identity.vectors.includes(vector) ? 'real' : key && values[key] !== undefined ? 'manual' : 'hide');
  /** `start`: what *Manual* begins with. */
  const to =
    <K extends keyof IdentityValues>(vector: FingerprintVector, key?: K, start?: () => IdentityValues[K] | undefined) =>
    (mode: Mode) => {
      const next = withVector(identity, vector, mode !== 'real');
      save(key ? withValues(next, { [key]: mode === 'manual' ? start?.() : undefined } as { [P in K]: IdentityValues[P] | undefined }) : next);
    };

  const system = systemOf(identity, view.host);
  const cards = MACHINES[system];
  const card = cards.find((m) => m.renderer === device.webgl?.renderer)?.name;
  const screen = device.screen ?? view.host.screen;
  const screens = SCREENS.some((s) => sizeText(s) === sizeText(screen)) ? SCREENS : [screen, ...SCREENS];
  // With a proxy not asked yet (or that didn't answer), what a page would show isn't known: this computer's isn't said to be it.
  const unknown = Boolean(chord.proxy) && !view.place;
  const REAL = 'Los sitios ven el valor de esta computadora.';
  const MANUAL = 'Los sitios ven el valor que elegiste.';
  const placed = (mode: Mode) => (mode === 'real' ? REAL : mode === 'manual' ? MANUAL : view.place ? 'Según la IP del proxy.' : unknown ? 'Según la IP del proxy, que aún no se ha comprobado.' : 'Sin proxy no hay nada que ocultar: coincide con tu conexión.');
  const byDevice = (mode: Mode) => (mode === 'real' ? REAL : mode === 'manual' ? MANUAL : 'Oculto: se muestra el del dispositivo de este perfil.');
  const clock = modeOf('clock', 'timezone');
  const language = modeOf('locale', 'languages');
  const place = modeOf('location', 'location');
  const cores = modeOf('cores', 'cores');
  const memory = modeOf('memory', 'memory');
  const size = modeOf('screen', 'screen');
  const gpu = modeOf('webgl', 'gpu');
  const ua = modeOf('ua');
  const canvas = modeOf('canvas');
  const audio = modeOf('audio');
  const fonts = modeOf('fonts');
  const media: Mode = values.media === 'real' ? 'real' : values.media ? 'manual' : 'hide';
  const counts = typeof values.media === 'object' ? values.media : { cameras: 1, microphones: 1, speakers: 1 };
  const ports: Mode = values.ports === 'open' ? 'real' : values.ports ? 'manual' : 'hide';
  const zones = `zones-${chord.id}`;
  const shown = (text: string) => (unknown ? 'Sin comprobar' : text);

  return (
    <>
      <SectionHeader title="Parámetros del dispositivo" description={`Lo que ${chord.name} muestra a los sitios. Los cambios se aplican a las pestañas que abras desde ahora.`} />

      <h2 className={settings.groupTitle}>Sistema y navegador</h2>
      <div className={settings.group}>
        <div className={styles.param}>
          <span className={styles.fieldLabel}>Sistema operativo</span>
          <div className={styles.paramControls}>
            <Select
              label="Sistema operativo"
              value={system}
              options={SYSTEMS.map((s) => ({ value: s, label: SYSTEM_NAMES[s] }))}
              // Another system has other cards.
              onChange={(preset) => save({ ...withValues(identity, { gpu: undefined }), preset })}
            />
          </div>
          <Shield real={device.foreign}>{device.foreign ? `Esta computadora usa ${SYSTEM_NAMES[view.host.system]}: un sitio que compare las fuentes puede notarlo.` : 'Coincide con esta computadora: es lo más creíble.'}</Shield>
        </div>
        <Param label="Navegador (User-Agent)" mode={ua} manual={false} onMode={to('ua')} note={ua === 'real' ? 'Los sitios ven el User-Agent de Mandy.' : 'Oculto: coincide con el sistema y con el motor de Mandy.'}>
          <input className={styles.input} readOnly value={device.ua ?? 'El de Mandy'} aria-label="User-Agent" />
        </Param>
      </div>

      <h2 className={settings.groupTitle}>Hardware</h2>
      <div className={settings.group}>
        <Param label="Núcleos de CPU" mode={cores} onMode={to('cores', 'cores', () => device.hardwareConcurrency ?? 8)} note={byDevice(cores)}>
          {cores !== 'real' && <Select label="Núcleos de CPU: valor" disabled={cores !== 'manual'} value={String(device.hardwareConcurrency ?? '')} options={device.hardwareConcurrency ? numbers([4, 6, 8, 10, 12, 14, 16, 20, 24], device.hardwareConcurrency) : [{ value: '', label: 'Los de esta computadora' }]} onChange={(v) => set({ cores: Number(v) })} />}
        </Param>
        <Param label="Memoria RAM" mode={memory} onMode={to('memory', 'memory', () => device.deviceMemory ?? 8)} note={byDevice(memory)}>
          {memory !== 'real' && <Select label="Memoria RAM: valor" disabled={memory !== 'manual'} value={String(device.deviceMemory ?? '')} options={device.deviceMemory ? numbers(MEMORY_SIZES, device.deviceMemory, ' GB') : [{ value: '', label: 'La de esta computadora' }]} onChange={(v) => set({ memory: Number(v) })} />}
        </Param>
        <Param label="Resolución de pantalla" mode={size} onMode={to('screen', 'screen', () => ({ width: screen.width, height: screen.height }))} note={size === 'hide' && !device.screen ? 'La real: coincide con el sistema y es lo más creíble.' : byDevice(size)}>
          {size !== 'real' && (
            <Select
              label="Resolución de pantalla: valor"
              disabled={size !== 'manual'}
              value={sizeText(screen)}
              options={screens.map((s) => ({ value: sizeText(s), label: sizeText(s) }))}
              onChange={(v) => {
                const [width, height] = v.split(' × ').map(Number);
                if (width && height) set({ screen: { width, height } });
              }}
            />
          )}
        </Param>
      </div>

      <h2 className={settings.groupTitle}>Ubicación</h2>
      <div className={settings.group}>
        <Param label="Idioma" mode={language} onMode={to('locale', 'languages', () => [...(device.languages ?? own.languages)])} note={placed(language)}>
          {language !== 'real' && <TextValue wide label="Idioma: valor" disabled={language !== 'manual'} value={device.languages?.join(', ') ?? shown(own.languages.join(', '))} usable={(t) => readLanguages(t) !== null} onChange={(v) => set({ languages: readLanguages(v)! })} />}
        </Param>
        <Param label="Zona horaria" mode={clock} onMode={to('clock', 'timezone', () => device.timezone ?? own.timezone)} note={placed(clock)}>
          {clock !== 'real' && <TextValue wide label="Zona horaria: valor" disabled={clock !== 'manual'} list={zones} value={device.timezone ?? shown(own.timezone)} usable={validTimezone} onChange={(timezone) => set({ timezone })} />}
        </Param>
        <datalist id={zones}>
          {Intl.supportedValuesOf('timeZone').map((zone) => (
            <option key={zone} value={zone} />
          ))}
        </datalist>
        <Param label="Geolocalización" mode={place} onMode={to('location', 'location', () => device.location ?? { latitude: 0, longitude: 0 })} note={`${placed(place)} Los sitios siguen teniendo que pedirte permiso.`}>
          {place !== 'real' && <TextValue wide label="Geolocalización: latitud y longitud" disabled={place !== 'manual'} value={device.location ? `${device.location.latitude}, ${device.location.longitude}` : shown('La de esta computadora')} usable={(t) => readLocation(t) !== null} onChange={(v) => set({ location: readLocation(v)! })} />}
        </Param>
      </div>

      <h2 className={settings.groupTitle}>Huella avanzada</h2>
      <div className={settings.group}>
        <Param label="Canvas" mode={canvas} manual={false} onMode={to('canvas')} note={canvas === 'real' ? REAL : 'Oculto con un ruido imperceptible, siempre igual en este perfil.'} />
        <Param label="Tarjeta gráfica (WebGL)" mode={gpu} onMode={to('webgl', 'gpu', () => card ?? cards[0]?.name)} note={byDevice(gpu)}>
          {gpu !== 'real' && <Select label="Tarjeta gráfica: valor" disabled={gpu !== 'manual'} value={card ?? ''} options={card ? cards.map((m) => ({ value: m.name, label: m.name })) : [{ value: '', label: 'La de esta computadora' }]} onChange={(v) => set({ gpu: v })} />}
        </Param>
        <Param label="Audio" mode={audio} manual={false} onMode={to('audio')} note={audio === 'real' ? REAL : 'Oculto con un ruido imperceptible, siempre igual en este perfil.'} />
        <Param label="Fuentes" mode={fonts} manual={false} onMode={to('fonts')} note={fonts === 'real' ? REAL : 'Un ajuste mínimo en las medidas dificulta enumerar tus fuentes.'} />
        <Param
          label="Dispositivos de medios"
          mode={media}
          onMode={(mode) => set({ media: mode === 'real' ? 'real' : mode === 'manual' ? counts : undefined })}
          note={media === 'real' ? REAL : `${media === 'manual' ? MANUAL : 'Oculto: una cámara, un micrófono y unos altavoces, sin nombre.'} Al dar permiso a un sitio, usa los de verdad.`}
        >
          {media === 'manual' &&
            KINDS.map(({ key, label }) => (
              <label key={key} className={styles.fieldNote}>
                <input type="checkbox" checked={counts[key] > 0} onChange={(e) => set({ media: { ...counts, [key]: e.target.checked ? 1 : 0 } })} /> {label}
              </label>
            ))}
        </Param>
        <Param
          label="Client Rects"
          mode={values.rects ? 'hide' : 'real'}
          modes={[
            { value: 'real', label: 'Real' },
            { value: 'hide', label: 'Con ruido' },
          ]}
          onMode={(mode) => set({ rects: mode === 'hide' ? 'noise' : undefined })}
          note={values.rects ? 'Un ruido imperceptible en las medidas de la página, siempre igual en este perfil.' : 'Los sitios ven las medidas reales. Es lo más creíble en la mayoría de los casos.'}
        />
        <Param
          label="WebRTC"
          mode={values.webrtc ? 'manual' : 'hide'}
          modes={[
            { value: 'hide', label: 'Ocultar' },
            { value: 'manual', label: 'Desactivar' },
          ]}
          onMode={(mode) => set({ webrtc: mode === 'manual' ? 'off' : undefined })}
          note={values.webrtc ? 'Los sitios no tienen WebRTC: las videollamadas no funcionan.' : 'Funciona sin mostrar nunca la IP de esta computadora.'}
        />
        <Param
          label="Bloquear puertos"
          mode={ports}
          modes={[
            { value: 'hide', label: 'Automático' },
            { value: 'manual', label: 'Manual' },
            { value: 'real', label: 'Desactivar' },
          ]}
          onMode={(mode) => set({ ports: mode === 'real' ? 'open' : mode === 'manual' ? [3389, 5900, 5901, 5938, 7070] : undefined })}
          note={ports === 'real' ? 'Los sitios pueden saber qué programas tienes abiertos en esta computadora.' : ports === 'manual' ? 'Solo estos puertos de esta computadora, separados por comas.' : 'Ningún sitio puede consultar los programas abiertos en esta computadora.'}
        >
          {ports === 'manual' && Array.isArray(values.ports) && <TextValue wide label="Puertos bloqueados" value={values.ports.join(', ')} usable={(t) => readPorts(t) !== null} onChange={(t) => set({ ports: readPorts(t)! })} />}
        </Param>
        <div className={styles.param}>
          <span className={styles.fieldLabel}>
            Semilla <Info>{`Semilla\n${ABOUT['Semilla']}`}</Info>
          </span>
          <div className={styles.paramControls}>
            <TextValue wide label="Semilla" value={identity.seed} usable={isSeed} onChange={(seed) => save({ ...identity, seed })} />
            <button type="button" className={styles.button} onClick={() => save({ ...identity, seed: generateSeed() })}>
              Generar otra
            </button>
          </div>
          <span className={styles.fieldNote}>Fija el dispositivo y el ruido del perfil. Con otra, los sitios lo ven como un equipo nuevo.</span>
        </div>
      </div>
      <h2 className={settings.groupTitle}>Otros</h2>
      <div className={settings.group}>
        <Row label="Enviar solicitud de No rastrear" description="Pocos navegadores la envían: puede hacerte más reconocible." control={<Switch label="Enviar solicitud de No rastrear" checked={values.dnt === true} onChange={(on) => set({ dnt: on || undefined })} />} />
        <Row label="Desactivar sonidos en las páginas" description="Las pestañas de este perfil se abren en silencio." control={<Switch label="Desactivar sonidos en las páginas" checked={values.mute === true} onChange={(on) => set({ mute: on || undefined })} />} />
      </div>
      <p className={settings.groupNote}>Usa Real solo si un sitio deja de funcionar: lo demás sigue mostrando otro dispositivo, y las diferencias se notan.</p>

      <div className={styles.footer}>
        <button
          type="button"
          className={styles.button}
          onClick={() => void api.antidetect.open(chord.id).then(() => api.settings.openUrl(TEST_URL))}
        >
          Probar la huella
        </button>
      </div>
    </>
  );
}
