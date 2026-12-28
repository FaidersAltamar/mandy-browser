/**
 * What the command bar shows for a query (DESIGN.md §7.3, ARCHITECTURE.md §10):
 * the address or search for the text, open tabs in every chord, archived tabs,
 * history, other chords and actions, ranked by the signals in core/rank.ts (from
 * Crest): how well the text matches, how often and recently a page was used,
 * whether a tab is pinned, and what was picked before for the same text.
 *
 * A scope narrows it: a site keyword (`yt`, then Tab) searches that site, and
 * a filter (`@tabs`, `@history`, …) shows only that kind. The engine's search
 * suggestions come last, so they never move the rows above them.
 */
import {
  type AssistantHit,
  abbreviationScore,
  habit,
  keywordFor,
  keywordSearchUrl,
  learnedPoints,
  matchScore,
  parseInput,
  placeKey,
  prefixes,
  recencyPoints,
  searchEngine,
  searchUrl,
  shownTabs,
  chordsFor,
  isAntidetect,
  NORMAL_ONLY,
  activeTab,
  activeTabId,
  splitOf,
  usagePoints,
  nodeList,
  type ActionId,
  type ArchivedTab,
  type Chord,
  type SiteKeyword,
  isNeverReadable,
  type State,
  type TabNode,
  type ImageSearchEngine,
} from '@chord/core';
import type { HistorySearch } from '@chord/ipc';
import { displayHost, pageTitle } from '../shared/site';

export type Filter = 'tabs' | 'pinned' | 'history' | 'archive' | 'chats' | 'chords' | 'actions';
export type Scope = { kind: 'keyword'; keyword: SiteKeyword } | { kind: 'filter'; filter: Filter };

export type Result =
  /** The address or search the text spells; `suggested` when the engine offered it. */
  | { kind: 'open'; key: string; title: string; detail: string; url: string; search: boolean; suggested?: boolean }
  | { kind: 'tab'; key: string; title: string; detail: string; tab: TabNode; chordName: string | null }
  | { kind: 'history'; key: string; title: string; detail: string; url: string }
  /** A tab in the archive: picking it brings the tab back, history and all. */
  | { kind: 'archive'; key: string; title: string; detail: string; url: string; archiveId: string }
  /** An assistant chat whose words match (@chats): picking it opens the chat. */
  | { kind: 'assistant'; key: string; title: string; detail: string; threadId: string; chordId: string }
  | { kind: 'action'; key: string; title: string; action: ActionId }
  | { kind: 'chord'; key: string; title: string; chord: Chord }
  /** A way to narrow the bar: search a site, or show one kind of result. */
  | { kind: 'scope'; key: string; title: string; detail: string; scope: Scope }
  /** A pasted or dropped image (DESIGN.md §7.3): search the web by it. */
  | { kind: 'imageSearch'; key: string; title: string; engine: ImageSearchEngine }
  /** A pasted or dropped image: ask the assistant about it, with the words typed. */
  | { kind: 'imageAssistant'; key: string; title: string }
  /** The words typed, asked of the assistant: the answer shows under the field. */
  | { kind: 'quickAsk'; key: string; title: string }
  /** A prompt you saved: sent to the panel's chat. */
  | { kind: 'prompt'; key: string; title: string; text: string };

/** The narrowing filters (DESIGN.md §7.3), in the order `@` lists them. */
const FILTERS: readonly { id: Filter; token: string; name: string; placeholder: string }[] = [
  { id: 'tabs', token: '@tabs', name: 'Pestañas', placeholder: 'Buscar en las pestañas abiertas' },
  { id: 'pinned', token: '@pinned', name: 'Fijadas', placeholder: 'Buscar en las pestañas fijadas' },
  { id: 'history', token: '@history', name: 'Historial', placeholder: 'Buscar en el historial' },
  { id: 'archive', token: '@archive', name: 'Archivo', placeholder: 'Buscar en el archivo' },
  { id: 'chats', token: '@chats', name: 'Chats', placeholder: 'Buscar en los chats' },
  { id: 'chords', token: '@chords', name: 'Espacios', placeholder: 'Buscar espacios' },
  { id: 'actions', token: '@actions', name: 'Acciones', placeholder: 'Buscar acciones' },
];

/** The antidetect version's: its spaces are profiles, and it has no assistant to chat with. */
const ANTIDETECT_FILTERS: typeof FILTERS = FILTERS.filter((f) => f.id !== 'chats').map((f) => (f.id === 'chords' ? { ...f, name: 'Perfiles', placeholder: 'Buscar perfiles' } : f));
const filtersOf = (antidetect: boolean) => (antidetect ? ANTIDETECT_FILTERS : FILTERS);
const inAntidetect = (state: State, windowId: string) => isAntidetect(state.chords[state.windows[windowId]?.activeChordId ?? '']);
/** The actions its window has, by its version (core's NORMAL_ONLY). */
const actionsFor = (state: State, windowId: string) => {
  const antidetect = inAntidetect(state, windowId);
  return ACTIONS.filter((a) => (!a.when || a.when(state, windowId)) && !(antidetect && NORMAL_ONLY.has(a.action))).map((a) => (antidetect ? { ...a, title: a.title.replace(/\beste espacio\b/, 'este perfil').replace(/\bespacio\b/, 'perfil') } : a));
};

