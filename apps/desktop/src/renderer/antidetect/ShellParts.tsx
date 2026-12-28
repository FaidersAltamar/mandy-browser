/** What the sidebar has of the antidetect mode (ARCHITECTURE.md §9, *Identidad*): the button between modes, and a space's sign. */
import { identityLabel, type Identity } from '@chord/core';
import { Fingerprint } from 'lucide-react';
import { api } from '../shell/api';
import styles from './shell.module.css';

/** A new antidetect space is made step by step, in Settings. */
export const newAntidetectSpace = () => void api.settings.open('identity/new');

/** `any`: there's an antidetect space to go to; without one, the button makes the first. */
export function ModeButton({ antidetect, any, onSwitch }: { antidetect: boolean; any: boolean; onSwitch(to: boolean): void }) {
  return (
    <button
      type="button"
      className={styles.modeButton}
      aria-pressed={antidetect}
      aria-label="Modo antidetect"
      title={antidetect ? 'Modo antidetect: volver al modo normal' : 'Modo normal: cambiar a antidetect'}
      onClick={() => (!antidetect && !any ? newAntidetectSpace() : onSwitch(!antidetect))}
    >
      <Fingerprint size={16} strokeWidth={1.75} aria-hidden />
    </button>
  );
}

export function IdentitySign({ identity }: { identity: Identity }) {
  return (
    <button type="button" className={styles.identitySign} aria-label="Identidad de este espacio" title={`Antidetect: ${identityLabel(identity)}`} onClick={() => void api.settings.open('identity')}>
      <Fingerprint size={12} strokeWidth={2} aria-hidden />
    </button>
  );
}
