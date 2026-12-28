/** A box of the antidetect version's: over the whole window, or over the page it belongs to. */
import { X } from 'lucide-react';
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import styles from './pages.module.css';

export function Dialog({
  title,
  note,
  problem,
  wide,
  drawer,
  foot,
  onClose,
  onSubmit,
  children,
}: {
  title: string;
  /** Said at its foot. */
  note?: ReactNode;
  problem?: string | null;
  wide?: boolean;
  /** At the right edge, as tall as the page. */
  drawer?: boolean;
  /** Its buttons. */
  foot?: ReactNode;
  onClose(): void;
  onSubmit?(): void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    // Where you'd start, not its ×.
    (dialog.querySelector<HTMLElement>('[data-first]') ?? dialog.querySelector<HTMLElement>('[aria-checked="true"]') ?? dialog).focus();
  }, []);
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      className={drawer ? styles.drawer : styles.dialog}
      data-wide={wide || undefined}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // Beside the drawer, it goes. A box may hold what you've typed: it stays.
      onPointerDown={(e) => drawer && e.target === ref.current && onClose()}
    >
      <form
        className={styles.sheet}
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit?.();
        }}
      >
        <header className={styles.head}>
          <h1 id={id} className={styles.title}>
            {title}
          </h1>
          <button type="button" className={styles.close} aria-label="Cerrar" title="Cerrar" onClick={onClose}>
            <X size={16} strokeWidth={2} aria-hidden />
          </button>
        </header>
        <div className={styles.body}>{children}</div>
        {foot && (
          <footer className={styles.foot}>
            <span className={styles.footNote} data-problem={problem ? true : undefined} role="status">
              {problem ?? note}
            </span>
            {foot}
          </footer>
        )}
      </form>
    </dialog>
  );
}