/**
 * The scope the text switches to when Tab (or Space) follows it: a filter's
 * `@word`, or a site keyword. Only short abbreviations switch on Space.
 */
export function scopeFor(text: string, key: 'tab' | 'space', antidetect = false): Scope | null {
  const typed = text.trim().toLowerCase();
  const filter = filtersOf(antidetect).find((f) => f.token === typed);
  if (filter) return { kind: 'filter', filter: filter.id };
  const keyword = keywordFor(typed);
  return keyword && (key === 'tab' || keyword.space) ? { kind: 'keyword', keyword } : null;
}

export function scopeLabel(scope: Scope, antidetect = false): { name: string; placeholder: string } {
  if (scope.kind === 'keyword') return { name: scope.keyword.name, placeholder: `Buscar en ${scope.keyword.name}` };
  const f = filtersOf(antidetect).find((x) => x.id === scope.filter) ?? FILTERS[0]!;
  return { name: f.name, placeholder: f.placeholder };
}

/** Actions that work in this milestone; the list grows with each feature. */
/** The tab on screen is one of a split's panes. */
const inSplit = (state: State, windowId: string) => {
  const active = activeTabId(state, windowId);
  return active !== null && splitOf(state, active) !== null;
};

/** The tab on screen is a web page, muted (`true`) or not. */
const webTabMuted = (muted: boolean) => (state: State, windowId: string) => {
  const tab = activeTab(state, windowId);
  return tab !== null && /^https?:/i.test(tab.url) && Boolean(tab.muted) === muted;
};

/** Reader view for the tab on screen: offered while its page reads as an article (`false`), or left while it's open (`true`). */
const inReader = (on: boolean) => (state: State, windowId: string) => {
  const active = activeTabId(state, windowId);
  const live = active ? state.live[active] : undefined;
  return on ? Boolean(live?.reader) : Boolean(live?.readable && !live.reader);
};

/** The tab on screen is a website (Effects work on those). */
const onWebsite = (state: State, windowId: string) => {
  const tab = activeTab(state, windowId);
  return tab !== null && /^https?:/i.test(tab.url);
};

/** A website the assistant may read (not on the Never read list): what reading aloud, translating, pointing and watching need. */
const readableSite = (state: State, windowId: string) => onWebsite(state, windowId) && !isNeverReadable(activeTab(state, windowId)!.url, state.settings.assistant.neverSites);

/**
 * The tab on screen shared with an outside agent (S18 M1e), or one that could be. Share is offered only while an agent
 * is let in (`agentsLetIn`, which only a build with Agents ever sets), on a web page of yours, never in a private
 * window or on a site you keep private; Stop sharing on a shared tab.
 */
const sharedWithAgent = (shared: boolean) => (state: State, windowId: string) => {
  if (!state.settings.agentsEnabled || state.agentsLetIn === 0 || state.windows[windowId]?.private || !onWebsite(state, windowId)) return false;
  const tab = activeTab(state, windowId)!;
  const now = state.live[tab.id]?.agent?.state === 'shared';
  if (shared) return now;
  return !now && !state.chords[tab.chordId]?.agent && !isNeverReadable(tab.url, state.settings.assistant.neverSites);
};

/** The site on screen has Effects, wet (`'wet'`) or dry (`'dry'`). */
const effectsAre = (now: 'wet' | 'dry') => (state: State, windowId: string) => {
  const active = activeTabId(state, windowId);
  return (active ? state.live[active]?.effects : null) === now;
};

/** The tab on screen's developer tools (DESIGN.md §7.16): where they are (null: closed), and with `side`, docked on it. */
const devtoolsAre =
  (place: 'docked' | 'window' | null, side?: 'right' | 'bottom') =>
  (state: State, windowId: string): boolean => {
    const active = activeTabId(state, windowId);
    if (!active) return false;
    const now = state.live[active]?.devtools ?? null;
    return now === place && (side === undefined || state.settings.devtools.side === side);
  };

/**
 * Every action the keyboard needs is here (DESIGN.md §14.1 rule 4). `when`:
 * shown only where it does something (Separate split tabs, in a split).
 */
