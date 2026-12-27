/**
 * A chord's icon is a typed character (an emoji, a letter) or one of the
 * drawn line icons below, saved as `i:<name>`. Places that can only show text
 * (native menus, select options) use the emoji beside each name.
 */
export const LINE_ICONS = {
  home: { emoji: '🏠', label: 'Casa' },
  briefcase: { emoji: '💼', label: 'Maletín' },
  code: { emoji: '💻', label: 'Código' },
  book: { emoji: '📚', label: 'Libro' },
  graduation: { emoji: '🎓', label: 'Graduación' },
  heart: { emoji: '❤️', label: 'Corazón' },
  star: { emoji: '⭐', label: 'Estrella' },
  bolt: { emoji: '⚡', label: 'Rayo' },
  leaf: { emoji: '🌿', label: 'Hoja' },
  music: { emoji: '🎵', label: 'Música' },
  gamepad: { emoji: '🎮', label: 'Videojuegos' },
  camera: { emoji: '📷', label: 'Cámara' },
  plane: { emoji: '✈️', label: 'Avión' },
  coffee: { emoji: '☕', label: 'Café' },
  flag: { emoji: '🚩', label: 'Bandera' },
  moon: { emoji: '🌙', label: 'Luna' },
  sun: { emoji: '☀️', label: 'Sol' },
  palette: { emoji: '🎨', label: 'Paleta' },
  rocket: { emoji: '🚀', label: 'Cohete' },
  cart: { emoji: '🛒', label: 'Compras' },
  wallet: { emoji: '💰', label: 'Dinero' },
  dumbbell: { emoji: '🏋️', label: 'Ejercicio' },
  globe: { emoji: '🌐', label: 'Mundo' },
  sparkles: { emoji: '✨', label: 'Destellos' },
} as const;

export type LineIcon = keyof typeof LINE_ICONS;

export const LINE_ICON_NAMES = Object.keys(LINE_ICONS) as LineIcon[];

const PREFIX = 'i:';

export const lineIconId = (name: LineIcon): string => PREFIX + name;

/** The drawn icon a chord's icon names, or null when it's a typed character. */
export function lineIconOf(icon: string): LineIcon | null {
  if (!icon.startsWith(PREFIX)) return null;
  const name = icon.slice(PREFIX.length);
  return Object.hasOwn(LINE_ICONS, name) ? (name as LineIcon) : null;
}

/** The icon as text, for places that can't draw. */
export function chordIconText(icon: string): string {
  const line = lineIconOf(icon);
  return line ? LINE_ICONS[line].emoji : icon;
}

/** What a screen reader says for the icon. */
export function chordIconLabel(icon: string): string {
  const line = lineIconOf(icon);
  return line ? LINE_ICONS[line].label : icon;
}
