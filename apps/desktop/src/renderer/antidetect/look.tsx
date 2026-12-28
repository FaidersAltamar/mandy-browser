/** A profile's round avatar: its initials on its own colors, as its space wears them. */
import { tagName, type ChordThemeSpec, type StateColor } from '@chord/core';
import { cssOklch } from '@chord/tokens';
import { Ban, Flame, Hourglass, Megaphone, Tag, ThumbsUp, type LucideIcon } from 'lucide-react';
import type { CSSProperties } from 'react';
import styles from './look.module.css';

function avatarStyle({ stops }: Pick<ChordThemeSpec, 'stops'>): CSSProperties {
  const colors = stops.map(cssOklch);
  // Light or dark, whichever reads on them.
  const light = stops.reduce((sum, s) => sum + s.l, 0) / Math.max(1, stops.length);
  return {
    background: colors.length > 1 ? `linear-gradient(135deg, ${colors.join(', ')})` : colors[0],
    color: cssOklch({ l: light > 0.72 ? 0.2 : 0.98, c: 0, h: 0 }),
  };
}

/** "Tienda 12" is T1, "Ana López" AL, "Ventas" VE. */
function initials(name: string): string {
  const words = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  const [first = '?', second] = words;
  return (second ? [...first][0]! + [...second][0]! : [...first].slice(0, 2).join('')).toUpperCase();
}

export function Avatar({ name, theme, started, large }: { name: string; theme: Pick<ChordThemeSpec, 'stops'>; started?: boolean; large?: boolean }) {
  return (
    <span className={styles.avatar} data-large={large || undefined} style={avatarStyle(theme)}>
      <span aria-hidden>{initials(name)}</span>
      {started && <span className={styles.dot} role="img" aria-label="Iniciado" />}
    </span>
  );
}

const TAG_ICONS: Record<string, LucideIcon> = { social: ThumbsUp, warming: Flame, ads: Megaphone, waiting: Hourglass, blocked: Ban };

/** A profile's tag, in its own color. */
export function TagMark({ tag, theme }: { tag: string; theme: Pick<ChordThemeSpec, 'stops'> }) {
  const Icon = TAG_ICONS[tag] ?? Tag;
  const [first] = theme.stops;
  return (
    <span className={styles.tag} role="img" aria-label={`Etiqueta: ${tagName(tag)}`} title={tagName(tag)} style={first && { color: cssOklch({ ...first, l: 0.68 }) }}>
      <Icon size={15} strokeWidth={2} aria-hidden />
    </span>
  );
}

const STATE_HUES: Record<StateColor, { name: string; c: number; h: number }> = {
  gray: { name: 'Gris', c: 0, h: 0 },
  blue: { name: 'Azul', c: 0.15, h: 250 },
  yellow: { name: 'Amarillo', c: 0.15, h: 90 },
  green: { name: 'Verde', c: 0.16, h: 150 },
  orange: { name: 'Naranja', c: 0.16, h: 55 },
  red: { name: 'Rojo', c: 0.19, h: 25 },
  purple: { name: 'Morado', c: 0.17, h: 300 },
  teal: { name: 'Turquesa', c: 0.11, h: 195 },
};
export const stateColorName = (color: StateColor) => STATE_HUES[color].name;

/** A state's color. Null: none. */
export const StateDot = ({ color }: { color: StateColor | null }) => <span className={styles.state} aria-hidden style={color ? { background: cssOklch({ l: 0.68, c: STATE_HUES[color].c, h: STATE_HUES[color].h }) } : undefined} />;
