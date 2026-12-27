/**
 * All tabs (Zigzag's ⇧⌘\, here ⌘⇧A as Chrome's tab search): every chord at once, a column each with its pinned and
 * unpinned tabs. Type to filter, click (or Enter for the first) to go there, drag a tab onto another chord to move it.
 */
import { activeTabId, children, sortedChords, type ChordId, type NodeId, type State, type TabNode } from '@chord/core';
import type { Appearance } from '@chord/tokens';
import { Pin, X } from 'lucide-react';
import { motion, type Transition } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChordIcon } from '../shared/ChordIcon';
import { Favicon } from '../shared/Favicon';
import { displayHost } from '../shared/site';
import { api } from './api';
import styles from './CommandBar.module.css';
import local from './AllTabsPanel.module.css';

const DRAG_TYPE = 'application/x-mandy-tab';

/** A chord's tabs, in the sidebar's order: Pinned (folders opened up) then Today, a split's panes each on its own. */
function tabsOf(state: State, chordId: ChordId): TabNode[] {
  const out: TabNode[] = [];
  const walk = (section: 'pinned' | 'today', parentId: NodeId | null) => {
    for (const node of children(state, chordId, section, parentId)) {
      if (node.kind === 'tab') out.push(node);
      else walk(section, node.id);
    }
  };
  walk('pinned', null);
  walk('today', null);
  return out;
}

export function AllTabsPanel({
  state,
  windowId,
  appearance,
  transition,
  onClose,
}: {
  state: State;
  windowId: string;
  appearance: Appearance;
  transition: Transition;
  onClose(dismissed?: boolean): void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [over, setOver] = useState<ChordId | null>(null);
  useEffect(() => input.current?.focus(), []);

  const win = state.windows[windowId];
  const shown = activeTabId(state, windowId);
  const columns = useMemo(() => {
    const chords = win?.private ? [state.chords[win.activeChordId]].filter((c) => c !== undefined) : sortedChords(state);
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches = (t: TabNode) => {
      if (!words.length) return true;
      const text = `${t.customTitle ?? ''} ${t.title} ${t.url}`.toLowerCase();
      return words.every((w) => text.includes(w));
    };
    return chords.map((chord) => ({ chord, tabs: tabsOf(state, chord.id).filter(matches) }));
  }, [state, win, query]);
  const total = columns.reduce((n, c) => n + c.tabs.length, 0);

  const go = (nodeId: NodeId) => {
    void api.state.dispatch({ t: 'tab.activate', windowId, nodeId });
    onClose();
  };

  return (
    <motion.div
      className={`${styles.downloadsPanel} ${local.panel}`}
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={transition}
      role="dialog"
      aria-modal="true"
      aria-label="Todas las pestañas"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose(true);
      }}
    >
      <header className={local.header}>
        <input
          ref={input}
          className={local.filter}
          value={query}
          placeholder={`Filtrar ${total} ${total === 1 ? 'pestaña' : 'pestañas'}…`}
          aria-label="Filtrar pestañas"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            const first = columns.find((c) => c.tabs.length)?.tabs[0];
            if (first) go(first.id);
          }}
        />
        <button type="button" className={styles.smallButton} aria-label="Cerrar" title="Cerrar" onClick={() => onClose(true)}>
          <X size={16} strokeWidth={1.75} />
        </button>
      </header>
      <p className={local.hint}>Haz clic para ir a una pestaña. Arrastra una pestaña sobre otro espacio para moverla allí.</p>
      <div className={local.columns}>
        {columns.map(({ chord, tabs }) => (
          <section
            key={chord.id}
            className={local.column}
            data-over={over === chord.id || undefined}
            aria-label={chord.name}
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
              e.preventDefault();
              setOver(chord.id);
            }}
            onDragLeave={() => setOver((o) => (o === chord.id ? null : o))}
            onDrop={(e) => {
              const nodeId = e.dataTransfer.getData(DRAG_TYPE);
              setOver(null);
              if (nodeId && tabsOf(state, chord.id).every((t) => t.id !== nodeId)) void api.overlay.moveToChord(nodeId, chord.id);
            }}
          >
            <h2 className={local.chord}>
              <ChordIcon icon={chord.icon} size={14} />
              <span className={local.ellipsis}>{chord.name}</span>
              <span className={local.count}>{tabs.length}</span>
            </h2>
            <ul className={local.list}>
              {tabs.map((tab) => (
                <li key={tab.id}>
                  <button
                    type="button"
                    className={local.card}
                    data-current={tab.id === shown || undefined}
                    draggable={!win?.private}
                    onDragStart={(e) => {
                      e.dataTransfer.setData(DRAG_TYPE, tab.id);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onClick={() => go(tab.id)}
                    title={tab.url}
                  >
                    <Favicon url={tab.url} title={tab.title} favicon={tab.favicon} appearance={appearance} />
                    <span className={local.text}>
                      <span className={local.ellipsis}>{tab.customTitle ?? (tab.title || displayHost(tab.url) || 'Nueva pestaña')}</span>
                      <span className={`${local.ellipsis} ${local.host}`}>{displayHost(tab.url)}</span>
                    </span>
                    {tab.section === 'pinned' && <Pin size={12} strokeWidth={1.75} className={local.pin} aria-label="Fijada" />}
                  </button>
                </li>
              ))}
              {tabs.length === 0 && <li className={local.empty}>{query ? 'Nada coincide' : 'Sin pestañas'}</li>}
            </ul>
          </section>
        ))}
      </div>
    </motion.div>
  );
}
