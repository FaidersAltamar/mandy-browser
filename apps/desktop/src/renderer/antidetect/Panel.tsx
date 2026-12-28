/** The antidetect version's panel: every profile, which are started, how they're kept in order, and several changed at once. */
import {
  antidetectOptions,
  identityLabel,
  identityOf,
  isAntidetect,
  isTrashed,
  marksUsed,
  MAX_GROUP,
  MAX_LABEL,
  namesFrom,
  nodeList,
  proxyLabel,
  sortedChords,
  tagName,
  tagOf,
  type AboutChange,
  type Chord,
  type ProfileState,
  type State,
} from '@chord/core';
import type { PanelMenuItem } from '@chord/ipc';
import { ChevronDown, ChevronRight, Ellipsis, FolderInput, Menu, Search, Settings2, StickyNote, Tag, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent, type MouseEvent, type ReactNode } from 'react';
import { api } from '../shell/api';
import { Avatar, StateDot, TagMark } from './look';
import { listProfiles, ORDERS, type Order } from './order';
import { startProfile, under } from './ShellParts';
import styles from './window.module.css';

const ICON = { size: 15, strokeWidth: 1.75, 'aria-hidden': true } as const;
const DRAG = 'application/x-mandy-profile';
type Form = { kind: 'group' | 'tag'; value: string } | { kind: 'rename' };

