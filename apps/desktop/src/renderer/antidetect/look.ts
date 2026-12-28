/** A profile's round avatar: its own colors, as its space wears them. */
import type { ChordThemeSpec } from '@chord/core';
import { cssOklch } from '@chord/tokens';
import type { CSSProperties } from 'react';

export function avatarStyle({ stops }: Pick<ChordThemeSpec, 'stops'>): CSSProperties {
  const colors = stops.map(cssOklch);
  // Light or dark, whichever reads on them.
  const light = stops.reduce((sum, s) => sum + s.l, 0) / Math.max(1, stops.length);
  return { background: colors.length > 1 ? `linear-gradient(135deg, ${colors.join(', ')})` : colors[0], color: cssOklch({ l: light > 0.62 ? 0.2 : 0.98, c: 0, h: 0 }) };
}
