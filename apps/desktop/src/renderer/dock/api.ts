import type { DockApi } from '@chord/ipc';

/** Exposed by the floating extensions panel's preload (src/preload/dock.ts). */
export const api = (window as unknown as { chord: DockApi }).chord;
