/**
 * Antidetección — la huella (ARCHITECTURE.md §9, *Identidad*). A space whose
 * identity is on shows a coherent device that isn't this one: a device preset's
 * user agent, client hints, timezone, locale and languages, hardware, screen,
 * WebGL, and seed-stable noise on canvas, audio and text metrics. Pure values
 * and the page script come from core (antidetect/); this applies them per page.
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
 * The screen, where it isn't this computer's, is said twice: in the page's world (Screen.prototype), and with
 * `setDeviceMetricsOverride` for CSS (`device-width`), its width, height and scale at 0 so only the screen changes: the
 * window and what's drawn stay as they are (measured, Electron 45.8.2).
 *
 * **Frames of another site, and workers**, are debugger targets of their own. A
 * second session on the page, this file's alone, attaches to each as it starts,
 * held until it's covered. Never the page's first session's auto-attach: that's
 * the assistant's (user-watch.ts), which turns it off as it ends, and which
 * leaves this one's sessions alone (`ofIdentity`). Each client's hold stands by
 * itself: this one letting a frame go never frees one the assistant holds
 * (measured, Electron 45.8.2).
 *
 * **Shared workers** are taken out of the page (`fingerprintScript`): no page's
 * session attaches to one as it starts, so it would show this computer.
 *
 * Only antidetect spaces have one (core's `identityOf`), known by a page's session (`antidetectProfileOf`), so Peek's
 * and a mini window's pages are covered as a tab's are. A normal space is never touched: its real device shows.
 */
import type { Session, WebContents } from 'electron';
import { type MediaLimit, type ProfileId, fingerprintScript, type ResolvedIdentity } from '@chord/core';
import { keepOwnAgent } from '../google-sign-in-agent';

interface Spoofed {
  /** This arming attached the debugger (no client had it): only then would it ever be ours to let go. */
  mine: boolean;
  /** What to put back on each session when another page's end takes it off: a process has one timezone and one locale. */
  sessions: Map<string | undefined, () => void>;
  /** What it's kept from loading, said again on each session: it changed. */
  limit?: () => void;
}

/** The debugger sessions this file made, by page: no other client's business. */
const made = new WeakMap<object, Set<string>>();

/** Whether a debugger message is about an identity's own session (or came from one), so another client leaves it alone. */
export function ofIdentity(contents: object, sessionId: string | undefined): boolean {
  return sessionId !== undefined && Boolean(made.get(contents)?.has(sessionId));
}

/** This computer, as an address names it. */
const OWN_HOSTS = ['localhost', '127.*', '0.0.0.0', '[::1]'];
const isOwnHost = (url: string): boolean => /^(localhost|.*\.localhost|127(\.\d+){3}|0\.0\.0\.0|\[::1?\])$/.test(URL.parse(url)?.hostname ?? '');
const portKept = (ports: readonly number[] | null, url: string): boolean => {
  const at = URL.parse(url);
  return ports === null || (at !== null && ports.includes(Number(at.port) || (/^(https|wss):$/.test(at.protocol) ? 443 : 80)));
};

const CHILDREN = ['iframe', 'worker', 'service_worker'];
const AUTO_ATTACH = { autoAttach: true, waitForDebuggerOnStart: true, flatten: true, filter: CHILDREN.map((type) => ({ type, exclude: false })) };

/** The antidetect spaces' sessions, by the profile each was made for (index.ts' profileSession). */
const antidetectSessions = new WeakMap<Session, ProfileId>();

export function markAntidetect(ses: Session, profileId: ProfileId): void {
  antidetectSessions.set(ses, profileId);
}

/** The antidetect space's profile a page is in, whatever shows it; null for any other page. */
export const antidetectProfileOf = (contents: WebContents): ProfileId | null => antidetectSessions.get(contents.session) ?? null;

/** What the session asks for with no page (a site's icon, a download) says the same device. */
function sessionAgent(ses: Session, r: ResolvedIdentity): void {
  if (r.ua) ses.setUserAgent(r.ua, r.acceptLanguage ?? undefined);
}

export class Fingerprint {
  private readonly pages = new Map<WebContents, Spoofed>();
  /** What no antidetect page loads (core's AntidetectOptions), as the debugger's Fetch takes it. */
  private limits: { urlPattern: string; resourceType?: string }[] = [];
  private blocked: readonly string[] = [];
  private readonly silent = new WeakMap<WebContents, boolean>();

  /** *Desactivar sonidos*: a profile's pages, as it's turned on or off. A tab you silenced yourself is told apart: nothing's said again but what changed. */
  setSilent(silent: (session: Session) => boolean): void {
    for (const contents of this.pages.keys()) {
      if (contents.isDestroyed()) continue;
      const now = silent(contents.session);
      if (now !== (this.silent.get(contents) ?? false)) contents.setAudioMuted(now);
      this.silent.set(contents, now);
    }
  }

