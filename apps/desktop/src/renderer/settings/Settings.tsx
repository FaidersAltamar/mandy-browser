/**
 * The Settings window (⌘, / Ctrl+,). Every setting shows ↺ beside it when it
 * differs from the default (DESIGN.md §6.8). Changes apply at once,
 * everywhere: the window behind this one re-themes as you pick.
 */
import { DEFAULT_PROFILE, DEFAULT_SETTINGS, isAntidetect, isAntidetectProfile, chordIconText, keycapFor, SEARCH_ENGINES, searchEngine, type ArchiveAfter, type MotionSettings, type NewTabPage } from '@chord/core';
import type { AboutInfo, DefaultBrowserStatus, SettingsSnapshot, SystemInfo, UpdateStatus } from '@chord/ipc';
import { ArrowDownUp, AudioLines, Asterisk, Blend, Check, EyeOff, Info, Keyboard, KeyRound, Palette, Puzzle, ShieldCheck, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { ChordMark } from '../shared/ChordMark';
import { AssistantIcon } from '../shared/icons';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { useLive, type Live } from '../shared/live';
import { applyMotion, reducedMotionMode, springsFor } from '../shared/motion';
import { chordStyle, useRootColorScheme } from '../shared/theme';
import { api } from './api';
import { AgentsSettings } from './AgentsSettings';
import { AssistantSettings } from './AssistantSettings';
import { AppearanceSection } from './Appearance';
import { ShortcutsSection } from './Shortcuts';
import { RadioGroup, ResetButton, Row, SectionHeader, Segmented, Switch } from './controls';
import { ExtensionsSection } from './Extensions';
import { PrivacySection } from './Privacy';
import type { ProxyFocus } from './Proxy';
import { EffectsSection } from './Effects';
import { AntidetectSettings } from '../antidetect/AntidetectSettings';
import { AntidetectNav, VersionSign } from '../antidetect/Nav';
import styles from './Settings.module.css';
import { Links } from './Links';
import { PasswordsSection } from './Passwords';
import { PlayerSettings } from './Player';
import { SitesSection, Spelling } from './Sites';
import { VoiceSection } from './Voice';
import { YourDataSection } from './YourData';

const SECTIONS = [
  { id: 'general', label: 'General', icon: SlidersHorizontal },
  { id: 'appearance', label: 'Apariencia', icon: Palette },
  { id: 'motion', label: 'Movimiento', icon: Sparkles },
  { id: 'voice', label: 'Voz', icon: AudioLines },
  { id: 'privacy', label: 'Privacidad', icon: EyeOff },
  { id: 'passwords', label: 'Contraseñas', icon: KeyRound },
  { id: 'effects', label: 'Efectos', icon: Blend },
  { id: 'sites', label: 'Permisos de sitios', icon: ShieldCheck },
  { id: 'extensions', label: 'Extensiones', icon: Puzzle },
  // Export, and import from another browser or (next) a Chord file: one place for your data, in and out (S15 question 5).
  { id: 'data', label: 'Tus datos', icon: ArrowDownUp },
  { id: 'assistant', label: 'Asistente', icon: AssistantIcon },
  // Outside agents (S18 M1d): its ✳ is the one on their cards and bar.
  { id: 'agents', label: 'Agentes', icon: Asterisk },
  { id: 'shortcuts', label: 'Atajos de teclado', icon: Keyboard },
  { id: 'about', label: 'Acerca de', icon: Info },
] as const;
/** `identity`: the antidetect side, whose pages are its own (antidetect/Nav.tsx). Every other section is the normal side's. */
type SectionId = (typeof SECTIONS)[number]['id'] | 'identity';

const isSection = (value: string): value is SectionId => value === 'identity' || SECTIONS.some((s) => s.id === value);
/**
 * A section, `appearance/colors` (Appearance with the chord's colors open in the theme editor), `assistant/dictation` (Assistant at Dictation), or
 * `privacy/proxy/<chord id>` (Privacy at its Proxy group, with that chord's own open; none for just the group), or
 * `identity/<view>` (the antidetect side's own pages: antidetect/AntidetectSettings.tsx).
 */
const parseSection = (value: string): { section: SectionId; colors: boolean; dictation: boolean; proxy: string | null; identity: string } | null => {
  const [id, sub, chordId] = value.split('/');
  if (!id || !isSection(id)) return null;
  return {
    section: id,
    colors: id === 'appearance' && sub === 'colors',
    dictation: id === 'assistant' && sub === 'dictation',
    proxy: id === 'privacy' && sub === 'proxy' ? (chordId ?? '') : null,
    identity: id === 'identity' ? value.slice('identity/'.length) : '',
  };
};
const initialHash = () => parseSection(decodeURIComponent(location.hash.slice(1)));

const ICON = { size: 16, strokeWidth: 1.75 } as const;
const REPO_URL = 'https://github.com/FaidersAltamar/mandy-browser';
const AUTHOR_URL = 'https://www.instagram.com/faidersaltamar';

/* ---------- Sections ---------- */

const MAKE_DEFAULT_HINT: Record<SystemInfo['platform'], string> = {
  win32: 'Abre la Configuración de Windows, donde eliges Mandy para los enlaces web.',
  darwin: 'Tu Mac te pedirá que lo confirmes.',
  linux: 'Los enlaces de otras apps se abrirán en Mandy.',
};

function DefaultBrowser({ platform }: { platform: SystemInfo['platform'] }) {
  const [status, setStatus] = useState<DefaultBrowserStatus | null>(null);
  useEffect(() => {
    const refresh = () => void api.settings.defaultBrowser().then(setStatus);
    refresh();
    // The choice is made in the OS's settings; Chord checks again when you come back.
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);
  if (!status) return null;
  return (
    <>
      <h2 className={styles.groupTitle}>Navegador predeterminado</h2>
      <div className={styles.group}>
        {status === 'default' && (
          <Row
            label="Mandy es tu navegador predeterminado"
            description="Los enlaces de otras apps se abren en Mandy, como elegiste en Enlaces."
            control={<Check className={styles.check} size={16} strokeWidth={2.25} aria-hidden />}
          />
        )}
        {status === 'not-default' && (
          <Row
            label="Haz de Mandy tu navegador predeterminado"
            description={MAKE_DEFAULT_HINT[platform]}
            control={
              <button type="button" className={styles.linkButton} onClick={() => void api.settings.makeDefaultBrowser().then(setStatus)}>
                Predeterminar
              </button>
            }
          />
        )}
        {status === 'system' && (
          <Row
            label="Haz de Mandy tu navegador predeterminado"
            description="Elige Mandy en los ajustes de apps predeterminadas de tu sistema. Un Flatpak no puede cambiar ese ajuste por sí mismo."
            control={null}
          />
        )}
        {status === 'unavailable' && (
          <Row
            label="Navegador predeterminado"
            description="Las copias instaladas de Mandy pueden ser tu navegador predeterminado. Esta es una versión de desarrollo."
            control={null}
          />
        )}
      </div>
    </>
  );
}

/** Which chords share sign-ins (DESIGN.md: "Keep sign-ins separate", never "profile"). */
function SignIns({ snapshot }: { snapshot: SettingsSnapshot }) {
  const { settings, chords } = snapshot;
  return (
    <>
      <h2 className={styles.groupTitle}>
        Inicios de sesión
        <ResetButton
          label="Restablecer Inicios de sesión al valor predeterminado"
          visible={settings.separateSignIns !== DEFAULT_SETTINGS.separateSignIns}
          onReset={() => void api.settings.set({ separateSignIns: DEFAULT_SETTINGS.separateSignIns })}
        />
      </h2>
      <div className={styles.group}>
        <Row
          label="Los espacios nuevos tienen sus propios inicios de sesión"
          description="Desactivado: todos los espacios comparten tus cuentas (Google y las demás). Activado: cada espacio nuevo empieza sin sesión iniciada, con sus propias cookies."
          control={
            <Switch
              label="Los espacios nuevos tienen sus propios inicios de sesión"
              checked={settings.separateSignIns}
              onChange={(separateSignIns) => void api.settings.set({ separateSignIns })}
            />
          }
        />
        {chords.map((chord) => {
          const separate = chord.profileId !== DEFAULT_PROFILE;
          return (
            <Row
              key={chord.id}
              label={`${chordIconText(chord.icon)}  ${chord.name}`}
              description={
                separate
                  ? chord.proxy
                    ? 'Tiene sus propios inicios de sesión y proxy.'
                    : 'Tiene sus propios inicios de sesión.'
                  : 'Comparte los inicios de sesión con tus otros espacios.'
              }
              control={<Switch label={`Inicios de sesión separados para ${chord.name}`} checked={separate} onChange={(value) => void api.settings.chordSignIns(chord.id, value)} />}
            />
          );
        })}
      </div>
      <p className={styles.groupNote}>
        Cambiar un espacio recarga sus pestañas. Un espacio por separado empieza sin sesión iniciada; Deshacer recupera sus inicios de sesión anteriores. Volver a compartirlos
        también significa compartir el proxy de todos los espacios.
      </p>
    </>
  );
}

/**
 * Counts on tabs (DESIGN.md §7.2): the number a site gives itself, as an
 * installed app's icon shows unread messages. Sites whose counts are hidden
 * (from a tab's right-click menu) are listed, to show again.
 */
function TabCounts({ snapshot }: { snapshot: SettingsSnapshot }) {
  const { enabled, offSites } = snapshot.settings.tabCounts;
  const set = (patch: Partial<typeof snapshot.settings.tabCounts>) => void api.settings.set({ tabCounts: patch });
  return (
    <>
      <Row
        label="Mostrar contadores en las pestañas"
        description="Sitios como Telegram y WhatsApp cuentan tus mensajes sin leer, como lo hace el icono de una app. El contador aparece en la pestaña y el icono de Mandy los suma; esas pestañas no se suspenden. El menú contextual de una pestaña oculta el de su sitio."
        changed={enabled !== DEFAULT_SETTINGS.tabCounts.enabled}
        onReset={() => set({ enabled: DEFAULT_SETTINGS.tabCounts.enabled })}
        control={<Switch label="Mostrar contadores en las pestañas" checked={enabled} onChange={(on) => set({ enabled: on })} />}
      />
      {enabled &&
        offSites.map((s) => (
          <Row
            key={s}
            label={s}
            description="Contador oculto"
            control={
              <button
                type="button"
                className={styles.reset}
                data-visible
                aria-label={`Volver a mostrar el contador de ${s}`}
                onClick={() => set({ offSites: offSites.filter((x) => x !== s) })}
              >
                <X size={13} strokeWidth={2} />
              </button>
            }
          />
        ))}
    </>
  );
}

function General({ snapshot, info }: { snapshot: SettingsSnapshot; info: SystemInfo }) {
  const engine = snapshot.settings.searchEngine;
  const googleFree = snapshot.settings.googleFree;
  return (
    <>
      <SectionHeader title="General" description="Cómo busca Mandy, qué espacios comparten inicios de sesión y si abre tus enlaces." />
      <h2 className={styles.groupTitle}>
        Motor de búsqueda
        <ResetButton
          label="Restablecer Motor de búsqueda al valor predeterminado"
          visible={engine !== DEFAULT_SETTINGS.searchEngine && !googleFree}
          onReset={() => void api.settings.set({ searchEngine: DEFAULT_SETTINGS.searchEngine })}
        />
      </h2>
      <RadioGroup className={styles.group} label="Motor de búsqueda">
        {SEARCH_ENGINES.map((e) => (
          <button
            key={e.id}
            type="button"
            role="radio"
            aria-checked={e.id === engine}
            className={styles.choice}
            // Settings → Privacy → Google-free mode searches with anything but Google.
            disabled={googleFree && e.id === 'google'}
            onClick={() => void api.settings.set({ searchEngine: e.id })}
          >
            <span className={styles.rowLabel}>{e.name}</span>
            <span className={styles.choiceHost}>{googleFree && e.id === 'google' ? 'Desactivado en modo sin Google' : new URL(e.prefix).host}</span>
            {e.id === engine && <Check className={styles.check} size={16} strokeWidth={2.25} aria-hidden />}
          </button>
        ))}
      </RadioGroup>
      <div className={`${styles.group} ${styles.groupAfter}`}>
        <Row
          label="Sugerencias de búsqueda"
          description={`Mientras escribes una búsqueda, ${searchEngine(engine).name} te sugiere cómo terminarla. Lo que escribes se envía a ${searchEngine(engine).name}; las direcciones que escribes, nunca.`}
          changed={snapshot.settings.searchSuggestions !== DEFAULT_SETTINGS.searchSuggestions}
          onReset={() => void api.settings.set({ searchSuggestions: DEFAULT_SETTINGS.searchSuggestions })}
          control={
            <Switch label="Sugerencias de búsqueda" checked={snapshot.settings.searchSuggestions} onChange={(searchSuggestions) => void api.settings.set({ searchSuggestions })} />
          }
        />
      </div>

      <h2 className={styles.groupTitle}>Pestañas</h2>
      <div className={styles.group}>
        <Row
          label="Una pestaña nueva abre"
          description="Inicio te saluda, te deja buscar o preguntarle a Mandy y muestra los sitios que más visitas. La barra de comandos va directa a escribir. En una ventana privada siempre se abre la barra."
          changed={snapshot.settings.newTabPage !== DEFAULT_SETTINGS.newTabPage}
          onReset={() => void api.settings.set({ newTabPage: DEFAULT_SETTINGS.newTabPage })}
          control={
            <Segmented<NewTabPage>
              label="Una pestaña nueva abre"
              value={snapshot.settings.newTabPage}
              options={[
                { value: 'home', label: 'Inicio' },
                { value: 'commandBar', label: 'Barra de comandos' },
              ]}
              onChange={(newTabPage) => void api.settings.set({ newTabPage })}
            />
          }
        />
        <Row
          label="Archivar pestañas no fijadas tras"
          description="Las pestañas que no has mirado en este tiempo pasan al archivo. Las pestañas fijadas, y las que reproducen, comparten o muestran un contador, se quedan."
          changed={snapshot.settings.archiveAfter !== DEFAULT_SETTINGS.archiveAfter}
          onReset={() => void api.settings.set({ archiveAfter: DEFAULT_SETTINGS.archiveAfter })}
          control={
            <Segmented<ArchiveAfter>
              label="Archivar pestañas no fijadas tras"
              value={snapshot.settings.archiveAfter}
              options={ARCHIVE_CHOICES}
              onChange={(archiveAfter) => void api.settings.set({ archiveAfter })}
            />
          }
        />
        <Row
          label="Suspender las pestañas que no usas"
          description="Las pestañas ocultas durante una hora, o 15 minutos con batería, liberan su memoria y retoman donde lo dejaste cuando vuelves."
          changed={snapshot.settings.sleepTabs !== DEFAULT_SETTINGS.sleepTabs}
          onReset={() => void api.settings.set({ sleepTabs: DEFAULT_SETTINGS.sleepTabs })}
          control={<Switch label="Suspender las pestañas que no usas" checked={snapshot.settings.sleepTabs} onChange={(sleepTabs) => void api.settings.set({ sleepTabs })} />}
        />
        <Row
          label="Sacar los videos en reproducción al cambiar de pestaña"
          description="Un video que estás viendo sigue reproduciéndose en una ventana pequeña sobre todo lo demás; vuelve a su pestaña y regresa a su lugar. En cualquier caso, Reproduciendo en la barra lateral puede sacar uno."
          changed={snapshot.settings.autoPip !== DEFAULT_SETTINGS.autoPip}
          onReset={() => void api.settings.set({ autoPip: DEFAULT_SETTINGS.autoPip })}
          control={
            <Switch label="Sacar los videos en reproducción al cambiar de pestaña" checked={snapshot.settings.autoPip} onChange={(autoPip) => void api.settings.set({ autoPip })} />
          }
        />
        <TabCounts snapshot={snapshot} />
      </div>

      <h2 className={styles.groupTitle}>Compartir</h2>
      <div className={styles.group}>
        <Row
          label="Ocultar la barra lateral al presentar"
          description={`El modo presentación empieza cuando una página comparte tu pantalla, una ventana o una pestaña, y con ${keycapFor('view.presenting', info.platform, snapshot.settings.shortcuts) || 'la barra de comandos'} cuando otra app comparte Mandy. Oculta el historial en la barra de comandos, las vistas previas, las notificaciones de los sitios web y los avisos propios de Mandy. Esto también pliega la barra lateral y la vuelve a mostrar después.`}
          changed={snapshot.settings.presentingHidesSidebar !== DEFAULT_SETTINGS.presentingHidesSidebar}
          onReset={() => void api.settings.set({ presentingHidesSidebar: DEFAULT_SETTINGS.presentingHidesSidebar })}
          control={
            <Switch
              label="Ocultar la barra lateral al presentar"
              checked={snapshot.settings.presentingHidesSidebar}
              onChange={(presentingHidesSidebar) => void api.settings.set({ presentingHidesSidebar })}
            />
          }
        />
      </div>

      <Links snapshot={snapshot} />
      <SignIns snapshot={snapshot} />
      <Spelling snapshot={snapshot} info={info} />
      <PlayerSettings />
      <DefaultBrowser platform={info.platform} />
    </>
  );
}

const ARCHIVE_CHOICES: { value: ArchiveAfter; label: string }[] = [
  { value: '12h', label: '12 horas' },
  { value: '24h', label: 'Un día' },
  { value: '7d', label: 'Una semana' },
  { value: '30d', label: 'Un mes' },
  { value: 'never', label: 'Nunca' },
];

const MOTION_ROWS: { key: keyof MotionSettings; label: string; description: string }[] = [
  {
    key: 'followSystem',
    label: 'Seguir los ajustes de movimiento del sistema',
    description: 'Cuando tu computadora pide menos movimiento, las animaciones de Mandy se vuelven instantáneas.',
  },
  {
    key: 'commandBar',
    label: 'Animar la entrada a la barra de comandos',
    description: 'La dirección que crece hasta ser la barra de comandos y el panel de nueva pestaña al aparecer.',
  },
  { key: 'sidebar', label: 'Animar la barra lateral', description: 'Ocultar y mostrar la barra lateral, y abrir y cerrar el asistente.' },
  { key: 'tabMoves', label: 'Animar el movimiento de pestañas', description: 'Pestañas que se abren, se cierran y se reordenan.' },
  { key: 'chordSlide', label: 'Deslizar entre espacios', description: 'Cambiar de espacio. Un deslizamiento en el trackpad sigue tus dedos igualmente.' },
  { key: 'colorBlend', label: 'Fundir los colores de los espacios', description: 'El fundido de los colores de un espacio a los del siguiente.' },
];

function Motion({ snapshot }: { snapshot: SettingsSnapshot }) {
  const motionSettings = snapshot.settings.motion;
  return (
    <>
      <SectionHeader title="Movimiento" description="La velocidad gana a la animación. Lo que desactives aquí ocurre al instante, no solo más rápido." />
      <div className={styles.group}>
        {MOTION_ROWS.map((r) => (
          <Row
            key={r.key}
            label={r.label}
            description={r.description}
            changed={motionSettings[r.key] !== DEFAULT_SETTINGS.motion[r.key]}
            onReset={() => void api.settings.set({ motion: { [r.key]: DEFAULT_SETTINGS.motion[r.key] } })}
            control={<Switch label={r.label} checked={motionSettings[r.key]} onChange={(value) => void api.settings.set({ motion: { [r.key]: value } })} />}
          />
        ))}
      </div>
    </>
  );
}

const relativeTime = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });

