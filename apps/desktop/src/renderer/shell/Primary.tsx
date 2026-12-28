import type { ReactNode } from 'react';
import styles from './Onboarding.module.css';

/** First run's main button. `waiting`: not ready yet (an import still reading); it keeps the keyboard, but does nothing. */
export function Primary({ children, onClick, disabled, waiting }: { children: ReactNode; onClick(): void; disabled?: boolean; waiting?: boolean }) {
  return (
    <button type="button" className={styles.primary} data-primary disabled={disabled} aria-disabled={waiting || undefined} onClick={() => !waiting && onClick()}>
      {children}
      <kbd className={styles.enter} aria-hidden>
        ↵
      </kbd>
    </button>
  );
}