const ACTIONS: { action: ActionId; title: string; words: string; when?: (state: State, windowId: string) => boolean }[] = [
  { action: 'tab.reopen', title: 'Reabrir pestaña cerrada', words: 'reopen closed tab undo restore reabrir pestaña pestana cerrada deshacer restaurar recuperar' },
  { action: 'app.history', title: 'Archivo', words: 'archive archived history closed tabs archivo archivadas historial pestañas pestanas cerradas' },
  { action: 'tab.close', title: 'Cerrar pestaña', words: 'close tab cerrar pestaña pestana' },
  { action: 'tab.pin', title: 'Fijar o dejar de fijar pestaña', words: 'pin unpin tab keep fijar dejar de fijar pestaña pestana mantener' },
  // One of the two, for the tab on screen.
  {
    action: 'tab.mute',
    title: 'Silenciar pestaña',
    words: 'mute tab sound audio silence quiet volume silenciar pestaña pestana sonido silencio volumen',
    when: webTabMuted(false),
  },
  { action: 'tab.mute', title: 'Reactivar sonido de la pestaña', words: 'unmute tab sound audio volume reactivar activar sonido pestaña pestana volumen', when: webTabMuted(true) },
  { action: 'tab.favorite', title: 'Agregar esta pestaña a favoritos', words: 'add favorite favorites star bookmark tile agregar añadir favorito favoritos estrella marcador' },
  { action: 'folder.new', title: 'Nueva carpeta con esta pestaña', words: 'new folder group organize pinned nueva carpeta grupo organizar fijadas' },
  {
    action: 'today.clear',
    title: 'Despejar pestañas no fijadas',
    words: 'clear today unpinned archive tidy close all tabs despejar limpiar hoy no fijadas archivar ordenar cerrar todas pestañas pestanas',
  },
  {
    action: 'split.with',
    title: 'Dividir con…',
    words: 'split view side by side pane beside two tabs dividir vista dividida lado a lado panel dos pestañas',
    when: (s, w) => activeTabId(s, w) !== null,
  },
  { action: 'split.separate', title: 'Separar pestañas divididas', words: 'separate split unsplit leave panes tabs apart separar vista dividida paneles pestañas', when: inSplit },
  { action: 'split.focusNext', title: 'Enfocar el panel de la derecha', words: 'split pane focus next right vista dividida panel enfocar siguiente derecha', when: inSplit },
  {
    action: 'split.focusPrevious',
    title: 'Enfocar el panel de la izquierda',
    words: 'split pane focus previous left vista dividida panel enfocar anterior izquierda',
    when: inSplit,
  },
  { action: 'address.copy', title: 'Copiar dirección de la página', words: 'copy url address link copiar dirección direccion enlace' },
  { action: 'address.copyMarkdown', title: 'Copiar como enlace Markdown', words: 'copy markdown link md copiar enlace' },
  {
    action: 'page.qr',
    title: 'Abrir en el teléfono',
    words: 'phone mobile qr code scan send open on phone teléfono telefono móvil movil celular código codigo qr escanear enviar',
    when: onWebsite,
  },
  { action: 'page.listen', title: 'Escuchar esta página', words: 'listen read aloud speak voice tts audio escuchar leer en voz alta voz audio página pagina', when: readableSite },
  { action: 'page.translate', title: 'Traducir esta página', words: 'translate page language spanish traducir página pagina idioma español espanol', when: readableSite },
  {
    action: 'page.point',
    title: 'Señalar algo para el asistente',
    words: 'point element pick note agent assistant annotate señalar senalar elemento nota agente asistente marcar',
    when: readableSite,
  },
  {
    action: 'page.watch',
    title: 'Avisarme cuando cambie esta página',
    words: 'watch monitor page change notify alert vigilar avisar notificar cambio cambie página pagina',
    when: readableSite,
  },
  {
    action: 'today.tidy',
    title: 'Limpiar las pestañas olvidadas',
    words: 'tidy clean forgotten old unused tabs close archive limpiar olvidadas viejas sin usar pestañas pestanas archivar cerrar',
  },
  { action: 'tabs.all', title: 'Ver todas las pestañas', words: 'all tabs every space overview search tabs todas pestañas pestanas espacios vista general buscar' },
  {
    action: 'folder.live',
    title: 'Crear una carpeta viva con esta página',
    words: 'live folder rss atom feed github pull requests issues carpeta viva feed noticias blog repositorio',
    when: onWebsite,
  },
  { action: 'page.installApp', title: 'Instalar este sitio como app', words: 'install app web app pwa dock applications instalar aplicación aplicacion app dock', when: onWebsite },
  {
    action: 'page.dev',
    title: 'Modo desarrollador',
    words: 'developer mode localhost device size dark light print javascript user agent console desarrollador dispositivo oscuro claro impresión consola',
  },
  {
    action: 'data.exportBookmarks',
    title: 'Exportar fijadas y favoritos como marcadores',
    words: 'export bookmarks html pinned favorites netscape exportar marcadores fijadas favoritos html',
  },
  { action: 'app.home', title: 'Inicio', words: 'home start new tab page inicio portada página pagina' },
  { action: 'app.agentActivity', title: 'Actividad de agentes', words: 'agents activity history cockpit mission control actividad agentes historial sesiones' },
  { action: 'app.extensionStore', title: 'Tienda de extensiones', words: 'extensions store web store chrome add-ons plugins install tienda extensiones complementos instalar' },
  { action: 'app.scheduledTasks', title: 'Tareas programadas', words: 'scheduled tasks schedule automation recurring tareas programadas programar automatizar' },
  { action: 'tab.next', title: 'Pestaña siguiente', words: 'next tab down siguiente pestaña pestana abajo' },
  { action: 'tab.previous', title: 'Pestaña anterior', words: 'previous tab up anterior pestaña pestana arriba' },
  { action: 'nav.hardReload', title: 'Recargar sin usar la caché', words: 'hard reload refresh cache recargar forzar actualizar caché' },
  {
    action: 'view.toggleSidebar',
    title: 'Mostrar u ocultar barra lateral',
    words: 'toggle hide show collapse sidebar minimal mostrar ocultar contraer barra lateral modo mínimo minimo',
  },
  // One of the two (ARCHITECTURE.md §9): for when another app shares Chord's window, which Chord can't tell.
  {
    action: 'view.presenting',
    title: 'Iniciar modo presentación',
    words:
      'presenting mode present share screen meeting call zoom teams hide history notifications private modo presentación presentacion presentar compartir pantalla reunión reunion llamada ocultar historial notificaciones privado',
    when: (s) => s.presenting === null,
  },
  {
    action: 'view.presenting',
    title: 'Detener modo presentación',
    words: 'presenting mode present stop end turn off share screen meeting modo presentación presentacion detener terminar desactivar compartir pantalla reunión reunion',
    when: (s) => s.presenting !== null,
  },
  { action: 'view.zoomIn', title: 'Acercar', words: 'zoom in bigger larger acercar ampliar más grande' },
  { action: 'view.zoomOut', title: 'Alejar', words: 'zoom out smaller alejar reducir más pequeño' },
  { action: 'view.zoomReset', title: 'Tamaño real', words: 'zoom reset actual size 100 restablecer tamaño real' },
  { action: 'view.fullscreen', title: 'Pantalla completa', words: 'full screen fullscreen pantalla completa' },
  { action: 'view.find', title: 'Buscar en la página', words: 'find search in page text buscar encontrar página pagina texto' },
  {
    action: 'page.screenshot',
    title: 'Hacer una captura de pantalla',
    words: 'screenshot capture screen grab snip picture image copy element area page captura pantalla recorte imagen copiar elemento área página',
  },
  {
    action: 'view.reader',
    title: 'Mostrar vista de lectura',
    words: 'reader view mode read article text clean distraction vista de lectura modo leer artículo articulo texto limpio distracciones',
    when: inReader(false),
  },
  {
    action: 'view.reader',
    title: 'Salir de la vista de lectura',
    words: 'reader view leave exit close article page vista de lectura salir cerrar artículo articulo página',
    when: inReader(true),
  },
  // Effects (DESIGN.md §7.15): the card, Dry/Wet for the site and for every site, and hiding an element.
  {
    action: 'agents.share',
    title: 'Compartir esta pestaña con un agente',
    words: 'share tab agent claude code codex mcp read compartir pestaña agente leer',
    when: sharedWithAgent(false),
  },
  {
    action: 'agents.share',
    title: 'Dejar de compartir esta pestaña con el agente',
    words: 'stop sharing unshare tab agent dejar de compartir pestaña agente',
    when: sharedWithAgent(true),
  },
  {
    action: 'effects.open',
    title: 'Efectos para este sitio',
    words: 'effects style restyle css boost customize theme look font dark site efectos estilo personalizar tema aspecto fuente oscuro sitio',
    when: onWebsite,
  },
  {
    action: 'effects.site',
    title: 'Ver este sitio original',
    words: 'effects dry off turn off original style site efectos original desactivar quitar estilo sitio',
    when: effectsAre('wet'),
  },
  { action: 'effects.site', title: 'Ver este sitio con efectos', words: 'effects wet on turn on style site efectos con efectos activar estilo sitio', when: effectsAre('dry') },
  {
    action: 'effects.everywhere',
    title: 'Ver todos los sitios originales',
    words: 'effects dry everywhere all sites off original efectos original todos los sitios desactivar',
    when: (s) => s.settings.effects.wet,
  },
  {
    action: 'effects.everywhere',
    title: 'Ver todos los sitios con efectos',
    words: 'effects wet everywhere all sites on efectos con efectos todos los sitios activar',
    when: (s) => !s.settings.effects.wet,
  },
  {
    action: 'effects.hide',
    title: 'Ocultar un elemento de esta página',
    words: 'hide element zap remove block banner sidebar effects ocultar elemento quitar bloquear anuncio barra lateral efectos',
    when: onWebsite,
  },
  { action: 'page.print', title: 'Imprimir', words: 'print pdf imprimir' },
  { action: 'page.viewSource', title: 'Ver código fuente de la página', words: 'view source html code ver código codigo fuente' },
  // Developer tools for the tab on screen: open or close them; docked, the other side or a window; in one, back in.
  {
    action: 'app.devtools',
    title: 'Herramientas para desarrolladores',
    words: 'developer tools devtools inspect console herramientas para desarrolladores inspeccionar consola',
    when: (s, w) => !devtoolsAre('docked')(s, w) && !devtoolsAre('window')(s, w),
  },
  {
    action: 'app.devtools',
    title: 'Cerrar herramientas para desarrolladores',
    words: 'close developer tools devtools inspect console cerrar herramientas para desarrolladores inspeccionar consola',
    when: (s, w) => devtoolsAre('docked')(s, w) || devtoolsAre('window')(s, w),
  },
  {
    action: 'app.devtoolsSide',
    title: 'Acoplar herramientas para desarrolladores abajo',
    words: 'dock developer tools devtools bottom below side move acoplar herramientas desarrolladores abajo mover',
    when: devtoolsAre('docked', 'right'),
  },
  {
    action: 'app.devtoolsSide',
    title: 'Acoplar herramientas para desarrolladores a la derecha',
    words: 'dock developer tools devtools right side move acoplar herramientas desarrolladores derecha lado mover',
    when: devtoolsAre('docked', 'bottom'),
  },
  {
    action: 'app.devtoolsWindow',
    title: 'Abrir herramientas para desarrolladores en otra ventana',
    words: 'pop out undock developer tools devtools window separate desacoplar herramientas desarrolladores ventana aparte separar',
    when: devtoolsAre('docked'),
  },
  {
    action: 'app.devtoolsWindow',
    title: 'Acoplar herramientas para desarrolladores en la ventana',
    words: 'dock developer tools devtools back in window attach acoplar herramientas desarrolladores volver ventana',
    when: devtoolsAre('window'),
  },
  { action: 'chord.delete', title: 'Eliminar este espacio', words: 'delete remove chord space eliminar borrar quitar espacio' },
  {
    action: 'chord.separateSignIns',
    title: 'Mantener inicios de sesión separados en este espacio',
    words: 'sign ins separate accounts cookies profile login inicios de sesión sesion separados cuentas perfil iniciar',
  },
  { action: 'chord.proxy', title: 'Proxy para este espacio…', words: 'proxy socks socks5 http server pac network ip address vpn servidor red dirección espacio' },
  { action: 'app.settings', title: 'Ajustes', words: 'settings preferences options ajustes preferencias opciones configuración configuracion' },
  { action: 'app.shortcuts', title: 'Atajos de teclado', words: 'keyboard shortcuts hotkeys keys cheat sheet atajos de teclado teclas combinaciones' },
];

