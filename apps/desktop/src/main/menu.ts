/**
 * Chord's menus (DESIGN.md §14): the macOS menu bar, the options menu behind
 * the ⋯ button on Windows/Linux, and the tab-row menu. Built from the shortcut
 * registry, so the keys shown are always the keys that work.
 *
 * The application menu is also how page-first shortcuts reach Chord: the page
 * sees the key first and only unhandled keys fall through to menu
 * accelerators (spike S8). Reserved keys never get that far; keyboard.ts
 * catches them in `before-input-event` and stops them there.
 */
import { keysFor, shortcutById, SHORTCUTS, type ActionId, type Platform } from '@chord/core';
import { Menu, shell, type BaseWindow, type MenuItemConstructorOptions } from 'electron';
import { platform } from './platform';
import { shortcutOverrides } from './shortcut-overrides';

const ACCELERATOR_PARTS: Record<string, string> = {
  Mod: 'CmdOrCtrl',
  // The Windows or Super key (Electron's name for it).
  Meta: 'Super',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  Escape: 'Esc',
};

const toAccelerator = (keys: string) =>
  keys
    .split('+')
    .map((part) => ACCELERATOR_PARTS[part] ?? part)
    .join('+');

/** Every key combination for an action (with your changes), as Electron accelerators (first is the primary). */
export function acceleratorsFor(id: ActionId, p: Platform = platform): string[] {
  const shortcut = shortcutById(id);
  return shortcut ? keysFor(shortcut, p, shortcutOverrides()).map(toAccelerator) : [];
}

/** The primary key combination for an action, as an Electron accelerator. */
export function acceleratorFor(id: ActionId, p: Platform = platform): string | undefined {
  return acceleratorsFor(id, p)[0];
}

const ISSUES_URL = 'https://github.com/FaidersAltamar/mandy-descargas/issues/new';

/** Page-first actions Chord can't do yet: they get no key here, so the page keeps it. */
export const NOT_BUILT: ReadonlySet<ActionId> = new Set(['nav.stop', 'page.save', 'app.downloads']);

/** The options menu's width at 100% scale on Windows 11, measured from a capture; used to right-align it. */
export const OPTIONS_MENU_WIDTH = 230;

