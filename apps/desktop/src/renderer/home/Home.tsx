/**
 * Mandy's home page (chord://home): what a new tab opens on. Inicio greets you, takes an address, a search or a
 * question for the assistant, and shows the sites you visit most; Actividad is what outside agents did, step by step;
 * Tareas are the assistant's scheduled tasks and what they found; Extensiones is Mandy's extension store.
 */
import type { HomeSite, HomeSnapshot, ScheduledResult, SystemInfo } from '@chord/ipc';
import { ArrowRight, Bot, CalendarClock, Download, House, Search, Sparkles, Store } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { AntidetectHome } from '../antidetect/Home';
import { ChordMark } from '../shared/ChordMark';
import { Favicon } from '../shared/Favicon';
import { useLive, type Live } from '../shared/live';
import { chordStyle, useRootColorScheme } from '../shared/theme';
import { ActivityView } from './Activity';
import { api } from './api';
import styles from './Home.module.css';
import { StoreView } from './Store';
import { BRAND, tile } from './store-ui';
import { TasksView } from './Tasks';

type Route = 'inicio' | 'actividad' | 'tareas' | 'extensiones';

const ROUTES: { id: Route; label: string; title: string; icon: typeof House }[] = [
  { id: 'inicio', label: 'Inicio', title: 'Inicio', icon: House },
  { id: 'actividad', label: 'Actividad de agentes', title: 'Actividad de agentes', icon: Bot },
  { id: 'tareas', label: 'Tareas programadas', title: 'Tareas programadas', icon: CalendarClock },
  { id: 'extensiones', label: 'Extensiones', title: 'Tienda de extensiones', icon: Store },
];

/** Agents and tasks are the normal version's. */
const NORMAL_ONLY: ReadonlySet<Route> = new Set(['actividad', 'tareas']);

