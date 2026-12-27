/**
 * Beside first run's cards, after Bark's: a small Mandy window in the colors
 * being picked, with this chord's name and icon in its footer, so each choice
 * shows at once. Decoration only; nothing in it can be reached.
 */
import type { Chord } from '@chord/core';
import type { SystemInfo } from '@chord/ipc';
import { BookOpen, Folder, Plus, Briefcase, Plane } from 'lucide-react';
import { cssOklch } from '@chord/tokens';
import { ChordIcon } from '../shared/ChordIcon';
import { Texture } from '../shared/Texture';
import { chordStyle } from '../shared/theme';
import styles from './Onboarding.module.css';

const FAVORITES = [
  { l: 0.62, c: 0.2, h: 25 },
  { l: 0.6, c: 0.17, h: 150 },
  { l: 0.6, c: 0.2, h: 300 },
  { l: 0.62, c: 0.16, h: 230 },
].map((c) => cssOklch(c));
const gradient = (angle: number, ...stops: [number, number, number][]) => `linear-gradient(${angle}deg, ${stops.map(([l, c, h]) => cssOklch({ l, c, h })).join(', ')})`;
/** Four pictures on the page: water, a sunset, red rock, sky. */
const SHOTS = [
  gradient(160, [0.78, 0.08, 220], [0.5, 0.1, 200], [0.35, 0.06, 160]),
  gradient(180, [0.8, 0.1, 60], [0.6, 0.15, 30]),
  gradient(200, [0.7, 0.12, 30], [0.45, 0.1, 20], [0.3, 0.03, 30]),
  gradient(170, [0.85, 0.06, 230], [0.65, 0.1, 240]),
];
const FOLDERS = [
  { name: 'Viajes', icon: Plane },
  { name: 'Trabajo', icon: Briefcase },
  { name: 'Para leer', icon: BookOpen },
];

export function OnboardingPreview({ chord, chords, info }: { chord: Chord; chords: Pick<Chord, 'id' | 'icon'>[]; info: SystemInfo }) {
  const { style } = chordStyle(chord, info);
  return (
    <div className={styles.preview} style={style} aria-hidden inert>
      <div className={styles.previewTint} />
      <Texture texture={chord.theme.texture} intensity={chord.theme.textureIntensity} stops={chord.theme.stops} />
      <div className={styles.previewSidebar}>
        <div className={styles.previewLights}>
          <span />
          <span />
          <span />
        </div>
        <div className={styles.previewUrl}>mandy.app</div>
        <div className={styles.previewFavorites}>
          {FAVORITES.map((color) => (
            <span key={color} className={styles.previewFavorite}>
              <span style={{ background: color }} />
            </span>
          ))}
        </div>
        {FOLDERS.map(({ name, icon: Icon }) => (
          <div key={name} className={styles.previewRow}>
            <Folder size={12} strokeWidth={1.75} />
            <span>{name}</span>
            <Icon className={styles.previewRowEnd} size={11} strokeWidth={1.75} />
          </div>
        ))}
        <div className={styles.previewDivider} />
        <div className={`${styles.previewRow} ${styles.previewQuiet}`}>
          <Plus size={12} strokeWidth={1.75} />
          <span>Nueva pestaña</span>
        </div>
        <div className={`${styles.previewRow} ${styles.previewActive}`}>
          <ChordIcon icon={chord.icon} size={12} />
          <span>{chord.name}</span>
        </div>
        <div className={styles.previewFooter}>
          {chords.map((c) => (
            <span key={c.id} className={styles.previewChord} data-current={c.id === chord.id || undefined}>
              <ChordIcon icon={c.icon} size={12} />
            </span>
          ))}
          <Plus className={styles.previewPlus} size={12} strokeWidth={1.75} />
        </div>
      </div>
      <div className={styles.previewPage}>
        {SHOTS.map((background) => (
          <span key={background} className={styles.previewShot} style={{ background }} />
        ))}
      </div>
    </div>
  );
}
