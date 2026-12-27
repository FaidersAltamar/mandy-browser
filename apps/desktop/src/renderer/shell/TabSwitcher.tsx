/**
 * Ctrl+Tab's cards (after Bark's tab switcher): while Ctrl is held, the
 * recent tabs main is cycling through, as cards over the page, the one it's on
 * raised. A quick Ctrl+Tab never shows them: they come after a moment. The
 * shell is lifted over the page to draw them, and goes back under after.
 */
import { nodeOf, type State } from '@chord/core';
import type { Appearance } from '@chord/tokens';
import { motion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Favicon } from '../shared/Favicon';
import { displayHost, pageTitle } from '../shared/site';
import { api } from './api';
import styles from './App.module.css';

const SHOW_AFTER_MS = 140;
/** Cards on each side of the one it's on. */
const AROUND = 3;

export function TabSwitcher({ state, appearance, host, lift }: { state: State; appearance: Appearance; host: HTMLElement | null; lift(on: boolean): void }) {
  const [cycle, setCycle] = useState<{ ids: string[]; index: number } | null>(null);
  const [shown, setShown] = useState(false);
  useEffect(
    () =>
      api.switcher.onState((next) => {
        setCycle(next);
        if (!next) setShown(false);
      }),
    [],
  );
  const cycling = cycle !== null;
  useEffect(() => {
    if (!cycling) return;
    const timer = setTimeout(() => setShown(true), SHOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [cycling]);
  const lifts = useRef(lift);
  useLayoutEffect(() => {
    lifts.current = lift;
  });
  useEffect(() => {
    if (!shown) return;
    lifts.current(true);
    return () => lifts.current(false);
  }, [shown]);
  if (!shown || !cycle || !host) return null;
  const count = cycle.ids.length;
  const span = Math.min(count, AROUND * 2 + 1);
  const first = count <= span ? 0 : cycle.index - AROUND;
  const cards = Array.from({ length: span }, (_, i) => {
    const at = (((first + i) % count) + count) % count;
    return { id: cycle.ids[at]!, at };
  });
  return createPortal(
    <div className={styles.switcherLayer}>
      <motion.div
        className={styles.tabSwitcher}
        role="listbox"
        aria-label="Pestañas recientes"
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 520, damping: 36 }}
      >
        {cards.map(({ id, at }) => {
          const tab = nodeOf(state, id);
          if (tab?.kind !== 'tab') return null;
          const site = displayHost(tab.url);
          const current = at === cycle.index;
          return (
            <motion.div key={id} layout className={styles.switcherCard} role="option" aria-selected={current} data-current={current || undefined}>
              <span className={styles.switcherIcon}>
                <span className={styles.switcherGlyph}>
                  <Favicon url={tab.url} title={tab.title} favicon={tab.favicon} appearance={appearance} />
                </span>
              </span>
              <span className={styles.switcherTitle}>{pageTitle(tab) || site || 'Nueva pestaña'}</span>
              {site && <span className={styles.switcherHost}>{site}</span>}
            </motion.div>
          );
        })}
      </motion.div>
    </div>,
    host,
  );
}