function routeOf(hash: string): Route {
  const id = decodeURIComponent(hash.replace(/^#/, ''));
  if (id === 'extensiones' || id.startsWith('extensiones/')) return 'extensiones';
  return id === 'actividad' || id === 'tareas' ? id : 'inicio';
}

export function HomePage({ info: infoSource, snapshot: snapshotSource }: { info: Live<SystemInfo>; snapshot: Live<HomeSnapshot> }) {
  const info = useLive(infoSource);
  const snapshot = useLive(snapshotSource);
  const [route, setRoute] = useState<Route>(() => routeOf(location.hash));

  const shown = snapshot.antidetect && NORMAL_ONLY.has(route) ? 'inicio' : route;

  useEffect(() => {
    const follow = () => setRoute(routeOf(location.hash));
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);

  useEffect(() => {
    document.title = ROUTES.find((r) => r.id === shown)!.title;
  }, [shown]);

  const { style, appearance } = chordStyle(snapshot.theme ? { theme: snapshot.theme } : null, info, snapshot.interface);
  useRootColorScheme(appearance);

  const go = (to: Route) => {
    location.hash = to === 'inicio' ? '' : to;
    setRoute(to);
  };

  return (
    <div className={styles.page} style={{ ...(style as CSSProperties), ...BRAND }}>
      {/* A new tab of the antidetect version is only its box and its sites. */}
      {!(snapshot.antidetect && shown === 'inicio') && <div className={styles.navBar}>
        <nav className={styles.nav} aria-label="Secciones">
          {ROUTES.filter((r) => !snapshot.antidetect || !NORMAL_ONLY.has(r.id)).map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" className={styles.navItem} aria-current={shown === id ? 'page' : undefined} onClick={() => go(id)}>
              <Icon size={15} strokeWidth={1.75} aria-hidden />
              {label}
            </button>
          ))}
        </nav>
      </div>}
      {shown === 'inicio' && snapshot.antidetect && <AntidetectHome snapshot={snapshot} appearance={appearance} />}
      {shown === 'inicio' && !snapshot.antidetect && <Inicio snapshot={snapshot} appearance={appearance} go={go} />}
      {shown === 'actividad' && <ActivityView agentsOn={snapshot.agents} />}
      {shown === 'tareas' && <TasksView />}
      {shown === 'extensiones' && <StoreView />}
    </div>
  );
}

const SHORTCUTS: { id: Route; label: string; hint: string; icon: typeof House; swatch: Parameters<typeof tile>[0] }[] = [
  { id: 'actividad', label: 'Actividad de agentes', hint: 'Lo que hicieron, paso a paso', icon: Bot, swatch: 'periwinkle' },
  { id: 'tareas', label: 'Tareas programadas', hint: 'Mandy trabaja por ti', icon: CalendarClock, swatch: 'mint' },
  { id: 'extensiones', label: 'Extensiones', hint: 'Dale superpoderes a Mandy', icon: Store, swatch: 'tangerine' },
];

function greeting(now: Date): string {
  const h = now.getHours();
  return h < 6 ? 'Buenas noches' : h < 13 ? 'Buenos días' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
}

function Inicio({ snapshot, appearance, go }: { snapshot: HomeSnapshot; appearance: ReturnType<typeof chordStyle>['appearance']; go(to: Route): void }) {
  const [text, setText] = useState('');
  const [asking, setAsking] = useState(false);
  const [sites, setSites] = useState<HomeSite[] | null>(null);
  const [fresh, setFresh] = useState<ScheduledResult[]>([]);
  const [live, setLive] = useState(0);
  const [hello] = useState(() => greeting(new Date()));
  const [today] = useState(() => new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }));

  useEffect(() => {
    void api.home.sites().then(setSites);
    const loadResults = () => void api.schedules.view().then((v) => setFresh(v.results.filter((r) => !r.seen).slice(0, 3)));
    const loadLive = () => void api.activity.list('', 'live', 20).then((list) => setLive(list.length));
    loadResults();
    loadLive();
    const offResults = api.schedules.onChange(loadResults);
    const offLive = api.activity.onChange(loadLive);
    return () => {
      offResults();
      offLive();
    };
  }, []);

  const ask = asking && snapshot.assistant;
  const submit = () => {
    const value = text.trim();
    if (!value) return;
    if (ask) {
      void api.home.ask(value);
      setText('');
    } else void api.home.go(value);
  };

  return (
    <main className={styles.inicio}>
      <div className={styles.aurora} aria-hidden />
      <div className={styles.hero}>
        <ChordMark antidetect={snapshot.antidetect} className={styles.logo} />
        <p className={styles.today}>{today}</p>
        <h1 className={styles.greeting}>{hello}</h1>
        <p className={styles.tagline}>
          {snapshot.chord ? (
            <>
              Estás en <b>{snapshot.chord.name}</b>. ¿Qué hacemos hoy?
            </>
          ) : (
            '¿Qué hacemos hoy? Busca algo, pregúntale a Mandy o vuelve a tus sitios.'
          )}
        </p>
      </div>

      <form
        className={styles.box}
        data-asking={ask || undefined}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {ask ? <Sparkles size={18} strokeWidth={1.75} aria-hidden /> : <Search size={18} strokeWidth={1.75} aria-hidden />}
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={ask ? 'Pregúntale lo que quieras a Mandy' : 'Busca o escribe una dirección'}
          aria-label={ask ? 'Pregunta para Mandy' : 'Buscar o escribir una dirección'}
          spellCheck={false}
          autoFocus
        />
        {snapshot.assistant && (
          <div className={styles.modes} role="radiogroup" aria-label="Qué hace la caja">
            <button type="button" role="radio" aria-checked={!ask} className={styles.mode} onClick={() => setAsking(false)}>
              Buscar
            </button>
            <button type="button" role="radio" aria-checked={ask} className={styles.mode} onClick={() => setAsking(true)}>
              <Sparkles size={13} strokeWidth={2} aria-hidden />
              Preguntar
            </button>
          </div>
        )}
        <button type="submit" className={styles.submit} aria-label={ask ? 'Preguntar' : 'Ir'} disabled={!text.trim()}>
          <ArrowRight size={16} strokeWidth={2} />
        </button>
      </form>

      {ask && snapshot.prompts.length > 0 && (
        <div className={styles.prompts} role="group" aria-label="Tus prompts">
          {snapshot.prompts.map((p) => (
            <button key={p.id} type="button" className={styles.prompt} title={p.text} onClick={() => setText(p.text)}>
              {p.name}
            </button>
          ))}
        </div>
      )}

      {(live > 0 || fresh.length > 0) && (
        <div className={styles.notes}>
          {live > 0 && (
            <button type="button" className={styles.note} data-live onClick={() => go('actividad')}>
              <span className={styles.liveDot} aria-hidden />
              {live === 1 ? 'Un agente está trabajando ahora' : `${live} agentes están trabajando ahora`}
              <ArrowRight size={14} strokeWidth={2} aria-hidden />
            </button>
          )}
          {fresh.map((r) => (
            <button key={r.id} type="button" className={styles.note} onClick={() => go('tareas')}>
              <CalendarClock size={14} strokeWidth={1.75} aria-hidden />
              <span className={styles.noteName}>{r.name}</span>
              <span className={styles.noteText}>{r.ok ? r.text.replace(/[#*_`>]/g, '').slice(0, 120) : 'No se pudo completar'}</span>
            </button>
          ))}
        </div>
      )}

      <nav className={styles.shortcuts} aria-label="Accesos rápidos">
        {SHORTCUTS.map(({ id, label, hint, icon: Icon, swatch }) => (
          <button key={id} type="button" className={styles.shortcut} style={tile(swatch)} onClick={() => go(id)}>
            <span className={styles.shortcutIcon}>
              <Icon size={18} strokeWidth={1.75} aria-hidden />
            </span>
            <span className={styles.shortcutText}>
              <span className={styles.shortcutLabel}>{label}</span>
              <span className={styles.shortcutHint}>{hint}</span>
            </span>
            <ArrowRight className={styles.shortcutArrow} size={15} strokeWidth={2} aria-hidden />
          </button>
        ))}
      </nav>

      <Sites sites={sites} appearance={appearance} />

      {snapshot.importHint && (
        <button type="button" className={styles.importHint} onClick={() => void api.home.importData()}>
          <Download size={14} strokeWidth={1.75} aria-hidden />
          Trae tus marcadores, historial y contraseñas de otro navegador
        </button>
      )}
    </main>
  );
}

function Sites({ sites, appearance }: { sites: HomeSite[] | null; appearance: ReturnType<typeof chordStyle>['appearance'] }) {
  if (!sites || sites.length === 0) return null;
  return (
    <section aria-labelledby="sites-title" className={styles.sitesSection}>
      <h2 id="sites-title" className={styles.sectionTitle}>
        Los que más visitas
      </h2>
      <ul className={styles.sites}>
        {sites.map((site) => (
          <li key={site.host}>
            <a
              className={styles.site}
              href={site.url}
              title={site.url}
              onClick={(e) => {
                e.preventDefault();
                void api.home.go(site.url);
              }}
            >
              <span className={styles.siteIcon}>
                <Favicon url={site.url} title={site.title} favicon={null} appearance={appearance} />
              </span>
              <span className={styles.siteName}>{site.host}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
