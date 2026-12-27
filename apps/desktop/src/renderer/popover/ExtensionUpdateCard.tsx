/**
 * An extension's update asks for more than you agreed to (#591; docs/decisions/S24-extension-permissions/mock.html): what's new in it, and
 * whether you want it. Or Chord doesn't know that you agreed to what it has (the record is lost, say): then it asks about that too, apart from
 * what's new. It opens from *Review* alone, so it has the keyboard, on *Keep the old version*.
 */
import type { ExtensionUpdateCard as Card } from '@chord/ipc';
import { useEffect, useId, useRef } from 'react';
import { api } from './api';
import { AccessHead, AccessLists, Lines } from './ExtensionAccess';
import styles from './Popover.module.css';

export function ExtensionUpdateCard({ card }: { card: Card }) {
  const ids = useId();
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => keep.current?.focus(), []);
  const lost = card.already.length > 0;
  const respond = (update: boolean) => void api.extensionUpdate.respond(card.id, update);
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
        // Held since *Review*: that was the answer to another question.
        if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
      }}
    >
      <AccessHead card={card}>
        <p id={`${ids}-title`} className={styles.accessTitle}>
          La actualización de <bdi className={styles.host}>{card.name}</bdi> {lost ? 'necesita tu aprobación' : 'pide más permisos'}
        </p>
        <div id={`${ids}-note`} className={styles.accessNote}>
          {lost && <p>Mandy no sabe qué le has permitido, así que pregunta por todo</p>}
          <p>Sigue funcionando como está hasta que elijas</p>
          <p>No recibirá actualizaciones, ni siquiera correcciones de seguridad, hasta que lo permitas</p>
        </div>
      </AccessHead>
      <AccessLists>
        {lost && <Lines intro="Ya puede:" lines={card.already} />}
        {card.lines.length > 0 && <Lines intro="También podría:" lines={card.lines} />}
      </AccessLists>
      <div className={styles.actions}>
        <button type="button" className={styles.secondary} onClick={() => respond(true)}>
          Actualizar
        </button>
        {/* It changes nothing, as Esc doesn't: it works at once, as Cancel does (data-cancel, #797). */}
        <button ref={keep} type="button" className={styles.primary} data-cancel onClick={() => respond(false)}>
          Conservar la versión anterior
        </button>
      </div>
    </div>
  );
}