function checkedAgo(at: number): string {
  const minutes = Math.round((Date.now() - at) / 60_000);
  if (minutes < 1) return 'Comprobado hace un momento.';
  if (minutes < 60) return `Comprobado ${relativeTime.format(-minutes, 'minute')}.`;
  return `Comprobado ${relativeTime.format(-Math.round(minutes / 60), 'hour')}.`;
}

/** Settings → About: the update check's answer (and the download, where Chord installs updates itself), and its switch. */
function Updates({ enabled }: { enabled: boolean }) {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  useEffect(() => void api.settings.updateStatus().then(setStatus), []);
  // A download in progress: follow it until it's ready.
  const downloading = status?.state === 'downloading';
  useEffect(() => {
    if (!downloading) return;
    const timer = setInterval(() => void api.settings.updateStatus().then(setStatus), 1000);
    return () => clearInterval(timer);
  }, [downloading]);
  if (!status) return null;
  const checkNow = async () => {
    setStatus({ state: 'checking' });
    setStatus(await api.settings.checkForUpdates());
  };
  const checkButton = (
    <button type="button" className={styles.linkButton} disabled={status.state === 'checking'} onClick={() => void checkNow()}>
      Comprobar ahora
    </button>
  );
  const row = (() => {
    switch (status.state) {
      case 'unavailable':
        return <Row label="Actualizaciones" description="Las copias instaladas de Mandy buscan versiones nuevas. Esta es una versión de desarrollo." control={null} />;
      case 'managed':
        return <Row label="Actualizaciones" description="Tu centro de software actualiza Mandy junto con tus otras apps Flatpak." control={null} />;
      case 'idle':
        return <Row label="Buscar actualizaciones" description="Aún no se ha comprobado." control={checkButton} />;
      case 'checking':
        return <Row label="Buscando actualizaciones…" control={checkButton} />;
      case 'current':
        return <Row label="Mandy está actualizado" description={checkedAgo(status.checkedAt)} control={checkButton} />;
      case 'failed':
        return <Row label="No se pudieron buscar actualizaciones" description="Mandy lo intentará de nuevo más tarde." control={checkButton} />;
      case 'downloading':
        return <Row label={`Descargando Mandy ${status.version}…`} description={`${status.percent}%. Puedes seguir navegando.`} control={null} />;
      case 'ready':
        return (
          <Row
            label={`Mandy ${status.version} está listo`}
            description="Reinicia para instalarlo. Tus pestañas y ventanas vuelven tal como están."
            control={
              <button type="button" className={styles.linkButton} onClick={() => void api.settings.restartToUpdate()}>
                Reiniciar para actualizar
              </button>
            }
          />
        );
      case 'available':
        return (
          <Row
            label={`Ya salió Mandy ${status.version}`}
            description="Descárgalo desde la página de la versión; se instala sobre esta, conservando tus pestañas y ajustes."
            control={
              <button type="button" className={styles.linkButton} onClick={() => void api.settings.openUrl(status.url)}>
                Ver novedades
              </button>
            }
          />
        );
    }
  })();
  return (
    <div className={`${styles.group} ${styles.groupBelow}`}>
      {row}
      {status.state !== 'managed' && (
        <Row
          label="Buscar actualizaciones automáticamente"
          description="Una vez al día, Mandy pregunta a GitHub si hay una versión más reciente, sin enviar nada sobre ti. En Windows y en la AppImage, la versión nueva se descarga en segundo plano y se instala cuando Mandy se reinicia."
          changed={enabled !== DEFAULT_SETTINGS.checkForUpdates}
          onReset={() => void api.settings.set({ checkForUpdates: DEFAULT_SETTINGS.checkForUpdates })}
          control={<Switch label="Buscar actualizaciones automáticamente" checked={enabled} onChange={(checkForUpdates) => void api.settings.set({ checkForUpdates })} />}
        />
      )}
    </div>
  );
}

