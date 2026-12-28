/**
 * The one shortcut registry (DESIGN.md §14). Everything else (the reserved-key
 * interceptor, menus, keycaps, the cheat sheet, the docs table) is generated
 * from this list, plus your changes to it (Settings → Keyboard shortcuts),
 * which `keysFor` folds in.
 *
 * Key syntax: modifiers joined with `+`. `Mod` is ⌘ on macOS and Ctrl
 * elsewhere; `Ctrl` is always the Control key (⌃ on macOS); `Meta` is the
 * Windows or Super key (never used on macOS, where ⌘ is `Mod`).
 */

export type Platform = 'darwin' | 'win32' | 'linux';

/** Reserved: Chord gets the key even when a page has focus. Page-first: the page sees it first. */
export type ShortcutKind = 'reserved' | 'page-first';

export type ActionId =
  | 'address.edit'
  | 'address.copy'
  | 'address.copyMarkdown'
  | 'tab.new'
  | 'tab.close'
  | 'tab.reopen'
  | 'tab.recentNext'
  | 'tab.recentPrevious'
  | 'tab.next'
  | 'tab.previous'
  | 'tab.moveDown'
  | 'tab.moveUp'
  | 'tab.pin'
  | 'tab.mute'
  | 'tab.favorite'
  | 'folder.new'
  | 'today.clear'
  /** Limpiar: only the Today tabs you've drifted away from. */
  | 'today.tidy'
  /** Every chord's tabs at once, to filter and move between chords. */
  | 'tabs.all'
  /** A pinned folder that fills itself from the page's feed, or a GitHub repository's pull requests and issues. */
  | 'folder.live'
  | 'split.with'
  | 'split.focusNext'
  | 'split.focusPrevious'
  | 'split.separate'
  | 'nav.back'
  | 'nav.forward'
  | 'nav.reload'
  | 'nav.hardReload'
  | 'nav.stop'
  | `chord.goto${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`
  | 'chord.next'
  | 'chord.previous'
  | 'chord.delete'
  | 'chord.separateSignIns'
  | 'chord.proxy'
  | 'assistant.toggle'
  /** Stop every outside agent (S18) and every assistant reply at once: Ctrl+. / ⌘. */
  | 'agents.stopAll'
  /** Share the tab on screen with an outside agent, or stop sharing it (S18 M1e). */
  | 'agents.share'
  | 'window.new'
  | 'window.newPrivate'
  | 'window.close'
  | 'view.toggleSidebar'
  | 'view.presenting'
  | 'view.find'
  | 'view.findNext'
  | 'view.findPrevious'
  | 'view.zoomIn'
  | 'view.zoomOut'
  | 'view.zoomReset'
  | 'view.fullscreen'
  | 'view.focusNextRegion'
  | 'view.focusPreviousRegion'
  | 'view.reader'
  | 'effects.open'
  | 'effects.site'
  | 'effects.everywhere'
  | 'effects.hide'
  | 'page.print'
  | 'page.screenshot'
  | 'page.save'
  | 'page.viewSource'
  | 'app.settings'
  | 'app.history'
  /** Mandy's home page (chord://home) and its other pages. */
  | 'app.home'
  | 'app.agentActivity'
  | 'app.scheduledTasks'
  | 'app.extensionStore'
  /** The page in front: on your phone (a QR code), read aloud, translated, pointed at for the assistant, watched for changes. */
  | 'page.qr'
  | 'page.listen'
  | 'page.translate'
  | 'page.point'
  | 'page.watch'
  /** The sidebar's page tools button: a menu of the five above. */
  | 'page.tools'
  /** The site as an app of its own (macOS), the developer menu, and pinned tabs and favorites as a bookmarks file. */
  | 'page.installApp'
  | 'page.dev'
  | 'data.exportBookmarks'
  | 'app.downloads'
  | 'app.shortcuts'
  | 'app.devtools'
  | 'app.devtoolsSide'
  | 'app.devtoolsWindow'
  | 'app.quit';

export interface Shortcut {
  id: ActionId;
  label: string;
  kind: ShortcutKind;
  mac: readonly string[];
  /** Windows and Linux. */
  other: readonly string[];
  /** Only these platforms (default: all). */
  only?: readonly Platform[];
}

const s = (id: ActionId, label: string, kind: ShortcutKind, mac: string[], other: string[] = mac, only?: Platform[]): Shortcut =>
  only ? { id, label, kind, mac, other, only } : { id, label, kind, mac, other };

