/**
 * A chord's texture (after Bark's): soft shapes in the chord's own colors,
 * drifting slowly over its tint. Drawn with gradients only, and kept faint
 * enough that the sidebar's text still reads; still when the OS asks for
 * less motion.
 */
import { DEFAULT_TEXTURE_INTENSITY, type ChordTexture, type Oklch } from '@chord/core';
import { cssOklch } from '@chord/tokens';
import type { CSSProperties } from 'react';
import styles from './Texture.module.css';

export const TEXTURE_NAMES: Record<ChordTexture, string> = {
  smooth: 'Lisa',
  mesh: 'Malla',
  silk: 'Seda',
  aurora: 'Aurora',
  halo: 'Halo',
};

/** The stops, lifted toward a vivid middle so they glow on light and dark tints alike. */
function glowing(stops: readonly Oklch[]): Oklch[] {
  const vivid = stops.map((s) => ({ l: Math.min(0.78, Math.max(0.5, s.l)), c: Math.max(0.12, s.c), h: s.h }));
  while (vivid.length < 3) vivid.push({ ...vivid[vivid.length % Math.max(1, stops.length)]!, h: (vivid[0]!.h + 40 * vivid.length) % 360 });
  return vivid;
}

function layers(texture: ChordTexture, stops: readonly Oklch[]): string {
  const [a, b, c] = glowing(stops) as [Oklch, Oklch, Oklch];
  const at = (color: Oklch, alpha: number) => cssOklch(color, alpha);
  switch (texture) {
    case 'mesh':
      return [
        `radial-gradient(45% 40% at 15% 20%, ${at(a, 0.9)}, ${at(a, 0)} 70%)`,
        `radial-gradient(50% 45% at 85% 30%, ${at(b, 0.85)}, ${at(b, 0)} 70%)`,
        `radial-gradient(55% 50% at 40% 85%, ${at(c, 0.85)}, ${at(c, 0)} 70%)`,
        `radial-gradient(40% 35% at 90% 90%, ${at(a, 0.7)}, ${at(a, 0)} 70%)`,
      ].join(', ');
    case 'silk':
      return [
        `repeating-linear-gradient(115deg, ${at(a, 0)} 0%, ${at(a, 0.55)} 6%, ${at(b, 0)} 12%, ${at(c, 0.45)} 18%, ${at(a, 0)} 24%)`,
        `linear-gradient(200deg, ${at(b, 0.35)}, ${at(c, 0)} 60%)`,
      ].join(', ');
    case 'aurora':
      return [
        `conic-gradient(from 200deg at 50% 110%, ${at(a, 0)}, ${at(a, 0.8)} 60deg, ${at(b, 0.8)} 120deg, ${at(c, 0.7)} 180deg, ${at(a, 0)} 240deg)`,
        `radial-gradient(70% 40% at 50% 0%, ${at(c, 0.5)}, ${at(c, 0)} 70%)`,
      ].join(', ');
    case 'halo':
      return [
        `radial-gradient(circle at 25% 15%, ${at(a, 0)} 18%, ${at(a, 0.85)} 26%, ${at(b, 0.5)} 34%, ${at(b, 0)} 48%)`,
        `radial-gradient(60% 50% at 80% 100%, ${at(c, 0.6)}, ${at(c, 0)} 70%)`,
      ].join(', ');
    case 'smooth':
      return 'none';
  }
}

export function Texture({
  texture,
  intensity,
  stops,
  className,
}: {
  texture: ChordTexture | undefined;
  intensity: number | undefined;
  stops: readonly Oklch[];
  className?: string;
}) {
  if (!texture || texture === 'smooth') return null;
  const style = { backgroundImage: layers(texture, stops), opacity: 0.1 + 0.5 * (intensity ?? DEFAULT_TEXTURE_INTENSITY) } as CSSProperties;
  return <div className={`${styles.texture} ${className ?? ''}`} data-texture={texture} style={style} aria-hidden />;
}
