/**
 * Right-click menus (ARCHITECTURE.md §9): native, built from what was clicked.
 * Web pages always offer Inspect. Chord's own UI gets editing items only, plus
 * Inspect in development builds.
 */
import { cleanUrl, searchEngine, searchUrl, type ActionId, type PermissionDecision, type Platform, type SearchEngineId, type SitePermission } from '@chord/core';
import { clipboard, Menu, type BaseWindow, type ContextMenuParams, type MenuItem, type MenuItemConstructorOptions, type WebContents } from 'electron';
import { SELECTION_ASKS, type SelectionAsk } from './assistant/selection';
import { acceleratorFor } from './menu';
import { platform } from './platform';
import { openFromFrame, topIsClean, type MenuRefusal } from './menu-open';
import { proxies } from './proxy';

export type ContextMenuDeps = MenuDeps & (WebMenuDeps | { surface: 'ui' | 'reader' });

/**
 * A page's menu (a tab's, Peek's, a mini window's, a popup's): its Back, Forward and Reload go through the session's
 * gate, never the page's own (#287, #326), so a page's menu can't be made without them.
 */
interface WebMenuDeps {
  surface: 'web';
  /** Its Reload (tabs.reload: once the session is ready; one stopped before it ever loaded loads its address, #287). */
  reload(): void;
  /** Its Back and Forward (tabs.go: a load waiting for its session is dropped first, #292). */
  go(way: 'back' | 'forward'): void;
  /** Whether its page is a sandboxed popup's (#601's mark on its tab, or its floating page's: #606), pending included. */
  marked(): boolean;
  /** A link the menu couldn't open (#606, route 6): said where the page is. */
  refused(why: MenuRefusal): void;
  /** A link in a frame whose scripts don't run (#613 r1): a tab with the strictest mark, never a fresh page. */
  scriptless(url: string, background: boolean): void;
}

interface MenuDeps {
  /** `web` for pages, `ui` for Chord's shell and command bar, `reader` for a reader view (its article's links and text). */
  surface: 'web' | 'ui' | 'reader';
  /** Offer Inspect (always for pages; development builds only for Chord's UI). */
  inspect: boolean;
  /**
   * How Inspect opens developer tools on the element at a point: a tab's page
   * opens Chord's own, docked or in their window (DESIGN.md §7.16); any
   * other page's, a window of their own in Chord's DevTools session. Without
   * it, a web page offers none, and Chord's UI opens Electron's own popped out.
   */
  inspectElement?(x: number, y: number): void;
  /** The engine for "Search … for" on selected text. */
  searchEngine(): SearchEngineId;
  /** Whether copied links lose their trackers (Settings → General). */
  cleanLinks?(): boolean;
  openTab(url: string, background: boolean): void;
  /** "Open link in Peek" (DESIGN.md §8.5): offered while the page is a tab shown in a window. */
  peek?: { available(): boolean; open(url: string, at: { x: number; y: number }): void };
  /** The window showing this contents, and the view's offset in it, to place the menu where the click was. */
  placement(): { window: BaseWindow; x: number; y: number } | undefined;
  /** Back, Forward or Reload chosen here: about to move the page (an agent's tab: you take it over, S18 M2e-1). */
  navigates?(going: 'back' | 'forward' | 'reload'): void;
  /** Items extensions added for what was clicked (ARCHITECTURE.md §12). */
  extensionItems?(params: ContextMenuParams): MenuItem[];
  /**
   * "Block ads on this site" (ARCHITECTURE.md §9): whether blocking is on for
   * the page (null leaves the item out: blocking is off, or it isn't a web
   * page), and turning it off or on again.
   */
  adBlocking?: { on(url: string): boolean | null; set(url: string, on: boolean): void };
  /** "Take a screenshot" (DESIGN.md §7.12), for a page a window shows. */
  screenshot?(): void;
  /** "Preguntar a Mandy" on selected text: offered while the assistant is on in the page's window. */
  assistant?: { available(): boolean; ask(kind: SelectionAsk, text: string): void };
  /** Effects (DESIGN.md §7.15), for the tab in front: the card, and the picker that hides an element. */
  effects?: { available(): boolean; open(): void; hide(): void };
  /** "Site permissions" submenu for an http(s) page: toggle any permission or open Settings. */
  sitePermissions?: {
    forUrl(url: string): { origin: string; decisions: Partial<Record<SitePermission, PermissionDecision>> } | null;
    set(origin: string, permission: SitePermission, decision: PermissionDecision | null): void;
    openSettings?(): void;
  };
}

