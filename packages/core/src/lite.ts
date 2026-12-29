/**
 * Mandy Ligera: the antidetect version alone, for a personal server with no graphics card. It's this same code built with
 * `MANDY_LITE=1` (electron.vite.config.ts); every other build has it false, and nothing changes in it. What it does is in
 * apps/desktop/src/main/lite.ts.
 */
declare const __MANDY_LITE__: boolean | undefined;

export const LITE: boolean = typeof __MANDY_LITE__ === 'undefined' ? false : __MANDY_LITE__;
