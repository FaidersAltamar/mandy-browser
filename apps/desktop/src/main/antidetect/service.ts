/**
 * The antidetect mode in main (ARCHITECTURE.md §9, *Identidad*). The normal browser touches it here only:
 * - `mark` as an antidetect space's session is made (index.ts), and `attach` as a page is (browser.ts);
 * - `ready`, what its pages wait for (page-gate.ts); `login`, before the box that asks for a proxy's password;
 * - `changed`, after each change and when a window comes to the front;
 * - `handlers`, what Settings asks.
 * Each does nothing for a normal space.
 */
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { app, screen, session as sessions, type AuthInfo, type AuthenticationResponseDetails, type Session, type WebContents } from 'electron';
import {
  antidetectProfileId,
  identityOf,
  isAntidetect,
  isAntidetectProfile,
  nodesOfChord,
  proxyConfig,
  proxyFor,
  proxyLoginProblem,
  resolveIdentity,
  type Chord,
  type Command,
  type Host,
  type NewSpace,
  type Place,
  type ProfileId,
  type ProxyLogin,
  type ProxySettings,
  type ResolvedIdentity,
  type State,
} from '@chord/core';
import type { AntidetectView, CookiesResult, CreateSpacesResult, InvokeRequest, ProxyTest } from '@chord/ipc';
import { askPlace, PLACE_SERVICES, ProxyProblem } from './ask';
import { exportCookies, importCookies } from './cookies';
import { antidetectProfileOf, Fingerprint, markAntidetect } from './fingerprint';
import { ModeIcon } from './icon';
import { antidetectLook } from './look';
import { Places } from './places';
import { addressOf, ProxyLogins } from './proxy-logins';

/** What it asks of the browser, once there is one. */
interface AntidetectBrowser {
  state(): State;
  dispatch(command: Command): void;
  /** A space's proxy, as the chord menu sets it: its open pages asked first, with Undo. */
  setProxy(chordId: string, proxy: ProxySettings | null): void;
  /** The window a new space is shown in, and that it comes to the front. */
  window(): { id: string; show(): void } | null;
  profileSession(profileId: ProfileId): Session;
  /** With Undo, as the chord menu's. */
  deleteSpace(chordId: string): void;
}

interface AntidetectDeps {
  /** A session's proxy being set (proxy.ts' ready). */
  proxyReady(session: Session): Promise<void> | null;
  /** A session the settings' proxy is never given to (proxy.ts' exempt). */
  apart(create: () => Session): Session;
}

export class Antidetect {
  private browser: AntidetectBrowser | null = null;
  private readonly icon = new ModeIcon();
  private readonly fingerprint = new Fingerprint();
  private readonly logins = new ProxyLogins(join(app.getPath('userData'), 'Antidetect', 'proxy-logins.json'));
  private readonly profiles = new WeakMap<Session, ProfileId>();
  private readonly places = new Places<Session>({
    proxyOf: (ses) => JSON.stringify(this.proxyOf(this.profiles.get(ses))),
    ask: (ses) => this.ask(ses),
  });
  private testing: Promise<unknown> = Promise.resolve();
  private testSession: Session | null = null;

  constructor(private readonly deps: AntidetectDeps) {}

  connect(browser: AntidetectBrowser): void {
    this.browser = browser;
    const { chords, deletedChords } = browser.state();
    this.logins.keepOnly(new Set([...Object.values(chords), ...deletedChords.map((d) => d.chord)].map((c) => c.profileId)));
  }

  private proxyOf(profileId: ProfileId | undefined): ProxySettings | null {
    return this.browser && profileId ? proxyFor(this.browser.state(), profileId) : null;
  }

  private host(): Host {
    const { width, height } = screen.getPrimaryDisplay().size;
    const system = process.platform === 'darwin' ? 'mac' : process.platform === 'win32' ? 'windows' : 'linux';
    return { system, version: process.getSystemVersion(), appleSilicon: process.platform === 'darwin' && process.arch === 'arm64', screen: { width, height }, languages: [...new Set([app.getLocale(), ...app.getPreferredSystemLanguages()])] };
  }

  /* ---------- What the normal browser calls ---------- */

  mark(ses: Session, profileId: ProfileId): void {
    if (!isAntidetectProfile(profileId)) return;
    markAntidetect(ses, profileId);
    this.profiles.set(ses, profileId);
  }

  /** What a page of this session waits for: null for a normal one, always. */
  ready(ses: Session): Promise<void> | null {
    return this.browser && this.profiles.has(ses) ? this.places.ready(ses) : null;
  }

