/**
 * First run's opening, after Bark's: the logo strikes in over a dark field
 * crossed by a ribbon of light in Mandy's blue, the name rises under it, and
 * the whole thing fades into the welcome card. Over the whole window (a
 * portal), and any key or click skips it. With motion reduced it holds still
 * for a moment instead.
 */
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { cssOklch } from '@chord/tokens';
import { ChordMark } from '../shared/ChordMark';
import styles from './Intro.module.css';

const HOLD_MS = 2600;
const STILL_MS = 900;

const BLUE = { l: 0.55, c: 0.24, h: 264 };
const FIELD = `radial-gradient(120% 90% at 50% 40%, ${cssOklch({ l: 0.24, c: 0.08, h: 264 })} 0%, ${cssOklch({ l: 0.14, c: 0.05, h: 264 })} 55%, ${cssOklch({ l: 0.09, c: 0.02, h: 264 })} 100%)`;
const GLOW = `radial-gradient(circle, ${cssOklch(BLUE, 0.55)} 0%, ${cssOklch(BLUE, 0)} 70%)`;

const RIBBON = 'M -80 640 C 180 520, 360 760, 620 600 S 1000 420, 1180 520';

export function Intro({ onDone }: { onDone(): void }) {
  const reduced = useReducedMotion();
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setLeaving(true), reduced ? STILL_MS : HOLD_MS);
    const skip = () => setLeaving(true);
    window.addEventListener('keydown', skip, { once: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', skip);
    };
  }, [reduced]);
  return createPortal(
    <AnimatePresence onExitComplete={onDone}>
      {!leaving && (
        <motion.div
          className={styles.intro}
          style={{ background: FIELD }}
          role="presentation"
          onPointerDown={() => setLeaving(true)}
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: reduced ? 1 : 1.04 }}
          transition={{
            duration: reduced ? 0.2 : 0.6,
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          <motion.div
            className={styles.glow}
            style={{ background: GLOW }}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: reduced ? 0 : 1.4, ease: 'easeOut' }}
          />
          <svg className={styles.ribbon} viewBox="0 0 1100 800" preserveAspectRatio="xMidYMid slice" aria-hidden>
            <defs>
              <linearGradient id="intro-ribbon" x1="0" x2="1" y1="0" y2="0">
                <stop offset="0" stopColor="#0038D8" stopOpacity="0" />
                <stop offset="0.35" stopColor="#2F6BFF" />
                <stop offset="0.65" stopColor="#8FB4FF" />
                <stop offset="1" stopColor="#FFFFFF" stopOpacity="0.2" />
              </linearGradient>
              <filter id="intro-blur" x="-20%" y="-50%" width="140%" height="200%">
                <feGaussianBlur stdDeviation="26" />
              </filter>
            </defs>
            <motion.path
              d={RIBBON}
              fill="none"
              stroke="url(#intro-ribbon)"
              strokeWidth={90}
              strokeLinecap="round"
              filter="url(#intro-blur)"
              initial={{ pathLength: reduced ? 1 : 0, opacity: 0.2 }}
              animate={{
                pathLength: 1,
                opacity: 0.9,
                y: reduced ? 0 : [0, -24, 0],
              }}
              transition={{
                pathLength: { duration: 1.6, ease: [0.22, 1, 0.36, 1] },
                opacity: { duration: 1.2 },
                y: { duration: 6, repeat: Infinity, ease: 'easeInOut' },
              }}
            />
            <motion.path
              d={RIBBON}
              fill="none"
              stroke="url(#intro-ribbon)"
              strokeWidth={6}
              strokeLinecap="round"
              initial={{ pathLength: reduced ? 1 : 0 }}
              animate={{ pathLength: 1, y: reduced ? 0 : [0, -24, 0] }}
              transition={{
                pathLength: { duration: 1.6, ease: [0.22, 1, 0.36, 1] },
                y: { duration: 6, repeat: Infinity, ease: 'easeInOut' },
              }}
            />
          </svg>
          <div className={styles.center}>
            <ChordMark
              className={styles.mark}
              style={{ boxShadow: `0 0 96px ${cssOklch(BLUE, 0.6)}` }}
              strike={reduced ? { duration: 0 } : { type: 'spring', stiffness: 260, damping: 18, delay: 0.25 }}
            />
            <motion.p
              className={styles.name}
              style={{ color: cssOklch({ l: 0.98, c: 0.01, h: 264 }) }}
              initial={{ opacity: 0, y: reduced ? 0 : 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: reduced ? 0 : 0.6,
                delay: reduced ? 0 : 0.8,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              Mandy
            </motion.p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