/** The most rows of each kind, and in all. A filter shows more of its one kind. */
const LIMIT = { tab: 5, archive: 4, history: 6, chord: 3, action: 3 } as const;
const MAX_ROWS = 12;
/** A filter lists everything of its kind; the panel scrolls. */
const FILTER_ROWS = 50;
/** An open tab scores above the same match in history; a pinned one above that (Crest's signals). */
const OPEN_TAB_POINTS = 150;
const KEPT_POINTS = 100;
/** Only a page used this much may lead with a prefix match, ahead of the typed address or search. */
const LEADS_AT_USAGE = 120;
const LEADS_AT_RECENCY = 100;

const tabTitle = (t: TabNode) => pageTitle(t) || displayHost(t.url) || 'Nueva pestaña';

/** What a tab is matched and shown by: its place, title, short address and host. */
interface TabTexts {
  place: string | null;
  title: string;
  short: string;
  host: string;
}
/**
 * Each tab's texts, worked out once: a tab changed is a new node (state is
 * never changed in place), so this never goes stale. With thousands of tabs,
 * parsing every address again on each keystroke took more than a frame.
 */
const tabTexts = new WeakMap<TabNode, TabTexts>();
function textsOf(t: TabNode): TabTexts {
  let texts = tabTexts.get(t);
  if (!texts) {
    texts = { place: placeKey(t.url), title: tabTitle(t), short: shortUrl(t.url), host: displayHost(t.url) };
    tabTexts.set(t, texts);
  }
  return texts;
}

