/** Anotaciones: kept on this computer, with the profile. */
import { MAX_NOTES } from '@chord/core';
import { useState } from 'react';
import { SectionHeader } from '../../settings/controls';
import settings from '../../settings/Settings.module.css';
import styles from '../antidetect.module.css';
import { Field } from '../parts';
import { useIdentity, withAbout, type PageProps } from './shared';

export function NotesPage(props: PageProps) {
  const { identity, save } = useIdentity(props);
  const saved = identity.about?.notes ?? '';
  const [text, setText] = useState(saved);
  const changed = text.trim() !== saved.trim();
  return (
    <>
      <SectionHeader title="Anotaciones" description={`Lo que quieras recordar de ${props.chord.name}. Se guardan sin cifrar en esta computadora: no pongas contraseñas.`} />
      <div className={settings.group}>
        <Field label="Nota">
          <textarea className={styles.notes} rows={12} maxLength={MAX_NOTES} value={text} placeholder="Escribe aquí" aria-label="Nota" onChange={(e) => setText(e.target.value)} />
        </Field>
        <div className={styles.footer}>
          <span className={styles.fieldNote} role="status">
            {changed ? 'Sin guardar' : saved ? 'Guardada' : ''}
          </span>
          <button type="button" className={styles.primary} disabled={!changed} onClick={() => save(withAbout(identity, { notes: text.trim() }))}>
            Guardar nota
          </button>
        </div>
      </div>
    </>
  );
}
