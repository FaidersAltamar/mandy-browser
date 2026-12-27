/**
 * Changing shortcuts (Settings → Keyboard shortcuts, DESIGN.md §14): turning a
 * key press into a combination, checking it's one Chord can use, finding what
 * else already uses it, and cleaning what was saved.
 */
import {
  SHORTCUTS,
  defaultKeysFor,
  formatKeys,
  keyOf,
  keysFor,
  sameCombo,
  type ActionId,
  type KeyInput,
  type Platform,
  type Shortcut,
  type ShortcutOverrides,
} from './shortcuts';

/** Most keys one action can have. */
export const MAX_KEYS_PER_ACTION = 4;

const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'AltGraph', 'Meta', 'OS', 'Super', 'Hyper', 'Fn', 'FnLock', 'CapsLock', 'Symbol']);
const FUNCTION_KEY = /^F([1-9]|1\d|2[0-4])$/;
const NAMED_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Escape',
  'Tab',
  'Space',
  'Enter',
  'Backspace',
  'Delete',
  'Insert',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Plus',
]);
const MODIFIERS = ['Mod', 'Ctrl', 'Alt', 'Shift', 'Meta'] as const;

/**
 * A key press as a portable combination ("Mod+Shift+T"), or null while only
 * modifiers are down or the key has no name Chord can use. ⌘ is `Mod` on
 * macOS and ⌃ is `Ctrl`; elsewhere Ctrl is `Mod` and the Windows/Super key is
 * `Meta`.
 */
export function comboFromInput(input: KeyInput, platform: Platform): string | null {
  if (MODIFIER_KEYS.has(input.key) || ['Unidentified', 'Dead', 'Process'].includes(input.key)) return null;
  const key = keyOf(input);
  if (!knownKey(key)) return null;
  const mods: string[] = [];
  if (platform === 'darwin') {
    if (input.meta) mods.push('Mod');
    if (input.control) mods.push('Ctrl');
  } else if (input.control) mods.push('Mod');
  if (input.alt) mods.push('Alt');
  if (input.shift) mods.push('Shift');
  if (platform !== 'darwin' && input.meta) mods.push('Meta');
  return [...mods, key].join('+');
}

function knownKey(key: string): boolean {
  if (key.length === 1) return key.trim() !== '' && key !== '+';
  return FUNCTION_KEY.test(key) || NAMED_KEYS.has(key);
}

/** The combination's modifiers and key, or null if it isn't written the way Chord writes them. */
function parts(combo: string): { mods: string[]; key: string } | null {
  if (typeof combo !== 'string' || combo.length === 0 || combo.length > 48) return null;
  const all = combo.split('+');
  const key = all.pop()!;
  const mods = all;
  if (!knownKey(key)) return null;
  if (mods.some((m) => !(MODIFIERS as readonly string[]).includes(m)) || new Set(mods).size !== mods.length) return null;
  return { mods, key };
}

/** Shortcuts the OS (or text editing) keeps for itself, with what each does there. */
const KEPT: Record<Platform, { combo: string; what: string }[]> = {
  // support.apple.com/102650 (Mac keyboard shortcuts), October 2026.
  darwin: [
    { combo: 'Mod+Space', what: 'macOS usa ⌘Espacio para Spotlight.' },
    { combo: 'Ctrl+Mod+Space', what: 'macOS usa ⌃⌘Espacio para el visor de caracteres.' },
    { combo: 'Ctrl+Space', what: 'macOS usa ⌃Espacio para cambiar de fuente de entrada.' },
    { combo: 'Ctrl+Alt+Space', what: 'macOS usa ⌃⌥Espacio para cambiar de fuente de entrada.' },
    { combo: 'Mod+Tab', what: 'macOS usa ⌘Tab para cambiar de app.' },
    { combo: 'Mod+Shift+Tab', what: 'macOS usa ⇧⌘Tab para cambiar de app.' },
    { combo: 'Mod+Alt+Escape', what: 'macOS usa ⌥⌘Esc para forzar la salida.' },
    { combo: 'Ctrl+Mod+Q', what: 'macOS usa ⌃⌘Q para bloquear tu Mac.' },
    { combo: 'Mod+Shift+3', what: 'macOS usa ⇧⌘3 para capturas de pantalla.' },
    { combo: 'Mod+Shift+4', what: 'macOS usa ⇧⌘4 para capturas de pantalla.' },
    { combo: 'Mod+Shift+5', what: 'macOS usa ⇧⌘5 para capturas de pantalla.' },
    { combo: 'Mod+H', what: 'macOS usa ⌘H para ocultar la app.' },
    { combo: 'Mod+M', what: 'macOS usa ⌘M para minimizar la ventana.' },
  ],
  // support.microsoft.com, "Keyboard shortcuts in Windows", October 2026.
  win32: [
    { combo: 'Alt+Tab', what: 'Windows usa Alt+Tab para cambiar de ventana.' },
    { combo: 'Alt+Shift+Tab', what: 'Windows usa Alt+Shift+Tab para cambiar de ventana.' },
    { combo: 'Alt+F4', what: 'Windows usa Alt+F4 para cerrar la ventana.' },
    { combo: 'Mod+Escape', what: 'Windows usa Ctrl+Esc para abrir Inicio.' },
    { combo: 'Alt+Escape', what: 'Windows usa Alt+Esc para recorrer las ventanas.' },
    { combo: 'Mod+Shift+Escape', what: 'Windows usa Ctrl+Shift+Esc para el Administrador de tareas.' },
    { combo: 'Alt+Space', what: 'Windows usa Alt+Espacio para el menú de la ventana.' },
    { combo: 'Mod+Alt+Delete', what: 'Windows reserva Ctrl+Alt+Supr para sí mismo.' },
  ],
  // help.gnome.org, "Useful keyboard shortcuts", October 2026.
  linux: [
    { combo: 'Alt+Tab', what: 'Tu escritorio usa Alt+Tab para cambiar de ventana.' },
    { combo: 'Alt+Shift+Tab', what: 'Tu escritorio usa Alt+Shift+Tab para cambiar de ventana.' },
    { combo: 'Alt+F2', what: 'Tu escritorio usa Alt+F2 para ejecutar comandos.' },
    { combo: 'Alt+F4', what: 'Tu escritorio usa Alt+F4 para cerrar la ventana.' },
    { combo: 'Mod+Alt+Delete', what: 'Tu escritorio reserva Ctrl+Alt+Supr para sí mismo.' },
  ],
};