const archiveResult = (a: ArchivedTab): Result => ({
  kind: 'archive',
  key: `archive:${a.id}`,
  title: a.title || shortUrl(a.url),
  detail: shortUrl(a.url),
  url: a.url,
  archiveId: a.id,
});

/** "github.com/FaidersAltamar/mandy-browser": the address without scheme or `www.`. */
function shortUrl(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname === '/' ? '' : decodeURIComponent(u.pathname);
    return `${u.host.replace(/^www\./, '')}${path}`;
  } catch {
    return url;
  }
}

/** Where a row leads, as learned picks remember it: a page's place, a chord, an action. Searches and scopes aren't remembered. */
export function destinationOf(result: Result): string | null {
  switch (result.kind) {
    case 'imageSearch':
    case 'imageAssistant':
    case 'quickAsk':
    case 'prompt':
      return null;
    case 'open':
      return result.search ? null : placeKey(result.url);
    case 'tab':
      return placeKey(result.tab.url) ?? `tab:${result.tab.id}`;
    case 'history':
    case 'archive':
      return placeKey(result.url);
    case 'chord':
      return `chord:${result.chord.id}`;
    case 'action':
      return `action:${result.action}`;
    case 'scope':
    case 'assistant':
      return null;
  }
}

/**
 * Inline autocomplete (DESIGN.md §7.3, ARCHITECTURE.md §10): when the row
 * that leads is a page whose address starts with what was typed, the rest of
 * that address, to show selected after the caret. Only the leading row
 * completes, so the field never shows one place while Return opens another.
 */
export function completionFor(typed: string, lead: Result | undefined): string {
  if (!typed || /\s/.test(typed) || typed.includes('://')) return '';
  if (lead?.kind !== 'tab' && lead?.kind !== 'history' && lead?.kind !== 'archive') return '';
  const place = placeKey(lead.kind === 'tab' ? lead.tab.url : lead.url);
  if (!place) return '';
  const lower = typed.toLowerCase();
  for (const address of [place, `www.${place}`]) {
    if (address.length > typed.length && address.toLowerCase().startsWith(lower)) return address.slice(typed.length);
  }
  return '';
}

