/**
 * Adding an extension (#591; docs/decisions/S24-extension-permissions/plan.md): what it asks for, before anything of it runs. It comes a while
 * after your click, so it never takes the keyboard: it's announced, and F6 goes to it.
 */
import type { ExtensionAddCard as Card } from '@chord/ipc';
import { useId } from 'react';
import { api } from './api';
import { AccessHead, AccessLists, Lines } from './ExtensionAccess';
import styles from './Popover.module.css';

/** What it asks, in one line: its name, and what's announced. */
export const addAsks = ({ name, chord }: Card): string => `¿Agregar ${name}${chord === null ? '' : ` a ${chord}`}?`;

export function ExtensionAddCard({ card }: { card: Card }) {
  const ids = useId();
  const respond = (answer: 'add' | 'cancel' | 'store') => void api.extensionAdd.respond(card.id, answer);
  return (
    <div
      className={styles.card}
      role="alertdialog"
      aria-labelledby={`${ids}-title`}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        respond('cancel');
      }}
    >
      <AccessHead card={card}>
        <p id={`${ids}-title`} className={styles.accessTitle}>
          ¿Agregar <bdi className={styles.host}>{card.name}</bdi>
          {card.chord !== null && (
            <>
              {' '}
              a <bdi>{card.chord}</bdi>
            </>
          )}
          ?
        </p>
        <p className={styles.accessFrom}>
          Desde{' '}
          <button type="button" className={styles.accessMore} onClick={() => respond('store')}>
            Chrome Web Store
          </button>
        </p>
      </AccessHead>
      {card.lines.length > 0 ? (
        <AccessLists>
          <Lines intro="Podrá:" lines={card.lines} />
        </AccessLists>
      ) : (
        <p className={styles.accessIntro}>No pide ver tus sitios ni tus inicios de sesión.</p>
      )}
      {/* Each where it always is. The filled one is adding it, unless that's a lot. */}
      <div className={styles.actions}>
        <button type="button" className={card.lot ? styles.primary : styles.secondary} data-cancel onClick={() => respond('cancel')}>
          Cancelar
        </button>
        <button type="button" className={card.lot ? styles.secondary : styles.primary} onClick={() => respond('add')}>
          Agregar
        </button>
      </div>
    </div>
  );
}
