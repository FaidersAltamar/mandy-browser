/**
 * Antidetección — la huella (ARCHITECTURE.md §9, *Identidad*). A space whose
 * identity is on shows a coherent device that isn't this one: a device preset's
 * user agent, client hints, timezone, locale and languages, hardware, screen,
 * WebGL, and seed-stable noise on canvas, audio and text metrics. Pure values
 * and the page script come from core (identity.ts); this applies them per page.
 *
 * How it's applied, and why:
 * - **The UA string, synchronously** (`setUserAgent`): the first request's
 *   header and `navigator.userAgent` match from the start, before any CDP
 *   round-trip, so a page never sees this computer's own agent for a moment.
 * - **Everything else, through the page's debugger**, held for the page's whole
 *   life (like an agent tab's, agents/pickers.ts): client hints and the accept
 *   language (`Emulation.setUserAgentOverride`), the timezone
 *   (`setTimezoneOverride`), the locale (`setLocaleOverride`), and the
 *   main-world script before the page's own scripts
 *   (`Page.addScriptToEvaluateOnNewDocument`, which overrides the hardware,
 *   screen, WebGL and the rest). Held, not let go after one command, so each
 *   document the page loads is spoofed, not just its first.
 * - The debugger is shared: it's attached only if no client has it (`mine`), as
 *   every client does.
 *   It's never detached by us — the page's end takes Electron's attachment with
 *   it — so a held send is never let go (invariants.test.ts).
 *
 * The screen is spoofed in the page's world (Screen.prototype), not with
 * `setDeviceMetricsOverride`, which would shrink the viewport the way responsive
 * mode does: a space keeps its real window, and reports another device's screen.
 *
 * **Not covered yet:** frames of another site and workers, which have debugger
 * sessions of their own, still show this computer.
 *
 * A space with its identity off is never touched: its real device shows.
 */
import type { WebContents } from 'electron';
import { type Identity, fingerprintScript, resolveIdentity, type ResolvedIdentity } from '@chord/core';
import { keepOwnAgent } from './google-sign-in-agent';

interface Spoofed {
  /** This arming attached the debugger (no client had it): only then would it ever be ours to let go. */
  mine: boolean;
}

export class Fingerprint {
  private readonly pages = new WeakMap<WebContents, Spoofed>();

  /**
   * A page is made (browser.ts' onContentsCreated, your tabs only): if its space's identity is on, it's spoofed for its
   * whole life. Off, or already spoofed: nothing.
   */
  attach(contents: WebContents, identity: Identity): void {
    if (this.pages.has(contents)) return;
    const resolved = resolveIdentity(identity, process.versions.chrome);
    if (!resolved) return;
    // The UA string at once: the first request's header and navigator.userAgent, before the debugger is even attached.
    if (resolved.ua) {
      keepOwnAgent(contents, resolved.ua);
      contents.setUserAgent(resolved.ua);
    }
    const spoofed: Spoofed = { mine: false };
    this.pages.set(contents, spoofed);
    this.arm(contents, resolved, spoofed);
  }

  /**
   * Every command is sent in one go, none waiting for the one before: a page with no renderer yet answers nothing until
   * its first load, and what was sent by then is in place before that page's scripts (measured, Electron 45.8.2; one
   * after another, only the first was, and the first page saw this computer). So this isn't queued (withDebugger), which
   * would put it off past the load: it's the page's first debugger work, as the page is made.
   */
  private arm(contents: WebContents, r: ResolvedIdentity, spoofed: Spoofed): void {
    const debug = contents.debugger;
    try {
      if (!debug.isAttached()) {
        debug.attach('1.3');
        spoofed.mine = true;
      }
    } catch (error) {
      console.error('Identity: the page’s debugger couldn’t be attached:', error);
      return;
    }
    const send = (method: string, params: object = {}) =>
      void debug.sendCommand(method, params).catch((error: unknown) => {
        if (!contents.isDestroyed()) console.error(`Identity: ${method} failed:`, error);
      });
    if (r.ua || r.acceptLanguage) {
      send('Emulation.setUserAgentOverride', {
        userAgent: r.ua ?? contents.getUserAgent(),
        ...(r.acceptLanguage ? { acceptLanguage: r.acceptLanguage } : {}),
        ...(r.platform ? { platform: r.platform } : {}),
        ...(r.metadata ? { userAgentMetadata: r.metadata } : {}),
      });
    }
    if (r.timezone) send('Emulation.setTimezoneOverride', { timezoneId: r.timezone });
    if (r.locale) send('Emulation.setLocaleOverride', { locale: r.locale });
    send('Page.enable');
    send('Page.addScriptToEvaluateOnNewDocument', { source: fingerprintScript(r), runImmediately: true });
  }
}
