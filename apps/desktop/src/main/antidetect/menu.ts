/**
 * The antidetect version's menus: the application's, ⋮, a profile's and a tab's. None has anything of the normal
 * version's, nor the other way round (menu.ts); the keys are the same shortcuts, but for those it doesn't have.
 */
import { LITE, NORMAL_ONLY, SHORTCUTS, type ActionId } from '@chord/core';
import { Menu, type BaseWindow, type MenuItemConstructorOptions } from 'electron';
import type { PanelMenuItem } from '@chord/ipc';
import { acceleratorsFor, NOT_BUILT } from '../menu';
import { platform } from '../platform';

type Item = MenuItemConstructorOptions;
const LINE: Item = { type: 'separator' };

export interface AntidetectMenuHost {
  run(action: ActionId, window?: BaseWindow): void;
  /** One of the version's own pages, in the window. */
  settings(view: string): void;
  /** The open profile's own, `info`, `proxy`…; */
  profile(page: string): void;
  downloads(): void;
  favoritesBar: boolean;
  toggleFavoritesBar(): void;
  pauseAll(): void;
  /** A profile made at once; `settings`: and its settings open. */
  add(settings: boolean): void;
  /** Null: the open profile has no key. */
  copyCode: (() => void) | null;
  /** Null: the page isn't a site's. */
  siteLook: (() => void) | null;
  favoriteAll(): void;
  toNormal(): void;
}

const EDIT: Item[] = [
  { role: 'undo', label: 'Deshacer' },
  { role: 'redo', label: 'Rehacer' },
  LINE,
  { role: 'cut', label: 'Cortar' },
  { role: 'copy', label: 'Copiar' },
  { role: 'paste', label: 'Pegar' },
  { role: 'pasteAndMatchStyle', label: 'Pegar con el mismo estilo' },
  { role: 'selectAll', label: 'Seleccionar todo' },
];

function items(host: AntidetectMenuHost) {
  const used = new Set<ActionId>();
  const item = (label: string, action: ActionId): Item => {
    used.add(action);
    const [accelerator] = acceleratorsFor(action);
    return { label, ...(accelerator ? { accelerator } : {}), click: (_item, window) => host.run(action, window) };
  };
  /** Keys with no item of their own work from hidden ones: this menu is the only way page-first keys reach Mandy. */
  const hidden = (): Item[] =>
    SHORTCUTS.filter((s) => !NORMAL_ONLY.has(s.id) && !NOT_BUILT.has(s.id) && (used.has(s.id) || s.kind === 'page-first')).flatMap((s) =>
      acceleratorsFor(s.id)
        .slice(used.has(s.id) ? 1 : 0)
        .map((accelerator): Item => ({ label: s.id, accelerator, visible: false, click: (_item, window) => host.run(s.id, window) })),
    );
  const profiles: Item[] = [
    { label: 'Nuevo perfil', click: () => host.add(true) },
    { label: 'Creación rápida', click: () => host.add(false) },
    { label: 'Creación guiada', click: () => host.settings('new') },
    { label: 'Crear en masa', click: () => host.settings('bulk') },
    { label: 'Importar en masa', click: () => host.settings('import') },
    LINE,
    item('Perfil siguiente', 'chord.next'),
    item('Perfil anterior', 'chord.previous'),
    LINE,
    { label: 'Configurar perfil', click: () => host.profile('info') },
    { label: 'Conexión y proxy', click: () => host.profile('proxy') },
    { label: 'Gestionar cookies', click: () => host.profile('cookies') },
    { label: 'Historial de navegación', click: () => host.profile('history') },
    { label: 'Copiar código 2FA', enabled: host.copyCode !== null, click: () => host.copyCode?.() },
    LINE,
    { label: 'Pausar todos los perfiles', click: () => host.pauseAll() },
    LINE,
    { label: 'Gestionar proxies', click: () => host.settings('proxies') },
    { label: 'Historial de actividad', click: () => host.settings('activity') },
    { label: 'Estados de perfil', click: () => host.settings('states') },
    { label: 'Recientemente eliminado', click: () => host.settings('deleted') },
  ];
  const favorites: Item = { label: 'Barra de favoritos', type: 'checkbox', checked: host.favoritesBar, click: () => host.toggleFavoritesBar() };
  const zoom = [item('Acercar', 'view.zoomIn'), item('Alejar', 'view.zoomOut'), item('Tamaño real', 'view.zoomReset')];
  const normal: Item = { label: 'Ir a la versión normal', visible: !LITE, click: () => host.toNormal() };
  return { item, hidden, profiles, favorites, zoom, normal };
}

/** The ⋮ menu's width with its longest labels, measured on macOS 26 (Windows: as the options menu's). Any less and, by the screen's edge, macOS opens it to the left of the point. */
export const MORE_MENU_WIDTH = platform === 'darwin' ? 246 : 230;

