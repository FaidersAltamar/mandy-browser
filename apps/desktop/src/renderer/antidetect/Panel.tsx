/** The antidetect version's panel: every profile, which are started, how they're kept in order, and several changed at once. */
import {
  antidetectOptions,
  dueOf,
  identityLabel,
  identityOf,
  isAntidetect,
  isTrashed,
  nodeList,
  noteLine,
  petOf,
  proxyLabel,
  sortedChords,
  tagName,
  TRASH_DAYS,
  type AboutChange,
  type Chord,
  type ProfileState,
  type ProfileView,
  type State,
} from '@chord/core';
import { ChevronRight, Ellipsis, EllipsisVertical, Folder, FolderInput, FolderOpen, Inbox, Lock, LockOpen, Menu, Pin, Plus, RotateCcw, Search, Tag, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { api } from '../shell/api';
import { platformName } from './logos';
import { Avatar, StateDot, TagMark } from './look';
import { dueAmong, listProfiles, LOOSE, ORDERS, VIEWS, type Order } from './order';
import { startProfile, under } from './ShellParts';
import styles from './window.module.css';

const ICON = { size: 15, strokeWidth: 1.75, 'aria-hidden': true } as const;
const DRAG = 'application/x-mandy-profile';
const GROUP_DRAG = 'application/x-mandy-group';
/** The upper half of what's under the pointer, or the lower. */
const sideOf = (e: DragEvent) => {
  const r = e.currentTarget.getBoundingClientRect();
  return e.clientY > r.top + r.height / 2 ? 'after' : 'before';
};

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
  const [dueWanted, setDueOnly] = useState(false);
  /** The group something is dragged over: a profile goes into it, another group beside it. */
  const [overGroup, setOverGroup] = useState<{ key: string; at: 'into' | 'before' | 'after' } | null>(null);
  const now = useNow();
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
  // With no states there's nothing to list by them, nor any day to keep.
  const staged = options.states.length > 0;
  const view = staged ? options.view : 'groups';
  const dueOnly = dueWanted && staged;
  const due = dueAmong(all, state.settings, now);
  const dueText = [due.late > 0 && `${due.late} con plazo vencido`, due.today > 0 && `${due.today} ${due.today === 1 ? 'vence' : 'vencen'} hoy`].filter(Boolean).join(' · ');
  const running = all.filter((c) => started.has(c.id)).length;
  const startedIn = (list: Chord[]) => {
    const n = list.filter((c) => started.has(c.id)).length;
    return n === 0 ? 'Ninguno iniciado' : n === 1 ? '1 iniciado' : `${n} iniciados`;
  };
  const activity = [startedIn(all), all.length > running && `${all.length - running} en pausa`, dueText].filter(Boolean).join('\n');
  const filtered = startedOnly || dueOnly;
  const inFilter = all.filter((c) => (!startedOnly || started.has(c.id)) && (!dueOnly || dueOf(identityOf(state.settings, c).about, options.states, now) !== null));
  const groups = listProfiles(inFilter, state.settings, { order, search, view, empty: filtered || search.trim() ? [] : options.groups });
  const visible = groups.flatMap((g) => g.profiles);
  const chosen = visible.filter((c) => picked?.has(c.id)).map((c) => c.id);
  // Dragged only where the order shown is the one it changes.
  const movable = !options.locked && order === 'mine' && view === 'groups' && !filtered && !search.trim() && !picked;
  const named = groups.filter((g) => g.group && !g.pinned).map((g) => g.group);
  /** With one there, those in none are under a name too. */
  const titled = view !== 'groups' || named.length > 0;
  const foldable = groups.filter((g) => !g.pinned && titled).map((g) => g.key);
  const allFolded = foldable.length > 0 && foldable.every((key) => options.folded.includes(key));
  const set = (change: { groups?: string[]; notes?: boolean; locked?: boolean; order?: Order; view?: ProfileView; folded?: string[] }) => void api.state.dispatch({ t: 'antidetect.options', options: change });
  const mark = (about: Pick<AboutChange, 'group' | 'tag' | 'state' | 'pinned'>, chordIds = chosen) => void api.state.dispatch({ t: 'antidetect.about', chordIds, about });

  /** A group goes before another, or last (null). */
  const placeGroup = (group: string, before: string | null) => {
    if (group === before) return;
    const others = named.filter((g) => g !== group);
    const at = before === null ? -1 : others.indexOf(before);
    set({ groups: others.toSpliced(at < 0 ? others.length : at, 0, group) });
  };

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

  const stateItems = [...options.states.map((s) => ({ id: `state:${s.id}`, label: s.name })), {}, { id: 'state:', label: 'Sin estado' }];
  const listMenu = async (button: HTMLElement) => {
    const some = chosen.length > 0;
    const id = await api.antidetect.menu(
      [
        { id: 'select', label: 'Seleccionar varios', enabled: all.length > 0 },
        { id: 'all', label: 'Seleccionar todo', enabled: visible.length > 0 },
        {},
        {
          label: 'Organizar lista',
          submenu: [...(staged ? [...VIEWS.map((v) => ({ id: `view:${v.value}`, label: v.label, checked: v.value === view })), {}] : []), ...ORDERS.map((o) => ({ id: `order:${o.value}`, label: o.label, checked: o.value === order, enabled: view === 'groups' }))],
        },
        { id: 'group', label: 'Nuevo grupo' },
        { id: 'fold', label: allFolded ? 'Abrir todos los grupos' : 'Cerrar todos los grupos', enabled: foldable.length > 0 },
        {},
        { id: 'started', label: 'Mostrar solo iniciados', checked: startedOnly },
        ...(staged ? [{ id: 'due', label: 'Plazo vencido u hoy', checked: dueOnly }] : []),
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
            ...(staged ? [{ label: 'Cambiar estado', enabled: some, submenu: stateItems }] : []),
          ],
        },
        {},
        { id: 'deleted', label: 'Recientemente eliminado' },
        { id: 'activity', label: 'Historial de actividad' },
      ],
      under(button),
    );
    const wanted = ORDERS.find((o) => id === `order:${o.value}`);
    const shown = VIEWS.find((v) => id === `view:${v.value}`);
    if (wanted) set({ order: wanted.value });
    else if (shown) set({ view: shown.value });
    else if (id === 'group') void api.antidetect.show('groupname');
    else if (id === 'fold') set({ folded: allFolded ? options.folded.filter((g) => !foldable.includes(g)) : [...new Set([...options.folded, ...foldable])] });
    else if (id === 'due') setDueOnly(!dueOnly);
    else if (id?.startsWith('state:')) mark({ state: id.slice(6) || null });
    else if (id === 'select') select([]);
    else if (id === 'all') select(visible.map((c) => c.id));
    else if (id === 'started') setStartedOnly(!startedOnly);
    else if (id === 'locked') set({ locked: !options.locked });
    else if (id === 'states' || id === 'deleted' || id === 'activity') void api.antidetect.show(id);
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
        { label: 'Cambiar estado', enabled: options.states.length > 0, submenu: stateItems },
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

  const groupMenu = async (group: string, where: { x: number; y: number; width: number; height: number }) => {
    // All of them, whatever the list is showing.
    const ids = all.filter((c) => identityOf(state.settings, c).about?.group === group).map((c) => c.id);
    const running = ids.filter((id) => started.has(id));
    const rename = (to: string | null) => void api.state.dispatch({ t: 'antidetect.group', from: group, to });
    const at = named.indexOf(group);
    const id = await api.antidetect.menu(
      [
        { id: 'pause', label: 'Pausar todos', enabled: running.length > 0 },
        {},
        { id: 'new', label: 'Nuevo perfil' },
        { id: 'select', label: 'Seleccionar sus perfiles', enabled: ids.length > 0 },
        { id: 'group', label: 'Mover a otro grupo', enabled: ids.length > 0 },
        { id: 'edit', label: 'Editar grupo' },
        {},
        { id: 'up', label: 'Subir', enabled: movable && at > 0 },
        { id: 'down', label: 'Bajar', enabled: movable && at < named.length - 1 },
        {},
        ids.length === 0
          ? { id: 'undo', label: 'Eliminar grupo' }
          : {
              label: 'Eliminar grupo',
              submenu: [
                { id: 'erase', label: 'Eliminar grupo y perfiles' },
                { id: 'undo', label: 'Eliminar grupo y mantener los perfiles' },
              ],
            },
      ],
      where,
    );
    if (id === 'undo') rename(null);
    else if (id === 'erase') {
      await api.antidetect.trash(ids, true);
      rename(null);
    } else if (id === 'pause') void api.antidetect.pause(running);
    else if (id === 'up') placeGroup(group, named[at - 1] ?? null);
    else if (id === 'down') placeGroup(group, named[at + 2] ?? null);
    else if (id === 'new') void api.antidetect.quick(true, group);
    else if (id === 'edit') void api.antidetect.show('groupname', [group]);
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
          <div className={styles.panelName} title={activity} data-dot={running > 0 ? 'started' : 'none'}>
            <h2 className={styles.panelTitle}>Perfiles</h2>
            <span className={styles.count}>{filtered ? `${inFilter.length} de ${all.length}` : all.length}</span>
          </div>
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
            aria-pressed={filtered}
            data-badge={dueText ? (due.late > 0 ? 'late' : 'today') : undefined}
            title={dueText || 'Seleccionar, organizar y filtrar'}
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
        {filtered && !picked && (
          <button type="button" className={styles.link} onClick={() => (setStartedOnly(false), setDueOnly(false))}>
            Quitar filtro
          </button>
        )}
        {groups.map(({ key, group, pinned, profiles }) => {
          const headed = pinned || titled;
          // What you look for is shown wherever it is.
          const folded = !pinned && titled && !search.trim() && options.folded.includes(key);
          const { late } = view === 'states' ? dueAmong(profiles, state.settings, now) : { late: 0 };
          const name = pinned ? 'Fijados' : group || 'Sin grupo';
          const own = view === 'groups' && !pinned && group !== '';
          const into = view === 'groups' && !pinned;
          const inIt = profiles.map((c) => c.id);
          const chosenIn = inIt.filter((id) => picked?.has(id)).length;
          const runningIn = profiles.filter((c) => started.has(c.id)).length;
          const over = overGroup?.key === key ? overGroup.at : undefined;
          const about = `${profiles.length === 0 ? 'Sin perfiles' : profiles.length === 1 ? '1 perfil' : `${profiles.length} perfiles`}\n${startedIn(profiles)}`;
          const GroupIcon = pinned ? Pin : key === LOOSE ? Inbox : view === 'tags' ? Tag : folded ? Folder : FolderOpen;
          const label = (
            <>
              {view === 'states' && !pinned ? <StateDot color={options.states.find((s) => s.name === group)?.color ?? null} /> : <GroupIcon {...ICON} />}
              <span className={styles.groupName}>{name}</span>
              {late > 0 && (
                <span className={styles.late}>
                  {late} {late === 1 ? 'vencido' : 'vencidos'}
                </span>
              )}
              {folded && runningIn > 0 && <span className={styles.groupStarted} role="img" aria-label={startedIn(profiles)} />}
              <span className={styles.groupCount}>{chosenIn > 0 ? `${chosenIn} de ${profiles.length}` : profiles.length}</span>
            </>
          );
          return (
            <div key={`${pinned} ${key}`} className={styles.section} role="group" aria-label={name}>
              {pinned && <div className={styles.group}>{label}</div>}
              {!pinned && headed && (
                <div
                  className={styles.group}
                  data-over={over}
                  // Closed, it says the profile you're in is one of its own.
                  data-current={(folded && inIt.includes(chordId)) || undefined}
                  onDragOver={(e) => {
                    const { types } = e.dataTransfer;
                    if (!movable || !(types.includes(GROUP_DRAG) ? own : into && types.includes(DRAG))) return;
                    e.preventDefault();
                    setOverGroup({ key, at: types.includes(GROUP_DRAG) ? sideOf(e) : 'into' });
                  }}
                  onDragLeave={() => setOverGroup(null)}
                  onDrop={(e) => {
                    setOverGroup(null);
                    const profile = e.dataTransfer.getData(DRAG);
                    const dragged = e.dataTransfer.getData(GROUP_DRAG);
                    if (dragged) placeGroup(dragged, sideOf(e) === 'before' ? group : (named[named.indexOf(group) + 1] ?? null));
                    else if (profile) mark({ group: group || null }, [profile]);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    if (own) void groupMenu(group, { x: e.clientX, y: e.clientY, width: 0, height: 0 });
                  }}
                >
                  <button
                    type="button"
                    className={styles.groupOpen}
                    aria-expanded={!folded}
                    title={about}
                    draggable={movable && own}
                    onDragStart={(e) => e.dataTransfer.setData(GROUP_DRAG, group)}
                    onClick={() => set({ folded: folded ? options.folded.filter((g) => g !== key) : [...options.folded, key] })}
                  >
                    <ChevronRight className={styles.groupArrow} size={12} aria-hidden />
                    {label}
                  </button>
                  {picked && inIt.length > 0 && (
                    <button
                      type="button"
                      className={styles.link}
                      aria-label={`${chosenIn === inIt.length ? 'Quitar' : 'Seleccionar'} los de ${name}`}
                      onClick={() => select(chosenIn === inIt.length ? [...picked].filter((id) => !inIt.includes(id)) : [...picked, ...inIt])}
                    >
                      {chosenIn === inIt.length ? 'Ninguno' : 'Todos'}
                    </button>
                  )}
                  {own && !picked && (
                    <>
                      <button type="button" className={styles.cardTool} data-quiet aria-label={`Nuevo perfil en ${name}`} title="Nuevo perfil en este grupo" onClick={() => void api.antidetect.quick(true, group)}>
                        <Plus {...ICON} />
                      </button>
                      <button type="button" className={styles.cardTool} data-quiet aria-label={`Opciones de ${name}`} aria-haspopup="menu" title="Opciones del grupo" onClick={(e) => void groupMenu(group, under(e.currentTarget))}>
                        <EllipsisVertical {...ICON} />
                      </button>
                    </>
                  )}
                </div>
              )}
              {!folded && (
                <div className={headed && !pinned ? styles.groupBody : undefined}>
                  {profiles.length === 0 && <p className={styles.groupEmpty}>{movable ? 'Vacío. Arrastra aquí un perfil.' : 'Vacío'}</p>}
                  {profiles.map((c) => (
                    <Card
                      key={c.id}
                      state={state}
                      chord={c}
                      current={c.id === chordId}
                      started={started.has(c.id)}
                      notes={options.notes}
                      hover={options.card && !picked}
                      states={options.states}
                      now={now}
                      movable={movable}
                      all={all}
                      picked={picked ? picked.has(c.id) : null}
                      onOpen={(many) => (picked || many ? toggle(c.id) : startProfile(state, windowId, c.id))}
                      onState={(button, now) => void stateMenu(button, c.id, now)}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {/* How many there are is said above: here, only what isn't being shown. */}
        {(all.length === 0 || visible.length < all.length) && (
          <p className={styles.total}>
            {all.length === 0
              ? 'Aún no hay perfiles'
              : visible.length > 0
                ? `${visible.length} de ${all.length} perfiles`
                : filtered && !search.trim()
                  ? dueOnly
                    ? 'Ningún plazo vencido o para hoy'
                    : 'Ningún perfil iniciado'
                  : 'Ningún perfil coincide'}
          </p>
        )}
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
  now,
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
  now: number;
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
  const { notes: kept, tag, state: stateId, remark } = identity.about ?? {};
  const note = remark || noteLine(kept?.at(-1));
  const due = dueOf(identity.about, states, now);
  const own = states.find((s) => s.id === stateId);
  const card = [
    chord.name,
    started ? 'Iniciado' : 'En pausa',
    identity.about?.platform && `Plataforma: ${platformName(identity.about.platform)}`,
    tag && `Etiqueta: ${tagName(tag)}`,
    own && `Estado: ${own.name}${due === 'late' ? ' (plazo vencido)' : due === 'today' ? ' (vence hoy)' : ''}`,
    identityLabel(identity),
    chord.proxy ? proxyLabel(chord.proxy) : 'Sin proxy propio',
    note && note.slice(0, 200),
  ]
    .filter(Boolean)
    .join('\n');
  const drop = (moved: string, after: boolean) => {
    const others = all.filter((c) => c.id !== moved);
    const at = others.findIndex((c) => c.id === chord.id);
    if (at < 0) return;
    void api.state.dispatch({ t: 'antidetect.move', chordId: moved, beforeId: after ? (others[at + 1]?.id ?? null) : chord.id });
    // The move takes the group of the one it's put before, which past a group's last is the next group's.
    void api.state.dispatch({ t: 'antidetect.about', chordIds: [moved], about: { group: identity.about?.group ?? null } });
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
        setOver(sideOf(e));
      }}
      onDragLeave={() => setOver(null)}
      onDrop={(e) => {
        setOver(null);
        const moved = e.dataTransfer.getData(DRAG);
        if (moved && moved !== chord.id) drop(moved, sideOf(e) === 'after');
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
        <span title={started ? 'Iniciado' : 'En pausa'} data-dot={started ? 'started' : 'none'}>
          <Avatar pet={petOf(chord.id, identity.about)} theme={chord.theme} platform={identity.about?.platform} started={started} />
        </span>
        <span className={styles.cardText}>
          <span className={styles.cardName}>{chord.name}</span>
          {notes && note && <span className={styles.cardNote}>{note}</span>}
        </span>
        {tag && <TagMark tag={tag} own={antidetectOptions(state.settings).tags} theme={chord.theme} />}
      </button>
      {picked === null && (
        <>
          {states.length > 0 && (
            <button
              type="button"
              className={styles.cardTool}
              data-quiet={own ? undefined : true}
              data-due={due ?? undefined}
              aria-haspopup="menu"
              aria-label={`Estado de ${chord.name}: ${own?.name ?? 'ninguno'}`}
              title={own ? `${own.name}${due === 'late' ? ': plazo vencido' : due === 'today' ? ': vence hoy' : ''}` : 'Poner estado'}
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

/** The time to the minute, for what's due as the day turns. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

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
              <Avatar pet={petOf(c.id, identityOf(state.settings, c).about)} theme={c.theme} platform={identityOf(state.settings, c).about?.platform} />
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
