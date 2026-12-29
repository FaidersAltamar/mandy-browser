import { join } from 'node:path';
import { LITE } from '@chord/core';
import { app } from 'electron';
import { LITE_APP_ID, LITE_NAME } from './lite-name';
import { userDataOverride } from './user-data';

/** Fixed forever: data paths, Flatpak and default-browser registration use it (ARCHITECTURE.md §15.0). */
export const APP_ID = LITE ? LITE_APP_ID : 'com.mandyos.Mandy';

/** Flatpak sets FLATPAK_ID inside every sandbox it starts. Flathub, not Mandy, updates such a copy. */
export const inFlatpak = process.platform === 'linux' && Boolean(process.env['FLATPAK_ID']);

/**
 * Must run before `ready`. Development builds use separate data ("Mandy Dev")
 * so working on Mandy never touches your real profile.
 */
export function configureAppIdentity(): void {
  const name = LITE ? LITE_NAME : app.isPackaged ? 'Mandy' : 'Mandy Dev';
  app.setName(name);
  if (process.platform === 'win32') app.setAppUserModelId(APP_ID);

  // A throwaway profile: `--user-data-dir=<path>` in any build, CHORD_USER_DATA in development.
  // The single-instance lock follows userData, so such a run doesn't hand off to a running Mandy.
  const override = userDataOverride(
    app.commandLine.getSwitchValue('user-data-dir'),
    app.isPackaged ? undefined : process.env['CHORD_USER_DATA'],
    process.cwd(),
  );
  if (override) {
    app.setPath('userData', override);
  } else if (process.platform === 'win32') {
    // Browsers keep multi-GB profiles in Local AppData, not Roaming (ARCHITECTURE.md §7).
    const local = process.env['LOCALAPPDATA'] ?? join(app.getPath('appData'), '..', 'Local');
    app.setPath('userData', join(local, name, 'User Data'));
  } else {
    app.setPath('userData', join(app.getPath('appData'), name));
  }
}
