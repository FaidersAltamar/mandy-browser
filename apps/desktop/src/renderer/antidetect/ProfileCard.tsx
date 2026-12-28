/** A profile's card, beside the panel while the pointer is on it: how it's marked, where it goes out by, and its note. */
import { identityOf, proxyLabel, tagName } from '@chord/core';
import type { SettingsSnapshot } from '@chord/ipc';
import { Pin, PinOff, Plus } from 'lucide-react';
import { api } from '../settings/api';
import { Avatar, TagMark } from './look';
import styles from './pages.module.css';
import { markProfiles, type ProfileChord } from './profile/shared';

const SMALL = { size: 14, strokeWidth: 2, 'aria-hidden': true } as const;

export function ProfileCard({ snapshot, chord }: { snapshot: SettingsSnapshot; chord: ProfileChord }) {
  const { tag, group, notes, pinned } = identityOf(snapshot.settings, chord).about ?? {};
  const started = snapshot.started.includes(chord.id);
  const open = (view: string) => void api.antidetect.show(view, [chord.id]);
  return (
    <section className={styles.card} aria-label={chord.name} onPointerEnter={() => void api.antidetect.over(true)} onPointerLeave={() => void api.antidetect.over(false)}>
      <header className={styles.cardHead}>
        <Avatar name={chord.name} theme={chord.theme} started={started} />
        <span className={styles.cardText}>
          <span className={styles.name}>{chord.name}</span>
          <span className={styles.quiet}>{started ? 'Comenzado por ti' : 'En pausa'}</span>
        </span>
        <button
          type="button"
          className={styles.close}
          aria-pressed={Boolean(pinned)}
          aria-label={pinned ? 'Desfijar perfil' : 'Fijar perfil'}
          title={pinned ? 'Desfijar' : 'Fijar arriba en la lista'}
          onClick={() => markProfiles(snapshot, [chord], { pinned: pinned ? undefined : true })}
        >
          {pinned ? <PinOff {...SMALL} /> : <Pin {...SMALL} />}
        </button>
      </header>
      <dl className={styles.facts}>
        <dt>Etiqueta</dt>
        <dd>
          <button type="button" className={styles.fact} onClick={() => open('tag')}>
            {tag && <TagMark tag={tag} theme={chord.theme} />}
            <span className={styles.name}>{tag ? tagName(tag) : 'Agregar'}</span>
          </button>
        </dd>
        <dt>Grupo</dt>
        <dd>
          <button type="button" className={styles.fact} onClick={() => open('group')}>
            <span className={styles.name}>{group ?? 'Agregar'}</span>
          </button>
        </dd>
        <dt>Proxy</dt>
        <dd>
          <button type="button" className={styles.fact} onClick={() => void api.antidetect.show(`${chord.id}/proxy`)}>
            <span className={styles.name}>{chord.proxy ? proxyLabel(chord.proxy) : 'Sin proxy'}</span>
          </button>
        </dd>
      </dl>
      <div className={styles.cardNotes}>
        <span className={styles.cardNotesHead}>
          Notas
          <button type="button" className={styles.fact} onClick={() => open('note')}>
            {!notes && <Plus {...SMALL} />}
            {notes ? 'Editar' : 'Añadir'}
          </button>
        </span>
        <p className={notes ? styles.note : styles.quiet}>{notes ?? 'Aún no hay notas.'}</p>
      </div>
    </section>
  );
}