  /** A page of yours is made: in an antidetect space (whatever shows it), it gets its device before its first script runs. */
  attach(contents: WebContents): void {
    const profileId = antidetectProfileOf(contents);
    if (!profileId || !this.browser) return;
    const { session } = contents;
    const identity = () => {
      const state = this.browser!.state();
      const chord = Object.values(state.chords).find((c) => c.profileId === profileId);
      return this.resolve(chord ?? { id: '', profileId }, this.places.last(session));
    };
    this.fingerprint.attach(contents, identity, () => this.places.ready(session));
  }

  /** The app's `login` event. Whether it's answered: a proxy's first question to a page of a space with a login for it. */
  login(contents: WebContents | null, details: AuthenticationResponseDetails, info: AuthInfo, answer: (username?: string, password?: string) => void): boolean {
    if (!info.isProxy || !details.firstAuthAttempt || !contents || contents.isDestroyed()) return false;
    const profileId = antidetectProfileOf(contents);
    const login = profileId ? this.logins.for(profileId, `${info.host}:${info.port}`) : null;
    if (!login) return false;
    answer(login.username, login.password);
    return true;
  }

  /** `before`: the state a change was made to, or null when a window came to the front. */
  changed(before: State | null): void {
    if (!this.browser) return;
    const state = this.browser.state();
    const front = state.windows[this.browser.window()?.id ?? ''];
    this.icon.show(Boolean(front && isAntidetect(state.chords[front.activeChordId])));
    if (!before || before.windows === state.windows) return;
    for (const [windowId, { activeChordId }] of Object.entries(state.windows)) {
      const was = before.windows[windowId];
      const chord = state.chords[activeChordId];
      if (!was || was.activeChordId === activeChordId || !chord || !isAntidetect(chord)) continue;
      const start = identityOf(state.settings, chord).about?.start;
      // Once this change is done: a command can't be sent from inside another.
      if (start && nodesOfChord(state, chord.id).every((n) => n.kind !== 'tab')) setImmediate(() => this.browser!.state().windows[windowId]?.activeChordId === chord.id && this.browser!.dispatch({ t: 'tab.open', windowId, url: start }));
    }
  }

  /* ---------- What Settings asks ---------- */

  readonly handlers = {
    create: ({ spaces }: InvokeRequest<'antidetect:create'>): Promise<CreateSpacesResult> => this.create(spaces),
    test: ({ proxy, login }: InvokeRequest<'antidetect:test'>): Promise<ProxyTest> => {
      // One at a time: they share a session, emptied before each.
      const run = this.testing.then(() => this.test(proxy, login));
      this.testing = run.catch(() => undefined);
      return run;
    },
    view: ({ chordId, check }: InvokeRequest<'antidetect:view'>): Promise<AntidetectView | null> => this.view(chordId, check),
    proxy: ({ chordId, proxy, login }: InvokeRequest<'antidetect:proxy'>): void => {
      const chord = this.spaceOf(chordId);
      if (!chord) return;
      const address = addressOf(proxy);
      const now = login === 'keep' ? this.logins.for(chord.profileId, address) : login;
      if (proxyLoginProblem(proxy, now)) return;
      const ses = this.browser!.profileSession(chord.profileId);
      if (address && login !== 'keep') {
        this.logins.set(chord.profileId, address, now);
        // The sign-in Chromium remembers for it is the last one.
        void ses.clearAuthCache();
      }
      this.places.forget(ses);
      this.browser!.setProxy(chordId, proxy);
    },
    cookies: async ({ chordId, cookies }: InvokeRequest<'antidetect:cookies'>): Promise<CookiesResult> => {
      const chord = this.spaceOf(chordId);
      return chord ? importCookies(this.browser!.profileSession(chord.profileId), cookies) : null;
    },
    look: ({ chordId, name, color }: InvokeRequest<'antidetect:look'>): void => {
      if (!this.spaceOf(chordId)) return;
      if (name?.trim()) this.browser!.dispatch({ t: 'chord.update', chordId, name: name.trim() });
      if (color) this.browser!.dispatch({ t: 'chord.theme', chordId, theme: { stops: antidetectLook(0, color).theme.stops } });
    },
    open: ({ chordId }: InvokeRequest<'antidetect:open'>): void => {
      const window = this.browser!.window();
      if (!window || !this.spaceOf(chordId)) return;
      this.browser!.dispatch({ t: 'chord.activate', windowId: window.id, chordId });
      window.show();
    },
    delete: ({ chordId }: InvokeRequest<'antidetect:delete'>): void => {
      if (this.spaceOf(chordId)) this.browser!.deleteSpace(chordId);
    },
    export: async ({ chordId }: InvokeRequest<'antidetect:export'>): Promise<number | null> => {
      const chord = this.spaceOf(chordId);
      return chord ? exportCookies(this.browser!.profileSession(chord.profileId), chord.name) : null;
    },
    clear: async ({ chordId, what }: InvokeRequest<'antidetect:clear'>): Promise<void> => {
      const chord = this.spaceOf(chordId);
      if (!chord) return;
      const ses = this.browser!.profileSession(chord.profileId);
      // What its extensions keep isn't the sites'.
      const extensions = ses.extensions.getAllExtensions().map((e) => `chrome-extension://${e.id}`);
      if (what === 'cache') await ses.clearCache();
      else await ses.clearData(extensions.length > 0 ? { excludeOrigins: extensions } : {});
    },
  };