interface Scored {
  result: Result;
  kind: keyof typeof LIMIT;
  score: number;
  mayLead: boolean;
}

export interface Narrowing {
  /** A site keyword or filter the person switched to. */
  scope?: Scope | null;
  /** The engine's suggestions for the text, newest reply. */
  suggestions?: readonly string[];
  /** Assistant chats matching the text (@chats), newest reply. */
  assistantHits?: readonly AssistantHit[];
}

/**
 * The command bar's rows. In `split` mode ("Split with…", DESIGN.md §8.4)
 * only what can open beside the current tab: pages to open, and this
 * chord's other tabs that aren't on screen.
 */
export function buildResults(
  query: string,
  state: State,
  windowId: string,
  mode: 'new' | 'edit' | 'split',
  history: HistorySearch | null = null,
  now = Date.now(),
  narrowing: Narrowing = {},
): Result[] {
  const all = resultsFor(query, state, windowId, mode === 'split' ? 'new' : mode, history, now, narrowing);
  if (mode !== 'split') return all;
  const win = state.windows[windowId];
  const onScreen = new Set(shownTabs(state, windowId));
  return all.filter((r) => {
    if (r.kind === 'tab') return r.tab.chordId === win?.activeChordId && !onScreen.has(r.tab.id);
    return r.kind === 'open' || r.kind === 'history' || r.kind === 'scope';
  });
}

