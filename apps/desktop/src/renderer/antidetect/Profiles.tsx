/** The antidetect mode's own list in the sidebar: every profile, which are started, and the way to add one. */
import { isAntidetect, nodeList, sortedChords, type State } from '@chord/core';
import { ChevronDown, ListFilter, Plus, Search, Settings2 } from 'lucide-react';
import { useState } from 'react';
import { ChordIcon } from '../shared/ChordIcon';
import { api } from '../shell/api';
import { listProfiles, ORDERS, type Order } from './order';
import { avatarStyle } from './look';
import { newAntidetectSpace } from './ShellParts';
import styles from './shell.module.css';

const ICON = { size: 14, strokeWidth: 2, 'aria-hidden': true } as const;

export function Profiles({ state, windowId, chordId }: { state: State; windowId: string; chordId: string }) {
  const [folded, setFolded] = useState(false);
  const [tool, setTool] = useState<'search' | 'filter' | null>(null);
  const [search, setSearch] = useState('');
  const [order, setOrder] = useState<Order>('mine');
  const [startedOnly, setStartedOnly] = useState(false);
  const all = sortedChords(state).filter(isAntidetect);
  const started = new Set(nodeList(state).filter((n) => n.kind === 'tab' && state.live[n.id]).map((n) => n.chordId));
  const groups = listProfiles(startedOnly ? all.filter((c) => started.has(c.id)) : all, state.settings, { order, search });
  const count = groups.reduce((n, g) => n + g.profiles.length, 0);
  const filtered = startedOnly || search.trim() !== '';
  const toggle = (which: 'search' | 'filter') => {
    setFolded(false);
    setTool((now) => (now === which ? null : which));
    // A search put away isn't left filtering the list unseen.
    if (which === 'search') setSearch('');
  };
  return (
    <section className={styles.profiles} aria-label="Perfiles">
      <header className={styles.profilesHead}>
        <button type="button" className={styles.fold} aria-expanded={!folded} onClick={() => setFolded(!folded)}>
          <ChevronDown {...ICON} className={styles.chevron} />
          <span>Perfiles</span>
          <span className={styles.count}>{filtered ? `${count} de ${all.length}` : all.length}</span>
        </button>
        <button type="button" className={styles.tool} aria-label="Buscar perfil" title="Buscar perfil" aria-pressed={tool === 'search'} onClick={() => toggle('search')}>
          <Search {...ICON} />
        </button>
        <button type="button" className={styles.tool} aria-label="Organizar y filtrar" title="Organizar y filtrar" aria-pressed={tool === 'filter' || startedOnly} onClick={() => toggle('filter')}>
          <ListFilter {...ICON} />
        </button>
        <button type="button" className={styles.tool} aria-label="Añadir perfil" title="Añadir perfil" onClick={newAntidetectSpace}>
          <Plus {...ICON} />
        </button>
      </header>
      {!folded && tool === 'search' && <input className={styles.search} type="search" value={search} placeholder="Buscar perfil" aria-label="Buscar perfil" autoFocus onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && toggle('search')} />}
      {!folded && tool === 'filter' && (
        <div className={styles.filters}>
          <select className={styles.order} aria-label="Organizar lista" value={order} onChange={(e) => setOrder(e.target.value as Order)}>
            {ORDERS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <label className={styles.only}>
            <input type="checkbox" checked={startedOnly} onChange={(e) => setStartedOnly(e.target.checked)} />
            Solo iniciados
          </label>
        </div>
      )}
      {!folded && (
        <div className={styles.profileList}>
          {groups.map(({ group, profiles }) => (
            <div key={group} role="group" aria-label={group || 'Sin grupo'}>
              {group && <p className={styles.groupName}>{group}</p>}
              {profiles.map((c) => (
                <div key={c.id} className={styles.profileRow} data-current={c.id === chordId || undefined}>
                  <button
                    type="button"
                    className={styles.profileOpen}
                    aria-current={c.id === chordId || undefined}
                    title={c.name}
                    onClick={() => void api.state.dispatch({ t: 'chord.activate', windowId, chordId: c.id })}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      void api.menu.chord(c.id, { x: e.clientX, y: e.clientY });
                    }}
                  >
                    <span className={styles.avatar} style={avatarStyle(c.theme)}>
                      <ChordIcon icon={c.icon} size={12} />
                      {started.has(c.id) && <span className={styles.dot} role="img" aria-label="Iniciado" />}
                    </span>
                    <span className={styles.profileName}>{c.name}</span>
                  </button>
                  <button type="button" className={styles.profileSettings} aria-label={`Ajustes de ${c.name}`} title="Ajustes de perfil" onClick={() => void api.settings.open(`identity/${c.id}/info`)}>
                    <Settings2 {...ICON} />
                  </button>
                </div>
              ))}
            </div>
          ))}
          {count === 0 && <p className={styles.none}>{startedOnly && !search.trim() ? 'Ningún perfil iniciado' : 'Ningún perfil coincide'}</p>}
        </div>
      )}
    </section>
  );
}
