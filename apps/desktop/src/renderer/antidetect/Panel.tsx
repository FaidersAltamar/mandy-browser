/** The antidetect version's panel: every profile, which are started, how they're kept in order, and several changed at once. */
import {
  antidetectOptions,
  identityLabel,
  identityOf,
  isAntidetect,
  isTrashed,
  nodeList,
  proxyLabel,
  sortedChords,
  tagName,
  TRASH_DAYS,
  type AboutChange,
  type Chord,
  type ProfileState,
  type State,
} from '@chord/core';
import { ChevronDown, ChevronRight, Ellipsis, EllipsisVertical, FolderInput, Lock, LockOpen, Menu, RotateCcw, Search, Tag, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent, type MouseEvent, type ReactNode } from 'react';
import { api } from '../shell/api';
import { Avatar, StateDot, TagMark } from './look';
import { listProfiles, ORDERS, type Order } from './order';
import { startProfile, under } from './ShellParts';
import styles from './window.module.css';

const ICON = { size: 15, strokeWidth: 1.75, 'aria-hidden': true } as const;
const DRAG = 'application/x-mandy-profile';

export function ProfilePanel({
  state,
  windowId,
  chordId,
  selecting,
  toasts,
  children,
}: {
  state: State;
  windowId: string;
  chordId: string;
  /** The window is in *Modo de selección*. */
  selecting: boolean;
  toasts: ReactNode;
  /** Its footer, but while you select. */
  children: ReactNode;
}) {
  const options = antidetectOptions(state.settings);
  const [searching, setSearching] = useState(false);
  const [search, setSearch] = useState('');
  const [startedOnly, setStartedOnly] = useState(false);
  const [picks, setPicked] = useState<ReadonlySet<string>>(new Set());
  /** Null: not selecting. */
  const picked = selecting ? picks : null;
  const all = sortedChords(state).filter((c) => isAntidetect(c) && !isTrashed(state.settings, c));
  const started = new Set(
    nodeList(state)
      .filter((n) => n.kind === 'tab' && state.live[n.id])
      .map((n) => n.chordId),
  );
  const { order } = options;
  const groups = listProfiles(startedOnly ? all.filter((c) => started.has(c.id)) : all, state.settings, { order, search });
  const visible = groups.flatMap((g) => g.profiles);
  const chosen = visible.filter((c) => picked?.has(c.id)).map((c) => c.id);
  // Dragged only where the order shown is the one it changes.
  const movable = !options.locked && order === 'mine' && !startedOnly && !search.trim() && !picked;
  const set = (change: { notes?: boolean; locked?: boolean; order?: Order; folded?: string[] }) => void api.state.dispatch({ t: 'antidetect.options', options: change });
  const mark = (about: Pick<AboutChange, 'group' | 'tag' | 'state' | 'pinned'>, chordIds = chosen) => void api.state.dispatch({ t: 'antidetect.about', chordIds, about });

  const select = (ids: Iterable<string>) => {
    setPicked(new Set(ids));
    if (!selecting) void api.antidetect.show('select');
  };
  const leave = () => void api.antidetect.hide();
  const toggle = (id: string) => select(picked?.has(id) ? [...picked].filter((other) => other !== id) : [...(picked ?? []), id]);
  /** A box for those selected. */
  const ask = (view: 'group' | 'tag' | 'rename' | 'trash', ids = chosen) => void api.antidetect.show(view, ids);
  const toggleSearch = () => {
    // A search put away isn't left filtering the list unseen.
    setSearch('');
    setSearching((now) => !now);
  };

  const listMenu = async (button: HTMLElement) => {
    const some = chosen.length > 0;
    const id = await api.antidetect.menu(
      [
        { id: 'select', label: 'Seleccionar varios', enabled: all.length > 0 },
        { id: 'all', label: 'Seleccionar todo', enabled: visible.length > 0 },
        {},
        { label: 'Organizar lista', submenu: ORDERS.map((o) => ({ id: `order:${o.value}`, label: o.label, checked: o.value === order })) },
        { id: 'started', label: 'Mostrar solo iniciados', checked: startedOnly },
        { id: 'locked', label: 'Proteger organización', checked: options.locked },
        {},
        { id: 'states', label: options.states.length > 0 ? 'Estados de perfil' : 'Crear estados de perfil' },
        {
          label: 'Acciones masivas',
          submenu: [
            { id: 'ask:group', label: 'Mover a un grupo', enabled: some },
            { id: 'ask:trash', label: 'Eliminar seleccionados', enabled: some },
            { id: 'ask:tag', label: 'Cambiar etiqueta', enabled: some },
            { id: 'ask:rename', label: 'Renombrar', enabled: some },
          ],
        },
        {},
        { id: 'deleted', label: 'Recientemente eliminado' },
      ],
      under(button),
    );
    const wanted = ORDERS.find((o) => id === `order:${o.value}`);
    if (wanted) set({ order: wanted.value });
    else if (id === 'select') select([]);
    else if (id === 'all') select(visible.map((c) => c.id));
    else if (id === 'started') setStartedOnly(!startedOnly);
    else if (id === 'locked') set({ locked: !options.locked });
    else if (id === 'states' || id === 'deleted') void api.antidetect.show(id);
    else if (id?.startsWith('ask:')) ask(id.slice(4) as 'group');
  };

  const moreMenu = async (button: HTMLElement) => {
    const running = chosen.filter((id) => started.has(id));
    const id = await api.antidetect.menu(
      [
        { id: 'ask:group', label: 'Mover a un grupo' },
        { id: 'ask:trash', label: 'Eliminar seleccionados' },
        { id: 'ask:tag', label: 'Cambiar etiqueta' },
        { id: 'ask:rename', label: 'Renombrar' },
        {},
        { label: 'Cambiar estado', enabled: options.states.length > 0, submenu: [...options.states.map((s) => ({ id: `state:${s.id}`, label: s.name })), {}, { id: 'state:', label: 'Sin estado' }] },
        { id: 'pin', label: 'Fijar' },
        { id: 'unpin', label: 'Desfijar' },
        { id: 'pause', label: 'Pausar', enabled: running.length > 0 },
      ],
      under(button),
    );
    if (id?.startsWith('state:')) mark({ state: id.slice(6) || null });
    else if (id === 'pin' || id === 'unpin') mark({ pinned: id === 'pin' ? true : null });
    else if (id === 'pause') void api.antidetect.pause(running);
    else if (id?.startsWith('ask:')) ask(id.slice(4) as 'group');
  };

  const groupMenu = async (e: MouseEvent, profiles: readonly Chord[]) => {
    e.preventDefault();
    const ids = profiles.map((c) => c.id);
    const id = await api.antidetect.menu(
      [
        { id: 'select', label: 'Seleccionar sus perfiles' },
        { id: 'group', label: 'Mover a otro grupo' },
        { id: 'undo', label: 'Deshacer grupo' },
      ],
      { x: e.clientX, y: e.clientY, width: 0, height: 0 },
    );
    if (id === 'undo') mark({ group: null }, ids);
    else if (id === 'group') ask('group', ids);
    else if (id) select(ids);
  };

  const stateMenu = async (button: HTMLElement, id: string, now: string | undefined) => {
    const chosenState = await api.antidetect.menu(
      [...options.states.map((s) => ({ id: `=${s.id}`, label: s.name, checked: s.id === now })), {}, { id: 'none', label: 'Sin estado' }, { id: 'page', label: 'Configurar estados…' }],
      under(button),
    );
    if (chosenState === 'page') void api.antidetect.show('states');
    else if (chosenState) mark({ state: chosenState === 'none' ? null : chosenState.slice(1) }, [id]);
  };

  return (
    <div className={styles.panelBody} onKeyDown={(e) => e.key === 'Escape' && picked && leave()}>
      {picked ? (
        <header className={styles.panelHead}>
          <h2 className={styles.panelTitle} role="status">
            Seleccionado {chosen.length}
          </h2>
          <span className={styles.push} />
          <button type="button" className={styles.link} onClick={() => select(chosen.length === visible.length ? [] : visible.map((c) => c.id))}>
            {chosen.length === visible.length ? 'Ninguno' : 'Todos'}
          </button>
          <button type="button" className={styles.icon} aria-label="Cancelar selección" title="Cancelar selección" onClick={leave}>
            <X {...ICON} />
          </button>
        </header>
      ) : (
        <header className={styles.panelHead}>
          <h2 className={styles.panelTitle}>Perfiles</h2>
          <span className={styles.count}>{all.length}</span>
          <button
            type="button"
            className={styles.icon}
            aria-label="Proteger organización"
            aria-pressed={options.locked}
            title={options.locked ? 'Organización protegida: los perfiles no se arrastran' : 'Proteger organización'}
            onClick={() => set({ locked: !options.locked })}
          >
            {options.locked ? <Lock {...ICON} /> : <LockOpen {...ICON} />}
          </button>
          <button type="button" className={styles.icon} aria-label="Buscar perfil" aria-pressed={searching} title="Buscar perfil" onClick={toggleSearch}>
            <Search {...ICON} />
          </button>
          <button
            type="button"
            className={styles.icon}
            aria-label="Opciones de la lista"
            aria-haspopup="menu"
            aria-pressed={startedOnly}
            title="Seleccionar, organizar y filtrar"
            onClick={(e) => void listMenu(e.currentTarget)}
          >
            <Menu {...ICON} />
          </button>
        </header>
      )}
      {searching && (
        <input
          className={styles.search}
          type="search"
          value={search}
          placeholder="Nombre, grupo, etiqueta o nota"
          aria-label="Buscar perfil"
          autoFocus
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && toggleSearch()}
        />
      )}
      <div className={styles.list}>
        {groups.map(({ group, pinned, profiles }) => {
          // What you look for is shown wherever it is.
          const folded = !pinned && Boolean(group) && !search.trim() && options.folded.includes(group);
          return (
            <div key={`${pinned} ${group}`} role="group" aria-label={pinned ? 'Fijados' : group || 'Sin grupo'}>
              {pinned && <p className={styles.group}>Fijados</p>}
              {!pinned && group && (
                <button
                  type="button"
                  className={styles.group}
                  aria-expanded={!folded}
                  onClick={() => set({ folded: folded ? options.folded.filter((g) => g !== group) : [...options.folded, group] })}
                  onContextMenu={(e) => void groupMenu(e, profiles)}
                >
                  {folded ? <ChevronRight size={12} aria-hidden /> : <ChevronDown size={12} aria-hidden />}
                  <span className={styles.groupName}>{group}</span>
                  <span>{profiles.length}</span>
                </button>
              )}
              {!folded &&
                profiles.map((c) => (
                  <Card
                    key={c.id}
                    state={state}
                    chord={c}
                    current={c.id === chordId}
                    started={started.has(c.id)}
                    notes={options.notes}
                    hover={options.card && !picked}
                    states={options.states}
                    movable={movable}
                    all={all}
                    picked={picked ? picked.has(c.id) : null}
                    onOpen={(many) => (picked || many ? toggle(c.id) : startProfile(state, windowId, c.id))}
                    onState={(button, now) => void stateMenu(button, c.id, now)}
                  />
                ))}
            </div>
          );
        })}
        <p className={styles.total}>
          {visible.length === all.length
            ? `${all.length} ${all.length === 1 ? 'perfil' : 'perfiles'}`
            : visible.length > 0
              ? `${visible.length} de ${all.length} perfiles`
              : startedOnly && !search.trim()
                ? 'Ningún perfil iniciado'
                : 'Ningún perfil coincide'}
        </p>
      </div>
      {toasts}
      {picked ? (
        <footer className={styles.foot} role="toolbar" aria-label="Con los seleccionados">
          <button type="button" className={styles.tool} disabled={chosen.length === 0} onClick={() => ask('group')}>
            <FolderInput {...ICON} />
            Grupo
          </button>
          <button type="button" className={styles.tool} disabled={chosen.length === 0} onClick={() => ask('trash')}>
            <Trash2 {...ICON} />
            Eliminar
          </button>
          <button type="button" className={styles.tool} disabled={chosen.length === 0} aria-haspopup="menu" onClick={(e) => void moreMenu(e.currentTarget)}>
            <Ellipsis {...ICON} />
            Más
          </button>
        </footer>
      ) : (
        children
      )}
    </div>
  );
}

