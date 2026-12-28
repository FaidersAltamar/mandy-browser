/** The profiles, by group: each opens, or has its settings changed; several chosen are moved to a group or deleted at once. */
import { antidetectOptions, identityLabel, identityOf, isAntidetect, isTrashed, MAX_GROUP, proxyLabel, type Identity } from '@chord/core';
import type { SettingsSnapshot } from '@chord/ipc';
import { useState } from 'react';
import { api } from '../settings/api';
import { SectionHeader } from '../settings/controls';
import settings from '../settings/Settings.module.css';
import styles from './antidetect.module.css';
import { Avatar, StateDot, TagMark } from './look';
import { listProfiles, ORDERS, type Order } from './order';
import { Select, withAbout } from './profile/shared';

export function ProfileList({ snapshot, onView }: { snapshot: SettingsSnapshot; onView(view: string): void }) {
  const all = snapshot.settings.identity;
  const profiles = snapshot.chords.filter((c) => isAntidetect(c) && !isTrashed(snapshot.settings, c));
  const [search, setSearch] = useState('');
  const [order, setOrder] = useState<Order>(antidetectOptions(snapshot.settings).order);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [group, setGroup] = useState('');
  const [sure, setSure] = useState(false);
  const running = new Set(snapshot.started);
  const chosen = profiles.filter((p) => picked.has(p.id));
  const shown = listProfiles(profiles, snapshot.settings, { order, search });
  const visible = shown.flatMap((g) => g.profiles);
  const pick = (ids: string[], on: boolean) => {
    setSure(false);
    setPicked((now) => new Set(on ? [...now, ...ids] : [...now].filter((id) => !ids.includes(id))));
  };
  const move = () => {
    const moved = Object.fromEntries(chosen.map((p): [string, Identity] => [p.id, withAbout(identityOf(snapshot.settings, p), { group: group.trim() })]));
    void api.settings.set({ identity: { ...all, chords: { ...all.chords, ...moved } } });
    setPicked(new Set());
    setGroup('');
  };
  const remove = async () => {
    if (!sure) return setSure(true);
    setPicked(new Set());
    setSure(false);
    await api.antidetect.trash(chosen.map((p) => p.id), true).catch(() => undefined);
  };
  const everyone = visible.length > 0 && visible.every((p) => picked.has(p.id));

  return (
    <>
      <SectionHeader title="Perfiles" description="Cada perfil es un espacio antidetect: tiene sus propios inicios de sesión, su conexión y su dispositivo. Nada de la versión normal se ve aquí." />
      <div className={styles.toolbar}>
        <input className={styles.input} type="search" value={search} placeholder="Buscar perfil" aria-label="Buscar perfil" onChange={(e) => setSearch(e.target.value)} />
        <Select label="Organizar lista" value={order} options={ORDERS} onChange={(v) => setOrder(v as Order)} />
        <button type="button" className={styles.primary} onClick={() => onView('new')}>
          Añadir nuevo
        </button>
      </div>

      {profiles.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.fieldLabel}>Todavía no hay perfiles</p>
          <p className={styles.fieldNote}>Crea el primero paso a paso: nombre, sistema, proxy y cookies.</p>
        </div>
      ) : (
        <div className={styles.listHead}>
          <label className={styles.inline}>
            <input type="checkbox" checked={everyone} onChange={(e) => pick(visible.map((p) => p.id), e.target.checked)} />
            {chosen.length > 0 ? `${chosen.length} de ${profiles.length} seleccionados` : `${profiles.length} ${profiles.length === 1 ? 'perfil' : 'perfiles'}`}
          </label>
          {chosen.length > 0 && (
            <span className={styles.actions}>
              <input className={styles.value} value={group} maxLength={MAX_GROUP} list="profile-groups" placeholder="Grupo (vacío: ninguno)" aria-label="Grupo" onChange={(e) => setGroup(e.target.value)} />
              <button type="button" className={styles.button} onClick={move}>
                Mover a un grupo
              </button>
              {chosen.some((p) => running.has(p.id)) && (
                <button type="button" className={styles.button} onClick={() => void api.antidetect.pause(chosen.map((p) => p.id))}>
                  Pausar
                </button>
              )}
              <button type="button" className={styles.danger} onClick={() => void remove()}>
                {sure ? `Confirmar: eliminar ${chosen.length}` : 'Eliminar'}
              </button>
            </span>
          )}
        </div>
      )}
      <Groups snapshot={snapshot} />

      {shown.map(({ group: name, pinned, profiles: list }) => (
        <section key={`${pinned} ${name}`} aria-label={pinned ? 'Fijados' : name || 'Sin grupo'}>
          {(pinned || name) && <h2 className={settings.groupTitle}>{pinned ? 'Fijados' : name}</h2>}
          <div className={`${settings.group} ${styles.list}`}>
            {list.map((p) => (
              <div key={p.id} className={styles.profile}>
                <input type="checkbox" checked={picked.has(p.id)} aria-label={`Seleccionar ${p.name}`} onChange={(e) => pick([p.id], e.target.checked)} />
                <button type="button" className={styles.profileMain} onClick={() => onView(`${p.id}/info`)}>
                  <Avatar name={p.name} theme={p.theme} started={running.has(p.id)} />
                  <span className={styles.profileText}>
                    <span className={styles.fieldLabel}>{p.name}</span>
                    <span className={styles.fieldNote}>
                      {identityLabel(identityOf(snapshot.settings, p))} · {p.proxy ? proxyLabel(p.proxy) : 'Sin proxy propio'}
                    </span>
                  </span>
                  <Marks snapshot={snapshot} chord={p} />
                </button>
                {running.has(p.id) && (
                  <button type="button" className={styles.button} aria-label={`Pausar ${p.name}`} onClick={() => void api.antidetect.pause([p.id])}>
                    Pausar
                  </button>
                )}
                <button type="button" className={styles.button} aria-label={`${running.has(p.id) ? 'Abrir' : 'Iniciar'} ${p.name}`} onClick={() => void api.antidetect.open(p.id)}>
                  {running.has(p.id) ? 'Abrir' : 'Iniciar'}
                </button>
              </div>
            ))}
          </div>
        </section>
      ))}
      {profiles.length > 0 && visible.length === 0 && <p className={settings.groupNote}>Ningún perfil coincide con la búsqueda.</p>}
      <p className={settings.groupNote}>
        Los SharedWorker se bloquean en estos perfiles, porque mostrarían tu dispositivo real: si un sitio falla, puede ser por eso. El historial, las descargas, el archivo y los favoritos de cada perfil son solo suyos.
      </p>
    </>
  );
}

/** Its state and its tag, as the panel shows them. */
function Marks({ snapshot, chord }: { snapshot: SettingsSnapshot; chord: SettingsSnapshot['chords'][number] }) {
  const { tag, state } = identityOf(snapshot.settings, chord).about ?? {};
  const own = antidetectOptions(snapshot.settings).states.find((s) => s.id === state);
  return (
    <span className={styles.marks}>
      {own && (
        <>
          <StateDot color={own.color} />
          <span className={styles.fieldNote}>{own.name}</span>
        </>
      )}
      {tag && <TagMark tag={tag} theme={chord.theme} />}
    </span>
  );
}

/** The groups there are, offered where one is typed. */
export function Groups({ snapshot }: { snapshot: SettingsSnapshot }) {
  const groups = new Set(snapshot.chords.filter(isAntidetect).map((c) => identityOf(snapshot.settings, c).about?.group));
  return (
    <datalist id="profile-groups">
      {[...groups].filter((g) => g !== undefined).map((g) => (
        <option key={g} value={g} />
      ))}
    </datalist>
  );
}