export function ProfilePanel({
  state,
  windowId,
  chordId,
  toasts,
  children,
}: {
  state: State;
  windowId: string;
  chordId: string;
  toasts: ReactNode;
  /** Its footer, but while you select. */ children: ReactNode;
}) {
  const options = antidetectOptions(state.settings);
  const [searching, setSearching] = useState(false);
  const [search, setSearch] = useState('');
  const [startedOnly, setStartedOnly] = useState(false);
  /** Null: not selecting. */
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
  const [form, setForm] = useState<Form | null>(null);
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

  const select = (ids: Iterable<string> | null) => {
    setForm(null);
    setPicked(ids && new Set(ids));
  };
  const toggle = (id: string) => setPicked((now) => new Set(now?.has(id) ? [...now].filter((other) => other !== id) : [...(now ?? []), id]));
  const toggleSearch = () => {
    // A search put away isn't left filtering the list unseen.
    setSearch('');
    setSearching((now) => !now);
  };

  const listMenu = async (button: HTMLElement) => {
    const id = await api.antidetect.menu(
      [
        { id: 'select', label: 'Seleccionar varios', enabled: all.length > 0 },
        { id: 'all', label: 'Seleccionar todo', enabled: visible.length > 0 },
        {},
        { label: 'Organizar lista', submenu: ORDERS.map((o) => ({ id: `order:${o.value}`, label: o.label, checked: o.value === order })) },
        { id: 'started', label: 'Mostrar solo iniciados', checked: startedOnly },
        { id: 'notes', label: 'Mostrar notas', checked: options.notes },
        { id: 'locked', label: 'Proteger organización', checked: options.locked },
        {},
        { id: 'page:states', label: options.states.length > 0 ? 'Estados de perfil…' : 'Crear estados de perfil…' },
        { id: 'page:deleted', label: 'Recientemente eliminados' },
      ],
      under(button),
    );
    const wanted = ORDERS.find((o) => id === `order:${o.value}`);
    if (wanted) set({ order: wanted.value });
    else if (id === 'select') select([]);
    else if (id === 'all') select(visible.map((c) => c.id));
    else if (id === 'started') setStartedOnly(!startedOnly);
    else if (id === 'notes') set({ notes: !options.notes });
    else if (id === 'locked') set({ locked: !options.locked });
    else if (id?.startsWith('page:')) void api.settings.open(`identity/${id.slice(5)}`);
  };

  /** A choice for all those selected: one there is, none, or a new one typed here. */
  const choose = async (kind: 'group' | 'tag', button: HTMLElement) => {
    const used = marksUsed(state.settings);
    const items: PanelMenuItem[] = kind === 'group' ? used.groups.map((g) => ({ id: `=${g}`, label: g })) : used.tags.map((t) => ({ id: `=${t}`, label: tagName(t) }));
    const id = await api.antidetect.menu(
      [...items, ...(items.length > 0 ? [{}] : []), { id: 'new', label: kind === 'group' ? 'Grupo nuevo…' : 'Otra etiqueta…' }, { id: 'none', label: kind === 'group' ? 'Sin grupo' : 'Sin etiqueta' }],
      under(button),
    );
    if (id === 'new') setForm({ kind, value: '' });
    else if (id) mark({ [kind]: id === 'none' ? null : id.slice(1) });
  };

  const moreMenu = async (button: HTMLElement) => {
    const running = chosen.filter((id) => started.has(id));
    const id = await api.antidetect.menu(
      [
        { label: 'Cambiar estado', enabled: options.states.length > 0, submenu: [...options.states.map((s) => ({ id: `state:${s.id}`, label: s.name })), {}, { id: 'state:', label: 'Sin estado' }] },
        { id: 'rename', label: 'Renombrar…' },
        { id: 'pin', label: 'Fijar' },
        { id: 'unpin', label: 'Desfijar' },
        {},
        { id: 'pause', label: 'Pausar', enabled: running.length > 0 },
        { id: 'all', label: 'Seleccionar todo' },
      ],
      under(button),
    );
    if (id?.startsWith('state:')) mark({ state: id.slice(6) || null });
    else if (id === 'rename') setForm({ kind: 'rename' });
    else if (id === 'pin' || id === 'unpin') mark({ pinned: id === 'pin' ? true : null });
    else if (id === 'pause') void api.antidetect.pause(running);
    else if (id === 'all') select(visible.map((c) => c.id));
  };

  const groupMenu = async (e: MouseEvent, group: string, profiles: readonly Chord[]) => {
    e.preventDefault();
    const ids = profiles.map((c) => c.id);
    const id = await api.antidetect.menu(
      [
        { id: 'select', label: 'Seleccionar sus perfiles' },
        { id: 'rename', label: 'Cambiar nombre del grupo…' },
        { id: 'undo', label: 'Deshacer grupo' },
      ],
      { x: e.clientX, y: e.clientY, width: 0, height: 0 },
    );
    if (id === 'undo') mark({ group: null }, ids);
    else if (id) select(ids);
    if (id === 'rename') setForm({ kind: 'group', value: group });
  };

  const stateMenu = async (button: HTMLElement, id: string, now: string | undefined) => {
    const chosenState = await api.antidetect.menu(
      [...options.states.map((s) => ({ id: `=${s.id}`, label: s.name, checked: s.id === now })), {}, { id: 'none', label: 'Sin estado' }, { id: 'page', label: 'Configurar estados…' }],
      under(button),
    );
    if (chosenState === 'page') void api.settings.open('identity/states');
    else if (chosenState) mark({ state: chosenState === 'none' ? null : chosenState.slice(1) }, [id]);
  };

  const remove = () => {
    void api.antidetect.trash(chosen);
    select(null);
  };

  return (
    <div className={styles.panelBody} onKeyDown={(e) => e.key === 'Escape' && picked && (form ? setForm(null) : select(null))}>
      {picked ? (
        <header className={styles.panelHead}>
          <h2 className={styles.panelTitle} role="status">
            {chosen.length === 1 ? '1 seleccionado' : `${chosen.length} seleccionados`}
          </h2>
          <span className={styles.push} />
          <button type="button" className={styles.link} onClick={() => select(chosen.length === visible.length ? [] : visible.map((c) => c.id))}>
            {chosen.length === visible.length ? 'Ninguno' : 'Todos'}
          </button>
          <button type="button" className={styles.icon} aria-label="Cancelar selección" title="Cancelar selección" onClick={() => select(null)}>
            <X {...ICON} />
          </button>
        </header>
      ) : (
        <header className={styles.panelHead}>
          <h2 className={styles.panelTitle}>Perfiles</h2>
          <span className={styles.count}>{all.length}</span>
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
                  onContextMenu={(e) => void groupMenu(e, group, profiles)}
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
      {picked && form && <MarkForm key={form.kind} form={form} chosen={chosen} onMark={mark} onDone={() => setForm(null)} />}
      {picked ? (
        <footer className={styles.foot} role="toolbar" aria-label="Con los seleccionados">
          <button type="button" className={styles.tool} disabled={chosen.length === 0} aria-haspopup="menu" onClick={(e) => void choose('group', e.currentTarget)}>
            <FolderInput {...ICON} />
            Grupo
          </button>
          <button type="button" className={styles.tool} disabled={chosen.length === 0} aria-haspopup="menu" onClick={(e) => void choose('tag', e.currentTarget)}>
            <Tag {...ICON} />
            Etiqueta
          </button>
          <button type="button" className={styles.icon} disabled={chosen.length === 0} aria-label="Eliminar los seleccionados" title="Eliminar: se guardan en Eliminados" onClick={remove}>
            <Trash2 {...ICON} />
          </button>
          <button
            type="button"
            className={styles.icon}
            disabled={chosen.length === 0}
            aria-label="Más acciones"
            title="Más acciones"
            aria-haspopup="menu"
            onClick={(e) => void moreMenu(e.currentTarget)}
          >
            <Ellipsis {...ICON} />
          </button>
        </footer>
      ) : (
        children
      )}
    </div>
  );
}

/** A new group or tag for those selected, or new names for them. */
function MarkForm({ form, chosen, onMark, onDone }: { form: Form; chosen: string[]; onMark(about: { group?: string; tag?: string }): void; onDone(): void }) {
  const [text, setText] = useState(form.kind === 'rename' ? '' : form.value);
  const [first, setFirst] = useState('1');
  const from = /^\d{1,6}$/.test(first) ? Number(first) : null;
  const usable = chosen.length > 0 && Boolean(text.trim()) && (form.kind !== 'rename' || from !== null);
  const label = { group: 'Nombre del grupo', tag: 'Nombre de la etiqueta', rename: 'Nombre' }[form.kind];
  return (
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        if (!usable) return;
        if (form.kind === 'rename') void api.state.dispatch({ t: 'antidetect.rename', names: namesFrom(text, from!, chosen) });
        else if (form.kind === 'group') onMark({ group: text.trim() });
        else onMark({ tag: tagOf(text)! });
        onDone();
      }}
    >
      <input
        className={styles.search}
        value={text}
        placeholder={label}
        aria-label={label}
        maxLength={form.kind === 'group' ? MAX_GROUP : form.kind === 'tag' ? MAX_LABEL : 56}
        autoFocus
        onChange={(e) => setText(e.target.value)}
      />
      {form.kind === 'rename' && (
        <>
          <label className={styles.check}>
            Comienza en
            <input className={styles.search} value={first} inputMode="numeric" size={6} onChange={(e) => setFirst(e.target.value)} />
          </label>
          <p className={styles.example}>{usable ? `Ejemplo: ${Object.values(namesFrom(text, from!, chosen.slice(0, 2))).join(', ')}` : 'Se numeran en el orden de la lista.'}</p>
        </>
      )}
      <div className={styles.formEnd}>
        <button type="button" className={styles.link} onClick={onDone}>
          Cancelar
        </button>
        <button type="submit" className={styles.tool} disabled={!usable}>
          Aplicar a {chosen.length}
        </button>
      </div>
    </form>
  );
}

function Card({
  state,
  chord,
  current,
  started,
  notes,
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
    >
      <button type="button" className={styles.cardOpen} aria-current={current || undefined} aria-pressed={picked ?? undefined} title={card} onClick={(e) => onOpen(e.metaKey || e.ctrlKey)}>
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
        </>
      )}
    </div>
  );
}
