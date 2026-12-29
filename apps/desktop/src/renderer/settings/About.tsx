/** Settings → About, in both versions: which Mandy this is, its updates, and what it's made with. */
import { DEFAULT_SETTINGS, LITE } from '@chord/core';
import type { AboutInfo, SettingsSnapshot, UpdateStatus } from '@chord/ipc';
import { useEffect, useState } from 'react';
import { ChordMark } from '../shared/ChordMark';
import { api } from './api';
import { Row, Switch } from './controls';
import styles from './Settings.module.css';

const REPO_URL = 'https://github.com/FaidersAltamar/mandy-browser';
const AUTHOR_URL = 'https://www.instagram.com/faidersaltamar';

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

export function About({ about, snapshot }: { about: AboutInfo; snapshot: SettingsSnapshot }) {
  return (
    <>
      <div className={styles.aboutHero}>
        <ChordMark antidetect={snapshot.antidetect} className={styles.aboutMark} cutClassName={styles.aboutMarkCut!} />
        <h1 className={styles.aboutName}>{LITE ? 'Mandy Ligera' : 'Mandy'}</h1>
        <p className={styles.sectionDescription}>Versión {about.version}</p>
      </div>
      {!LITE && <Updates enabled={snapshot.settings.checkForUpdates} />}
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