const chordKeys = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export const SHORTCUTS: readonly Shortcut[] = [
  // Address and search
  s('address.edit', 'Editar la dirección o buscar', 'reserved', ['Mod+L'], ['Mod+L', 'Alt+D']),
  s('tab.new', 'Nueva pestaña', 'reserved', ['Mod+T']),
  s('address.copy', 'Copiar la dirección de la página', 'page-first', ['Mod+Shift+C']),
  s('address.copyMarkdown', 'Copiar como enlace Markdown', 'page-first', ['Mod+Alt+Shift+C']),
  // Navigate
  s('nav.back', 'Atrás', 'page-first', ['Mod+[', 'Mod+ArrowLeft'], ['Alt+ArrowLeft']),
  s('nav.forward', 'Adelante', 'page-first', ['Mod+]', 'Mod+ArrowRight'], ['Alt+ArrowRight']),
  s('nav.reload', 'Recargar', 'reserved', ['Mod+R'], ['Mod+R', 'F5']),
  s('nav.hardReload', 'Recargar sin usar la caché', 'reserved', ['Mod+Shift+R'], ['Mod+Shift+R', 'Mod+F5']),
  s('nav.stop', 'Detener la carga', 'page-first', ['Escape']),
  // Tabs
  s('tab.close', 'Cerrar pestaña', 'reserved', ['Mod+W'], ['Mod+W', 'Mod+F4']),
  s('tab.reopen', 'Reabrir pestaña cerrada', 'reserved', ['Mod+Shift+T']),
  s('tab.recentNext', 'Pestañas recientes', 'reserved', ['Ctrl+Tab']),
  s('tab.recentPrevious', 'Pestañas recientes, hacia atrás', 'reserved', ['Ctrl+Shift+Tab']),
  s('tab.next', 'Siguiente pestaña en la barra lateral', 'reserved', ['Mod+Alt+ArrowDown'], ['Mod+PageDown']),
  s('tab.previous', 'Pestaña anterior en la barra lateral', 'reserved', ['Mod+Alt+ArrowUp'], ['Mod+PageUp']),
  s('tab.moveDown', 'Mover pestaña hacia abajo', 'reserved', ['Mod+Alt+Shift+ArrowDown'], ['Mod+Shift+PageDown']),
  s('tab.moveUp', 'Mover pestaña hacia arriba', 'reserved', ['Mod+Alt+Shift+ArrowUp'], ['Mod+Shift+PageUp']),
  s('tab.pin', 'Fijar o dejar de fijar pestaña', 'page-first', ['Mod+D']),
  // Chrome has no key for this; Firefox and Edge use Ctrl+M (⌃M on macOS, where ⌘M minimizes the window).
  s('tab.mute', 'Silenciar o reactivar el sonido de la pestaña', 'page-first', ['Ctrl+M'], ['Mod+M']),
  // No keys: these live in menus and the command bar (DESIGN.md §8.3).
  s('tab.favorite', 'Agregar esta pestaña a favoritos', 'page-first', []),
  s('folder.new', 'Nueva carpeta con esta pestaña', 'page-first', []),
  s('today.clear', 'Borrar las pestañas no fijadas', 'page-first', []),
  s('today.tidy', 'Limpiar las pestañas olvidadas', 'page-first', []),
  // Chrome's key for searching tabs.
  s('tabs.all', 'Ver todas las pestañas', 'page-first', ['Mod+Shift+A']),
  s('folder.live', 'Crear una carpeta viva con esta página', 'page-first', []),
  // Split view (DESIGN.md §8.4). The backslash reads as a divider; no Alt: on Windows, Ctrl+Alt with a letter types
  // one on many layouts (AltGr: ś, ß…), and Chromium then reports it as AltGraph alone, so a Ctrl+Alt key wouldn't
  // reach it there (#563).
  s('split.with', 'Dividir con…', 'reserved', ['Mod+Shift+\\']),
  s('split.focusPrevious', 'Enfocar el panel de la izquierda', 'reserved', ['Mod+Alt+['], ['Ctrl+Alt+[']),
  s('split.focusNext', 'Enfocar el panel de la derecha', 'reserved', ['Mod+Alt+]'], ['Ctrl+Alt+]']),
  s('split.separate', 'Separar las pestañas divididas', 'page-first', []),
  // Chords
  ...chordKeys.map((n) => s(`chord.goto${n}`, `Ir al espacio ${n}`, 'reserved', [`Mod+${n}`])),
  s('chord.next', 'Siguiente espacio', 'reserved', ['Mod+Alt+ArrowRight'], ['Ctrl+Alt+ArrowRight']),
  s('chord.previous', 'Espacio anterior', 'reserved', ['Mod+Alt+ArrowLeft'], ['Ctrl+Alt+ArrowLeft']),
  // No keys: deleting is a deliberate act, from the chord's menu or the command bar.
  s('chord.delete', 'Eliminar este espacio', 'page-first', []),
  s('chord.separateSignIns', 'Mantener inicios de sesión separados en este espacio', 'page-first', []),
  s('chord.proxy', 'Proxy para este espacio…', 'page-first', []),
  // The assistant (DESIGN.md §13.1): page-first, so web editors that use ⌘E / Ctrl+E keep it; Chrome uses these keys too.
  s('assistant.toggle', 'Mostrar u ocultar el asistente', 'page-first', ['Mod+E']),
  // Reserved: a page can never keep it from you.
  s('agents.stopAll', 'Detener todos los agentes y respuestas del asistente', 'reserved', ['Mod+.']),
  // No key (owner, 2026-11-21: ⌘⇧K / Ctrl+Shift+K is the password generator's "make another"): the tab menu and the
  // command bar share a tab (S18 M1e).
  s('agents.share', 'Compartir esta pestaña con un agente o dejar de compartirla', 'page-first', []),
  // Window and view
  s('window.new', 'Nueva ventana', 'reserved', ['Mod+N']),
  s('window.newPrivate', 'Nueva ventana privada', 'reserved', ['Mod+Shift+N']),
  s('window.close', 'Cerrar ventana', 'reserved', ['Mod+Shift+W']),
  s('view.toggleSidebar', 'Mostrar u ocultar la barra lateral', 'page-first', ['Mod+S']),
  // For when another app (Zoom, Teams) shares Chord's window, which Chord can't tell. Page-first: web editors'
  // command palettes (github.dev's Ctrl+Shift+P) keep it.
  s('view.presenting', 'Modo presentación', 'page-first', ['Mod+Shift+P']),
  s('view.find', 'Buscar en la página', 'page-first', ['Mod+F']),
  s('view.findNext', 'Buscar siguiente', 'page-first', ['Mod+G'], ['F3']),
  s('view.findPrevious', 'Buscar anterior', 'page-first', ['Mod+Shift+G'], ['Shift+F3']),
  s('view.zoomIn', 'Acercar', 'page-first', ['Mod+='], ['Mod+=']),
  s('view.zoomOut', 'Alejar', 'page-first', ['Mod+-']),
  s('view.zoomReset', 'Tamaño real', 'page-first', ['Mod+0']),
  s('view.fullscreen', 'Pantalla completa', 'reserved', ['Ctrl+Mod+F'], ['F11']),
  s('view.focusNextRegion', 'Mover el foco a la siguiente área', 'reserved', ['F6']),
  s('view.focusPreviousRegion', 'Mover el foco al área anterior', 'reserved', ['Shift+F6']),
  // Reader view (DESIGN.md §7.11): Firefox's keys, page-first. Safari's ⌘⇧R reloads without the cache here, and
  // Ctrl+Alt+R types a letter on some Windows layouts (as AltGr+R), and Chromium reports that as AltGraph alone, so the
  // key wouldn't work there (#563); F9 is Firefox's and Edge's there.
  s('view.reader', 'Mostrar u ocultar la vista de lectura', 'page-first', ['Mod+Alt+R'], ['F9']),
  // Effects (DESIGN.md §7.15): the card, and Dry/Wet for the site in front, page-first (Google Docs' Ctrl+Shift+E centers text,
  // and keeps it). Dry everywhere and hiding an element are in the card, the menus and the command bar.
  s('effects.open', 'Efectos para este sitio', 'page-first', []),
  s('effects.site', 'Efectos en este sitio: original o con efectos', 'page-first', ['Mod+Shift+E']),
  s('effects.everywhere', 'Efectos en todas partes: original o con efectos', 'page-first', []),
  s('effects.hide', 'Ocultar un elemento de esta página', 'page-first', []),
  s('page.print', 'Imprimir', 'page-first', ['Mod+P']),
  // Screenshots (DESIGN.md §7.12): Arc's key, clear of macOS's own ⌘⇧3/4/5. Chord's before the page's: sites rarely use it.
  s('page.screenshot', 'Hacer una captura de pantalla', 'reserved', ['Mod+Shift+2']),
  s('page.save', 'Guardar página como', 'page-first', ['Mod+Shift+S']),
  s('page.viewSource', 'Ver código fuente de la página', 'page-first', ['Mod+Alt+U'], ['Mod+U']),
  // Chord's own pages and tools
  s('app.settings', 'Ajustes', 'page-first', ['Mod+,']),
  s('app.history', 'Historial y archivo', 'page-first', ['Mod+Y'], ['Mod+H']),
  s('app.downloads', 'Descargas', 'page-first', ['Mod+Shift+J'], ['Mod+J']),
  s('app.home', 'Inicio', 'page-first', []),
  s('app.agentActivity', 'Actividad de agentes', 'page-first', []),
  s('app.scheduledTasks', 'Tareas programadas', 'page-first', []),
  s('app.extensionStore', 'Tienda de extensiones', 'page-first', []),
  s('page.qr', 'Abrir en el teléfono', 'page-first', []),
  s('page.listen', 'Escuchar esta página', 'page-first', []),
  s('page.translate', 'Traducir esta página', 'page-first', []),
  s('page.point', 'Señalar algo para el asistente', 'page-first', []),
  s('page.watch', 'Avisarme cuando cambie esta página', 'page-first', []),
  s('page.tools', 'Herramientas de esta página', 'page-first', []),
  s('page.installApp', 'Instalar este sitio como app', 'page-first', [], [], ['darwin']),
  s('page.dev', 'Modo desarrollador', 'page-first', []),
  s('data.exportBookmarks', 'Exportar fijadas y favoritos como marcadores', 'page-first', []),
  s('app.shortcuts', 'Atajos de teclado', 'page-first', ['Mod+Alt+/']),
  s('app.devtools', 'Herramientas para desarrolladores', 'reserved', ['Mod+Alt+I'], ['F12', 'Mod+Shift+I']),
  // No keys (DESIGN.md §7.16): their header's buttons, the command bar, and ⌘⇧D / Ctrl+Shift+D inside DevTools, as in Chrome.
  s('app.devtoolsSide', 'Acoplar las herramientas para desarrolladores al otro lado', 'page-first', []),
  s('app.devtoolsWindow', 'Separar las herramientas para desarrolladores o acoplarlas', 'page-first', []),
  s('app.quit', 'Salir de Mandy', 'reserved', ['Mod+Q'], ['Mod+Shift+Q'], ['darwin', 'linux']),
];

