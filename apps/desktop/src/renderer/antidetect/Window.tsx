/**
 * The antidetect version's window (ARCHITECTURE.md §9, *Identidad*): the open profile's tabs along the top, its address
 * under them, its favorites, and the panel of profiles at the left. Nothing of the normal version's sidebar is in it.
 */
import { antidetectOptions, favoritesFor, isInternalUrl, sortedFavorites, tabsInOrder, type Chord, type LiveTab, type State, type TabNode } from '@chord/core';
import type { Appearance } from '@chord/tokens';
import { AppWindow, EllipsisVertical, House, Lock, Globe, PanelLeft, PanelLeftClose, Plus, Settings, Star, StarOff, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { Favicon } from '../shared/Favicon';
import { displayHost, pageTitle } from '../shared/site';
import { api } from '../shell/api';
import { ProfilePanel } from './Panel';
import { ModeButton, addProfile, startProfile } from './ShellParts';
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
      onDragStart={(e) => e.dataTransfer.setData(TAB_DRAG, tab.id)}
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

function FavoritesBar({ state, windowId, chord, appearance }: { state: State; windowId: string; chord: Chord; appearance: Appearance }) {
  const favorites = favoritesFor(state, chord.id);
  return (
    <div className={styles.favorites} role="toolbar" aria-label="Favoritos">
      {favorites.length === 0 && (
        <span className={styles.none}>
          <StarOff {...SMALL} /> Sin favoritos
        </span>
      )}
      {favorites.map((f) => {
        const name = f.title || displayHost(f.url);
        return (
          <button
            key={f.id}
            type="button"
            className={styles.favorite}
            title={`${name}\n${f.url}`}
            onClick={() =>
              void api.state.dispatch({
                t: 'favorite.open',
                windowId,
                favoriteId: f.id,
              })
            }
            onContextMenu={(e) => {
              e.preventDefault();
              void api.menu.favorite(f.id, { x: e.clientX, y: e.clientY });
            }}
          >
            <Favicon url={f.url} title={f.title} favicon={f.favicon} appearance={appearance} />
            <span className={styles.tabTitle}>{name}</span>
          </button>
        );
      })}
    </div>
  );
}

export interface AntidetectWindowProps {
  state: State;
  windowId: string;
  chord: Chord;
  active: TabNode | undefined;
  collapsed: boolean;
  appearance: Appearance;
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

export function AntidetectWindow({ state, windowId, chord, active, collapsed, appearance, addressRef, onAddress, onOptions, ...part }: AntidetectWindowProps) {
  const own = active ? isInternalUrl(active.url) : false;
  const host = active && !own ? displayHost(active.url) : '';
  const starred = active ? sortedFavorites(state).some((f) => f.chordId === chord.id && f.url === active.url) : false;
  return (
    <>
      <div className={styles.rows} data-region="bar">
        <div className={styles.tabRow}>
          <button
            type="button"
            className={styles.profilesButton}
            aria-expanded={!collapsed}
            title={collapsed ? 'Mostrar perfiles' : 'Ocultar perfiles'}
            onClick={() => void api.action.run('view.toggleSidebar')}
          >
            {collapsed ? <PanelLeft {...ICON} /> : <PanelLeftClose {...ICON} />}
            <span>Perfiles</span>
          </button>
          <TabStrip state={state} windowId={windowId} chord={chord} activeId={active?.id ?? null} appearance={appearance} />
          <button type="button" className={styles.icon} aria-label="Nueva pestaña" title="Nueva pestaña" onClick={() => void api.action.run('tab.new')}>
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
            title={own ? '' : (active?.url ?? '')}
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
            aria-label="Favorito"
            aria-pressed={starred}
            disabled={!host}
            title={starred ? 'Quitar de favoritos' : 'Añadir a favoritos'}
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
          <button type="button" className={styles.icon} aria-label="Opciones" aria-haspopup="menu" title="Opciones" onClick={(e) => onOptions(e.currentTarget)}>
            <EllipsisVertical {...ICON} />
          </button>
        </div>
        {antidetectOptions(state.settings).favoritesBar && <FavoritesBar state={state} windowId={windowId} chord={chord} appearance={appearance} />}
      </div>
      {!collapsed && (
        <nav className={styles.panel} data-region="sidebar" aria-label="Perfiles">
          <ProfilePanel state={state} windowId={windowId} chordId={chord.id} toasts={part.toasts}>
            <footer className={styles.foot}>
            <ModeButton
              antidetect
              any
              onSwitch={() =>
                void api.state.dispatch({
                  t: 'window.mode',
                  windowId,
                  antidetect: false,
                })
              }
            />
            <button type="button" className={styles.add} aria-haspopup="menu" onClick={(e) => void addProfile(e.currentTarget)}>
              <Plus {...ICON} />
              Añadir nuevo
            </button>
            {part.update}
            <button type="button" className={styles.icon} aria-label="Configuración general" title="Configuración general" onClick={() => void api.settings.open('identity/general')}>
              <Settings {...ICON} />
            </button>
            </footer>
          </ProfilePanel>
          {part.resize}
        </nav>
      )}
    </>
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