function About({ about, snapshot }: { about: AboutInfo; snapshot: SettingsSnapshot }) {
  return (
    <>
      <div className={styles.aboutHero}>
        <ChordMark antidetect={snapshot.antidetect} className={styles.aboutMark} cutClassName={styles.aboutMarkCut!} />
        <h1 className={styles.aboutName}>Mandy</h1>
        <p className={styles.sectionDescription}>Versión {about.version}</p>
      </div>
      <Updates enabled={snapshot.settings.checkForUpdates} />
      <div className={styles.group}>
        <Row label="Basado en Chord" description="Mandy está basado en Chord, un navegador libre y de código abierto." control={<span className={styles.value}>Chord</span>} />
        <Row label="Motor" control={<span className={styles.value}>Chromium {about.chromium}</span>} />
        <Row label="Electron" control={<span className={styles.value}>{about.electron}</span>} />
        <Row label="Plataforma" control={<span className={styles.value}>{`${about.platform} · ${about.arch}`}</span>} />
        <Row label="Licencia" description="Libre y de código abierto. Sin cuentas ni telemetría." control={<span className={styles.value}>MIT</span>} />
        <Row
          label="Esta compilación"
          description="Incluye electron-chrome-extensions, con licencia GPL-3.0, así que las versiones publicadas de Mandy se distribuyen bajo GPL-3.0. El código fuente propio sigue bajo MIT."
          control={<span className={styles.value}>GPL-3.0</span>}
        />
        <Row
          label="Navegación segura"
          description="Las advertencias sobre sospechas de phishing y malware vienen de Safe Browsing de Google, para uso no comercial según los términos de Google."
          control={<span className={styles.value}>Google</span>}
        />
        <Row
          label="Bloqueo de anuncios y rastreadores"
          description="EasyList y EasyPrivacy, de los autores de EasyList, con el motor de bloqueo de anuncios de Ghostery (MPL-2.0)."
          control={<span className={styles.value}>EasyList</span>}
        />
        {snapshot.dictation && (
          <Row
            label="Dictado"
            description="Nemotron Speech Streaming 0.6b: con licencia de NVIDIA Corporation bajo la NVIDIA Open Model License. Parakeet TDT 0.6b v3 de NVIDIA, CC BY 4.0. Mandy usa copias convertidas."
            control={<span className={styles.value}>NVIDIA</span>}
          />
        )}
      </div>
      <div className={styles.links}>
        <button type="button" className={styles.linkButton} onClick={() => void api.settings.openUrl(AUTHOR_URL)}>
          Creado por Faider Altamar · @faidersaltamar en Instagram
        </button>
        <button type="button" className={styles.linkButton} onClick={() => void api.settings.openUrl(REPO_URL)}>
          Código de Mandy en GitHub
        </button>
        <button type="button" className={styles.linkButton} onClick={() => void api.settings.openUrl(`${REPO_URL}/blob/main/LICENSES/THIRD-PARTY-NOTICES.md`)}>
          Avisos de terceros
        </button>
        <button type="button" className={styles.linkButton} onClick={() => void api.settings.openUrl(`${REPO_URL}/issues/new`)}>
          Informar de un problema
        </button>
      </div>
    </>
  );
}

