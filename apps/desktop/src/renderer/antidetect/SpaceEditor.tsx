/**
 * An antidetect space's own page: what its sites are told, each value automatic or set by hand, its proxy and its
 * cookies. Values save at once, for pages made from then on; the proxy with its button, since its tabs reload.
 */
import {
  FINGERPRINT_VECTORS,
  generateSeed,
  identityOf,
  isSeed,
  languageTag,
  MACHINES,
  MEMORY_SIZES,
  SCREENS,
  SYSTEM_NAMES,
  SYSTEMS,
  systemOf,
  validTimezone,
  type FingerprintVector,
  type Identity,
  type IdentityValues,
} from '@chord/core';
import type { AntidetectView, SettingsSnapshot } from '@chord/ipc';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../settings/api';
import { Row, SectionHeader, Segmented, Switch } from '../settings/controls';
import settings from '../settings/Settings.module.css';
import sites from '../settings/Sites.module.css';
import styles from './antidetect.module.css';
import { CookieFields, cookieBytes, cookiesText, Field, NO_COOKIES, NO_PROXY, placeText, ProxyFields, readDraft, type ProxyDraft } from './parts';

type SpaceChord = SettingsSnapshot['chords'][number];

/** A page that reads the fingerprint back. */
const TEST_URL = 'https://browserleaks.com/javascript';

const VECTORS: Record<FingerprintVector, { label: string; hint: string }> = {
  ua: { label: 'Navegador y sistema', hint: 'El navegador y el sistema que dices ser.' },
  timezone: { label: 'Zona horaria y ubicación', hint: 'Las de la IP del proxy, o las que elijas.' },
  locale: { label: 'Idioma y teclado', hint: 'Los idiomas que pides y la distribución de tu teclado.' },
  hardware: { label: 'Núcleos y memoria', hint: 'Los del equipo que se muestra.' },
  screen: { label: 'Pantalla', hint: 'Su tamaño, cuando no es la de esta computadora.' },
  webgl: { label: 'Tarjeta gráfica', hint: 'El modelo que ven los sitios.' },
  noise: { label: 'Ruido en canvas y audio', hint: 'Imperceptible y siempre igual en este espacio.' },
  fonts: { label: 'Medidas de texto', hint: 'Un ajuste mínimo que dificulta enumerar tus fuentes.' },
};