const MENU_PERMISSIONS: readonly { id: SitePermission; label: string }[] = [
  { id: 'window-management', label: 'Gestión de ventanas' },
  { id: 'notifications', label: 'Notificaciones' },
  { id: 'clipboard-read', label: 'Portapapeles' },
  { id: 'camera', label: 'Cámara' },
  { id: 'microphone', label: 'Micrófono' },
  { id: 'location', label: 'Ubicación' },
];

/** Native menu items for toggling an origin's site permissions (shared by the page menu and mini windows). */
export function sitePermissionMenuItems(
  origin: string,
  decisions: Partial<Record<SitePermission, PermissionDecision>>,
  set: (permission: SitePermission, decision: PermissionDecision | null) => void,
  openSettings?: () => void,
): MenuItemConstructorOptions[] {
  return [
    ...MENU_PERMISSIONS.map(({ id, label }) => ({
      label,
      type: 'checkbox' as const,
      checked: decisions[id] === 'allow',
      click: () => set(id, decisions[id] === 'allow' ? null : 'allow'),
    })),
    ...(openSettings ? [{ type: 'separator' as const }, { label: 'Ajustes del sitio…', click: openSettings }] : []),
  ];
}

type Item = MenuItemConstructorOptions | MenuItem;

const MAX_SEARCH_PREVIEW = 32;

function preview(text: string): string {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine.length > MAX_SEARCH_PREVIEW ? `${oneLine.slice(0, MAX_SEARCH_PREVIEW)}…` : oneLine;
}

const accel = (id: ActionId, p: Platform = platform) => acceleratorFor(id, p);

