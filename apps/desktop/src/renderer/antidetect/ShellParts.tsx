/** What both versions' windows have of the antidetect one (ARCHITECTURE.md §9, *Identidad*): the button between them, and how a profile is made or started. */
import { LITE, tabsInOrder, type State } from '@chord/core';
import type { PagesBar } from '@chord/ipc';
import { useEffect, useState } from 'react';
import { api } from '../shell/api';
import { ModeLogo } from './ModeLogo';
import styles from './shell.module.css';

/** The version's page in place of this window's tabs, if one is (views.ts names it). */
export function usePages(): PagesBar | null {
  const [bar, setBar] = useState<PagesBar | null>(null);
  useEffect(() => api.antidetect.onPages(setBar), []);
  return bar;
}

/** *Añadir nuevo*: at once, step by step, or many. */
export async function addProfile(button: HTMLElement): Promise<void> {
  const chosen = await api.antidetect.menu(
    [
      { id: 'quick:settings', label: 'Nuevo perfil' },
      { id: 'quick', label: 'Creación rápida' },
      { id: 'new', label: 'Creación guiada' },
      { id: 'bulk', label: 'Crear en masa' },
      {},
      { id: 'import', label: 'Importar en masa' },
      {},
      { id: 'groupname', label: 'Nuevo grupo' },
    ],
    under(button),
  );
  if (chosen?.startsWith('quick')) await api.antidetect.quick(chosen === 'quick:settings');
  else if (chosen) await api.antidetect.show(chosen);
}

/** Where a button's menu goes, in the shell's units. */
export function under(button: HTMLElement): { x: number; y: number; width: number; height: number } {
  const { left, top, height } = button.getBoundingClientRect();
  return { x: left, y: top, width: 0, height };
}

/** `any`: there's an antidetect space to go to; without one, the button makes the first. Mandy Ligera has no other version to go to. */
export function ModeButton({ antidetect, any, onSwitch }: { antidetect: boolean; any: boolean; onSwitch(to: boolean): void }) {
  if (LITE) return null;
  return (
    <button
      type="button"
      className={styles.modeButton}
      aria-pressed={antidetect}
      aria-label="Modo antidetect"
      title={antidetect ? 'Modo antidetect: volver al modo normal' : 'Modo normal: cambiar a antidetect'}
      onClick={() => (!antidetect && !any ? void api.antidetect.quick(true) : onSwitch(!antidetect))}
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