/** `presenting`: presenting mode is on, so its item is checked (the menu is built again when it changes). */
export function buildAppMenu(run: (action: ActionId, window?: BaseWindow) => void, presenting = false): Menu {
  const used: ActionId[] = [];
  const item = (label: string, action: ActionId): MenuItemConstructorOptions => {
    used.push(action);
    const accelerator = acceleratorFor(action);
    return { label, ...(accelerator ? { accelerator } : {}), click: (_item, window) => run(action, window) };
  };
  const presentingItem = (label: string): MenuItemConstructorOptions => ({ ...item(label, 'view.presenting'), type: 'checkbox', checked: presenting });
  /** Secondary keys (⌘← for Back, F5 for Reload…) work too, from items nobody sees. */
  const alternates = (): MenuItemConstructorOptions[] =>
    used.flatMap((action) =>
      acceleratorsFor(action)
        .slice(1)
        .map((accelerator): MenuItemConstructorOptions => ({ label: action, accelerator, visible: false, click: (_item, window) => run(action, window) })),
    );
  /**
   * Page-first actions with keys but no item of their own (Show or hide the assistant,
   * History, and any key you give an action in Settings): hidden items keep
   * their keys live, since this menu is the only way page-first keys reach Chord.
   */
  const unlisted = (): MenuItemConstructorOptions[] =>
    SHORTCUTS.filter((sc) => sc.kind === 'page-first' && !used.includes(sc.id) && !NOT_BUILT.has(sc.id)).flatMap((sc) =>
      acceleratorsFor(sc.id).map((accelerator): MenuItemConstructorOptions => ({ label: sc.id, accelerator, visible: false, click: (_item, window) => run(sc.id, window) })),
    );
  const help: MenuItemConstructorOptions = { label: 'Reportar un problema…', click: () => void shell.openExternal(ISSUES_URL) };

  if (platform === 'darwin') {
    const tabMenu: MenuItemConstructorOptions[] = [
      item('Editar dirección', 'address.edit'),
      item('Copiar dirección de la página', 'address.copy'),
      item('Copiar como enlace Markdown', 'address.copyMarkdown'),
      item('Abrir en el teléfono…', 'page.qr'),
      { type: 'separator' },
      item('Escuchar esta página', 'page.listen'),
      item('Traducir esta página', 'page.translate'),
      item('Señalar algo para el asistente', 'page.point'),
      item('Avisarme cuando cambie esta página', 'page.watch'),
      item('Crear una carpeta viva con esta página', 'folder.live'),
      item('Instalar este sitio como app…', 'page.installApp'),
      { type: 'separator' },
      item('Ver todas las pestañas', 'tabs.all'),
      item('Limpiar las pestañas olvidadas', 'today.tidy'),
      { type: 'separator' },
      item('Atrás', 'nav.back'),
      item('Adelante', 'nav.forward'),
      { type: 'separator' },
      item('Pestaña siguiente', 'tab.next'),
      item('Pestaña anterior', 'tab.previous'),
      { type: 'separator' },
      item('Fijar o dejar de fijar pestaña', 'tab.pin'),
      item('Silenciar o reactivar sonido de la pestaña', 'tab.mute'),
    ];
    const template: MenuItemConstructorOptions[] = [
      {
        label: 'Mandy',
        submenu: [
          { role: 'about', label: 'Acerca de Mandy' },
          { type: 'separator' },
          item('Ajustes…', 'app.settings'),
          item('Atajos de teclado', 'app.shortcuts'),
          { type: 'separator' },
          { role: 'services', label: 'Servicios' },
          { type: 'separator' },
          { role: 'hide', label: 'Ocultar Mandy' },
          { role: 'hideOthers', label: 'Ocultar otros' },
          { role: 'unhide', label: 'Mostrar todo' },
          { type: 'separator' },
          { role: 'quit', label: 'Salir de Mandy' },
        ],
      },
      {
        label: 'Archivo',
        submenu: [
          item('Nueva pestaña', 'tab.new'),
          item('Nueva ventana', 'window.new'),
          item('Nueva ventana privada', 'window.newPrivate'),
          item('Reabrir pestaña cerrada', 'tab.reopen'),
          { type: 'separator' },
          item('Inicio', 'app.home'),
          item('Actividad de agentes', 'app.agentActivity'),
          item('Tareas programadas', 'app.scheduledTasks'),
          item('Tienda de extensiones', 'app.extensionStore'),
          { type: 'separator' },
          item('Cerrar pestaña', 'tab.close'),
          item('Cerrar ventana', 'window.close'),
          { type: 'separator' },
          item('Hacer una captura de pantalla', 'page.screenshot'),
          item('Imprimir…', 'page.print'),
          { type: 'separator' },
          item('Exportar fijadas y favoritos como marcadores…', 'data.exportBookmarks'),
        ],
      },
      {
        label: 'Edición',
        submenu: [
          { role: 'undo', label: 'Deshacer' },
          { role: 'redo', label: 'Rehacer' },
          { type: 'separator' },
          { role: 'cut', label: 'Cortar' },
          { role: 'copy', label: 'Copiar' },
          { role: 'paste', label: 'Pegar' },
          { role: 'pasteAndMatchStyle', label: 'Pegar con el mismo estilo' },
          { role: 'selectAll', label: 'Seleccionar todo' },
          { type: 'separator' },
          item('Buscar…', 'view.find'),
          item('Buscar siguiente', 'view.findNext'),
          item('Buscar anterior', 'view.findPrevious'),
        ],
      },
      {
        label: 'Visualización',
        submenu: [
          item('Mostrar u ocultar barra lateral', 'view.toggleSidebar'),
          presentingItem('Modo presentación'),
          item('Activar o desactivar vista de lectura', 'view.reader'),
          { type: 'separator' },
          item('Efectos para este sitio…', 'effects.open'),
          item('Efectos en este sitio: original o con efectos', 'effects.site'),
          item('Efectos en todas partes: original o con efectos', 'effects.everywhere'),
          item('Ocultar un elemento…', 'effects.hide'),
          { type: 'separator' },
          item('Recargar', 'nav.reload'),
          item('Recargar sin usar la caché', 'nav.hardReload'),
          { type: 'separator' },
          item('Tamaño real', 'view.zoomReset'),
          item('Acercar', 'view.zoomIn'),
          item('Alejar', 'view.zoomOut'),
          { type: 'separator' },
          item('Activar o desactivar pantalla completa', 'view.fullscreen'),
        ],
      },
      { label: 'Pestaña', submenu: tabMenu },
      {
        label: 'Desarrollo',
        submenu: [item('Herramientas para desarrolladores', 'app.devtools'), item('Modo desarrollador…', 'page.dev'), item('Ver código fuente de la página', 'page.viewSource')],
      },
      {
        role: 'windowMenu',
        label: 'Ventana',
        submenu: [{ role: 'minimize', label: 'Minimizar' }, { role: 'zoom', label: 'Zoom' }, { type: 'separator' }, { role: 'front', label: 'Traer todo al frente' }],
      },
      { role: 'help', label: 'Ayuda', submenu: [help] },
    ];
    // Hidden items in a visible menu: `acceleratorWorksWhenHidden` (default true) keeps their keys live.
    tabMenu.push(...alternates(), ...unlisted());
    return Menu.buildFromTemplate(template);
  }

  // Windows/Linux: the ⋯ options menu, also installed as the application menu
  // (never shown as a bar) so its accelerators work.
  const template: MenuItemConstructorOptions[] = [
    item('Nueva pestaña', 'tab.new'),
    item('Nueva ventana', 'window.new'),
    item('Nueva ventana privada', 'window.newPrivate'),
    item('Reabrir pestaña cerrada', 'tab.reopen'),
    { type: 'separator' },
    item('Mostrar u ocultar barra lateral', 'view.toggleSidebar'),
    presentingItem('Modo presentación'),
    item('Editar dirección', 'address.edit'),
    item('Copiar dirección de la página', 'address.copy'),
    item('Abrir en el teléfono…', 'page.qr'),
    item('Escuchar esta página', 'page.listen'),
    item('Traducir esta página', 'page.translate'),
    item('Señalar algo para el asistente', 'page.point'),
    item('Avisarme cuando cambie esta página', 'page.watch'),
    item('Fijar o dejar de fijar pestaña', 'tab.pin'),
    { type: 'separator' },
    {
      label: 'Zoom',
      submenu: [item('Acercar', 'view.zoomIn'), item('Alejar', 'view.zoomOut'), item('Tamaño real', 'view.zoomReset')],
    },
    item('Buscar en la página…', 'view.find'),
    item('Hacer una captura de pantalla', 'page.screenshot'),
    item('Vista de lectura', 'view.reader'),
    {
      label: 'Efectos',
      submenu: [
        item('Efectos para este sitio…', 'effects.open'),
        item('Original o con efectos en este sitio', 'effects.site'),
        item('Original o con efectos en todas partes', 'effects.everywhere'),
        item('Ocultar un elemento…', 'effects.hide'),
      ],
    },
    item('Pantalla completa', 'view.fullscreen'),
    item('Imprimir…', 'page.print'),
    { type: 'separator' },
    {
      label: 'Más herramientas',
      submenu: [
        item('Herramientas para desarrolladores', 'app.devtools'),
        item('Ver código fuente de la página', 'page.viewSource'),
        item('Copiar como enlace Markdown', 'address.copyMarkdown'),
        { type: 'separator' },
        item('Atrás', 'nav.back'),
        item('Adelante', 'nav.forward'),
        item('Recargar', 'nav.reload'),
        item('Recargar sin usar la caché', 'nav.hardReload'),
        item('Pestaña siguiente', 'tab.next'),
        item('Pestaña anterior', 'tab.previous'),
        item('Buscar siguiente', 'view.findNext'),
        item('Buscar anterior', 'view.findPrevious'),
      ],
    },
    { type: 'separator' },
    item('Ajustes', 'app.settings'),
    item('Atajos de teclado', 'app.shortcuts'),
    help,
    { type: 'separator' },
    item('Cerrar ventana', 'window.close'),
    ...(platform === 'linux' ? [item('Salir de Mandy', 'app.quit')] : []),
  ];
  template.push(...alternates(), ...unlisted());
  return Menu.buildFromTemplate(template);
}

