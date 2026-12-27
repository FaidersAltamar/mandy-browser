/**
 * An extension you're using asks for more (#732; planner's extension-asks-more mock, approved): you clicked something in it that needs this. *Allow* is
 * the highlighted button, or *Not now* when it asks for a lot. Main tells its buttons apart from a click that was meant for what was there before: it
 * hears that the card is on screen (`seen`), and an answer that comes too soon is nobody's.
 */
import type { ExtensionAskCard as Card } from '@chord/ipc';
import { useEffect, useId } from 'react';
import { api } from './api';
import { AccessHead, AccessLists, Lines } from './ExtensionAccess';
import styles from './Popover.module.css';

export function ExtensionAskCard({ card }: { card: Card }) {
  const ids = useId();
  // Painted: on screen from the next frame.
  useEffect(() => {
    const frame = requestAnimationFrame(() => void api.extensionAsk.seen(card.id));
    return () => cancelAnimationFrame(frame);
  }, [card.id]);
  const respond = (allow: boolean) => void api.extensionAsk.respond(card.id, allow);
  return (
    <div
      className={styles.card}
      role="alertdialog"
      aria-labelledby={`${ids}-title`}
      aria-describedby={`${ids}-note`}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          respond(false);
        }
        if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
      }}
    >
      <AccessHead card={card}>
        <p id={`${ids}-title`} className={styles.accessTitle}>
          <bdi className={styles.host}>{card.name}</bdi> pide más permisos
        </p>
        <div id={`${ids}-note`} className={styles.accessNote}>
          <p>Hiciste clic en algo de la extensión que lo necesita</p>
        </div>
      </AccessHead>
      <AccessLists>
        <Lines lines={card.lines} />
      </AccessLists>
      <div className={styles.actions}>
        {/* It changes nothing, as Esc doesn't (data-cancel, #797). */}
        <button type="button" className={card.lot ? styles.primary : styles.secondary} data-cancel onClick={() => respond(false)}>
          Ahora no
        </button>
        <button type="button" className={card.lot ? styles.secondary : styles.primary} onClick={() => respond(true)}>
          Permitir
        </button>
      </div>
    </div>
  );
}