function buildContextMenu(contents: WebContents, params: ContextMenuParams, deps: ContextMenuDeps): Item[] {
  const items: Item[] = [];
  const section = (...entries: Item[]) => {
    if (entries.length === 0) return;
    if (items.length > 0) items.push({ type: 'separator' });
    items.push(...entries);
  };
  const history = contents.navigationHistory;
  const web = deps.surface === 'web';
  const isWebLink = deps.surface !== 'ui' && /^https?:/i.test(params.linkURL);
  // A page's link opens as a fresh tab only from a top frame whose page said it isn't sandboxed, in a tab that isn't a
  // sandboxed popup's (#606, route 6). Otherwise from its frame, as its own popup, keeping the limits its site set.
  const fresh = !web || (Boolean(params.frame) && params.frame?.parent === null && !deps.marked() && topIsClean(contents, params.pageURL));
  const openLink = (url: string, background: boolean) => {
    if (fresh || deps.surface !== 'web') return deps.openTab(url, background);
    void openFromFrame(contents, params.frame, params.frameURL || params.pageURL, url, background, deps.refused, deps.scriptless);
  };

  // Spelling first, where the user is looking.
  if (params.misspelledWord) {
    section(...params.dictionarySuggestions.slice(0, 5).map((word) => ({ label: word, click: () => contents.replaceMisspelling(word) })), {
      label: 'Agregar al diccionario',
      click: () => contents.session.addWordToSpellCheckerDictionary(params.misspelledWord),
    });
  }

  if (isWebLink) {
    section(
      { label: 'Abrir enlace en una pestaña nueva', click: () => openLink(params.linkURL, false) },
      { label: 'Abrir enlace en segundo plano', click: () => openLink(params.linkURL, true) },
      // Peek's page is a fresh one: never for a link it couldn't open so (#606, B2).
      ...(fresh && deps.peek?.available() ? [{ label: 'Abrir enlace en Vistazo', click: () => deps.peek!.open(params.linkURL, { x: params.x, y: params.y }) }] : []),
      { label: 'Copiar dirección del enlace', click: () => clipboard.writeText(deps.cleanLinks?.() ? cleanUrl(params.linkURL) : params.linkURL) },
    );
  }

  if (web && params.mediaType === 'image' && params.srcURL) {
    section(
      // As a link (#606, SF10): from its frame when a fresh tab would drop its limits.
      { label: 'Abrir imagen en una pestaña nueva', click: () => openLink(params.srcURL, false) },
      { label: 'Copiar imagen', click: () => contents.copyImageAt(params.x, params.y) },
      { label: 'Copiar dirección de la imagen', click: () => clipboard.writeText(params.srcURL) },
      // A download started from main bypasses the session's requests (#331): never while its proxy is failing.
      // Asked again when it's chosen: the proxy may have begun failing, or being set, since the menu opened (Neon's SF2-r2).
      {
        label: 'Guardar imagen como…',
        enabled: !proxies.holding(contents.session),
        click: () => {
          if (!contents.isDestroyed() && !proxies.holding(contents.session)) contents.downloadURL(params.srcURL);
        },
      },
    );
  }

  if (params.isEditable) {
    const f = params.editFlags;
    section(
      { label: 'Deshacer', role: 'undo', enabled: f.canUndo },
      { label: 'Rehacer', role: 'redo', enabled: f.canRedo },
      { type: 'separator' },
      { label: 'Cortar', role: 'cut', enabled: f.canCut },
      { label: 'Copiar', role: 'copy', enabled: f.canCopy },
      { label: 'Pegar', role: 'paste', enabled: f.canPaste },
      { label: 'Pegar como texto sin formato', role: 'pasteAndMatchStyle', enabled: f.canPaste },
      { label: 'Seleccionar todo', role: 'selectAll', enabled: f.canSelectAll },
    );
  } else if (params.selectionText.trim()) {
    section(
      { label: 'Copiar', role: 'copy' },
      {
        label: `Buscar “${preview(params.selectionText)}” en ${searchEngine(deps.searchEngine()).name}`,
        click: () => deps.openTab(searchUrl(params.selectionText.trim(), deps.searchEngine()), false),
      },
      ...(web && deps.assistant?.available()
        ? [
            {
              label: 'Preguntar a Mandy',
              submenu: SELECTION_ASKS.map(({ kind, label }) => ({ label, click: () => deps.assistant!.ask(kind, params.selectionText) })),
            },
          ]
        : []),
    );
  }

  if (deps.surface === 'web' && !isWebLink && params.mediaType === 'none' && !params.isEditable && !params.selectionText.trim()) {
    const blocking = deps.adBlocking?.on(params.pageURL) ?? null;
    const effects = deps.effects?.available() ? deps.effects : null;
    const sitePerms = deps.sitePermissions?.forUrl(params.pageURL) ?? null;
    section(
      {
        label: 'Atrás',
        enabled: history.canGoBack(),
        click: () => {
          deps.navigates?.('back');
          deps.go('back');
        },
      },
      {
        label: 'Adelante',
        enabled: history.canGoForward(),
        click: () => {
          deps.navigates?.('forward');
          deps.go('forward');
        },
      },
      {
        label: 'Recargar',
        accelerator: accel('nav.reload'),
        click: () => {
          deps.navigates?.('reload');
          deps.reload();
        },
      },
      { type: 'separator' },
      { label: 'Imprimir…', accelerator: accel('page.print'), click: () => contents.print() },
      ...(deps.screenshot ? [{ label: 'Hacer una captura de pantalla', accelerator: accel('page.screenshot'), click: () => deps.screenshot?.() }] : []),
      { label: 'Ver código fuente de la página', accelerator: accel('page.viewSource'), click: () => deps.openTab(`view-source:${params.pageURL}`, false) },
      ...(effects
        ? [
            { type: 'separator' as const },
            { label: 'Efectos para este sitio…', accelerator: accel('effects.open'), click: () => effects.open() },
            { label: 'Ocultar un elemento…', accelerator: accel('effects.hide'), click: () => effects.hide() },
          ]
        : []),
      ...(blocking === null
        ? []
        : [
            { type: 'separator' as const },
            { label: 'Bloquear anuncios en este sitio', type: 'checkbox' as const, checked: blocking, click: () => deps.adBlocking!.set(params.pageURL, !blocking) },
          ]),
      ...(sitePerms
        ? [
            ...(blocking === null ? [{ type: 'separator' as const }] : []),
            {
              label: 'Permisos del sitio',
              submenu: sitePermissionMenuItems(
                sitePerms.origin,
                sitePerms.decisions,
                (permission, decision) => deps.sitePermissions!.set(sitePerms.origin, permission, decision),
                deps.sitePermissions?.openSettings,
              ),
            },
          ]
        : []),
    );
  }

  // Extensions' own items, as Chrome places them: after the page's, before Inspect.
  if (web) section(...(deps.extensionItems?.(params) ?? []));

  if (deps.inspect) {
    section({
      label: web ? 'Inspeccionar' : 'Inspeccionar interfaz de Mandy',
      ...(web ? { accelerator: accel('app.devtools') } : {}),
      click: () => {
        if (deps.inspectElement) return deps.inspectElement(params.x, params.y);
        // A web page's DevTools load in Chord's DevTools session, never the page's own: its caller opens them (inspectElement).
        if (web) return;
        // Chord's UI views fill the window, so docked devtools would have nowhere to go.
        if (!contents.isDevToolsOpened()) contents.openDevTools({ mode: 'detach' });
        contents.inspectElement(params.x, params.y);
        if (contents.isDevToolsOpened()) contents.devToolsWebContents?.focus();
      },
    });
  }
  return items;
}