function resultsFor(
  query: string,
  state: State,
  windowId: string,
  mode: 'new' | 'edit',
  history: HistorySearch | null,
  now: number,
  { scope = null, suggestions = [], assistantHits = [] }: Narrowing,
): Result[] {
  const q = query.trim();
  const win = state.windows[windowId];
  const activeId = win ? win.activeTab[win.activeChordId] : null;
  // Open tabs from the chords this window can see: a private window's own, or none of a private window's.
  const visibleChords = new Set(chordsFor(state, windowId).map((c) => c.id));
  const tabs = nodeList(state).filter((n): n is TabNode => n.kind === 'tab' && visibleChords.has(n.chordId));
  const chordName = (t: TabNode) => (win && t.chordId !== win.activeChordId ? (state.chords[t.chordId]?.name ?? null) : null);
  const tabResult = (t: TabNode): Result => ({
    kind: 'tab',
    key: `tab:${t.id}`,
    title: textsOf(t).title,
    detail: textsOf(t).host,
    tab: t,
    chordName: chordName(t),
  });
  const engine = state.settings.searchEngine;
  const suggestionRows = (into: (text: string) => string): Result[] =>
    suggestions.map((text) => ({ kind: 'open', key: `suggest:${text}`, title: text, detail: '', url: into(text), search: true, suggested: true }));

  if (scope?.kind === 'filter' && scope.filter === 'chats') {
    return assistantHits.map((h) => ({
      kind: 'assistant',
      key: `assistant:${h.messageId}`,
      title: h.threadTitle || 'Chat con el asistente',
      detail: h.snippet,
      threadId: h.threadId,
      chordId: h.chordId,
    }));
  }
  if (scope?.kind === 'filter') return filtered(scope.filter, q, state, windowId, win?.activeChordId ?? null, activeId ?? null, tabs, tabResult, history, now);

  if (!q) {
    if (mode === 'edit' || scope) return [];
    // Nothing typed yet: recently used tabs, most recent first.
    return tabs
      .filter((t) => t.id !== activeId)
      .sort((a, b) => b.lastActiveAt - a.lastActiveAt)
      .slice(0, 6)
      .map(tabResult);
  }

  // A site keyword: the site's search first, then pages on that site that match, then the engine's ideas.
  if (scope?.kind === 'keyword') {
    const k = scope.keyword;
    const onSite = (url: string) => placeKey(url)?.startsWith(k.place) ?? false;
    const intent: Result = { kind: 'open', key: 'open', title: q, detail: `Buscar en ${k.name}`, url: keywordSearchUrl(k, q), search: true };
    const pages: Result[] = [
      ...tabs.filter((t) => (textsOf(t).place?.startsWith(k.place) ?? false) && matchScore(q, textsOf(t).title, textsOf(t).short) !== null).map(tabResult),
      ...(history?.archive ?? []).filter((a) => onSite(a.url) && matchScore(q, a.title || shortUrl(a.url), shortUrl(a.url)) !== null).map(archiveResult),
      ...(history?.history ?? [])
        .filter((h) => onSite(h.url) && matchScore(q, h.title || shortUrl(h.url), shortUrl(h.url)) !== null)
        .map((h): Result => ({ kind: 'history', key: `history:${placeKey(h.url)}`, title: h.title || shortUrl(h.url), detail: shortUrl(h.url), url: h.url })),
    ];
    const seen = new Set<string>();
    const unique = pages.filter((r) => {
      const place = destinationOf(r) ?? r.key;
      if (seen.has(place)) return false;
      seen.add(place);
      return true;
    });
    return [intent, ...unique.slice(0, MAX_ROWS - 1), ...(k.engine ? suggestionRows((text) => keywordSearchUrl(k, text)) : [])];
  }

  const parsed = parseInput(q);
  let intent: Result | null = null;
  if (parsed?.kind === 'url') {
    intent = { kind: 'open', key: 'open', title: parsed.url, detail: '', url: parsed.url, search: false };
  } else if (parsed) {
    intent = { kind: 'open', key: 'open', title: q, detail: `Buscar en ${searchEngine(engine).name}`, url: searchUrl(parsed.query, engine), search: true };
  }

  // Ways to narrow: `@` lists the filters it could start; a keyword typed exactly offers its site.
  const filterOffers: Result[] =
    q.startsWith('@') && !/\s/.test(q)
      ? filtersOf(inAntidetect(state, windowId)).filter((f) => f.token.startsWith(q.toLowerCase())).map((f) => ({
          kind: 'scope',
          key: `scope:${f.token}`,
          title: f.placeholder,
          detail: f.token,
          scope: { kind: 'filter', filter: f.id },
        }))
      : [];
  const keyword = keywordFor(q);
  const keywordOffer: Result | null = keyword
    ? { kind: 'scope', key: `scope:${keyword.keyword}`, title: `Buscar en ${keyword.name}`, detail: keyword.keyword, scope: { kind: 'keyword', keyword } }
    : null;

  const choices = history?.choices ?? [];
  const learnedAt = (destination: string | null) => (destination && choices.length > 0 ? learnedPoints(choices, q, destination, now) : 0);
  const learned = (result: Result) => learnedAt(destinationOf(result));
  const scored: Scored[] = [];

  // Open tabs, in every chord. In edit mode the query starts as the current address; don't echo it.
  const claimed = new Set<string>();
  for (const t of tabs) {
    const { place, title, short } = textsOf(t);
    if (place) claimed.add(place);
    if (mode === 'edit' && t.id === activeId) continue;
    const match = matchScore(q, title, short) ?? abbreviationScore(q, title);
    if (match === null) continue;
    const result = tabResult(t);
    const recency = recencyPoints(t.lastActiveAt, now);
    const kept = t.section === 'pinned' ? KEPT_POINTS : 0;
    scored.push({
      result,
      kind: 'tab',
      // destinationOf(result), from what's worked out already.
      score: match + OPEN_TAB_POINTS + recency + kept + learnedAt(place ?? `tab:${t.id}`),
      mayLead: (prefixes(q, title) || prefixes(q, short)) && (recency >= LEADS_AT_RECENCY || kept > 0),
    });
  }

  // History: one row per place, never one that's open as a tab or that the text itself opens.
  if (intent && !intent.search) {
    const place = placeKey(intent.url);
    if (place) claimed.add(place);
  }
  // Archived tabs before history: the same page, but it comes back with its own back/forward
  // history. It ranks with the page's use, and recent archiving counts as recent use.
  const usageOf = new Map<string, number>();
  for (const h of history?.history ?? []) {
    const place = placeKey(h.url);
    if (place) usageOf.set(place, Math.max(usageOf.get(place) ?? 0, usagePoints(h.frecency)));
  }
  for (const a of history?.archive ?? []) {
    const place = placeKey(a.url);
    if (!place || claimed.has(place)) continue;
    claimed.add(place);
    const title = a.title || shortUrl(a.url);
    const match = matchScore(q, title, shortUrl(a.url));
    if (match === null) continue;
    const result = archiveResult(a);
    const usage = Math.max(usageOf.get(place) ?? 0, recencyPoints(a.archivedAt, now));
    scored.push({
      result,
      kind: 'archive',
      score: match + usage + learned(result),
      mayLead: (prefixes(q, title) || prefixes(q, shortUrl(a.url))) && usage >= LEADS_AT_USAGE,
    });
  }

  for (const h of history?.history ?? []) {
    const place = placeKey(h.url);
    if (!place || claimed.has(place)) continue;
    claimed.add(place);
    const title = h.title || shortUrl(h.url);
    const match = matchScore(q, title, shortUrl(h.url));
    if (match === null) continue;
    const result: Result = { kind: 'history', key: `history:${place}`, title, detail: shortUrl(h.url), url: h.url };
    const usage = usagePoints(h.frecency);
    scored.push({
      result,
      kind: 'history',
      score: match + usage + learned(result),
      mayLead: (prefixes(q, title) || prefixes(q, shortUrl(h.url))) && usage >= LEADS_AT_USAGE,
    });
  }

  // Other chords by name: how to switch when the sidebar is hidden.
  for (const chord of chordsFor(state, windowId)) {
    if (chord.id === win?.activeChordId) continue;
    const match = matchScore(q, chord.name) ?? abbreviationScore(q, chord.name);
    if (match === null) continue;
    const result: Result = { kind: 'chord', key: `chord:${chord.id}`, title: chord.name, chord };
    scored.push({ result, kind: 'chord', score: match + learned(result), mayLead: false });
  }

  for (const a of actionsFor(state, windowId)) {
    const match = matchScore(q, a.title, a.words) ?? abbreviationScore(q, a.title);
    if (match === null) continue;
    const result: Result = { kind: 'action', key: `action:${a.action}`, title: a.title, action: a.action };
    scored.push({ result, kind: 'action', score: match + learned(result), mayLead: false });
  }

  // Each kind keeps its best few; then everything blends, best first.
  const kept = (Object.keys(LIMIT) as (keyof typeof LIMIT)[]).flatMap((kind) =>
    scored
      .filter((s) => s.kind === kind)
      .sort((a, b) => b.score - a.score)
      .slice(0, LIMIT[kind]),
  );
  kept.sort((a, b) => b.score - a.score);

  // What leads (Return runs it): a habit for this exact text, else a well-used page the text starts.
  // A typed address leads over a page only by habit, or when it is an open tab's address exactly:
  // then Return switches to that tab rather than opening it twice. `@` text leads with its filters.
  const habitual = habit(choices, q, now);
  const typedPlace = parsed?.kind === 'url' ? placeKey(parsed.url) : null;
  const lead =
    filterOffers.length > 0
      ? undefined
      : ((habitual ? kept.find((s) => destinationOf(s.result) === habitual) : undefined) ??
        (typedPlace ? kept.find((s) => s.result.kind === 'tab' && placeKey(s.result.tab.url) === typedPlace) : kept.find((s) => s.mayLead)));
  const rest = kept.filter((s) => s !== lead).map((s) => s.result);
  const local = [...filterOffers, ...(lead ? [lead.result] : []), ...(intent ? [intent] : []), ...(keywordOffer ? [keywordOffer] : []), ...rest].slice(0, MAX_ROWS);
  // Half a filter (`@hi`) isn't a search worth suggesting for.
  return [...local, ...(parsed?.kind === 'search' && filterOffers.length === 0 ? suggestionRows((text) => searchUrl(text, engine)) : [])];
}

