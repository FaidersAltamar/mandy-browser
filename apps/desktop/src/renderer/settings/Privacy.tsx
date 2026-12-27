/**
 * Settings → Privacy: what Chord sends and what it keeps.
 *
 * Safe Browsing (ARCHITECTURE.md §14.5): warnings before suspected phishing
 * and malware, from Google's lists. Its notice sits beside the switch, so
 * it's read before it's on, as Google's terms ask. Builds without Google's
 * API key can't turn it on, and Google-free mode keeps it off.
 *
 * Google-free mode (docs/decisions/S10-google-free.md).
 * With it on, Chord itself doesn't contact Google: searches and suggestions
 * go to the engine chosen here, spelling uses only dictionaries already
 * downloaded, Web Store extensions don't check for updates in the
 * background, and Safe Browsing is off. Pages you visit can still load from Google.
 *
 * Ad and tracker blocking (ARCHITECTURE.md §9): on by default, with what the
 * lists' host sees beside the switch, and the sites it's off for.
 *
 * Proxy (Proxy.tsx): the proxy for every chord, and each chord's own.
 */
import { AD_BLOCKING_NOTICE, blockingSite, DEFAULT_SETTINGS, SAFE_BROWSING_NOTICE, SEARCH_ENGINES } from '@chord/core';
import type { AdBlockingStatus, SafeBrowsingStatus, SettingsSnapshot } from '@chord/ipc';
import { Check, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { notBlockingRow } from './ad-blocking-row';
import { api } from './api';
import { RadioGroup, Row, SectionHeader, Switch } from './controls';
import { ProxySection, type ProxyFocus } from './Proxy';
import styles from './Settings.module.css';

const relativeTime = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
const count = new Intl.NumberFormat('es');

function updatedAgo(at: number): string {
  const minutes = Math.round((Date.now() - at) / 60_000);
  if (minutes < 1) return 'hace un momento';
  if (minutes < 60) return relativeTime.format(-minutes, 'minute');
  if (minutes < 48 * 60) return relativeTime.format(-Math.round(minutes / 60), 'hour');
  return relativeTime.format(-Math.round(minutes / 1440), 'day');
}

/** How the lists are doing, once it's on. */
function listsLine(status: SafeBrowsingStatus): string {
  if (status.failing) return 'No se pudieron actualizar las listas de Google en este momento. Mandy lo intentará de nuevo más tarde y sigue comprobando con las listas que tiene.';
  if (status.updatedAt === null) return 'Obteniendo las listas de Google…';
  return `${count.format(status.entries)} entradas en esta computadora, actualizadas ${updatedAgo(status.updatedAt)}. Mandy las actualiza con la frecuencia que pide Google.`;
}

/** A list's `! Version:` (202610241817) as a date people read. */
function listDate(version: string | null): string | null {
  const m = version ? /^(\d{4})(\d{2})(\d{2})/.exec(version) : null;
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString('es', { dateStyle: 'medium' }) : null;
}

/** Which lists, from when, and how their refresh is doing. */
function blockingListsLine(status: AdBlockingStatus): string {
  const lists = status.lists.map((l) => `${l.name}${listDate(l.version) ? ` del ${listDate(l.version)}` : ''}`).join(' y ');
  if (status.failing) return `${lists}. No se pudieron obtener versiones más nuevas en este momento; Mandy lo intentará de nuevo más tarde y sigue bloqueando con estas.`;
  const checked = status.lists.map((l) => l.checkedAt).filter((at): at is number => at !== null);
  return checked.length ? `${lists}, comprobadas ${updatedAgo(Math.min(...checked))}.` : `${lists}, tal como venían con esta copia de Mandy. Mandy busca versiones más nuevas cada pocos días.`;
}

/**
 * The not-blocking row's Try again. aria-disabled while it tries, never the native disabled, which would drop the focus
 * (Carbon's B1). `onGone(focused)`: it's going, and whether it has the focus right then, seen in a layout effect's
 * cleanup before it leaves the page; a blur to the page before that isn't the row's (#427, Carbon's N2; as Proxy's).
 */
function TryAgain({ trying, onTry, onGone, describedBy }: { trying: boolean; onTry: () => void; onGone: (focused: boolean) => void; describedBy?: string }) {
  const button = useRef<HTMLButtonElement>(null);
  const gone = useRef(onGone);
  useLayoutEffect(() => {
    gone.current = onGone;
  });
  useLayoutEffect(() => {
    const el = button.current;
    return () => gone.current(el !== null && el === document.activeElement);
  }, []);
  return (
    <button
      ref={button}
      type="button"
      className={trying ? `${styles.linkButton} ${styles.trying}` : styles.linkButton}
      aria-disabled={trying || undefined}
      aria-describedby={describedBy}
      onClick={onTry}
    >
      {trying ? 'Intentando…' : 'Intentar de nuevo'}
    </button>
  );
}

function AdBlocking({ snapshot }: { snapshot: SettingsSnapshot }) {
  const { enabled, offSites } = snapshot.settings.adBlocking;
  const [status, setStatus] = useState<AdBlockingStatus | null>(null);
  const [site, setSite] = useState('');
  // The chords whose blocking didn't come on (#284), never with blocking off.
  const notBlocking = enabled && status ? notBlockingRow(status.notOn, snapshot.chords) : null;
  const showing = notBlocking !== null;
  // Try again clicked, main not yet heard from: Trying… from the click's own frame (Carbon's N2 on #316).
  const [asked, setAsked] = useState(false);
  const trying = Boolean(notBlocking?.trying) || asked;
  // The switch, where the focus goes if Try again had it when the row went (Carbon's B1).
  const group = useRef<HTMLDivElement>(null);
  const hadFocus = useRef(false);
  // What a screen reader hears, politely: the warning showing, a try that failed again, blocking on again (Carbon's B2).
  const [said, setSaid] = useState('');
  // Emptied, then said a moment later: the same words again (a second try failing alike) are a change a screen reader
  // hears, never the region left as it was (#316 round 2).
  const sayLater = useRef<number | undefined>(undefined);
  const say = (text: string) => {
    setSaid('');
    window.clearTimeout(sayLater.current);
    sayLater.current = window.setTimeout(() => setSaid(text), 100);
  };
  useEffect(() => () => window.clearTimeout(sayLater.current), []);
  // Blocking off: nothing is failing to block, so nothing said is left (set as it renders, React's way for a prop that
  // changed) and nothing due is said (#427, Carbon's SF1).
  const [wasOn, setWasOn] = useState(enabled);
  if (wasOn !== enabled) {
    setWasOn(enabled);
    if (!enabled) setSaid('');
  }
  // In the same task as the render that cleared it, so a due one can't land in between.
  useLayoutEffect(() => {
    if (!enabled) window.clearTimeout(sayLater.current);
  }, [enabled]);
  const before = useRef<{ label: string; trying: boolean; names: string } | null>(null);
  useEffect(() => {
    const refresh = () => {
      // Not while the page can't be seen; and no new render for the same answer (Carbon's N3).
      if (document.hidden) return;
      void api.settings.adBlocking().then((next) => setStatus((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next)));
    };
    refresh();
    if (!enabled) return;
    // Main's word on it changes by itself (a try ending, a late success): every second while the row shows, else now and then.
    const timer = setInterval(refresh, showing ? 1000 : 5000);
    return () => clearInterval(timer);
  }, [enabled, showing]);
  useEffect(() => {
    const was = before.current;
    if (notBlocking && !was) say(`${notBlocking.label}.`);
    else if (notBlocking && was?.trying && !notBlocking.trying && !asked) say(`Todavía ${notBlocking.label.charAt(0).toLowerCase()}${notBlocking.label.slice(1)}.`);
    else if (!notBlocking && was && enabled) say(`Se vuelven a bloquear anuncios en ${was.names}.`);
    before.current = notBlocking ? { label: notBlocking.label, trying: notBlocking.trying || asked, names: notBlocking.label.replace(/^Sin bloqueo en /, '') } : null;
    if (!notBlocking && hadFocus.current) {
      hadFocus.current = false;
      if (!document.activeElement || document.activeElement === document.body) group.current?.querySelector<HTMLElement>('[role="switch"]')?.focus();
    }
  }, [notBlocking, asked, enabled]);
  const tryAgain = (profiles: readonly string[]) => {
    if (trying) return;
    setAsked(true);
    void Promise.all(profiles.map((profileId) => api.settings.retryAdBlocking(profileId)))
      // Trying… held a moment, so a try that fails at once is seen, never a flash (#427, Carbon's N1; as Proxy's).
      .then(() => new Promise((r) => setTimeout(r, 600)))
      .then(() => api.settings.adBlocking().then(setStatus))
      .finally(() => setAsked(false));
  };
  const set = (patch: Partial<typeof snapshot.settings.adBlocking>) => void api.settings.set({ adBlocking: patch });
  const added = blockingSite(site.trim());
  const addSite = () => {
    if (!added) return;
    set({ offSites: [...offSites, added] });
    setSite('');
  };
  return (
    <>
      <h2 className={styles.groupTitle}>Anuncios y rastreadores</h2>
      <span role="status" className="sr-only">
        {said}
      </span>
      <div className={styles.group} ref={group}>
        <Row
          label="Bloquear anuncios y rastreadores"
          description={AD_BLOCKING_NOTICE}
          changed={enabled !== DEFAULT_SETTINGS.adBlocking.enabled}
          onReset={() => set({ enabled: DEFAULT_SETTINGS.adBlocking.enabled })}
          control={<Switch label="Bloquear anuncios y rastreadores" checked={enabled} onChange={(on) => set({ enabled: on })} />}
        />
        <Row
          label="Rechazar las ventanas de cookies"
          description="Pulsa «Rechazar» por ti en los avisos de cookies; nunca acepta. No actúa en los sitios de «No bloquear en»."
          changed={snapshot.settings.rejectCookies !== DEFAULT_SETTINGS.rejectCookies}
          onReset={() => void api.settings.set({ rejectCookies: DEFAULT_SETTINGS.rejectCookies })}
          control={<Switch label="Rechazar las ventanas de cookies" checked={snapshot.settings.rejectCookies} onChange={(rejectCookies) => void api.settings.set({ rejectCookies })} />}
        />
        {notBlocking && (
          <Row
            tone="warning"
            label={notBlocking.label}
            description={notBlocking.description}
            control={<TryAgain trying={trying} onTry={() => tryAgain(notBlocking.profiles)} onGone={(focused) => (hadFocus.current = focused)} />}
          />
        )}
        {enabled && status && <Row label="Las listas" description={blockingListsLine(status)} control={null} />}
        {enabled && (
          <Row
            label="No bloquear en"
            description="Sitios donde no se bloquea nada, también sus subdominios. El menú contextual de una página lo activa o desactiva para su sitio."
            control={
              <span className={styles.slider}>
                <input
                  className={styles.siteInput}
                  value={site}
                  placeholder="noticias.ejemplo"
                  aria-label="Agregar un sitio donde no se bloqueen anuncios"
                  onChange={(e) => setSite(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addSite()}
                />
              </span>
            }
          />
        )}
        {enabled &&
          offSites.map((s) => (
            <Row
              key={s}
              label={s}
              control={
                <button type="button" className={styles.reset} data-visible aria-label={`Volver a bloquear anuncios en ${s}`} onClick={() => set({ offSites: offSites.filter((x) => x !== s) })}>
                  <X size={13} strokeWidth={2} />
                </button>
              }
            />
          ))}
      </div>
      <p className={styles.groupNote}>EasyList y EasyPrivacy, de los autores de EasyList. Las páginas se filtran en todas las ventanas, también en las privadas, y las excepciones propias de una ventana privada se olvidan con ella.</p>
    </>
  );
}

function SafeBrowsing({ snapshot }: { snapshot: SettingsSnapshot }) {
  const { safeBrowsing, googleFree } = snapshot.settings;
  const [status, setStatus] = useState<SafeBrowsingStatus | null>(null);
  useEffect(() => {
    const refresh = () => void api.settings.safeBrowsing().then(setStatus);
    refresh();
    // The lists update in the background: keep their line current while this is open.
    const timer = setInterval(refresh, 5000);
    return () => clearInterval(timer);
  }, [safeBrowsing, googleFree]);
  if (!status) return null;
  return (
    <>
      <h2 className={styles.groupTitle}>Navegación segura</h2>
      <div className={styles.group}>
        {!status.available ? (
          <Row
            label="Navegación segura"
            description="No está en esta compilación. Las advertencias sobre sospechas de phishing y malware necesitan la clave de API de Google, que incluyen las versiones oficiales de Mandy."
            control={null}
          />
        ) : googleFree ? (
          <Row label="Navegación segura" description="Desactivada en modo sin Google, porque sus listas vienen de Google. Desactiva el modo sin Google para usarla." control={<span className={styles.value}>Desactivada</span>} />
        ) : (
          <Row
            label="Advertir ante sospechas de phishing y malware"
            description={SAFE_BROWSING_NOTICE}
            control={<Switch label="Navegación segura" checked={safeBrowsing} onChange={(on) => void api.settings.set({ safeBrowsing: on })} />}
          />
        )}
        {status.available && !googleFree && safeBrowsing && <Row label="Listas de Google" description={listsLine(status)} control={null} />}
      </div>
      {status.available && (
        <p className={styles.groupNote}>
          Safe Browsing de Google. Las páginas y descargas se comprueban en todas las ventanas, también en las privadas; no se guarda nada de tu navegación para ello.
        </p>
      )}
    </>
  );
}

export function PrivacySection({ snapshot, proxyFocus }: { snapshot: SettingsSnapshot; proxyFocus: ProxyFocus | null }) {
  const { googleFree, searchEngine } = snapshot.settings;
  return (
    <>
      <SectionHeader title="Privacidad" description="Lo que Mandy envía y guarda por sí mismo, aparte de los sitios que visitas." />
      <div className={styles.group}>
        <Row
          label="Modo sin Google"
          description="Mandy deja de contactar a Google por su cuenta. Los sitios que visitas aún pueden cargar cosas de Google, y el inicio de sesión en Google sigue funcionando."
          changed={googleFree !== DEFAULT_SETTINGS.googleFree}
          onReset={() => void api.settings.set({ googleFree: DEFAULT_SETTINGS.googleFree })}
          control={<Switch label="Modo sin Google" checked={googleFree} onChange={(on) => void api.settings.set({ googleFree: on })} />}
        />
      </div>
      {googleFree && (
        <>
          <h2 className={styles.groupTitle}>Buscar con</h2>
          <RadioGroup className={styles.group} label="Buscar con">
            {SEARCH_ENGINES.filter((e) => e.id !== 'google').map((e) => (
              <button
                key={e.id}
                type="button"
                role="radio"
                aria-checked={e.id === searchEngine}
                className={styles.choice}
                onClick={() => void api.settings.set({ searchEngine: e.id })}
              >
                <span className={styles.rowLabel}>{e.name}</span>
                <span className={styles.choiceHost}>{new URL(e.prefix).host}</span>
                {e.id === searchEngine && <Check className={styles.check} size={16} strokeWidth={2.25} aria-hidden />}
              </button>
            ))}
          </RadioGroup>
          <h2 className={styles.groupTitle}>También cambia</h2>
          <div className={styles.group}>
            <Row
              label="Sugerencias de búsqueda"
              description={
                snapshot.settings.searchSuggestions
                  ? 'Vienen del motor de arriba, nunca de Google.'
                  : 'Desactivadas. Puedes activarlas en General; vienen del motor de arriba.'
              }
              control={null}
            />
            <Row
              label="Ortografía"
              description="Usa solo los diccionarios que ya están en esta computadora y el corrector propio del sistema. Los nuevos se descargarían de Google."
              control={null}
            />
            <Row
              label="Extensiones de Chrome Web Store"
              description="No buscan actualizaciones en segundo plano, porque la Web Store es de Google. Ajustes → Extensiones aún puede buscarlas cuando lo pidas."
              control={null}
            />
            <Row label="Navegación segura" description="Desactivada: sus listas vienen de Google. Mandy no las descarga en este modo." control={null} />
            <Row
              label="Mandy Player"
              description="No se ofrece, y se cierra si está abierto: Widevine, con el que reproduce Netflix y similares, viene de Google. El aviso en esos sitios ofrece otros navegadores en su lugar."
              control={null}
            />
            <Row label="Actualizaciones de Mandy" description="Se siguen buscando una vez al día, con GitHub, no con Google." control={null} />
          </div>
        </>
      )}
      <AdBlocking snapshot={snapshot} />
      <SafeBrowsing snapshot={snapshot} />
      <ProxySection snapshot={snapshot} focus={proxyFocus} />
      {/* What Chord keeps on this computer that you might not expect (DESIGN.md §7.6). */}
      <h2 className={styles.groupTitle}>En esta computadora</h2>
      <div className={styles.group}>
        <Row
          label="Mostrar vistas previas de páginas"
          description="Pasar el puntero sobre una pestaña fijada o una carpeta muestra una vista previa. Para ello, Mandy guarda una pequeña imagen de cada página fijada en esta computadora; desactivarlo las elimina."
          changed={snapshot.settings.pagePreviews !== DEFAULT_SETTINGS.pagePreviews}
          onReset={() => void api.settings.set({ pagePreviews: DEFAULT_SETTINGS.pagePreviews })}
          control={<Switch label="Mostrar vistas previas de páginas" checked={snapshot.settings.pagePreviews} onChange={(pagePreviews) => void api.settings.set({ pagePreviews })} />}
        />
        <Row
          label="Conservar las capturas de pantalla recientes"
          description="Tus últimas capturas de pantalla aparecen en Descargas, para copiarlas o guardarlas de nuevo. Se guardan en esta computadora (las de una ventana privada, solo hasta que se cierra); desactivarlo las elimina."
          changed={snapshot.settings.keepScreenshots !== DEFAULT_SETTINGS.keepScreenshots}
          onReset={() => void api.settings.set({ keepScreenshots: DEFAULT_SETTINGS.keepScreenshots })}
          control={<Switch label="Conservar las capturas de pantalla recientes" checked={snapshot.settings.keepScreenshots} onChange={(keepScreenshots) => void api.settings.set({ keepScreenshots })} />}
        />
      </div>
    </>
  );
}