/** ⋮, beside the address. */
export function buildMoreMenu(host: AntidetectMenuHost): Menu {
  const { item, zoom, normal } = items(host);
  return Menu.buildFromTemplate([
    item('Nueva pestaña', 'tab.new'),
    LINE,
    { label: 'Descargas', click: () => host.downloads() },
    item('Historial', 'app.history'),
    { label: host.favoritesBar ? 'Ocultar barra de favoritos' : 'Mostrar barra de favoritos', click: () => host.toggleFavoritesBar() },
    LINE,
    { label: 'Zoom', submenu: zoom },
    LINE,
    item('Imprimir', 'page.print'),
    item('Buscar texto', 'view.find'),
    item('Traducir esta página', 'page.translate'),
    { label: 'Apariencia del sitio…', enabled: host.siteLook !== null, click: () => host.siteLook?.() },
    item('Inspeccionar página', 'app.devtools'),
    LINE,
    { label: 'Editar', submenu: EDIT },
    LINE,
    { label: 'Gestionar proxies', click: () => host.settings('proxies') },
    { label: 'Historial de actividad', click: () => host.settings('activity') },
    LINE,
    { label: 'Configurar perfil', click: () => host.profile('info') },
    { label: 'Copiar código 2FA', enabled: host.copyCode !== null, click: () => host.copyCode?.() },
    LINE,
    { label: 'Configuración general', click: () => host.settings('general') },
    { label: 'Acerca de Mandy', click: () => host.settings('about') },
    LINE,
    normal,
  ]);
}

export function buildAntidetectAppMenu(host: AntidetectMenuHost): Menu {
  const { item, hidden, profiles, favorites, zoom, normal } = items(host);
  const tab: Item[] = [
    item('Pestaña siguiente', 'tab.next'),
    item('Pestaña anterior', 'tab.previous'),
    LINE,
    item('Fijar o dejar de fijar pestaña', 'tab.pin'),
    item('Silenciar o reactivar sonido de la pestaña', 'tab.mute'),
    item('Añadir a favoritos', 'tab.favorite'),
    { label: 'Añadir todas las pestañas a favoritos', click: () => host.favoriteAll() },
    LINE,
    item('Editar dirección', 'address.edit'),
    item('Copiar dirección de la página', 'address.copy'),
  ];
  const mac: Item[] =
    platform === 'darwin'
      ? [
          {
            label: 'Mandy',
            submenu: [
              { role: 'about', label: 'Acerca de Mandy' },
              LINE,
              { ...item('Configuración general…', 'app.settings') },
              normal,
              LINE,
              { role: 'services', label: 'Servicios' },
              LINE,
              { role: 'hide', label: 'Ocultar Mandy' },
              { role: 'hideOthers', label: 'Ocultar otros' },
              { role: 'unhide', label: 'Mostrar todo' },
              LINE,
              { role: 'quit', label: 'Salir de Mandy' },
            ],
          },
        ]
      : [];
  const template: Item[] = [
    ...mac,
    {
      label: 'Archivo',
      submenu: [
        item('Nueva pestaña', 'tab.new'),
        item('Nueva ventana', 'window.new'),
        item('Reabrir pestaña cerrada', 'tab.reopen'),
        LINE,
        item('Cerrar pestaña', 'tab.close'),
        item('Cerrar ventana', 'window.close'),
        LINE,
        item('Hacer una captura de pantalla', 'page.screenshot'),
        item('Imprimir…', 'page.print'),
      ],
    },
    { label: 'Editar', submenu: [...EDIT, LINE, item('Buscar…', 'view.find'), item('Buscar siguiente', 'view.findNext'), item('Buscar anterior', 'view.findPrevious')] },
    {
      label: 'Ver',
      submenu: [
        item('Mostrar u ocultar perfiles', 'view.toggleSidebar'),
        favorites,
        { label: 'Apariencia del sitio…', accelerator: 'Alt+Shift+D', enabled: host.siteLook !== null, click: () => host.siteLook?.() },
        LINE,
        item('Recargar', 'nav.reload'),
        item('Recargar sin usar la caché', 'nav.hardReload'),
        LINE,
        ...zoom,
        LINE,
        item('Pantalla completa', 'view.fullscreen'),
        item('Herramientas para desarrolladores', 'app.devtools'),
        item('Ver código fuente de la página', 'page.viewSource'),
      ],
    },
    { label: 'Historial', submenu: [item('Inicio', 'app.home'), item('Atrás', 'nav.back'), item('Adelante', 'nav.forward'), LINE, item('Historial de este perfil', 'app.history')] },
    { label: 'Perfiles', submenu: profiles },
    { label: 'Pestaña', submenu: tab },
    {
      role: 'windowMenu',
      label: 'Ventana',
      submenu: [{ role: 'minimize', label: 'Minimizar' }, { role: 'zoom', label: 'Zoom' }, LINE, { role: 'front', label: 'Traer todo al frente' }],
    },
  ];
  tab.push(...hidden());
  return Menu.buildFromTemplate(template);
}

