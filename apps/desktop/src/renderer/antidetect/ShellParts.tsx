/** What both versions' windows have of the antidetect one (ARCHITECTURE.md §9, *Identidad*): the button between them, and how a profile is made or started. */
import { tabsInOrder, type State } from '@chord/core';
import { api } from '../shell/api';
import { ModeLogo } from './ModeLogo';
import styles from './shell.module.css';

/** A new antidetect space is made step by step, in Settings. */
export const newAntidetectSpace = () => void api.settings.open('identity/new');

/** *Añadir nuevo*: at once, or one of the ways Settings has. */
export async function addProfile(button: HTMLElement): Promise<void> {
  const chosen = await api.antidetect.menu(
    [
      { id: 'quick', label: 'Perfil nuevo' },
      {},
      { id: 'new', label: 'Creación guiada…' },
      { id: 'bulk', label: 'Crear varios…' },
      { id: 'import', label: 'Importar de una hoja de cálculo…' },
    ],
    under(button),
  );
  if (chosen === 'quick') await api.antidetect.quick();
  else if (chosen) await api.settings.open(`identity/${chosen}`);
}

/** Where a button's menu goes, in the shell's units. */
export function under(button: HTMLElement): { x: number; y: number; width: number; height: number } {
  const { left, top, height } = button.getBoundingClientRect();
  return { x: left, y: top, width: 0, height };
}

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
