/** The antidetect version's panel: every profile, which are started, and how they're kept in order. */
import { antidetectOptions, identityLabel, identityOf, isAntidetect, isTrashed, nodeList, nodesOfChord, proxyLabel, sortedChords, type Chord, type State } from '@chord/core';
import type { Appearance } from '@chord/tokens';
import { ListFilter, Lock, LockOpen, Search, Settings2, StickyNote } from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Favicon } from '../shared/Favicon';
import { displayHost } from '../shared/site';
import { api } from '../shell/api';
import { Avatar } from './look';
import { listProfiles, ORDERS, type Order } from './order';
import { startProfile } from './ShellParts';
import styles from './window.module.css';

const ICON = { size: 15, strokeWidth: 1.75, 'aria-hidden': true } as const;
const DRAG = 'application/x-mandy-profile';

export function ProfilePanel({ state, windowId, chordId, appearance }: { state: State; windowId: string; chordId: string; appearance: Appearance }) {
  const options = antidetectOptions(state.settings);
  const [tool, setTool] = useState<'search' | 'filter' | null>(null);
  const [search, setSearch] = useState('');
  const [order, setOrder] = useState<Order>('mine');
  const [startedOnly, setStartedOnly] = useState(false);
  const all = sortedChords(state).filter((c) => isAntidetect(c) && !isTrashed(state.settings, c));
  const started = new Set(
    nodeList(state)
      .filter((n) => n.kind === 'tab' && state.live[n.id])
      .map((n) => n.chordId),
  );
  const groups = listProfiles(startedOnly ? all.filter((c) => started.has(c.id)) : all, state.settings, { order, search });
  const count = groups.reduce((n, g) => n + g.profiles.length, 0);
  // Dragged only where the order shown is the one it changes.
  const movable = !options.locked && order === 'mine' && !startedOnly && !search.trim();
  const set = (change: { notes?: boolean; locked?: boolean }) => void api.state.dispatch({ t: 'antidetect.options', options: change });
  const toggle = (which: 'search' | 'filter') => {
    setTool((now) => (now === which ? null : which));
    // A search put away isn't left filtering the list unseen.
    if (which === 'search') setSearch('');
  };
  return (
    <>
      <header className={styles.panelHead}>
        <h2 className={styles.panelTitle}>Perfiles</h2>
        <span className={styles.count}>{all.length}</span>
        <button
          type="button"
          className={styles.icon}
          aria-label="Proteger organización"
          aria-pressed={options.locked}
          title={options.locked ? 'Organización protegida: no se puede arrastrar' : 'Proteger organización'}
          onClick={() => set({ locked: !options.locked })}
        >
          {options.locked ? <Lock {...ICON} /> : <LockOpen {...ICON} />}
        </button>
        <button type="button" className={styles.icon} aria-label="Buscar perfil" aria-pressed={tool === 'search'} title="Buscar perfil" onClick={() => toggle('search')}>
          <Search {...ICON} />
        </button>
        <button type="button" className={styles.icon} aria-label="Organizar y filtrar" aria-pressed={tool === 'filter' || startedOnly} title="Organizar y filtrar" onClick={() => toggle('filter')}>
          <ListFilter {...ICON} />
        </button>
      </header>
      {tool === 'search' && (
        <input
          className={styles.search}
          type="search"
          value={search}
          placeholder="Buscar perfil"
          aria-label="Buscar perfil"
          autoFocus
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && toggle('search')}
        />
      )}
      {tool === 'filter' && (
        <div className={styles.filters}>
          <select className={styles.search} aria-label="Organizar lista" value={order} onChange={(e) => setOrder(e.target.value as Order)}>
            {ORDERS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <label className={styles.check}>
            <input type="checkbox" checked={startedOnly} onChange={(e) => setStartedOnly(e.target.checked)} />
            Solo iniciados
          </label>
          <label className={styles.check}>
            <input type="checkbox" checked={options.notes} onChange={(e) => set({ notes: e.target.checked })} />
            Mostrar notas
          </label>
        </div>
      )}
      <div className={styles.list}>
        {groups.map(({ group, pinned, profiles }) => (
          <div key={`${pinned} ${group}`} role="group" aria-label={pinned ? 'Fijados' : group || 'Sin grupo'}>
            {(pinned || group) && <p className={styles.group}>{pinned ? 'Fijados' : group}</p>}
            {profiles.map((c) => (
              <Card key={c.id} state={state} windowId={windowId} chord={c} current={c.id === chordId} started={started.has(c.id)} appearance={appearance} notes={options.notes} movable={movable} all={all} />
            ))}
          </div>
        ))}
        <p className={styles.total}>
          {count === all.length
            ? `${count} ${count === 1 ? 'perfil' : 'perfiles'}`
            : count > 0
              ? `${count} de ${all.length} perfiles`
              : startedOnly && !search.trim()
                ? 'Ningún perfil iniciado'
                : 'Ningún perfil coincide'}
        </p>
      </div>
    </>
  );
}