  private spaceOf(chordId: string): Chord | null {
    const chord = this.browser?.state().chords[chordId];
    return chord && isAntidetect(chord) ? chord : null;
  }

  private resolve(chord: { id: string; profileId: ProfileId }, place: Place | null): ResolvedIdentity {
    return resolveIdentity(identityOf(this.browser!.state().settings, chord), { chrome: process.versions.chrome, host: this.host(), place })!;
  }

  private async create(asked: InvokeRequest<'antidetect:create'>['spaces']): Promise<CreateSpacesResult> {
    const browser = this.browser!;
    const none = (problem: string): CreateSpacesResult => ({ ids: [], cookies: null, problem });
    for (const { proxy, login } of asked) {
      const problem = proxyLoginProblem(proxy, login);
      if (problem) return none(problem);
    }
    const had = Object.values(browser.state().chords).filter(isAntidetect).length;
    const spaces = asked.map(({ name, color, identity, proxy }, i): NewSpace => ({ id: randomUUID(), profileId: antidetectProfileId(randomUUID()), name, identity, proxy, ...antidetectLook(had + i, color) }));
    // Before the space is there: its first page may ask for it at once.
    spaces.forEach((space, i) => {
      const address = addressOf(space.proxy);
      if (address && asked[i]!.login) this.logins.set(space.profileId, address, asked[i]!.login);
    });
    const window = browser.window();
    browser.dispatch({ t: 'antidetect.create', spaces, windowId: spaces.length === 1 ? (window?.id ?? null) : null });
    const ids = spaces.map((s) => s.id).filter((id) => browser.state().chords[id]);
    if (ids.length === 0) return none('No se pudo crear el espacio.');
    let cookies: CookiesResult = null;
    for (const [i, space] of spaces.entries()) {
      const bytes = asked[i]!.cookies;
      if (bytes && ids.includes(space.id)) cookies = await importCookies(browser.profileSession(space.profileId), bytes);
    }
    if (spaces.length === 1) window?.show();
    return { ids, cookies, problem: null };
  }

  /** Asks through a space's own proxy; never when it goes straight out (this computer's address is no one's business). */
  private async ask(ses: Session): Promise<Place | null> {
    await this.deps.proxyReady(ses);
    if (/^\s*DIRECT/.test(await ses.resolveProxy(PLACE_SERVICES[0]))) return null;
    const profileId = this.profiles.get(ses)!;
    return askPlace(ses, this.logins.for(profileId, addressOf(this.proxyOf(profileId))));
  }

  private async test(proxy: ProxySettings, login: ProxyLogin | null): Promise<ProxyTest> {
    const problem = proxyLoginProblem(proxy, login);
    if (problem) return { ok: false, message: problem };
    // In memory, with no proxy of the settings', and nothing kept from the test before.
    const ses = (this.testSession ??= this.deps.apart(() => sessions.fromPartition('antidetect-proxy-test', { cache: false })));
    await ses.setProxy(proxyConfig(proxy));
    await ses.clearAuthCache();
    await ses.closeAllConnections();
    if (/^\s*DIRECT/.test(await ses.resolveProxy(PLACE_SERVICES[0]))) return { ok: false, message: 'Con esa configuración no se usa ningún proxy.' };
    const started = performance.now();
    try {
      const place = await askPlace(ses, login);
      return { ok: true, place, ms: Math.round(performance.now() - started) };
    } catch (error) {
      return { ok: false, message: error instanceof ProxyProblem ? error.message : 'No se pudo probar el proxy.' };
    }
  }

  private async view(chordId: string, check: boolean): Promise<AntidetectView | null> {
    const chord = this.spaceOf(chordId);
    if (!chord) return null;
    const ses = this.browser!.profileSession(chord.profileId);
    if (check) await this.places.check(ses);
    const place = this.places.last(ses);
    const login = this.logins.for(chord.profileId, addressOf(chord.proxy));
    return {
      device: this.resolve(chord, place),
      host: this.host(),
      own: { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, languages: this.host().languages },
      place,
      problem: this.places.problem(ses),
      username: login?.username ?? null,
    };
  }
}
