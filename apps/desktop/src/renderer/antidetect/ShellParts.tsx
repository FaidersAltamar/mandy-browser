/** What both versions' windows have of the antidetect one (ARCHITECTURE.md §9, *Identidad*): the button between them, and how a profile is made or started. */
import { tabsInOrder, type State } from '@chord/core';
import { api } from '../shell/api';
import { ModeLogo } from './ModeLogo';
import styles from './shell.module.css';

/** A new antidetect space is made step by step, in Settings. */
export const newAntidetectSpace = () => void api.settings.open('identity/new');

/** `any`: there's an antidetect space to go to; without one, the button makes the first. */
export function ModeButton({ antidetect, any, onSwitch }: { antidetect: boolean; any: boolean; onSwitch(to: boolean): void }) {
  return (
    <button
      type="button"
      className={styles.modeButton}
      aria-pressed={antidetect}
      aria-label="Modo antidetect"
      title={antidetect ? 'Modo antidetect: volver al modo normal' : 'Modo normal: cambiar a antidetect'}
      onClick={() => (!antidetect && !any ? newAntidetectSpace() : onSwitch(!antidetect))}
    >
      <ModeLogo antidetect={antidetect} className={styles.modeLogo} />
    </button>
  );
}

/** The window goes to a profile, and to the tab it was at: one that's paused starts again. */
export function startProfile(state: State, windowId: string, chordId: string): void {
  void api.state.dispatch({ t: 'chord.activate', windowId, chordId });
  if (state.windows[windowId]?.activeTab[chordId]) return;
  const last = tabsInOrder(state, chordId).sort((a, b) => b.lastActiveAt - a.lastActiveAt)[0];
  if (last) void api.state.dispatch({ t: 'tab.activate', windowId, nodeId: last.id });
}