export const shortcutById = (id: ActionId): Shortcut | undefined => SHORTCUTS.find((x) => x.id === id);

/**
 * Your changes to the registry's keys (Settings → Keyboard shortcuts): an
 * action's full list of combinations, in the portable `Mod+…` form. An empty
 * list means the action has no keys. Actions not listed keep their defaults.
 */
export type ShortcutOverrides = Readonly<Partial<Record<ActionId, readonly string[]>>>;

/** The registry's own keys for an action on this platform, ignoring your changes. */
export function defaultKeysFor(shortcut: Shortcut, platform: Platform): readonly string[] {
  if (shortcut.only && !shortcut.only.includes(platform)) return [];
  return platform === 'darwin' ? shortcut.mac : shortcut.other;
}

/** The keys that work for an action: your changes if you made any, else the registry's. */
export function keysFor(shortcut: Shortcut, platform: Platform, overrides: ShortcutOverrides = {}): readonly string[] {
  if (shortcut.only && !shortcut.only.includes(platform)) return [];
  return overrides[shortcut.id] ?? defaultKeysFor(shortcut, platform);
}

/** The keycap for an action's first key on this platform ("⌘L", "Ctrl+L"), or '' if it has none. */
export function keycapFor(id: ActionId, platform: Platform, overrides: ShortcutOverrides = {}): string {
  const shortcut = shortcutById(id);
  const first = shortcut ? keysFor(shortcut, platform, overrides)[0] : undefined;
  return first ? formatKeys(first, platform) : '';
}