/** Text editing everywhere in Chord and on the web. */
const EDITING = [
  { combo: 'Mod+C', what: 'copiar' },
  { combo: 'Mod+X', what: 'cortar' },
  { combo: 'Mod+V', what: 'pegar' },
  { combo: 'Mod+A', what: 'seleccionar todo' },
  { combo: 'Mod+Z', what: 'deshacer' },
  { combo: 'Mod+Shift+Z', what: 'rehacer' },
] as const;

/**
 * Why a combination can't be a shortcut on this platform, as a plain
 * sentence, or null if it can. Without a platform, only the rules that hold
 * everywhere are checked (for saved settings read before the platform is known).
 */
export function checkCombo(combo: string, platform?: Platform): string | null {
  const p = parts(combo);
  if (!p) return 'Mandy no puede usar esa tecla en un atajo.';
  const { mods, key } = p;
  const hasModifier = mods.some((m) => m === 'Mod' || m === 'Ctrl' || m === 'Alt' || m === 'Meta');
  if (!hasModifier && !FUNCTION_KEY.test(key)) {
    return platform === 'darwin' ? 'Agrega ⌘, ⌃ o ⌥, para que escribir nunca lo active.' : 'Agrega Ctrl o Alt, para que escribir nunca lo active.';
  }
  if (!platform) return null;
  if (mods.includes('Meta')) {
    if (platform === 'win32') return 'Windows reserva para sí mismo los atajos con la tecla Windows.';
    if (platform === 'linux') return 'Tu escritorio reserva para sí mismo los atajos con la tecla Super.';
  }
  const kept = KEPT[platform].find((k) => sameCombo(k.combo, combo, platform));
  if (kept) return kept.what;
  const editing = [...EDITING, ...(platform === 'darwin' ? [] : [{ combo: 'Mod+Y', what: 'rehacer' }])].find((e) => sameCombo(e.combo, combo, platform));
  if (editing) return `Mandy reserva ${formatKeys(editing.combo, platform)} para ${editing.what}.`;
  return null;
}

/** The action, other than `except`, that already uses this combination. */
export function shortcutUsing(combo: string, platform: Platform, overrides: ShortcutOverrides, except?: ActionId): Shortcut | undefined {
  return SHORTCUTS.find((sc) => sc.id !== except && keysFor(sc, platform, overrides).some((k) => sameCombo(k, combo, platform)));
}

/** Whether two lists name the same keys in the same order. */
function sameKeys(a: readonly string[], b: readonly string[], platform: Platform): boolean {
  return a.length === b.length && a.every((k, i) => sameCombo(k, b[i]!, platform));
}

/**
 * An action's keys after a change, as the override to save: null when they're
 * the registry's own again (so ↺ disappears), else the list.
 */
export function overrideFor(id: ActionId, keys: readonly string[], platform: Platform): readonly string[] | null {
  const shortcut = SHORTCUTS.find((s) => s.id === id);
  return shortcut && sameKeys(keys, defaultKeysFor(shortcut, platform), platform) ? null : keys;
}

/**
 * Saved shortcut changes that still make sense: known actions only, and
 * combinations that pass `checkCombo` (with the platform, when known), at
 * most four per action, no repeats.
 */
export function cleanOverrides(raw: unknown, platform?: Platform): ShortcutOverrides {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Partial<Record<ActionId, readonly string[]>> = {};
  for (const [id, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!SHORTCUTS.some((s) => s.id === id) || !Array.isArray(list)) continue;
    out[id as ActionId] = cleanKeys(id as ActionId, list, platform);
  }
  return out;
}

/**
 * One action's combinations, kept only if usable, without repeats. The
 * registry's own keys for the action always pass, even ones a person couldn't
 * record (Esc for Stop loading), so adding a key never loses a default.
 */
export function cleanKeys(id: ActionId, list: readonly unknown[], platform?: Platform): string[] {
  const shortcut = SHORTCUTS.find((s) => s.id === id);
  const defaults = shortcut ? [...shortcut.mac, ...shortcut.other] : [];
  const keys: string[] = [];
  for (const combo of list) {
    if (typeof combo !== 'string') continue;
    if (!defaults.includes(combo) && checkCombo(combo, platform)) continue;
    // Repeats are judged on macOS's terms, where Ctrl and ⌘ differ; that keeps both if they could.
    if (keys.some((k) => sameCombo(k, combo, platform ?? 'darwin'))) continue;
    keys.push(combo);
    if (keys.length === MAX_KEYS_PER_ACTION) break;
  }
  return keys;
}