export interface ChordMenuActions {
  rename(): void;
  changeIcon(): void;
  editColors(): void;
  /** Whether the chord keeps its own sign-ins (a profile of its own); null when that can't be changed (an antidetect space's). */
  separateSignIns: boolean | null;
  toggleSeparateSignIns(): void;
  /** Its own proxy in a few words (core's proxyLabel); null when it uses the proxy for every chord. */
  ownProxy: string | null;
  sameProxyAsAll(): void;
  /** Settings → Privacy → Proxy, with this chord's own open. */
  editProxy(): void;
  /** Null when this is the only chord, which can't be deleted. */
  delete: (() => void) | null;
}

/** Right-click on a chord in the switcher. */
export function buildChordMenu(a: ChordMenuActions): Menu {
  return Menu.buildFromTemplate([
    { label: 'Cambiar nombre', click: a.rename },
    { label: 'Cambiar icono…', click: a.changeIcon },
    { label: 'Editar colores…', click: a.editColors },
    { type: 'separator' },
    ...(a.separateSignIns === null ? [] : [{ label: 'Mantener inicios de sesión separados', type: 'checkbox' as const, checked: a.separateSignIns, click: a.toggleSeparateSignIns }]),
    // Its own proxy is chosen in Settings, which says first what it means for a chord sharing sign-ins.
    {
      label: 'Proxy',
      submenu: [
        { label: 'El mismo que todos los espacios', type: 'radio', checked: a.ownProxy === null, click: a.sameProxyAsAll },
        { label: a.ownProxy ? `Uno propio: ${a.ownProxy}…` : 'Uno propio…', type: 'radio', checked: a.ownProxy !== null, click: a.editProxy },
      ],
    },
    { type: 'separator' },
    { label: 'Eliminar espacio', enabled: a.delete !== null, click: () => a.delete?.() },
  ]);
}