function Select({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange(value: string): void }) {
  return (
    <select className={sites.select} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** A box saved when you leave it or press Enter, and put back if it can't be used. Empty: automatic. */
function TextValue({ label, value, placeholder, list, usable, onChange }: { label: string; value: string; placeholder: string; list?: string; usable(text: string): boolean; onChange(text: string): void }) {
  const [typed, setTyped] = useState(value);
  const commit = () => {
    const text = typed.trim();
    if (text === value) return;
    if (text && !usable(text)) setTyped(value);
    else onChange(text);
  };
  return <input className={styles.value} value={typed} placeholder={placeholder} list={list} aria-label={label} spellCheck={false} autoCapitalize="off" onChange={(e) => setTyped(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()} />;
}

const LOCATION = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/;
const readLocation = (text: string) => {
  const [, latitude, longitude] = LOCATION.exec(text) ?? [];
  return latitude && longitude && Math.abs(Number(latitude)) <= 90 && Math.abs(Number(longitude)) <= 180 ? { latitude: Number(latitude), longitude: Number(longitude) } : null;
};
const readLanguages = (text: string) => {
  const tags = text.split(/[\s,]+/).filter(Boolean).map(languageTag);
  return tags.length > 0 && tags.length <= 8 && tags.every((t) => t !== null) ? tags : null;
};
const AUTO = '';
const REAL = 'la de esta computadora';

function Proxy({ chord, view, onSaved }: { chord: SpaceChord; view: AntidetectView; onSaved(): void }) {
  const server = chord.proxy?.mode === 'server' ? chord.proxy.server : null;
  const saved: ProxyDraft = { ...NO_PROXY, on: Boolean(server), ...(server ? { scheme: server.scheme, host: server.host, port: String(server.port) } : {}), username: view.username ?? '' };
  const [draft, setDraft] = useState(saved);
  const [checking, setChecking] = useState(false);
  const changed = JSON.stringify(draft) !== JSON.stringify(saved);
  const { proxy, login, problem } = readDraft(draft);
  const sameServer = draft.host.trim() === saved.host && draft.port.trim() === saved.port;
  // The password is never shown again: left empty for the same proxy and user, the one kept stays.
  const keeps = Boolean(view.username) && sameServer && draft.username.trim() === view.username && !draft.password;
  const check = async () => {
    setChecking(true);
    await api.antidetect.view(chord.id, true).catch(() => null);
    setChecking(false);
    onSaved();
  };
  const save = async () => {
    const bypass = proxy?.mode === 'server' && server && sameServer ? { ...proxy, server: { ...proxy.server, bypass: server.bypass } } : proxy;
    await api.antidetect.proxy(chord.id, bypass, keeps ? 'keep' : login);
    setDraft({ ...draft, password: '' });
    if (proxy) await check();
    else onSaved();
  };
  return (
    <div className={settings.group}>
      <Field label="Conexión" note={chord.proxy && !server ? 'Usa una configuración especial, que se cambia en Privacidad → Proxy.' : undefined}>
        <Segmented
          label="Conexión"
          value={draft.on ? 'own' : 'none'}
          options={[
            { value: 'none', label: 'Sin proxy propio' },
            { value: 'own', label: 'Proxy propio' },
          ]}
          onChange={(v) => setDraft({ ...draft, on: v === 'own' })}
        />
      </Field>
      {draft.on && <ProxyFields draft={draft} onChange={setDraft} savedPassword={keeps} />}
      <div className={styles.footer}>
        <span className={view.problem && !changed ? styles.problem : styles.fieldNote} role="status">
          {changed ? 'Las pestañas de este espacio se recargarán.' : view.place ? placeText(view.place) : (view.problem ?? '')}
        </span>
        {changed ? (
          <button type="button" className={styles.primary} disabled={problem !== null || checking} onClick={() => void save()}>
            Guardar proxy
          </button>
        ) : (
          server && (
            <button type="button" className={styles.button} disabled={checking} onClick={() => void check()}>
              {checking ? 'Comprobando…' : 'Comprobar'}
            </button>
          )
        )}
      </div>
    </div>
  );
}

function Cookies({ chordId }: { chordId: string }) {
  const [draft, setDraft] = useState(NO_COOKIES);
  const [said, setSaid] = useState('');
  const bytes = cookieBytes(draft);
  const add = async () => {
    if (!bytes) return;
    const result = await api.antidetect.cookies(chordId, bytes).catch(() => null);
    setSaid(cookiesText(result));
    if (result) setDraft(NO_COOKIES);
  };
  return (
    <div className={settings.group}>
      <CookieFields
        draft={draft}
        onChange={(next) => {
          setDraft(next);
          setSaid('');
        }}
      />
      <div className={styles.footer}>
        <span className={styles.fieldNote} role="status">
          {said}
        </span>
        <button type="button" className={styles.button} disabled={!bytes} onClick={() => void add()}>
          Añadir cookies
        </button>
      </div>
    </div>
  );
}

export function SpaceEditor({ snapshot, chord, onClose }: { snapshot: SettingsSnapshot; chord: SpaceChord; onClose(): void }) {
  const all = snapshot.settings.identity;
  const identity = identityOf(snapshot.settings, chord);
  const values = identity.values ?? {};
  const [view, setView] = useState<AntidetectView | null>(null);
  const read = useCallback(() => void api.antidetect.view(chord.id).then(setView, () => setView(null)), [chord.id]);
  // What main resolves changes with what's saved.
  const savedText = JSON.stringify([identity, chord.proxy]);
  useEffect(read, [read, savedText]);
  if (!view) return null;

  const { device, own } = view;
  const save = (next: Identity) => void api.settings.set({ identity: { ...all, chords: { ...all.chords, [chord.id]: next } } });
  const set = (change: { [K in keyof IdentityValues]: IdentityValues[K] | undefined }) => {
    const next = Object.fromEntries(Object.entries({ ...values, ...change }).filter(([, v]) => v !== undefined)) as IdentityValues;
    const { values: _was, ...rest } = identity;
    save(Object.keys(next).length > 0 ? { ...rest, values: next } : rest);
  };
  const system = systemOf(identity, view.host);
  const screen = device.screen ?? view.host.screen;
  const screens = values.screen && !SCREENS.some((s) => s.width === values.screen!.width && s.height === values.screen!.height) ? [values.screen, ...SCREENS] : SCREENS;
  const card = MACHINES[system].find((m) => m.renderer === device.webgl?.renderer)?.name;
  // With a proxy not asked yet (or that didn't answer), what a page would show isn't known: this computer's isn't said to be it.
  const unknown = Boolean(chord.proxy) && !view.place;
  const automatic = (own: string) => (view.place ? 'según la IP del proxy' : unknown ? `según la IP del proxy; si no se puede saber, ${own}` : own);
  const zones = `zones-${chord.id}`;

  return (
    <>
      <SectionHeader title={chord.name} description="Lo que este espacio muestra a los sitios. Los cambios se aplican a las pestañas que abras desde ahora." />

      <h2 className={settings.groupTitle}>Dispositivo</h2>
      <div className={settings.group}>
        <Row
          label="Sistema"
          description={device.foreign ? `Esta computadora usa ${SYSTEM_NAMES[view.host.system]}: un sitio que compare las fuentes puede notarlo.` : 'Coincide con esta computadora.'}
          control={
            <Select
              label="Sistema"
              value={system}
              options={SYSTEMS.map((s) => ({ value: s, label: SYSTEM_NAMES[s] }))}
              // Another system has other cards.
              onChange={(preset) => {
                const { gpu: _gpu, ...rest } = values;
                save({ ...identity, preset, values: rest });
              }}
            />
          }
        />
        <Row
          label="Tarjeta gráfica"
          description={card ?? 'La de esta computadora'}
          control={<Select label="Tarjeta gráfica" value={values.gpu ?? AUTO} options={[{ value: AUTO, label: 'Automática' }, ...MACHINES[system].map((m) => ({ value: m.name, label: m.name }))]} onChange={(v) => set({ gpu: v || undefined })} />}
        />
        <Row
          label="Núcleos"
          description={device.hardwareConcurrency ? String(device.hardwareConcurrency) : 'Los de esta computadora'}
          control={<Select label="Núcleos" value={String(values.cores ?? AUTO)} options={[{ value: AUTO, label: 'Automático' }, ...[4, 6, 8, 10, 12, 14, 16, 20, 24].map((n) => ({ value: String(n), label: String(n) }))]} onChange={(v) => set({ cores: v ? Number(v) : undefined })} />}
        />
        <Row
          label="Memoria"
          description={device.deviceMemory ? `${device.deviceMemory} GB` : 'La de esta computadora'}
          control={<Select label="Memoria" value={String(values.memory ?? AUTO)} options={[{ value: AUTO, label: 'Automática' }, ...MEMORY_SIZES.map((n) => ({ value: String(n), label: `${n} GB` }))]} onChange={(v) => set({ memory: v ? Number(v) : undefined })} />}
        />
        <Row
          label="Pantalla"
          description={`${screen.width} × ${screen.height}${device.screen ? '' : ', la real'}`}
          control={
            <Select
              label="Pantalla"
              value={values.screen ? `${values.screen.width}x${values.screen.height}` : AUTO}
              options={[{ value: AUTO, label: 'Automática' }, ...screens.map((s) => ({ value: `${s.width}x${s.height}`, label: `${s.width} × ${s.height}` }))]}
              onChange={(v) => {
                const [width, height] = v.split('x').map(Number);
                set({ screen: width && height ? { width, height } : undefined });
              }}
            />
          }
        />
      </div>

      <h2 className={settings.groupTitle}>Lugar</h2>
      <div className={settings.group}>
        <Row
          label="Zona horaria"
          description={values.timezone ? 'Elegida por ti. Vacía, es automática.' : `Automática: ${automatic(REAL)}.`}
          control={<TextValue key={`z${values.timezone}`} label="Zona horaria" value={values.timezone ?? ''} placeholder={device.timezone ?? (unknown ? 'Sin comprobar' : own.timezone)} list={zones} usable={validTimezone} onChange={(v) => set({ timezone: v || undefined })} />}
        />
        <datalist id={zones}>
          {Intl.supportedValuesOf('timeZone').map((zone) => (
            <option key={zone} value={zone} />
          ))}
        </datalist>
        <Row
          label="Idiomas"
          description={values.languages ? 'Elegidos por ti, en orden. Vacío, son automáticos.' : `Automáticos: ${automatic('los de esta computadora')}.`}
          control={<TextValue key={`l${values.languages?.join()}`} label="Idiomas" value={values.languages?.join(', ') ?? ''} placeholder={device.languages?.join(', ') ?? (unknown ? 'Sin comprobar' : own.languages.join(', '))} usable={(t) => readLanguages(t) !== null} onChange={(v) => set({ languages: v ? readLanguages(v)! : undefined })} />}
        />
        <Row
          label="Ubicación"
          description={values.location ? 'Elegida por ti. Vacía, es automática.' : `Automática: ${automatic(REAL)}. Los sitios siguen teniendo que pedirte permiso.`}
          control={
            <TextValue
              key={`u${JSON.stringify(values.location)}`}
              label="Ubicación: latitud y longitud"
              value={values.location ? `${values.location.latitude}, ${values.location.longitude}` : ''}
              placeholder={device.location ? `${device.location.latitude}, ${device.location.longitude}` : 'latitud, longitud'}
              usable={(t) => readLocation(t) !== null}
              onChange={(v) => set({ location: v ? readLocation(v)! : undefined })}
            />
          }
        />
      </div>

      <h2 className={settings.groupTitle}>Conexión</h2>
      <Proxy key={JSON.stringify([chord.proxy, view.username])} chord={chord} view={view} onSaved={read} />

      <h2 className={settings.groupTitle}>Añadir cookies</h2>
      <Cookies chordId={chord.id} />

      <h2 className={settings.groupTitle}>Avanzado</h2>
      <div className={settings.group}>
        <Row
          label="Semilla"
          description="Fija el dispositivo y el ruido de este espacio. Con otra, los sitios lo ven como un equipo nuevo."
          control={
            <span className={styles.inline}>
              <TextValue key={identity.seed} label="Semilla" value={identity.seed} placeholder={identity.seed} usable={isSeed} onChange={(seed) => save({ ...identity, seed: seed || generateSeed() })} />
              <button type="button" className={styles.button} onClick={() => save({ ...identity, seed: generateSeed() })}>
                Generar otra
              </button>
            </span>
          }
        />
        {FINGERPRINT_VECTORS.map((vector) => (
          <Row
            key={vector}
            label={VECTORS[vector].label}
            description={VECTORS[vector].hint}
            control={
              <Switch
                label={VECTORS[vector].label}
                checked={identity.vectors.includes(vector)}
                onChange={(on) => save({ ...identity, vectors: FINGERPRINT_VECTORS.filter((v) => (v === vector ? on : identity.vectors.includes(v))) })}
              />
            }
          />
        ))}
      </div>
      <p className={settings.groupNote}>Apaga alguno solo si un sitio deja de funcionar: los demás siguen mostrando otro dispositivo, y las diferencias se notan.</p>

      <div className={styles.footer}>
        <button type="button" className={styles.button} title="Se abre en el espacio en el que estás" onClick={() => void api.settings.openUrl(TEST_URL)}>
          Probar la huella
        </button>
        <button type="button" className={styles.primary} onClick={onClose}>
          Listo
        </button>
      </div>
    </>
  );
}