function Card({
  state,
  chord,
  current,
  started,
  notes,
  hover,
  states,
  movable,
  all,
  picked,
  onOpen,
  onState,
}: {
  state: State;
  chord: Chord;
  current: boolean;
  started: boolean;
  notes: boolean;
  /** Pointing at it shows its card (ProfileCard.tsx). */
  hover: boolean;
  states: readonly ProfileState[];
  movable: boolean;
  all: readonly Chord[];
  /** Null: not selecting. */
  picked: boolean | null;
  /** `many`: with ⌘ or Ctrl, which starts a selection. */
  onOpen(many: boolean): void;
  onState(button: HTMLElement, now: string | undefined): void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState<'before' | 'after' | null>(null);
  useEffect(() => {
    if (current) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [current]);
  const identity = identityOf(state.settings, chord);
  const { notes: note = '', tag, state: stateId } = identity.about ?? {};
  const own = states.find((s) => s.id === stateId);
  const card = [
    chord.name,
    started ? 'Iniciado' : 'En pausa',
    tag && `Etiqueta: ${tagName(tag)}`,
    own && `Estado: ${own.name}`,
    identityLabel(identity),
    chord.proxy ? proxyLabel(chord.proxy) : 'Sin proxy propio',
    note && note.slice(0, 200),
  ]
    .filter(Boolean)
    .join('\n');
  const side = (e: DragEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return e.clientY > r.top + r.height / 2 ? 'after' : 'before';
  };
  const drop = (moved: string, after: boolean) => {
    const others = all.filter((c) => c.id !== moved);
    const at = others.findIndex((c) => c.id === chord.id);
    if (at >= 0) void api.state.dispatch({ t: 'antidetect.move', chordId: moved, beforeId: after ? (others[at + 1]?.id ?? null) : chord.id });
  };
  return (
    <div
      ref={ref}
      className={styles.card}
      data-current={current || undefined}
      data-picked={picked || undefined}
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
      onPointerEnter={(e) => hover && void api.antidetect.point({ chordId: chord.id, top: e.currentTarget.getBoundingClientRect().top })}
      onPointerLeave={() => hover && void api.antidetect.point(null)}
      onPointerDown={() => hover && void api.antidetect.point(null)}
    >
      <button type="button" className={styles.cardOpen} aria-current={current || undefined} aria-pressed={picked ?? undefined} title={hover ? undefined : card} onClick={(e) => onOpen(e.metaKey || e.ctrlKey)}>
        <Avatar name={chord.name} theme={chord.theme} started={started} />
        <span className={styles.cardText}>
          <span className={styles.cardName}>{chord.name}</span>
          {notes && note && <span className={styles.cardNote}>{note.split('\n')[0]}</span>}
        </span>
        {tag && <TagMark tag={tag} theme={chord.theme} />}
      </button>
      {picked === null && (
        <>
          {states.length > 0 && (
            <button
              type="button"
              className={styles.cardTool}
              data-quiet={own ? undefined : true}
              aria-haspopup="menu"
              aria-label={`Estado de ${chord.name}: ${own?.name ?? 'ninguno'}`}
              title={own?.name ?? 'Poner estado'}
              onClick={(e) => onState(e.currentTarget, stateId)}
            >
              <StateDot color={own?.color ?? null} />
            </button>
          )}
          {!tag && (
            <button type="button" className={styles.cardTool} data-quiet aria-label={`Etiqueta de ${chord.name}`} title="Cambiar etiqueta" onClick={() => void api.antidetect.show('tag', [chord.id])}>
              <Tag {...ICON} />
            </button>
          )}
          <button
            type="button"
            className={styles.cardTool}
            data-quiet
            aria-label={`Opciones de ${chord.name}`}
            aria-haspopup="menu"
            title="Opciones del perfil"
            onClick={(e) => {
              const { x, y, height } = under(e.currentTarget);
              void api.menu.chord(chord.id, { x, y: y + height });
            }}
          >
            <EllipsisVertical {...ICON} />
          </button>
        </>
      )}
    </div>
  );
}

const DAY = 24 * 60 * 60 * 1000;

/** *Papelera*, in the panel's place: the profiles deleted lately, to put back or delete for good. */
export function TrashPanel({ state, toasts }: { state: State; toasts: ReactNode }) {
  const [search, setSearch] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const at = (c: Chord) => identityOf(state.settings, c).about?.trashed ?? 0;
  const all = sortedChords(state)
    .filter((c) => isAntidetect(c) && isTrashed(state.settings, c))
    .sort((a, b) => at(b) - at(a));
  const wanted = (search ?? '').trim().toLowerCase();
  const shown = all.filter((c) => c.name.toLowerCase().includes(wanted));
  const left = (c: Chord) => Math.max(0, Math.ceil(TRASH_DAYS - (now - at(c)) / DAY));
  const restore = (chords: readonly Chord[]) => void api.antidetect.trash(chords.map((c) => c.id), false);
  const erase = (chords: readonly Chord[]) => void api.antidetect.show('erase', chords.map((c) => c.id));
  const leave = () => void api.antidetect.hide();
  const more = async (button: HTMLElement) => {
    const id = await api.antidetect.menu(
      [
        { id: 'restore', label: 'Restaurar todos', enabled: all.length > 0 },
        { id: 'erase', label: 'Vaciar papelera', enabled: all.length > 0 },
      ],
      under(button),
    );
    if (id === 'restore') restore(all);
    else if (id === 'erase') erase(all);
  };
  return (
    <div className={styles.panelBody} onKeyDown={(e) => e.key === 'Escape' && leave()}>
      <header className={styles.panelHead}>
        <h2 className={styles.panelTitle}>Papelera</h2>
        <span className={styles.count}>{all.length}</span>
        <button type="button" className={styles.icon} aria-label="Buscar en la papelera" aria-pressed={search !== null} title="Buscar" onClick={() => setSearch(search === null ? '' : null)}>
          <Search {...ICON} />
        </button>
        <button type="button" className={styles.icon} aria-label="Opciones de la papelera" aria-haspopup="menu" title="Opciones" onClick={(e) => void more(e.currentTarget)}>
          <Ellipsis {...ICON} />
        </button>
        <button type="button" className={styles.icon} aria-label="Cerrar la papelera" title="Cerrar" onClick={leave}>
          <X {...ICON} />
        </button>
      </header>
      {search !== null && <input className={styles.search} type="search" value={search} placeholder="Buscar perfil eliminado" aria-label="Buscar perfil eliminado" autoFocus onChange={(e) => setSearch(e.target.value)} />}
      <div className={styles.list}>
        {shown.map((c) => (
          <div key={c.id} className={styles.card}>
            <div className={styles.cardOpen}>
              <Avatar name={c.name} theme={c.theme} />
              <span className={styles.cardText}>
                <span className={styles.cardName}>{c.name}</span>
                <span className={styles.cardNote}>{left(c) === 1 ? 'Queda 1 día' : `Quedan ${left(c)} días`}</span>
              </span>
            </div>
            <button type="button" className={styles.cardTool} aria-label={`Restaurar ${c.name}`} title="Restaurar" onClick={() => restore([c])}>
              <RotateCcw {...ICON} />
            </button>
            <button type="button" className={styles.cardTool} aria-label={`Eliminar para siempre ${c.name}`} title="Eliminar para siempre" onClick={() => erase([c])}>
              <Trash2 {...ICON} />
            </button>
          </div>
        ))}
        {all.length === 0 && (
          <div className={styles.bin}>
            <Trash2 size={22} strokeWidth={1.5} aria-hidden />
            <p className={styles.panelTitle}>Papelera vacía</p>
            <p className={styles.cardText}>Los perfiles eliminados quedan aquí {TRASH_DAYS} días.</p>
          </div>
        )}
        {all.length > 0 && shown.length === 0 && <p className={styles.total}>Ningún perfil coincide</p>}
      </div>
      {toasts}
    </div>
  );
}
