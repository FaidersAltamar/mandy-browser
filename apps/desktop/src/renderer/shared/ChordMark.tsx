/**
 * Mandy's mark: the app icon's logo (build/icon.svg). First run's welcome and
 * Settings → About show it; only first run animates it (DESIGN.md §2).
 * `cutClassName` is kept for callers; the logo has no cutouts to fill.
 */
import { motion, type Transition } from 'motion/react';
import type { CSSProperties } from 'react';
import logo from '../assets/mandy-logo.png';

export function ChordMark({ className, style, strike }: { className?: string; style?: CSSProperties; cutClassName?: string; strike?: Transition }) {
  return strike ? (
    <motion.img className={className} style={style} src={logo} alt="" draggable={false} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={strike} />
  ) : (
    <img className={className} style={style} src={logo} alt="" draggable={false} />
  );
}
