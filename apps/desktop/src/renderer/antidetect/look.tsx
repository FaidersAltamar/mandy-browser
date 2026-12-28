/** A profile's round avatar: its initials on its own colors, as its space wears them. */
import type { ChordThemeSpec } from '@chord/core';
import { cssOklch } from '@chord/tokens';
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

export function Avatar({ name, theme, started }: { name: string; theme: Pick<ChordThemeSpec, 'stops'>; started?: boolean }) {
  return (
    <span className={styles.avatar} style={avatarStyle(theme)}>
      <span aria-hidden>{initials(name)}</span>
      {started && <span className={styles.dot} role="img" aria-label="Iniciado" />}
    </span>
  );
}
