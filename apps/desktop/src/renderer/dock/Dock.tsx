/**
 * The floating extensions panel: a slim handle on an edge of the pages until the pointer comes near, then every
 * extension's button, the whole list and Mandy's store. Its grip moves it anywhere along the pages' edges; main puts
 * this page's view where it goes and makes it exactly as big as what it shows (main/extension-dock.ts).
 */
import type { DockEdge, ExtensionAction, ExtensionsBarState, Rect } from '@chord/ipc';
import { cssOklch, SWATCHES } from '@chord/tokens';
import { GripHorizontal, GripVertical, LayoutGrid, Puzzle, Store } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import { useLive, type Live } from '../shared/live';
import { api } from './api';
import styles from './Dock.module.css';

/** How long the panel stays once the pointer leaves it, so a pass on the way to a button doesn't close it. */
const CLOSE_DELAY_MS = 450;
/** Buttons in the panel itself; the rest are in the whole list. */
const MAX_BUTTONS = 12;

/** Mandy's blue, whatever color the chord is: the panel floats over pages of every color. */
const COLORS = {
  '--dock-bg': cssOklch({ l: 0.27, c: 0.14, h: 266 }),
  '--dock-accent': cssOklch(SWATCHES.mandy),
  '--dock-bright': cssOklch({ l: 0.66, c: 0.19, h: 252 }),
  '--dock-fg': cssOklch({ l: 1, c: 0, h: 0 }),
} as CSSProperties;

const rectOf = (el: Element): Rect => {
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y, width: r.width, height: r.height };
};

/** The first line of an action's title: some put instructions on later lines. */
const actionName = (action: ExtensionAction) => action.title.split('\n')[0] || 'Extensión';

/** Pinned ones first, then the rest, as the list orders them. */
const inPanel = (actions: readonly ExtensionAction[]) => [...actions.filter((a) => a.pinned), ...actions.filter((a) => !a.pinned)].slice(0, MAX_BUTTONS);

type Phase = 'closed' | 'open' | 'closing';

export function Dock({ bar: barSource, edge: edgeSource }: { bar: Live<ExtensionsBarState>; edge: Live<DockEdge> }) {
  const bar = useLive(barSource);
  const edge = useLive(edgeSource);
  const [phase, setPhase] = useState<Phase>('closed');
  const [dragging, setDragging] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const closing = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const moving = useRef(0);
  const any = bar.installed > 0;

  // The view is exactly the frame's size: main follows every change of it.
  useEffect(() => {
    const el = frame.current;
    if (!el) {
      void api.dock.size({ width: 0, height: 0 });
      return;
    }
    const report = () => {
      const r = el.getBoundingClientRect();
      void api.dock.size({ width: Math.ceil(r.width), height: Math.ceil(r.height) });
    };
    const observer = new ResizeObserver(report);
    observer.observe(el);
    report();
    return () => observer.disconnect();
  }, [any]);

  useEffect(() => () => clearTimeout(closing.current), []);

  if (!any) return null;

  const vertical = edge === 'left' || edge === 'right';
  const open = () => {
    clearTimeout(closing.current);
    setPhase('open');
  };
  const closeSoon = () => {
    clearTimeout(closing.current);
    closing.current = setTimeout(() => setPhase((p) => (p === 'open' ? 'closing' : p)), CLOSE_DELAY_MS);
  };

  const grab = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    clearTimeout(closing.current);
    void api.dock.drag('start');
  };
  const drag = () => {
    if (!dragging || moving.current) return;
    moving.current = requestAnimationFrame(() => {
      moving.current = 0;
      void api.dock.drag('move');
    });
  };
  const drop = () => {
    if (!dragging) return;
    cancelAnimationFrame(moving.current);
    moving.current = 0;
    setDragging(false);
    void api.dock.drag('end').then(() => {
      if (!frame.current?.matches(':hover')) closeSoon();
    });
  };

  const actions = inPanel(bar.actions);
  const Grip = vertical ? GripVertical : GripHorizontal;

  return (
    <div
      ref={frame}
      className={styles.frame}
      style={COLORS}
      data-edge={edge}
      data-phase={phase}
      data-dragging={dragging || undefined}
      onPointerEnter={open}
      onPointerLeave={() => {
        if (!dragging) closeSoon();
      }}
    >
      {phase === 'closed' ? (
        <div className={styles.handle} aria-hidden>
          <span className={styles.pill} />
        </div>
      ) : (
        <div
          className={styles.panel}
          role="toolbar"
          aria-label="Extensiones"
          aria-orientation={vertical ? 'vertical' : 'horizontal'}
          onAnimationEnd={(e) => {
            if (e.target === e.currentTarget && phase === 'closing') setPhase('closed');
          }}
        >
          <button
            type="button"
            className={styles.grip}
            title="Arrastra para moverlo a cualquier borde"
            aria-label="Mover el panel de extensiones"
            onPointerDown={grab}
            onPointerMove={drag}
            onPointerUp={drop}
            onPointerCancel={drop}
          >
            <Grip size={14} strokeWidth={2} aria-hidden />
          </button>
          {actions.map((action) => (
            <ActionButton key={action.id} action={action} />
          ))}
          {actions.length === 0 && (
            <span className={styles.empty} title="Ninguna extensión tiene botón">
              <Puzzle size={16} strokeWidth={1.75} aria-hidden />
            </span>
          )}
          <span className={styles.divider} aria-hidden />
          <button type="button" className={styles.tool} title="Todas las extensiones" aria-label="Todas las extensiones" onClick={(e) => void api.extensions.list(rectOf(e.currentTarget))}>
            <LayoutGrid size={16} strokeWidth={1.75} aria-hidden />
          </button>
          <button type="button" className={styles.tool} data-store title="Tienda de extensiones de Mandy" aria-label="Tienda de extensiones" onClick={() => void api.dock.store()}>
            <Store size={16} strokeWidth={1.75} aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}

function ActionButton({ action }: { action: ExtensionAction }) {
  const name = actionName(action);
  return (
    <button
      type="button"
      className={styles.action}
      aria-label={action.badgeText ? `${name}, ${action.badgeText}` : name}
      title={action.title}
      onClick={(e) => void api.extensions.activate(action.id, rectOf(e.currentTarget))}
      onContextMenu={(e: MouseEvent) => {
        e.preventDefault();
        void api.extensions.menu(action.id, { x: e.clientX, y: e.clientY });
      }}
    >
      {action.icon ? <img className={styles.icon} src={action.icon} alt="" draggable={false} /> : <Puzzle size={16} strokeWidth={1.75} aria-hidden />}
      {action.badgeText && (
        <span className={styles.badge} style={action.badgeColor ? { backgroundColor: action.badgeColor } : undefined} aria-hidden>
          {action.badgeText.slice(0, 4)}
        </span>
      )}
    </button>
  );
}