/** The subset of Electron's `Input` that matching needs. */
export interface KeyInput {
  type: string;
  key: string;
  code: string;
  control: boolean;
  meta: boolean;
  alt: boolean;
  shift: boolean;
  /**
   * AltGr was down (the AltGraph state). Main reads it from Electron's raw `_modifiers` (#563). On Windows, Chromium
   * reports AltGr, and a Ctrl+Alt that types a character, as AltGraph alone, with neither Ctrl nor Alt; an input that
   * has Ctrl+Alt and AltGraph too (remote desktop, injected input) is guarded in `matches`.
   */
  altGraph?: boolean;
}

interface Combo {
  key: string;
  ctrl: boolean;
  meta: boolean;
  alt: boolean;
  shift: boolean;
}

function parseCombo(text: string, platform: Platform): Combo {
  const parts = text.split('+');
  // The + key itself is written `Plus`, so splitting on + is safe.
  const key = parts.pop()!;
  const combo: Combo = { key: normalizeKey(key), ctrl: false, meta: false, alt: false, shift: false };
  for (const mod of parts) {
    if (mod === 'Mod') combo[platform === 'darwin' ? 'meta' : 'ctrl'] = true;
    else if (mod === 'Ctrl') combo.ctrl = true;
    else if (mod === 'Alt') combo.alt = true;
    else if (mod === 'Shift') combo.shift = true;
    else if (mod === 'Meta') combo.meta = true;
  }
  return combo;
}

