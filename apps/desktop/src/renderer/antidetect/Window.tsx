/**
 * The antidetect version's window (ARCHITECTURE.md §9, *Identidad*): the open profile's tabs along the top, its address
 * under them, its favorites, and the panel of profiles at the left. Nothing of the normal version's sidebar is in it.
 */
import { antidetectOptions, arrangeFolders, favoritesBar, favoritesFor, hostOf, isInternalUrl, nodeOf, sortedFavorites, tabsInOrder, type BarFavorite, type Chord, type FavoritesBar as FavoritesBarShown, type LiveTab, type State, type TabNode } from '@chord/core';
import type { PagesBar, SystemInfo } from '@chord/ipc';
import type { Appearance } from '@chord/tokens';
import { AppWindow, ArrowLeft, ArrowRight, Contrast, EllipsisVertical, Folder, FolderOpen, House, Lock, Globe, PanelLeft, PanelLeftClose, Plus, Star, StarOff, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent, type MouseEvent, type ReactNode } from 'react';
import { Favicon } from '../shared/Favicon';
import { displayHost, pageTitle } from '../shared/site';
import { api } from '../shell/api';
import { useKeys } from '../shell/keys';
import { Hints } from './Hints';
import { ProfilePanel, TrashPanel } from './Panel';
import { ModeButton, addProfile, startProfile } from './ShellParts';
import { viewNamed } from './views';
import styles from './window.module.css';

const ICON = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const;
const SMALL = { size: 13, strokeWidth: 2, 'aria-hidden': true } as const;

function Tab({
  tab,
  live,
  active,
  windowId,
  appearance,
  onDrop,
}: {
  tab: TabNode;
  live: LiveTab | undefined;
  active: boolean;
  windowId: string;
  appearance: Appearance;
  onDrop(moved: string, after: boolean): void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState<'before' | 'after' | null>(null);
  const title = pageTitle(tab) || displayHost(tab.url) || 'Nueva pestaña';
  const pinned = tab.section === 'pinned';
  const close = () => void api.state.dispatch({ t: 'tab.close', windowId, nodeId: tab.id });
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active]);
  const side = (e: DragEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return e.clientX > r.left + r.width / 2 ? 'after' : 'before';
  };
  return (
    <div
      ref={ref}
      className={styles.tab}
      data-active={active || undefined}
      data-pinned={pinned || undefined}
      data-over={over ?? undefined}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(TAB_DRAG, tab.id);
        e.dataTransfer.setData(PAGE_DRAG, tab.id);
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(TAB_DRAG)) return;
        e.preventDefault();
        setOver(side(e));
      }}
      onDragLeave={() => setOver(null)}
      onDrop={(e) => {
        setOver(null);
        const moved = e.dataTransfer.getData(TAB_DRAG);
        if (moved) onDrop(moved, side(e) === 'after');
      }}
      onAuxClick={(e) => e.button === 1 && close()}
      onContextMenu={(e) => {
        e.preventDefault();
        void api.menu.tab(tab.id, { x: e.clientX, y: e.clientY });
      }}
    >
      <button
        type="button"
        role="tab"
        aria-selected={active}
        aria-label={title}
        title={title}
        className={styles.tabOpen}
        onClick={() =>
          void api.state.dispatch({
            t: 'tab.activate',
            windowId,
            nodeId: tab.id,
          })
        }
      >
        <Favicon url={tab.url} title={tab.title} favicon={tab.favicon} loading={Boolean(live?.loading)} appearance={appearance} />
        {!pinned && <span className={styles.tabTitle}>{title}</span>}
      </button>
      {(live?.audible || tab.muted) && (
        <button
          type="button"
          className={styles.tabTool}
          aria-label={tab.muted ? 'Activar sonido de la pestaña' : 'Silenciar pestaña'}
          title={tab.muted ? 'Activar sonido' : 'Silenciar'}
          onClick={() =>
            void api.state.dispatch({
              t: 'tab.mute',
              nodeId: tab.id,
              muted: !tab.muted,
            })
          }
        >
          {tab.muted ? <VolumeX {...SMALL} /> : <Volume2 {...SMALL} />}
        </button>
      )}
      {!pinned && (
        <button type="button" className={styles.tabTool} aria-label={`Cerrar ${title}`} title="Cerrar pestaña" onClick={close}>
          <X {...SMALL} />
        </button>
      )}
    </div>
  );
}
const TAB_DRAG = 'application/x-mandy-tab';
/** A tab's page, by the tab's id: from the tabs or the address, to the favorites bar. */
const PAGE_DRAG = 'application/x-mandy-page';
const FAVORITE_DRAG = 'application/x-mandy-favorite';
const FOLDER_DRAG = 'application/x-mandy-favorite-folder';
/** A link dragged out of a page. */
const LINK_DRAG = 'text/uri-list';