export interface ProfileMenuHost {
  started: boolean;
  pinned: boolean;
  open(): void;
  openInWindow(): void;
  pause(): void;
  settings(page: string): void;
  rename(): void;
  select(): void;
  note(): void;
  duplicate(): void;
  togglePinned(): void;
  /** What it can be marked with, and what it is. */
  marks: { label: string; none: string; now: string | undefined; choices: { value: string; label: string }[]; choose(value: string | null): void; more: { label: string; open(): void } }[];
  copyCode: (() => void) | null;
  /** Null: its proxy has no address to change it at. */
  changeIp: (() => void) | null;
  /** Null: it has no proxy. */
  checkProxy: (() => void) | null;
  clearCache(): void;
  clearCookies(): void;
  copyCookies(): void;
  saveCookies(): void;
  importCookies(): void;
  trash(): void;
}

const marksOf = ({ label, none, now, choices, choose, more }: ProfileMenuHost['marks'][number]): Item => ({
  label,
  submenu: [
    { label: none, type: 'radio', checked: !choices.some((c) => c.value === now), click: () => choose(null) },
    ...choices.map((c): Item => ({ label: c.label, type: 'radio', checked: c.value === now, click: () => choose(c.value) })),
    LINE,
    { label: more.label, click: () => more.open() },
  ],
});

export const buildProfileMenu = (host: ProfileMenuHost): Menu =>
  Menu.buildFromTemplate([
    host.started ? { label: 'Pausar perfil', click: () => host.pause() } : { label: 'Iniciar perfil', click: () => host.open() },
    { label: 'Abrir en otra ventana', click: () => host.openInWindow() },
    LINE,
    { label: 'Configurar perfil', click: () => host.settings('info') },
    { label: 'Renombrar', click: () => host.rename() },
    { label: 'Seleccionar varios', click: () => host.select() },
    LINE,
    { label: 'Proxy', submenu: [{ label: 'Cambiar IP', enabled: host.changeIp !== null, click: () => host.changeIp?.() }, { label: 'Comprobar conexión', enabled: host.checkProxy !== null, click: () => host.checkProxy?.() }, LINE, { label: 'Configurar proxy', click: () => host.settings('proxy') }] },
    { label: 'Datos', submenu: [{ label: 'Limpiar caché', click: () => host.clearCache() }, { label: 'Borrar cookies', click: () => host.clearCookies() }, LINE, { label: 'Copiar cookies', click: () => host.copyCookies() }, { label: 'Guardar cookies…', click: () => host.saveCookies() }, { label: 'Importar cookies…', click: () => host.importCookies() }, LINE, { label: 'Gestionar cookies', click: () => host.settings('cookies') }] },
    { label: 'Historial de navegación', click: () => host.settings('history') },
    { label: 'Copiar código 2FA', enabled: host.copyCode !== null, click: () => host.copyCode?.() },
    { label: 'Anotaciones', click: () => host.note() },
    LINE,
    ...host.marks.map(marksOf),
    LINE,
    { label: host.pinned ? 'Desfijar' : 'Fijar', click: () => host.togglePinned() },
    { label: 'Duplicar', click: () => host.duplicate() },
    LINE,
    { label: 'Eliminar', click: () => host.trash() },
  ]);

export interface TabMenuHost {
  pinned: boolean;
  muted: boolean;
  /** Null: it can't be one (no site, or one already). */
  favorite: (() => void) | null;
  reload(): void;
  duplicate(): void;
  togglePin(): void;
  toggleMute(): void;
  copyLink(): void;
  close(): void;
  /** Null: there's no other. */
  closeOthers: (() => void) | null;
  closeRight: (() => void) | null;
}

export const buildTopTabMenu = (host: TabMenuHost): Menu =>
  Menu.buildFromTemplate([
    { label: 'Recargar', click: () => host.reload() },
    { label: 'Duplicar', click: () => host.duplicate() },
    { label: host.pinned ? 'Desfijar' : 'Fijar', click: () => host.togglePin() },
    { label: host.muted ? 'Activar sonido' : 'Silenciar', click: () => host.toggleMute() },
    { label: 'Añadir a favoritos', enabled: host.favorite !== null, click: () => host.favorite?.() },
    { label: 'Copiar enlace', click: () => host.copyLink() },
    LINE,
    { label: 'Cerrar', click: () => host.close() },
    { label: 'Cerrar las demás', enabled: host.closeOthers !== null, click: () => host.closeOthers?.() },
    { label: 'Cerrar las de la derecha', enabled: host.closeRight !== null, click: () => host.closeRight?.() },
  ]);

/** A menu the panel asked for; `chosen` is told once, with null when it closed on nothing. */
export function buildPanelMenu(items: readonly PanelMenuItem[], chosen: (id: string | null) => void): Menu {
  const made = (item: PanelMenuItem): Item => {
    if (item.submenu) return { label: item.label ?? '', enabled: item.enabled ?? true, submenu: item.submenu.map(made) };
    const { id } = item;
    if (id === undefined) return LINE;
    return { label: item.label ?? '', enabled: item.enabled ?? true, ...(item.checked === undefined ? {} : { type: 'checkbox', checked: item.checked }), click: () => chosen(id) };
  };
  const menu = Menu.buildFromTemplate(items.map(made));
  // It closes before its click is told.
  menu.once('menu-will-close', () => setTimeout(() => chosen(null), 250));
  return menu;
}