/** The folders a row can go in, and out of the one it's in (null when it isn't in one). */
export interface FolderMoves {
  /** In the sidebar's order; `depth` is how deep the folder is. */
  folders: { id: string; title: string; depth: number }[];
  moveInto(folderId: string): void;
  moveOut: (() => void) | null;
}

/** What dragging the row to a folder does, for whoever doesn't drag. */
function folderItems(a: FolderMoves): MenuItemConstructorOptions[] {
  return [
    ...(a.folders.length > 0
      ? [{ label: 'Mover a carpeta', submenu: a.folders.map((f) => ({ label: `${'    '.repeat(f.depth)}${f.title.replaceAll('&', '&&')}`, click: () => a.moveInto(f.id) })) }]
      : []),
    ...(a.moveOut ? [{ label: 'Sacar de la carpeta', click: () => a.moveOut?.() }] : []),
  ];
}

export interface TabMenuActions {
  folderMoves: FolderMoves;
  url: string;
  pinned: boolean;
  /** False in a private window, where nothing pins. */
  canPin: boolean;
  togglePin(): void;
  copyLink(): void;
  copyMarkdown(): void;
  reload(): void;
  duplicate(): void;
  /** You muted it (the speaker on its row says so too). */
  muted: boolean;
  toggleMute(): void;
  /** The page gives itself a count (or its site's is hidden): show it on the tab or not. Null otherwise, and in private windows. */
  count: { shown: boolean; toggle(): void } | null;
  close(): void;
  /** Null when the page can't be a favorite (not a web page, or already one). */
  addFavorite: (() => void) | null;
  newFolder(): void;
  /** Show it beside the tab on screen (split view); null when it can't (it's that tab, or the split is full). */
  openInSplit: (() => void) | null;
  /** A sandboxed popup's tab (#609): it never sits in a split, so the menu offers none at all, never a dead item. */
  splitHidden?: boolean;
  /** Take it out of its split; null when it isn't in one. */
  removeFromSplit: (() => void) | null;
  /** The other chords, for "Move to"; `signInsDiffer` notes the reload. */
  moveTargets: { id: string; label: string; signInsDiffer: boolean }[];
  moveTo(chordId: string): void;
  /**
   * What the row's own buttons do, for the keyboard (Shift+F10, the menu key):
   * null when the row doesn't show them. Stop sharing is "this tab" when a
   * page is sharing the tab itself.
   */
  stopSharing: { label: string; click(): void } | null;
  backToPinned: (() => void) | null;
  /** Sharing it with an outside agent (S18 M1e), or null when there's none to share with. */
  agentShare: AgentShareMenu | null;
  shareWithAgent(agentId?: string): void;
  /** Reader view: offered while the page reads as an article (`on` while it shows in reader view), else null. */
  reader: { on: boolean } | null;
  toggleReader(): void;
}

