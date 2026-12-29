/** Configuración general: what the antidetect version does whatever the profile. The normal version has none of this. */
import { antidetectOptions, blockedHost, DEFAULT_ANTIDETECT_OPTIONS, LITE, MAX_BLOCKED, type AntidetectOptions, type ColorScheme, type MediaLimit } from '@chord/core';
import type { SettingsSnapshot } from '@chord/ipc';
import { ChevronRight, Eraser, Globe, ImageOff, Zap, X, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../settings/api';
import { RadioGroup, Row, SectionHeader, Segmented, Switch } from '../settings/controls';
import settings from '../settings/Settings.module.css';
import styles from './antidetect.module.css';
import { Dialog } from './Dialog';
import pages from './pages.module.css';
import { Field } from './parts';

const MEDIA: { value: MediaLimit; label: string }[] = [
  { value: 'none', label: 'Cargar todo' },
  { value: 'video', label: 'No cargar videos' },
  { value: 'all', label: 'No cargar imágenes ni videos' },
];
const SCHEMES: { value: ColorScheme; label: string }[] = [
  { value: 'system', label: 'Automático' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Oscuro' },
];
type Set = (change: Partial<AntidetectOptions>) => void;
type Open = 'media' | 'sites' | 'cache' | 'recover';

function Opens({ icon: Icon, title, about, onClick }: { icon: LucideIcon; title: string; about: string; onClick(): void }) {
  return (
    <button type="button" className={pages.opens} aria-haspopup="dialog" onClick={onClick}>
      <Icon size={18} strokeWidth={1.75} aria-hidden />
      <span className={`${styles.profileText} ${styles.grow}`}>
        <span className={styles.fieldLabel}>{title}</span>
        <span className={styles.fieldNote}>{about}</span>
      </span>
      <ChevronRight size={16} strokeWidth={2} aria-hidden />
    </button>
  );
}

function Media({ options, set, onClose }: { options: AntidetectOptions; set: Set; onClose(): void }) {
  const [media, setMedia] = useState(options.media);
  return (
    <Dialog
      title="Restricciones de descarga de medios"
      note="Se aplica a lo que se cargue desde ahora."
      onClose={onClose}
      onSubmit={() => {
        set({ media });
        onClose();
      }}
      foot={
        <>
          <button type="button" className={styles.button} onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className={styles.primary}>
            Guardar
          </button>
        </>
      }
    >
      <p className={pages.lead}>Guarda datos de tu proxy o de tu móvil: elige qué cargan las páginas de todos los perfiles.</p>
      <RadioGroup className={pages.choices} label="Qué cargan las páginas">
        {MEDIA.map((m) => (
          <button key={m.value} type="button" role="radio" aria-checked={m.value === media} className={pages.choice} onClick={() => setMedia(m.value)}>
            <span className={pages.radio} aria-hidden />
            <span className={pages.name}>{m.label}</span>
          </button>
        ))}
      </RadioGroup>
    </Dialog>
  );
}

function BlockedSites({ options, set, onClose }: { options: AntidetectOptions; set: Set; onClose(): void }) {
  const [site, setSite] = useState('');
  const host = blockedHost(site);
  const add = () => {
    if (!host || options.blocked.length >= MAX_BLOCKED) return;
    set({ blocked: [...new Set([...options.blocked, host])] });
    setSite('');
  };
  return (
    <Dialog
      title="Limitar acceso a sitios web"
      note={options.blocked.length === 1 ? '1 sitio bloqueado' : `${options.blocked.length} sitios bloqueados`}
      onClose={onClose}
      onSubmit={add}
      foot={
        <button type="button" className={styles.button} onClick={onClose}>
          Cerrar
        </button>
      }
    >
      <Field label="Sitio" problem={site.trim() && !host ? 'Escribe una dirección, como ejemplo.com.' : null} note="Ningún perfil podrá abrirlo, tampoco sus subdominios.">
        <div className={styles.inline}>
          <input
            className={styles.input}
            data-first
            value={site}
            placeholder="ejemplo.com"
            aria-label="Sitio que se bloquea"
            spellCheck={false}
            autoCapitalize="off"
            onChange={(e) => setSite(e.target.value)}
          />
          <button type="submit" className={styles.primary} disabled={!host || options.blocked.length >= MAX_BLOCKED}>
            Bloquear
          </button>
        </div>
      </Field>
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
    </Dialog>
  );
}

/** Asks first, and says what came of it. */
function Sure({ title, text, label, done, run, onClose }: { title: string; text: string; label: string; done: string; run(): Promise<void>; onClose(): void }) {
  const [state, setState] = useState<'ask' | 'busy' | 'done' | 'failed'>('ask');
  const go = () => {
    setState('busy');
    void run().then(
      () => setState('done'),
      () => setState('failed'),
    );
  };
  return (
    <Dialog
      title={title}
      problem={state === 'failed' ? 'No se pudo completar.' : null}
      note={state === 'done' ? done : state === 'busy' ? 'Un momento…' : ''}
      onClose={onClose}
      onSubmit={() => state !== 'busy' && state !== 'done' && go()}
      foot={
        <>
          <button type="button" className={styles.button} onClick={onClose}>
            {state === 'done' ? 'Cerrar' : 'Cancelar'}
          </button>
          {state !== 'done' && (
            <button type="submit" className={styles.primary} disabled={state === 'busy'}>
              {label}
            </button>
          )}
        </>
      }
    >
      <p className={pages.lead}>{text}</p>
    </Dialog>
  );
}

export function GeneralPage({ snapshot }: { snapshot: SettingsSnapshot }) {
  const { identity, sleepTabs, colorScheme } = snapshot.settings;
  const options = antidetectOptions(snapshot.settings);
  const set: Set = (change) => void api.settings.set({ identity: { ...identity, options: { ...options, ...change } } });
  const [open, setOpen] = useState<Open | null>(null);
  const [login, setLogin] = useState<{ open: boolean; available: boolean } | null>(null);
  useEffect(() => void api.antidetect.atLogin(null).then(setLogin, () => undefined), []);
  const close = () => setOpen(null);
  const flag = (key: 'favoritesBar' | 'notes' | 'card' | 'locked', label: string, description: string) => (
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
      <SectionHeader title="Configuración general" description={`Para todos los perfiles antidetect.${LITE ? '' : ' La versión normal tiene sus propios ajustes.'}`} />

      <div className={settings.group}>
        <Opens icon={ImageOff} title="Restricciones de descarga de medios" about={MEDIA.find((m) => m.value === options.media)?.label ?? ''} onClick={() => setOpen('media')} />
        <Opens
          icon={Globe}
          title="Limitar acceso a sitios web"
          about={options.blocked.length === 0 ? 'Ningún sitio bloqueado' : options.blocked.slice(0, 3).join(', ') + (options.blocked.length > 3 ? '…' : '')}
          onClick={() => setOpen('sites')}
        />
      </div>

      <h2 className={settings.groupTitle}>Rendimiento</h2>
      <div className={settings.group}>
        <Opens icon={Eraser} title="Borrar caché del navegador" about="La de todos los perfiles. Las sesiones siguen iniciadas." onClick={() => setOpen('cache')} />
        <Opens icon={Zap} title="Recuperar rendimiento" about="Vuelve a crear la caché y reinicia Mandy." onClick={() => setOpen('recover')} />
        <Row
          label="Ahorro inteligente de memoria"
          description={`Las pestañas que no miras durante una hora liberan su memoria.${LITE ? '' : ' Vale también para la versión normal.'}`}
          control={<Switch label="Ahorro inteligente de memoria" checked={sleepTabs} onChange={(on) => void api.settings.set({ sleepTabs: on })} />}
        />
      </div>

      <h2 className={settings.groupTitle}>Modo de visualización</h2>
      <div className={settings.group}>
        <Row
          label="Colores"
          description={LITE ? 'Los de las ventanas de Mandy.' : 'Vale también para la versión normal.'}
          control={<Segmented label="Colores" value={colorScheme} options={SCHEMES} onChange={(next) => void api.settings.set({ colorScheme: next })} />}
        />
      </div>

      <h2 className={settings.groupTitle}>Preferencias de uso</h2>
      <div className={settings.group}>
        <Row
          label="Abrir al iniciar el ordenador"
          description={login?.available === false ? 'Solo funciona en la aplicación instalada, no en la de desarrollo.' : 'Mandy se abre cuando inicias sesión en el equipo.'}
          control={
            <Switch
              label="Abrir al iniciar el ordenador"
              checked={login?.open ?? false}
              disabled={!login?.available}
              onChange={(on) => void api.antidetect.atLogin(on).then(setLogin, () => undefined)}
            />
          }
        />
        {flag('notes', 'Notas en el menú de perfiles', 'La primera línea de la nota de cada perfil, debajo de su nombre.')}
        {flag('card', 'Mostrar la ficha del perfil al pasar el mouse', 'Su etiqueta, su grupo, su proxy y sus notas, junto a la lista.')}
        {flag('favoritesBar', 'Barra de favoritos', 'Debajo de la dirección, con los favoritos del perfil abierto.')}
        {flag('locked', 'Proteger organización', 'Los perfiles no se pueden arrastrar en la lista.')}
      </div>

      {open === 'media' && <Media options={options} set={set} onClose={close} />}
      {open === 'sites' && <BlockedSites options={options} set={set} onClose={close} />}
      {open === 'cache' && (
        <Sure
          title="Borrar caché del navegador"
          text="Se borran los archivos que las páginas guardaron para abrirse antes, de todos los perfiles. Las sesiones y las cookies se conservan."
          label="Borrar caché"
          done="Caché borrada."
          run={() => api.antidetect.clearCaches()}
          onClose={close}
        />
      )}
      {open === 'recover' && (
        <Sure
          title="Recuperar rendimiento"
          text="Mandy vuelve a crear la caché de todos los perfiles y se reinicia. Las sesiones y las pestañas se conservan."
          label="Recuperar y reiniciar"
          done="Reiniciando…"
          run={() => api.antidetect.recover()}
          onClose={close}
        />
      )}
    </>
  );
}