/**
 * End-to-end tests only (index.ts sets it behind CHORD_E2E_HOOKS): sees each
 * menu's labels instead of a native menu opening on the screen.
 */
/** A menu item as tests see it: its label, and what choosing it does. */
export interface ObservedItem {
  label: string;
  choose(): void;
}

let observeForTests: ((contents: WebContents, items: ObservedItem[]) => void) | null = null;
export function observeContextMenusForTests(observer: (contents: WebContents, items: ObservedItem[]) => void): void {
  observeForTests = observer;
}

export function attachContextMenu(contents: WebContents, deps: ContextMenuDeps): void {
  contents.on('context-menu', (_event, params) => {
    const items = buildContextMenu(contents, params, deps);
    if (items.length === 0) return;
    if (observeForTests) {
      const flat: ObservedItem[] = [];
      for (const item of items) {
        if (item.type === 'separator') continue;
        flat.push({ label: item.label ?? '', choose: () => (item.click as (() => void) | undefined)?.() });
        if (Array.isArray(item.submenu)) {
          for (const sub of item.submenu) {
            if (sub.type === 'separator') continue;
            flat.push({ label: `${item.label ?? ''} › ${sub.label ?? ''}`, choose: () => (sub.click as (() => void) | undefined)?.() });
          }
        }
      }
      observeForTests(contents, flat);
      return;
    }
    // At the click (or the focused element, from the keyboard), not wherever the pointer is.
    const place = deps.placement();
    Menu.buildFromTemplate(items).popup({
      ...(place ? { window: place.window, x: Math.round(place.x + params.x), y: Math.round(place.y + params.y) } : {}),
      frame: params.frame ?? undefined,
      sourceType: params.menuSourceType,
    });
  });
}