function TabStrip({ state, windowId, chord, activeId, appearance }: { state: State; windowId: string; chord: Chord; activeId: string | null; appearance: Appearance }) {
  const tabs = tabsInOrder(state, chord.id);
  /** Next to another, in its part of the row (pinned or not). */
  const move = (moved: string, target: TabNode, after: boolean) => {
    const part = tabs.filter((t) => t.section === target.section && t.parentId === target.parentId && t.id !== moved);
    const index = part.findIndex((t) => t.id === target.id);
    if (index < 0) return;
    void api.state.dispatch({
      t: 'node.move',
      nodeId: moved,
      section: target.section,
      index: index + (after ? 1 : 0),
      parentId: target.parentId,
    });
  };
  return (
    <div className={styles.tabs} role="tablist" aria-label={`Pestañas de ${chord.name}`} onWheel={(e) => (e.currentTarget.scrollLeft += e.deltaX || e.deltaY)}>
      {tabs.map((tab) => (
        <Tab key={tab.id} tab={tab} live={state.live[tab.id]} active={tab.id === activeId} windowId={windowId} appearance={appearance} onDrop={(moved, after) => move(moved, tab, after)} />
      ))}
    </div>
  );
}

/** Cut or copied from a bar, to be put in this one or another profile's. */
let held: { id: string; url: string; title: string; cut: boolean } | null = null;

