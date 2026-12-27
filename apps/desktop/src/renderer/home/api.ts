import type { HomeApi } from '@chord/ipc';

/** Exposed by the home page's preload (src/preload/home.ts). */
export const api = (window as unknown as { chord: HomeApi }).chord;