function Card({
  state,
  windowId,
  chord,
  current,
  started,
  appearance,
  notes,
  movable,
  all,
}: {
  state: State;
  windowId: string;
  chord: Chord;
  current: boolean;
  started: boolean;
  appearance: Appearance;
  notes: boolean;
  movable: boolean;
  all: readonly Chord[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState<'before' | 'after' | null>(null);
  useEffect(() => {
    if (current) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [current]);
  const identity = identityOf(state.settings, chord);
  const note = identity.about?.notes ?? '';
  const start = identity.about?.start;
  // The site's icon, once a page of it has been open here.
  const site = start ? displayHost(start) : '';
  const seen = site ? nodesOfChord(state, chord.id).find((n) => n.kind === 'tab' && n.favicon && displayHost(n.url) === site) : undefined;
  const card = [chord.name, started ? 'Iniciado' : 'En pausa', identityLabel(identity), chord.proxy ? proxyLabel(chord.proxy) : 'Sin proxy propio', note && note.slice(0, 200)]
    .filter(Boolean)
    .join('\n');
  const side = (e: DragEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return e.clientY > r.top + r.height / 2 ? 'after' : 'before';
  };
  const drop = (moved: string, after: boolean) => {
    const others = all.filter((c) => c.id !== moved);
    const at = others.findIndex((c) => c.id === chord.id);
    if (at >= 0)
      void api.state.dispatch({
        t: 'antidetect.move',
        chordId: moved,
        beforeId: after ? (others[at + 1]?.id ?? null) : chord.id,
      });
  };
  return (
    <div
      ref={ref}
      className={styles.card}
      data-current={current || undefined}
      data-over={over ?? undefined}
      draggable={movable}
      onDragStart={(e) => e.dataTransfer.setData(DRAG, chord.id)}
      onDragOver={(e) => {
        if (!movable || !e.dataTransfer.types.includes(DRAG)) return;
        e.preventDefault();
        setOver(side(e));
      }}
      onDragLeave={() => setOver(null)}
      onDrop={(e) => {
        setOver(null);
        const moved = e.dataTransfer.getData(DRAG);
        if (moved && moved !== chord.id) drop(moved, side(e) === 'after');
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        void api.menu.chord(chord.id, { x: e.clientX, y: e.clientY });
      }}
    >
      <button type="button" className={styles.cardOpen} aria-current={current || undefined} title={card} onClick={() => startProfile(state, windowId, chord.id)}>
        <Avatar name={chord.name} theme={chord.theme} started={started} />
        <span className={styles.cardText}>
          <span className={styles.cardName}>{chord.name}</span>
          {notes && note && <span className={styles.cardNote}>{note.split('\n')[0]}</span>}
        </span>
        {start && <Favicon url={start} title={site} favicon={seen?.kind === 'tab' ? seen.favicon : null} appearance={appearance} />}
      </button>
      {!notes && note && (
        <button type="button" className={styles.cardTool} aria-label={`Nota de ${chord.name}`} title={note.slice(0, 200)} onClick={() => void api.settings.open(`identity/${chord.id}/notes`)}>
          <StickyNote {...ICON} />
        </button>
      )}
      <button
        type="button"
        className={styles.cardTool}
        data-quiet
        aria-label={`Ajustes de ${chord.name}`}
        title="Ajustes de perfil"
        onClick={() => void api.settings.open(`identity/${chord.id}/info`)}
      >
        <Settings2 {...ICON} />
      </button>
    </div>
  );
}