function FavoritesBar({ state, windowId, chord, active, appearance }: { state: State; windowId: string; chord: Chord; active: TabNode | undefined; appearance: Appearance }) {
  const { loose, folders } = favoritesBar(state, chord.id);
  const options = antidetectOptions(state.settings);
  const go = (f: BarFavorite) => void api.state.dispatch(f.every ? { t: 'tab.open', windowId, url: f.url } : { t: 'favorite.open', windowId, favoriteId: f.id });
  const openNew = (all: readonly BarFavorite[]) => {
    for (const { url } of all) void api.state.dispatch({ t: 'tab.open', windowId, url });
  };
  const drop = (ids: string[]) => void api.state.dispatch({ t: 'antidetect.unfavorite', ids });

  /** Of a favorite, a folder, or the bar itself. */
  const menu = async (e: MouseEvent, on: { favorite?: BarFavorite; folder?: FavoritesBarShown['folders'][number] }) => {
    e.preventDefault();
    e.stopPropagation();
    const { favorite, folder } = on;
    const items = folder?.items ?? [];
    const into = folder ?? folders.find((f) => f.items.some((i) => i.id === favorite?.id));
    const page = active && /^https?:/i.test(active.url) ? active : null;
    const chosen = await api.antidetect.menu(
      [
        ...(favorite ? [{ id: 'open', label: 'Abrir en nueva pestaña' }, {}, { id: 'edit', label: 'Editar…' }] : []),
        ...(folder ? [{ id: 'all', label: `Abrir todo (${items.length})`, enabled: items.length > 0 }, {}, { id: 'editFolder', label: 'Editar carpeta…' }] : []),
        ...(favorite ? [{}, { id: 'cut', label: 'Cortar' }, { id: 'copy', label: 'Copiar' }] : []),
        { id: 'paste', label: 'Pegar', enabled: held !== null },
        ...(favorite ? [{ id: 'delete', label: 'Eliminar' }] : []),
        ...(folder ? [{ id: 'deleteFolder', label: 'Eliminar carpeta' }] : []),
        {},
        { id: 'add', label: 'Añadir nuevo favorito…' },
        { id: 'addPage', label: 'Agregar la página actual…', enabled: page !== null },
        { id: 'newFolder', label: 'Nueva carpeta…' },
        {},
        { id: 'bar', label: 'Mostrar barra de favoritos', checked: true },
      ],
      { x: e.clientX, y: e.clientY, width: 0, height: 0 },
    );
    const box = (view: 'favorite' | 'folder', ...about: string[]) => void api.antidetect.show(view, [chord.id, ...about]);
    if (chosen === 'bar') void api.state.dispatch({ t: 'antidetect.options', options: { favoritesBar: false } });
    else if (chosen === 'add') box('favorite', 'new', into?.id ?? 'none');
    else if (chosen === 'addPage' && page) box('favorite', 'new', into?.id ?? 'none', page.url, pageTitle(page) || displayHost(page.url));
    else if (chosen === 'newFolder') box('folder');
    else if (chosen === 'editFolder' && folder) box('folder', folder.id);
    else if (chosen === 'deleteFolder' && folder) void api.state.dispatch({ t: 'antidetect.options', options: { folders: options.folders.filter((f) => f.id !== folder.id) } });
    else if (chosen === 'all') openNew(items);
    else if (chosen === 'paste' && held) {
      const { id, url, title, cut } = held;
      if (cut) drop([id]);
      void api.state.dispatch({ t: 'antidetect.favorite', chordId: chord.id, favorite: { id: crypto.randomUUID(), url, title, folder: into?.id ?? null, every: false } });
      if (cut) held = null;
    } else if (favorite) {
      if (chosen === 'open') openNew([favorite]);
      else if (chosen === 'edit') box('favorite', favorite.id, into?.id ?? 'none', favorite.url, favorite.title || displayHost(favorite.url));
      else if (chosen === 'cut' || chosen === 'copy') held = { id: favorite.id, url: favorite.url, title: favorite.title, cut: chosen === 'cut' };
      else if (chosen === 'delete') drop([favorite.id]);
    }
  };
  /** The folders open in the bar, with what's in them after their name. */
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) => setOpen((was) => new Set(was.has(id) ? [...was].filter((o) => o !== id) : [...was, id]));
  const [place, setPlace] = useState<Place | null>(null);

  const placeOf = (e: DragEvent): Place => {
    const on = (e.target as Element).closest<HTMLElement>('[data-bar]');
    const id = on?.dataset['id'];
    if (!on || !id) return { on: null, side: 'into', into: null, before: null };
    const folder = on.dataset['bar'] === 'folder';
    const dragsFolder = e.dataTransfer.types.includes(FOLDER_DRAG);
    if (folder && !dragsFolder) return { on: id, side: 'into', into: id, before: null };
    // A folder goes among the folders: over a favorite, before the one it's in, or before them all.
    if (!folder && dragsFolder) {
      const next = on.dataset['in'] ?? folders[0]?.id ?? null;
      return { on: next, side: 'before', into: null, before: next };
    }
    const r = on.getBoundingClientRect();
    const after = e.clientX > r.left + r.width / 2;
    const into = on.dataset['in'] ?? null;
    const row = folder ? folders : into ? (folders.find((f) => f.id === into)?.items ?? []) : loose;
    return { on: id, side: after ? 'after' : 'before', into, before: after ? (row[row.findIndex((f) => f.id === id) + 1]?.id ?? null) : id };
  };
  const all = [...loose, ...folders.flatMap((f) => f.items)];
  const put = async (id: string, { into, before }: Place) => {
    if (id === before) return;
    if (into || options.folders.some((f) => f.items.includes(id))) await api.state.dispatch({ t: 'antidetect.options', options: { folders: arrangeFolders(options.folders, id, into, before) } });
    if (into) return;
    const beforeIt = (row: readonly { id: string }[]) => {
      const others = row.filter((f) => f.id !== id);
      const at = others.findIndex((f) => f.id === before);
      // Those every profile has come first: before one of them is before all of this one's.
      return at >= 0 ? at : before && options.every.some((f) => f.id === before) ? 0 : others.length;
    };
    const every = options.every.find((f) => f.id === id);
    if (every) await api.state.dispatch({ t: 'antidetect.options', options: { every: options.every.filter((f) => f.id !== id).toSpliced(beforeIt(options.every), 0, every) } });
    else await api.state.dispatch({ t: 'favorite.move', favoriteId: id, index: beforeIt(favoritesFor(state, chord.id)), chordId: chord.id });
  };
  const onDrop = async (e: DragEvent) => {
    e.preventDefault();
    setPlace(null);
    const to = placeOf(e);
    const data = e.dataTransfer;
    const folder = options.folders.find((f) => f.id === data.getData(FOLDER_DRAG));
    if (folder) {
      const others = options.folders.filter((f) => f.id !== folder.id);
      const at = others.findIndex((f) => f.id === to.before);
      if (to.before !== folder.id) await api.state.dispatch({ t: 'antidetect.options', options: { folders: others.toSpliced(at < 0 ? others.length : at, 0, folder) } });
      return;
    }
    const moved = data.getData(FAVORITE_DRAG);
    if (moved) return put(moved, to);
    // A page or a link: one that's in the bar already is moved, not kept twice.
    const tab = nodeOf(state, data.getData(PAGE_DRAG));
    const url = tab?.kind === 'tab' ? (tab.pinnedUrl ?? tab.url) : (data.getData(LINK_DRAG).split(/\r?\n/).find((line) => line && !line.startsWith('#')) ?? '');
    if (!/^https?:/i.test(url)) return;
    const there = all.find((f) => f.url === url);
    if (there) return put(there.id, to);
    const id = crypto.randomUUID();
    if (tab?.kind === 'tab') await api.state.dispatch({ t: 'favorite.add', favoriteId: id, nodeId: tab.id });
    else await api.state.dispatch({ t: 'antidetect.favorite', chordId: chord.id, favorite: { id, url, title: linkText(data.getData('text/html')), folder: null, every: false } });
    await put(id, to);
  };

  const markOf = (id: string) => (place?.on === id ? place.side : undefined);
  const favorite = (f: BarFavorite, within?: string) => {
    const name = f.title || displayHost(f.url);
    return (
      <button
        key={f.id}
        type="button"
        className={styles.favorite}
        data-bar="favorite"
        data-id={f.id}
        data-in={within}
        data-over={markOf(f.id)}
        title={`${name}\n${f.url}`}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData(FAVORITE_DRAG, f.id);
          e.dataTransfer.setData(LINK_DRAG, f.url);
        }}
        onClick={() => go(f)}
        onContextMenu={(e) => void menu(e, { favorite: f })}
      >
        <Favicon url={f.url} title={f.title} favicon={f.favicon} appearance={appearance} />
        <span className={styles.tabTitle}>{name}</span>
      </button>
    );
  };
  return (
    <div
      className={styles.favorites}
      role="toolbar"
      aria-label="Favoritos"
      data-over={(place && !place.on) || undefined}
      onContextMenu={(e) => void menu(e, {})}
      onWheel={(e) => (e.currentTarget.scrollLeft += e.deltaX || e.deltaY)}
      onDragOver={(e) => {
        if (!BAR_TAKES.some((type) => e.dataTransfer.types.includes(type))) return;
        e.preventDefault();
        const to = placeOf(e);
        setPlace((was) => (was?.on === to.on && was.side === to.side ? was : to));
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setPlace(null)}
      onDrop={(e) => void onDrop(e)}
    >
      {loose.length + folders.length === 0 && (
        <span className={styles.none}>
          {place ? (
            'Suelta aquí para guardarla en favoritos'
          ) : (
            <>
              <StarOff {...SMALL} /> Sin favoritos: arrastra aquí una pestaña o la dirección
            </>
          )}
        </span>
      )}
      {loose.map((f) => favorite(f))}
      {folders.map((f) => {
        const shown = open.has(f.id);
        return (
          <div key={f.id} className={styles.favoriteFolder} role="group" aria-label={f.name} data-open={shown || undefined}>
            <button
              type="button"
              className={styles.favorite}
              data-bar="folder"
              data-id={f.id}
              data-over={markOf(f.id)}
              aria-expanded={shown}
              title={`${f.name}\n${f.items.length === 1 ? '1 favorito' : `${f.items.length} favoritos`}`}
              draggable
              onDragStart={(e) => e.dataTransfer.setData(FOLDER_DRAG, f.id)}
              onClick={() => toggle(f.id)}
              onContextMenu={(e) => void menu(e, { folder: f })}
            >
              {shown ? <FolderOpen {...SMALL} /> : <Folder {...SMALL} />}
              <span className={styles.tabTitle}>{f.name}</span>
            </button>
            {shown && f.items.map((item) => favorite(item, f.id))}
            {shown && f.items.length === 0 && <span className={styles.none}>Vacía</span>}
          </div>
        );
      })}
    </div>
  );
}