/* ---------- Window ---------- */

export function Settings({ info: infoSource, snapshot: snapshotSource, about }: { info: Live<SystemInfo>; snapshot: Live<SettingsSnapshot>; about: AboutInfo }) {
  const info = useLive(infoSource);
  const all = useLive(snapshotSource);
  // The normal side knows of no antidetect profile, nor of what's installed in one.
  const snapshot = useMemo(() => {
    const chords = all.chords.filter((c) => !isAntidetect(c));
    return { ...all, chords, extensions: all.extensions.filter((e) => !isAntidetectProfile(e.profileId)) };
  }, [all]);
  const [asked, setSection] = useState<SectionId>(() => initialHash()?.section ?? 'general');
  const [identityView, setIdentityView] = useState(() => initialHash()?.identity ?? '');
  // The window's version's side only, and it follows the window: the other's sections aren't reachable, but for making the first profile.
  const section = (asked === 'identity') === all.antidetect || (asked === 'identity' && identityView === 'new') ? asked : all.antidetect ? 'identity' : 'general';
  /** A Chord file from a newer Chord: check for updates, and show where the answer is (About). */
  const checkForUpdates = () => {
    void api.settings.checkForUpdates();
    setSection('about');
    history.replaceState(null, '', '#about');
  };
  // Each "Edit colors…" from a chord's menu is a new request to open the editor; each "Its own…" proxy, to open the chord's.
  const [editColors, setEditColors] = useState(() => (initialHash()?.colors ? 1 : 0));
  const [dictationFocus, setDictationFocus] = useState(() => (initialHash()?.dictation ? 1 : 0));
  const antidetect = section === 'identity';
  const go = (next: SectionId, view = '') => {
    setSection(next);
    // Coming back to Privacy or Assistant by hand starts at its top.
    setProxyFocus(null);
    setDictationFocus(0);
    setIdentityView(view);
    history.replaceState(null, '', `#${next}${view && `/${view}`}`);
  };
  const [proxyFocus, setProxyFocus] = useState<ProxyFocus | null>(() => {
    const proxy = initialHash()?.proxy;
    return proxy === null || proxy === undefined ? null : { n: 1, chordId: proxy || null };
  });
  useEffect(
    () =>
      api.settings.onSection((value) => {
        const parsed = parseSection(value);
        if (!parsed) return;
        setSection(parsed.section);
        setIdentityView(parsed.identity);
        if (parsed.colors) setEditColors((n) => n + 1);
        setDictationFocus((n) => (parsed.dictation ? n + 1 : 0));
        if (parsed.proxy !== null) setProxyFocus((last) => ({ n: (last?.n ?? 0) + 1, chordId: parsed.proxy || null }));
      }),
    [],
  );
  useEffect(() => applyMotion(snapshot.settings, info.prefersReducedMotion), [snapshot.settings, info.prefersReducedMotion]);

  const { style, appearance } = chordStyle(snapshot.chord, info, snapshot.settings.interface);

  useRootColorScheme(appearance);
  const spring = springsFor(snapshot.settings, info.prefersReducedMotion);

  return (
    <MotionConfig reducedMotion={reducedMotionMode(snapshot.settings)}>
      <div className={styles.window} style={style}>
        <div className={styles.backdrop} aria-hidden>
          <div className={styles.tint} />
          <div className={styles.grain} />
        </div>
        <div className={styles.titleBar} />

        <nav className={styles.nav} aria-label="Secciones de ajustes">
          <p className={styles.navTitle}>Ajustes</p>
          <VersionSign antidetect={antidetect} />
          {antidetect && <AntidetectNav snapshot={all} view={identityView} onView={(view) => go('identity', view)} />}
          {!antidetect && SECTIONS.map((s) => {
            const Icon = s.icon;
            const current = s.id === section;
            return (
              <button
                key={s.id}
                type="button"
                className={styles.navItem}
                aria-current={current ? 'page' : undefined}
                onClick={() => go(s.id)}
              >
                {current && <motion.span layoutId="settings-nav-pill" className={styles.navPill} transition={spring('snappy', 'tabMoves')} />}
                <Icon {...ICON} aria-hidden />
                <span>{s.label}</span>
              </button>
            );
          })}
        </nav>

        <main className={styles.frame}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={antidetect ? `identity/${identityView}` : section}
              className={styles.content}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={spring('snappy', 'commandBar')}
            >
              {section === 'general' && <General snapshot={snapshot} info={info} />}
              {section === 'appearance' && <AppearanceSection snapshot={snapshot} info={info} editColors={editColors} />}
              {section === 'motion' && <Motion snapshot={snapshot} />}
              {section === 'voice' && <VoiceSection snapshot={snapshot} />}
              {section === 'privacy' && <PrivacySection snapshot={snapshot} proxyFocus={proxyFocus} />}
              {antidetect && <AntidetectSettings snapshot={all} platform={info.platform} view={identityView} about={<About about={about} snapshot={all} />} onView={(view) => go('identity', view)} />}
              {section === 'passwords' && <PasswordsSection snapshot={snapshot} appearance={appearance} />}
              {section === 'effects' && <EffectsSection snapshot={snapshot} />}
              {section === 'sites' && <SitesSection snapshot={snapshot} />}
              {section === 'extensions' && <ExtensionsSection snapshot={snapshot} />}
              {section === 'data' && <YourDataSection snapshot={snapshot} info={info} onUpdates={checkForUpdates} />}
              {section === 'assistant' && <AssistantSettings snapshot={snapshot} platform={info.platform} dictationFocus={dictationFocus} />}
              {section === 'agents' && <AgentsSettings snapshot={snapshot} />}
              {section === 'shortcuts' && <ShortcutsSection snapshot={snapshot} info={info} />}
              {section === 'about' && <About about={about} snapshot={snapshot} />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </MotionConfig>
  );
}