/** The tab menu's sharing item (mocks/agents-s18-m1.html §3): stop sharing, or share with the one agent, or choose. */
export type AgentShareMenu = { sharedWith: string } | { agents: { id: string; name: string }[] };

function agentShareItems(a: TabMenuActions): MenuItemConstructorOptions[] {
  const share = a.agentShare;
  if (!share) return [];
  // No key (owner, 2026-11-21): the menu and the command bar only.
  if ('sharedWith' in share) return [{ label: `Dejar de compartir con ${share.sharedWith}`, click: () => a.shareWithAgent() }];
  if (share.agents.length === 0) return [];
  if (share.agents.length === 1) return [{ label: `Compartir con ${share.agents[0]!.name}`, click: () => a.shareWithAgent(share.agents[0]!.id) }];
  return [{ label: 'Compartir con', submenu: share.agents.map((agent) => ({ label: agent.name, click: () => a.shareWithAgent(agent.id) })) }];
}

/** Right-click on a tab row in the sidebar. */
export function buildTabMenu(a: TabMenuActions): Menu {
  const sharing = agentShareItems(a);
  const web = /^https?:/i.test(a.url);
  const moveTo: MenuItemConstructorOptions[] = a.moveTargets.map((c) => ({
    label: c.signInsDiffer ? `${c.label} (otros inicios de sesión)` : c.label,
    click: () => a.moveTo(c.id),
  }));
  const rowButtons: MenuItemConstructorOptions[] = [
    ...(a.stopSharing ? [{ label: a.stopSharing.label, click: a.stopSharing.click }] : []),
    ...(a.backToPinned ? [{ label: 'Volver a la página fijada', click: () => a.backToPinned?.() }] : []),
  ];
  return Menu.buildFromTemplate([
    ...(rowButtons.length > 0 ? [...rowButtons, { type: 'separator' as const }] : []),
    { label: 'Copiar enlace', enabled: web, click: a.copyLink },
    { label: 'Copiar como enlace Markdown', enabled: web, click: a.copyMarkdown },
    { type: 'separator' },
    { label: a.pinned ? 'Dejar de fijar pestaña' : 'Fijar pestaña', accelerator: acceleratorFor('tab.pin'), enabled: a.canPin, click: a.togglePin },
    { label: 'Agregar a favoritos', enabled: a.addFavorite !== null, click: () => a.addFavorite?.() },
    // A folder pins its tabs, so it goes where pinning does.
    { label: 'Nueva carpeta con la pestaña', enabled: a.canPin, click: a.newFolder },
    ...folderItems(a.folderMoves),
    { label: 'Mover a', enabled: moveTo.length > 0, submenu: moveTo.length > 0 ? moveTo : [{ label: 'No hay otros espacios', enabled: false }] },
    { type: 'separator' },
    ...(a.removeFromSplit
      ? [{ label: 'Quitar de la vista dividida', click: () => a.removeFromSplit?.() }, { type: 'separator' as const }]
      : a.splitHidden
        ? []
        : [{ label: 'Abrir en vista dividida', enabled: a.openInSplit !== null, click: () => a.openInSplit?.() }, { type: 'separator' as const }]),
    { label: 'Recargar', click: a.reload },
    ...(a.reader
      ? [{ label: a.reader.on ? 'Salir de la vista de lectura' : 'Mostrar en vista de lectura', accelerator: acceleratorFor('view.reader'), click: a.toggleReader }]
      : []),
    { label: 'Duplicar', click: a.duplicate },
    // Kept with the tab: a muted page stays silent after sleeping and restarts.
    { label: a.muted ? 'Reactivar sonido de la pestaña' : 'Silenciar pestaña', accelerator: acceleratorFor('tab.mute'), enabled: web, click: a.toggleMute },
    // For a site whose count isn't wanted (an inbox's unread mail): kept for the site, listed in Settings → General.
    ...(a.count ? [{ label: 'Mostrar contador en la pestaña', type: 'checkbox' as const, checked: a.count.shown, click: a.count.toggle }] : []),
    ...(sharing.length > 0 ? [{ type: 'separator' as const }, ...sharing] : []),
    { type: 'separator' },
    { label: a.pinned ? 'Cerrar (sigue fijada)' : 'Cerrar pestaña', accelerator: acceleratorFor('tab.close'), click: a.close },
  ]);
}