/** Where on the bar what's dragged would go: by which of it, and into which folder (null: none), before which (null: last). */
interface Place {
  on: string | null;
  side: 'before' | 'after' | 'into';
  into: string | null;
  before: string | null;
}
const BAR_TAKES = [PAGE_DRAG, FAVORITE_DRAG, FOLDER_DRAG, LINK_DRAG];

/** What a dragged link reads. It's a page's: only ever its text. */
const linkText = (html: string): string => (new DOMParser().parseFromString(html, 'text/html').querySelector('a')?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);

export interface AntidetectWindowProps {
  state: State;
  windowId: string;
  chord: Chord;
  active: TabNode | undefined;
  /** One of the version's own pages, in place of its tabs. */
  bar: PagesBar | null;
  collapsed: boolean;
  appearance: Appearance;
  info: SystemInfo;
  /** Where ⌘L grows from. */
  addressRef(el: HTMLElement | null): (() => void) | undefined;
  onAddress(el: HTMLElement): void;
  onOptions(el: HTMLElement): void;
  /** The shell's own parts, that both versions have. */
  nav: ReactNode;
  pageButtons: ReactNode;
  extensions: ReactNode;
  downloads: ReactNode;
  toasts: ReactNode;
  update: ReactNode;
  resize: ReactNode;
}

