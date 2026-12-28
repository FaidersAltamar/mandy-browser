/**
 * The app's icon follows the mode (DESIGN.md §2): the masked logo while the window used last is in an antidetect space.
 * The Dock on macOS; on Windows and Linux, each window's own.
 */
import { app, BaseWindow } from 'electron';
import dockMasked from '../../../build/antidetect/dock.png?asset';
import dockNormal from '../../../build/antidetect/dock-normal.png?asset';
import masked from '../../../build/antidetect/512x512.png?asset';
import normal from '../../../build/icons/512x512.png?asset';

export class ModeIcon {
  private readonly shown = new WeakMap<BaseWindow, boolean>();
  private dock = false;

  show(antidetect: boolean): void {
    if (process.platform === 'darwin') {
      if (this.dock === antidetect) return;
      this.dock = antidetect;
      // Packaged, the Dock's has macOS's margins; a development run shows the whole square (app-icon.ts).
      app.dock?.setIcon(app.isPackaged ? (antidetect ? dockMasked : dockNormal) : antidetect ? masked : normal);
      return;
    }
    for (const window of BaseWindow.getAllWindows()) {
      if (window.isDestroyed() || (this.shown.get(window) ?? false) === antidetect) continue;
      this.shown.set(window, antidetect);
      window.setIcon(antidetect ? masked : normal);
    }
  }
}