function normalizeKey(key: string): string {
  if (key === ' ') return 'Space';
  if (key === '+') return 'Plus';
  return key.length === 1 ? key.toUpperCase() : key;
}

/** Punctuation keys by position, as US keycaps name them. */
const PUNCTUATION_CODES: Record<string, string> = {
  BracketLeft: '[',
  BracketRight: ']',
  Equal: '=',
  Minus: '-',
  Slash: '/',
  Comma: ',',
  Period: '.',
  Semicolon: ';',
  Quote: "'",
  Backslash: '\\',
  Backquote: '`',
};

/**
 * The key a press names in a combination. Digit, letter and punctuation keys
 * go by position when a modifier is down, so shortcuts keep working on
 * layouts where Shift, ⌥ or AltGr changes the character.
 */
export function keyOf(input: KeyInput): string {
  if (input.code === 'Space') return 'Space';
  if (/^Digit\d$/.test(input.code)) return input.code.slice(5);
  const modified = input.control || input.meta || input.alt;
  if (/^Key[A-Z]$/.test(input.code) && modified) return input.code.slice(3);
  const punctuation = PUNCTUATION_CODES[input.code];
  if (punctuation && modified) return punctuation;
  return normalizeKey(input.key);
}

/** Whether two combinations are the same keys on this platform (`Mod+T` and `Ctrl+T` are, off macOS). */
export function sameCombo(a: string, b: string, platform: Platform): boolean {
  const x = parseCombo(a, platform);
  const y = parseCombo(b, platform);
  return x.key === y.key && x.ctrl === y.ctrl && x.meta === y.meta && x.alt === y.alt && x.shift === y.shift;
}

export function matches(input: KeyInput, text: string, platform: Platform): boolean {
  const combo = parseCombo(text, platform);
  // Defence in depth (#563): an input with Ctrl+Alt *and* AltGraph that types a character (not the usual Windows path,
  // where Chromium reports AltGraph alone: remote desktop, injected input) is typing, never a Ctrl+Alt shortcut. A key
  // that types nothing (Ctrl+Alt+→) stays one.
  if (input.altGraph && combo.ctrl && combo.alt && [...input.key].length === 1) return false;
  return keyOf(input) === combo.key && input.control === combo.ctrl && input.meta === combo.meta && input.alt === combo.alt && input.shift === combo.shift;
}

/** The shortcut this key press triggers, if any (keyDown only), with your changes applied. */
export function findShortcut(input: KeyInput, platform: Platform, kind?: ShortcutKind, overrides: ShortcutOverrides = {}): Shortcut | undefined {
  if (input.type !== 'keyDown') return undefined;
  return SHORTCUTS.find((sc) => (!kind || sc.kind === kind) && keysFor(sc, platform, overrides).some((k) => matches(input, k, platform)));
}

const MAC_SYMBOLS: Record<string, string> = { Ctrl: '⌃', Alt: '⌥', Shift: '⇧', Mod: '⌘' };
const MAC_ORDER = ['Ctrl', 'Alt', 'Shift', 'Mod'];
const KEY_LABELS: Record<string, string> = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Escape: 'Esc',
  PageUp: 'PgUp',
  PageDown: 'PgDn',
  Plus: '+',
};

/** Keycap text: `⌘⇧T` on macOS, `Ctrl+Shift+T` elsewhere. */
export function formatKeys(text: string, platform: Platform): string {
  const parts = text.split('+');
  const key = parts.pop()!;
  const label = KEY_LABELS[key] ?? key;
  if (platform === 'darwin') {
    const mods = MAC_ORDER.filter((m) => parts.includes(m)).map((m) => MAC_SYMBOLS[m]);
    return [...mods, label].join('');
  }
  const mods = parts.map((m) => (m === 'Mod' ? 'Ctrl' : m));
  return [...new Set(mods), label].join('+');
}