export function AntidetectWindow({ state, windowId, chord, active, bar, collapsed, appearance, info, addressRef, onAddress, onOptions, ...part }: AntidetectWindowProps) {
  const { withKeys } = useKeys(info);
  const own = active ? isInternalUrl(active.url) : false;
  const host = active && !own ? displayHost(active.url) : '';
  const site = active ? hostOf(active.url) : null;
  const starred = active ? sortedFavorites(state).some((f) => f.chordId === chord.id && f.url === active.url) : false;
  const options = (
    <button type="button" className={styles.icon} aria-label="Opciones" aria-haspopup="menu" title="Opciones" onClick={(e) => onOptions(e.currentTarget)}>
      <EllipsisVertical {...ICON} />
    </button>
  );
  return (
    <>
      {bar ? (
        <PageBars bar={bar}>
          {(collapsed || bar.place === 'page') && part.toasts}
          {options}
        </PageBars>
      ) : (
        <div className={styles.rows} data-region="bar">
          <div className={styles.tabRow}>
            <button
              type="button"
              className={styles.profilesButton}
              aria-expanded={!collapsed}
              title={withKeys(collapsed ? 'Mostrar perfiles' : 'Ocultar perfiles', 'view.toggleSidebar')}
              onClick={() => void api.action.run('view.toggleSidebar')}
            >
              {collapsed ? <PanelLeft {...ICON} /> : <PanelLeftClose {...ICON} />}
              <span>Perfiles</span>
            </button>
            <TabStrip state={state} windowId={windowId} chord={chord} activeId={active?.id ?? null} appearance={appearance} />
            <button type="button" className={styles.icon} aria-label="Nueva pestaña" title={withKeys('Nueva pestaña', 'tab.new')} onClick={() => void api.action.run('tab.new')}>
              <Plus {...ICON} />
            </button>
          </div>
          <div className={styles.addressRow}>
            {part.nav}
            <button
              ref={addressRef}
              type="button"
              className={styles.address}
              data-address
              draggable={Boolean(host)}
              onDragStart={(e) => {
                if (!active) return;
                e.dataTransfer.setData(PAGE_DRAG, active.id);
                e.dataTransfer.setData(LINK_DRAG, active.url);
              }}
              title={host ? `${withKeys('Editar dirección', 'address.edit')}\n${active?.url ?? ''}` : withKeys('Buscar o ir a una dirección', 'address.edit')}
              aria-label={host ? `Dirección: ${host}` : 'Busca o escribe una dirección'}
              onClick={(e) => onAddress(e.currentTarget)}
            >
              {host && active?.url.startsWith('https:') ? <Lock {...SMALL} /> : <Globe {...SMALL} />}
              <span className={styles.addressText} data-empty={!host || undefined}>
                {host || 'Busca o escribe una dirección'}
              </span>
            </button>
            {part.pageButtons}
            <button
              type="button"
              className={styles.icon}
              aria-label="Apariencia del sitio"
              disabled={!site}
              title="Apariencia del sitio"
              onClick={() => site && void api.antidetect.show('site', [site])}
            >
              <Contrast {...ICON} />
            </button>
            <button
              type="button"
              className={styles.icon}
              aria-label="Favorito"
              aria-pressed={starred}
              disabled={!host}
              title={withKeys(starred ? 'Quitar de favoritos' : 'Añadir a favoritos', 'tab.favorite')}
              onClick={() => void api.action.run('tab.favorite')}
            >
              <Star {...ICON} fill={starred ? 'currentColor' : 'none'} />
            </button>
            <button type="button" className={styles.icon} aria-label="Inicio" title="Inicio" onClick={() => void api.action.run('app.home')}>
              <House {...ICON} />
            </button>
            {part.extensions}
            {part.downloads}
            {collapsed && part.toasts}
            <button type="button" className={styles.icon} aria-label="Abrir este perfil en otra ventana" title="Abrir este perfil en otra ventana" onClick={() => void api.antidetect.openWindow(chord.id)}>
              <AppWindow {...ICON} />
            </button>
            {options}
          </div>
          {antidetectOptions(state.settings).favoritesBar && <FavoritesBar state={state} windowId={windowId} chord={chord} active={active} appearance={appearance} />}
        </div>
      )}
      {!collapsed && (
        <nav className={styles.panel} data-region="sidebar" aria-label="Perfiles" inert={bar?.place === 'page'}>
          {bar?.view === 'deleted' ? (
            <TrashPanel state={state} toasts={part.toasts} />
          ) : (
            <ProfilePanel state={state} windowId={windowId} chordId={chord.id} selecting={bar?.view === 'select'} toasts={bar?.place !== 'page' && part.toasts}>
              <footer className={styles.foot}>
                <ModeButton antidetect any onSwitch={() => void api.state.dispatch({ t: 'window.mode', windowId, antidetect: false })} />
                <button type="button" className={styles.add} aria-haspopup="menu" onClick={(e) => void addProfile(e.currentTarget)}>
                  <Plus {...ICON} />
                  Añadir nuevo
                </button>
                <span className={styles.footEnd}>{part.update}</span>
              </footer>
            </ProfilePanel>
          )}
          {part.resize}
        </nav>
      )}
      <Hints />
    </>
  );
}