  private kept(type: unknown, url: string): boolean {
    if (type !== 'Document') return true;
    const host = URL.parse(url)?.hostname ?? '';
    return this.blocked.some((b) => host === b || host.endsWith(`.${b}`));
  }

  /** Pages open now too, from what they load next. */
  setLimits(media: MediaLimit, blocked: readonly string[]): void {
    this.blocked = blocked;
    this.limits = [
      ...(media === 'none' ? [] : ['Media', ...(media === 'all' ? ['Image'] : [])].map((resourceType) => ({ urlPattern: '*', resourceType }))),
      // A pattern can't tell a site's address from one that names it (`?to=https://site.example/`), nor its port: kept() does.
      ...blocked.map((host) => ({ urlPattern: `*${host}*`, resourceType: 'Document' })),
    ];
    for (const [contents, { limit }] of this.pages) if (!contents.isDestroyed() && contents.debugger.isAttached()) limit?.();
  }

  /**
   * A page is made (service.ts, your tabs only): it's spoofed for its whole life. `device` is read again after `wait`,
   * which is what its first load waits for too (page-gate.ts): where the space goes out by, if it isn't known yet. The
   * load goes on only after what waited here first (service.ts asks before the gate does, or its promise wraps this one's).
   */
  attach(contents: WebContents, device: () => ResolvedIdentity, wait: () => Promise<void> | null): void {
    if (this.pages.has(contents)) return;
    const resolved = device();
    // The UA string at once: the first request's header and navigator.userAgent, before the debugger is even attached.
    if (resolved.ua) {
      keepOwnAgent(contents, resolved.ua);
      contents.setUserAgent(resolved.ua);
      sessionAgent(contents.session, resolved);
    }
    const spoofed: Spoofed = { mine: false, sessions: new Map() };
    this.pages.set(contents, spoofed);
    contents.once('destroyed', () => {
      this.pages.delete(contents);
      this.putBack();
    });
    const waiting = wait();
    if (!waiting) return this.arm(contents, device(), spoofed);
    void waiting.then(() => {
      if (contents.isDestroyed()) return;
      const known = device();
      sessionAgent(contents.session, known);
      this.arm(contents, known, spoofed);
    });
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
    const send = (method: string, params: object = {}, sessionId?: string): Promise<unknown> =>
      debug.sendCommand(method, params, sessionId).catch((error: unknown) => {
        // A frame or a worker can go at any moment, its session with it.
        if (!sessionId && !contents.isDestroyed()) console.error(`Identity: ${method} failed:`, error);
      });
    // An address with its usual port doesn't say it: knocks() reads it.
    const ports = r.ports === null || r.ports.length > 0 ? OWN_HOSTS.map((host) => ({ urlPattern: `*://${host}*` })) : [];
    const limit = (sessionId?: string) => {
      const patterns = [...this.limits, ...ports];
      return send(patterns.length > 0 ? 'Fetch.enable' : 'Fetch.disable', patterns.length > 0 ? { patterns } : {}, sessionId);
    };
    let mainFrame = '';
    /** A site's page asking for something of this computer's own: what's open in it tells it from others. */
    const knocks = (url: string, type: string | undefined, frameId: string | undefined): boolean =>
      isOwnHost(url) && portKept(r.ports, url) && !(type === 'Document' && frameId === mainFrame) && !isOwnHost(contents.getURL());
    spoofed.limit = () => {
      for (const sessionId of spoofed.sessions.keys()) void limit(sessionId);
    };
    const source = fingerprintScript(r);
    const agent = {
      userAgent: r.ua ?? contents.getUserAgent(),
      ...(r.acceptLanguage ? { acceptLanguage: r.acceptLanguage } : {}),
      ...(r.platform ? { platform: r.platform } : {}),
      ...(r.metadata ? { userAgentMetadata: r.metadata } : {}),
    };
    /** The page (no session), or a frame of another site. */
    const coverPage = (sessionId?: string): Promise<unknown>[] => {
      // One of each to a process: refused while another page there has it on, and put on here as that one goes (putBack).
      const place = () => [
        ...(r.timezone ? [debug.sendCommand('Emulation.setTimezoneOverride', { timezoneId: r.timezone }, sessionId).catch(() => undefined)] : []),
        ...(r.locale ? [debug.sendCommand('Emulation.setLocaleOverride', { locale: r.locale }, sessionId).catch(() => undefined)] : []),
      ];
      spoofed.sessions.set(sessionId, () => void place());
      return [
        ...(r.ua || r.acceptLanguage ? [send('Emulation.setUserAgentOverride', agent, sessionId)] : []),
        ...place(),
        ...(r.location ? [send('Emulation.setGeolocationOverride', { ...r.location, accuracy: 100 }, sessionId)] : []),
        ...(this.limits.length + ports.length > 0 ? [limit(sessionId)] : []),
        // Only with it on are the headers sent.
        ...(r.dnt ? [send('Network.enable', { maxTotalBufferSize: 0, maxResourceBufferSize: 0 }, sessionId), send('Network.setExtraHTTPHeaders', { headers: { DNT: '1' } }, sessionId)] : []),
        send('Page.enable', {}, sessionId),
        send('Page.addScriptToEvaluateOnNewDocument', { source, runImmediately: true }, sessionId),
      ];
    };
    const coverWorker = (sessionId: string): Promise<unknown>[] => [
      // What a worker sends has an agent and languages of its own, not its page's.
      ...(r.ua || r.acceptLanguage ? [send('Network.setUserAgentOverride', agent, sessionId)] : []),
      send('Runtime.evaluate', { expression: source }, sessionId),
    ];
    const own = new Set<string>();
    made.set(contents, own);
    debug.on('message', (_event, method: string, params: unknown, from?: string) => {
      const p = params as { sessionId?: string; requestId?: string; resourceType?: string; frameId?: string; request?: { url: string }; targetInfo?: { type?: string } };
      if (method === 'Fetch.requestPaused') {
        // Only what's kept from loading is ever asked about (setLimits). No other client holds an antidetect page's: the assistant and agents have none.
        if (from && !own.has(from)) return;
        const url = p.request?.url ?? '';
        // Asked for by one of the two alone, the other lets it be.
        if (knocks(url, p.resourceType, p.frameId) || (!isOwnHost(url) && this.kept(p.resourceType, url))) void send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' }, from || undefined);
        else void send('Fetch.continueRequest', { requestId: p.requestId }, from || undefined);
        return;
      }
      if (!from || !own.has(from) || !p.sessionId) return;
      const { sessionId } = p;
      if (method === 'Target.detachedFromTarget') {
        // Once every client has heard it: they ask whose it was (ofIdentity).
        setImmediate(() => own.delete(sessionId));
        if (spoofed.sessions.delete(sessionId)) this.putBack();
      } else if (method === 'Target.attachedToTarget') {
        own.add(sessionId);
        void Promise.all(p.targetInfo?.type === 'iframe' ? coverPage(sessionId) : coverWorker(sessionId));
        // Let go only once it has answered: told to run before its process is there, a frame never runs. This one's
        // answer, the last sent: a held service worker answers no script until it's let go (both measured).
        void send('Target.setAutoAttach', AUTO_ATTACH, sessionId).then(() => send('Runtime.runIfWaitingForDebugger', {}, sessionId));
      }
    });
    debug.on('detach', () => {
      own.clear();
      spoofed.sessions.clear();
    });
    void Promise.all(coverPage());
    const { screen } = r;
    if (screen) {
      // Once more as the first load starts: sent before there's a renderer, it's in place from the second page only (measured).
      const size = () => send('Emulation.setDeviceMetricsOverride', { width: 0, height: 0, deviceScaleFactor: 0, mobile: false, screenWidth: screen.width, screenHeight: screen.height });
      void size();
      contents.once('did-start-navigation', () => {
        if (!debug.isAttached()) return;
        // The same size said twice is nothing new to it, so it's taken off first.
        void send('Emulation.clearDeviceMetricsOverride');
        void size();
      });
    }
    void this.watchChildren(debug, own, send, (id) => (mainFrame = id));
  }

  /** This file's own session on the page, attached to its frames and workers as they start. The browser answers it, before any page is there. */
  private async watchChildren(debug: Electron.Debugger, own: Set<string>, send: (method: string, params?: object, sessionId?: string) => Promise<unknown>, known: (id: string) => void): Promise<void> {
    const info = (await send('Target.getTargetInfo')) as { targetInfo?: { targetId?: string } } | undefined;
    const targetId = info?.targetInfo?.targetId;
    // A page's main frame has its target's name.
    if (targetId) known(targetId);
    if (!targetId || !debug.isAttached()) return;
    const session = (await send('Target.attachToTarget', { targetId, flatten: true })) as { sessionId?: string } | undefined;
    if (!session?.sessionId) return;
    own.add(session.sessionId);
    await send('Target.setAutoAttach', AUTO_ATTACH, session.sessionId);
  }

  /** A page or a frame went, and its process's timezone and locale with it: on again for whoever else is there. */
  private putBack(): void {
    for (const [contents, { sessions }] of this.pages) if (!contents.isDestroyed() && contents.debugger.isAttached()) for (const again of sessions.values()) again();
  }
}