/**
 * Right-click on an outside agent's tab row (S18 M2e-1): only what you may do to an agent's tab. Reload is you taking
 * the tab over (the agent pauses there); Close tells the agent the tab is gone.
 */
export function buildAgentTabMenu(a: { url: string; copyLink(): void; reload(): void; close(): void }): Menu {
  return Menu.buildFromTemplate([
    { label: 'Copiar enlace', enabled: /^https?:/i.test(a.url), click: a.copyLink },
    { type: 'separator' },
    { label: 'Recargar', click: a.reload },
    { type: 'separator' },
    { label: 'Cerrar pestaña', accelerator: acceleratorFor('tab.close'), click: a.close },
  ]);
}

/** Right-click on a folder row. */
export function buildFolderMenu(a: { collapsed: boolean; toggle(): void; rename(): void; newTabInside(): void; newFolderInside(): void; folderMoves: FolderMoves; delete(): void }): Menu {
  return Menu.buildFromTemplate([
    { label: a.collapsed ? 'Abrir carpeta' : 'Cerrar carpeta', click: a.toggle },
    { label: 'Cambiar nombre', click: a.rename },
    { type: 'separator' },
    { label: 'Nueva pestaña dentro', click: a.newTabInside },
    { label: 'Nueva carpeta dentro', click: a.newFolderInside },
    ...folderItems(a.folderMoves),
    { type: 'separator' },
    { label: 'Eliminar carpeta', click: a.delete },
  ]);
}

/** Right-click on a split's row in the sidebar. */
export function buildSplitMenu(a: { pinned: boolean; canPin: boolean; togglePin(): void; folderMoves: FolderMoves; separate(): void; close(): void }): Menu {
  return Menu.buildFromTemplate([
    { label: 'Separar pestañas', accelerator: acceleratorFor('split.separate'), click: a.separate },
    { label: a.pinned ? 'Dejar de fijar vista dividida' : 'Fijar vista dividida', enabled: a.canPin, click: a.togglePin },
    ...folderItems(a.folderMoves),
    { type: 'separator' },
    { label: a.pinned ? 'Cerrar pestañas (siguen fijadas)' : 'Cerrar vista dividida', click: a.close },
  ]);
}

/** Right-click on a favorite: where it shows (this chord only, or every chord), and Remove. */
export function buildFavoriteMenu(a: { chordName: string; everyChord: boolean; onlyHere(): void; inEveryChord(): void; remove(): void }): Menu {
  return Menu.buildFromTemplate([
    { label: `Solo en ${a.chordName}`, type: 'radio', checked: !a.everyChord, click: a.onlyHere },
    { label: 'En todos los espacios', type: 'radio', checked: a.everyChord, click: a.inEveryChord },
    { type: 'separator' },
    { label: 'Quitar de favoritos', click: a.remove },
  ]);
}