/** The rows while one of the version's own pages is open: its tab alone, its name for an address, and the way back. */
function PageBars({ bar, children }: { bar: PagesBar; children: ReactNode }) {
  const { tab, address, icon: Icon } = viewNamed(bar.view);
  const close = () => void api.antidetect.hide();
  return (
    <div className={styles.rows} data-region="bar">
      <div className={styles.tabRow}>
        <button type="button" className={styles.profilesButton} title="Volver a la navegación" onClick={close}>
          <ArrowLeft {...ICON} />
          <span>Cerrar</span>
        </button>
        <div className={styles.tabs}>
          <div className={styles.tab} data-active>
            <span className={styles.tabOpen}>
              <Icon {...ICON} />
              <span className={styles.tabTitle}>{tab}</span>
            </span>
            <button type="button" className={styles.tabTool} aria-label={`Cerrar ${tab}`} title="Cerrar" onClick={close}>
              <X {...SMALL} />
            </button>
          </div>
        </div>
      </div>
      <div className={styles.addressRow}>
        <button type="button" className={styles.icon} aria-label="Atrás" title="Atrás" onClick={() => void api.antidetect.go(false)}>
          <ArrowLeft {...ICON} />
        </button>
        <button type="button" className={styles.icon} aria-label="Adelante" title="Adelante" disabled={!bar.forward} onClick={() => void api.antidetect.go(true)}>
          <ArrowRight {...ICON} />
        </button>
        <div className={styles.address} data-static>
          <span className={styles.addressText}>
            <Icon {...SMALL} /> {address}
          </span>
        </div>
        {children}
      </div>
    </div>
  );
}

/** What the page's frame shows with no tab: a profile that's paused, or one with none yet. */
export function PausedProfile({ state, windowId, chord }: { state: State; windowId: string; chord: Chord }) {
  const count = tabsInOrder(state, chord.id).length;
  return (
    <div className={styles.paused} data-page-state>
      <p className={styles.pausedTitle}>{count > 0 ? `${chord.name} está en pausa` : `${chord.name} no tiene pestañas`}</p>
      <p className={styles.pausedText}>
        {count > 0 ? 'Sus páginas están cerradas y sus cookies, guardadas. Al iniciarlo vuelve a la última pestaña.' : 'Abre una para empezar a navegar con este perfil.'}
      </p>
      <button type="button" className={styles.add} onClick={() => (count > 0 ? startProfile(state, windowId, chord.id) : void api.action.run('tab.new'))}>
        {count > 0 ? 'Iniciar perfil' : 'Nueva pestaña'}
      </button>
    </div>
  );
}