/** One kind of result only (`@tabs` and the rest): everything of that kind when nothing's typed, best matches otherwise. */
function filtered(
  filter: Filter,
  q: string,
  state: State,
  windowId: string,
  activeChordId: string | null,
  activeId: string | null,
  tabs: TabNode[],
  tabResult: (t: TabNode) => Result,
  history: HistorySearch | null,
  now: number,
): Result[] {
  const ranked = <T>(items: T[], match: (item: T) => number | null, extra: (item: T) => number, toResult: (item: T) => Result): Result[] =>
    items
      .map((item) => ({ item, match: q ? match(item) : 0 }))
      .filter((x): x is { item: T; match: number } => x.match !== null)
      .map((x) => ({ result: toResult(x.item), score: x.match + extra(x.item) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, FILTER_ROWS)
      .map((x) => x.result);
  const tabMatch = (t: TabNode) => matchScore(q, textsOf(t).title, textsOf(t).short) ?? abbreviationScore(q, textsOf(t).title);
  switch (filter) {
    case 'tabs':
      return ranked(
        tabs.filter((t) => t.id !== activeId),
        tabMatch,
        (t) => recencyPoints(t.lastActiveAt, now) + (q ? 0 : t.lastActiveAt / 1e12),
        tabResult,
      );
    case 'pinned':
      return ranked(
        tabs.filter((t) => t.section === 'pinned'),
        tabMatch,
        (t) => recencyPoints(t.lastActiveAt, now),
        tabResult,
      );
    case 'history': {
      const seen = new Set<string>();
      const pages = (history?.history ?? []).filter((h) => {
        const place = placeKey(h.url);
        if (!place || seen.has(place)) return false;
        seen.add(place);
        return true;
      });
      return ranked(
        pages,
        (h) => matchScore(q, h.title || shortUrl(h.url), shortUrl(h.url)),
        (h) => (q ? usagePoints(h.frecency) : h.lastVisitAt / 1e12),
        (h) => ({ kind: 'history', key: `history:${placeKey(h.url)}`, title: h.title || shortUrl(h.url), detail: shortUrl(h.url), url: h.url }),
      );
    }
    case 'archive':
      return ranked(
        history?.archive ?? [],
        (a) => matchScore(q, a.title || shortUrl(a.url), shortUrl(a.url)),
        (a) => (q ? recencyPoints(a.archivedAt, now) : a.archivedAt / 1e12),
        archiveResult,
      );
    case 'chords':
      return ranked(
        chordsFor(state, windowId).filter((c) => c.id !== activeChordId),
        (c) => matchScore(q, c.name) ?? abbreviationScore(q, c.name),
        () => 0,
        (c) => ({ kind: 'chord', key: `chord:${c.id}`, title: c.name, chord: c }),
      );
    case 'actions':
      return ranked(
        actionsFor(state, windowId),
        (a) => matchScore(q, a.title, a.words) ?? abbreviationScore(q, a.title),
        () => 0,
        (a) => ({ kind: 'action', key: `action:${a.action}`, title: a.title, action: a.action }),
      );
    case 'chats':
      // Answered by chord-data (buildResults' assistantHits), not ranked here.
      return [];
  }
}
