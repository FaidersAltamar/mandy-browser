/**
 * Extension buttons in the title bar (ARCHITECTURE.md §12, DESIGN.md §3), when Settings puts them there; by default
 * they float over the pages in a panel of their own (renderer/dock). Only pinned extensions get a button; the puzzle
 * piece lists them all. A click opens an extension's popup under its button; right-click for its menu.
 */
import type { ExtensionAction, ExtensionsBarState, Rect } from '@chord/ipc';
import { Puzzle } from 'lucide-react';
import { useEffect, useState, type MouseEvent } from 'react';
import { inNextFrame } from '../shared/frames';
import { api } from './api';
import styles from './Extensions.module.css';

const EMPTY: ExtensionsBarState = { actions: [], installed: 0, offer: null, installing: null };

/** The window's extension buttons, kept current by main. */
export function useExtensionsBar(): ExtensionsBarState {
  const [bar, setBar] = useState(EMPTY);
  useEffect(() => {
    let live = true;
    // A push can arrive before the answer and be the newer of the two (live.ts says why): it wins.
    let pushed = false;
    // In the frame with the state patches (a tab switch sends both), so they render once (shared/frames.ts).
    const show = inNextFrame(setBar);
    const off = api.extensions.onState((state) => {
      pushed = true;
      show(state);
    });
    void api.extensions.state().then((state) => live && !pushed && setBar(state));
    return () => {
      live = false;
      off();
    };
  }, []);
  return bar;
}

const rectOf = (el: Element): Rect => {
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y, width: r.width, height: r.height };
};

/** The first line of an action's title: some put instructions on later lines. */
const actionName = (action: ExtensionAction) => action.title.split('\n')[0] || 'Extensión';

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

/** Every extension, in a list under this button (the command bar's overlay hosts it, so it can float over the page). */
function PuzzleButton({ store }: { store: boolean }) {
  return (
    <button
      type="button"
      className={styles.action}
      aria-label="Extensiones"
      aria-haspopup={store ? undefined : 'dialog'}
      title="Extensiones"
      onClick={(e) => void (store ? api.action.run('app.extensionStore') : api.overlay.open('extensions', rectOf(e.currentTarget)))}
    >
      <Puzzle size={16} strokeWidth={1.75} aria-hidden />
    </button>
  );
}

/** Whether there's anything to show: extensions in this profile (the Web Store's pages offer Mandy's store with a banner instead). */
const hasExtensionsUi = (bar: ExtensionsBarState) => bar.installed > 0;

/** Extension buttons in a top bar. `puzzleOnly`: just the piece that lists them all. `always`: with none, the piece opens Mandy's store. */
export function ExtensionButtons({ bar, puzzleOnly, always = false }: { bar: ExtensionsBarState; puzzleOnly: boolean; always?: boolean }) {
  if (!hasExtensionsUi(bar) && !always) return null;
  return (
    <div className={styles.group} role="toolbar" aria-label="Extensiones" data-placement="bar">
      {!puzzleOnly &&
        bar.actions
          .filter((a) => a.pinned)
          .map((action) => (
            <ActionButton key={action.id} action={action} />
          ))}
      <PuzzleButton store={bar.installed === 0} />
    </div>
  );
}
