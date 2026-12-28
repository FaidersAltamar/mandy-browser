/**
 * The antidetect mode in main (ARCHITECTURE.md §9, *Identidad*). The normal browser touches it here only:
 * - `mark` as an antidetect space's session is made (index.ts), and `attach` as a page is (browser.ts);
 * - `ready`, what its pages wait for (page-gate.ts); `login`, before the box that asks for a proxy's password;
 * - `changed`, after each change and when a window comes to the front;
 * - `handlers`, what Settings asks.
 * Each does nothing for a normal space.
 */
import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { app, BaseWindow, clipboard, dialog, screen, session as sessions, type AuthInfo, type AuthenticationResponseDetails, type Session, type WebContents } from 'electron';
import {
  antidetectOptions,
  antidetectProfileId,
  generateSeed,
  isTrashed,
  numberedNames,
  platformStart,
  sortedChords,
  TRASH_DAYS,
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
import type { AntidetectEvent, AntidetectView, CookiesResult, CreateSpacesResult, InvokeRequest, ProxyTest, RendererCommand, SavedProxy, VisitedPage } from '@chord/ipc';
import { askPlace, PLACE_SERVICES, ProxyProblem } from './ask';
import { ActivityLog, doneBetween } from './activity';
import { copyCookies, exportCookies, importCookieFile, importCookies } from './cookies';
import { antidetectProfileOf, Fingerprint, markAntidetect } from './fingerprint';
import { ModeIcon } from './icon';
import { antidetectLook } from './look';
import { Places } from './places';
import { ProxyBook, type BookedProxy } from './proxy-book';
import { addressOf, ProxyLogins } from './proxy-logins';
import { TwoFactorKeys } from './two-factor-keys';

/** What it asks of the browser, once there is one. */
interface AntidetectBrowser {
  state(): State;
  dispatch(command: Command): void;
  /** Once the pages it closes may go: at once, or when you leave. */
  onceMayDo(command: Command, work: () => void): void;
  /** A space's proxy, as the chord menu sets it: its open pages asked first, with Undo. */
  setProxy(chordId: string, proxy: ProxySettings | null): void;
  /** The window a new space is shown in, and that it comes to the front. */
  window(): { id: string; show(): void } | null;
  profileSession(profileId: ProfileId): Session;
  /** With Undo, as the chord menu's. */
  deleteSpace(chordId: string): void;
  /** The front window went to the other version: the menus are its own. */
  modeShown(): void;
  /** One of the version's own pages, in the window used last; null: none of them. */
  page(view: string | null): void;
  /** `undo`: what its Deshacer does. */
  toast(message: string, undo?: RendererCommand): void;
}

interface AntidetectDeps {
  /** A session's proxy being set (proxy.ts' ready). */
  proxyReady(session: Session): Promise<void> | null;
  /** A session the settings' proxy is never given to (proxy.ts' exempt). */
  apart(create: () => Session): Session;
  /** A profile's own history: the newest pages, or those that match. */
  history(profileId: ProfileId, query: string): Promise<VisitedPage[]>;
  clearHistory(profileId: ProfileId, chordId: string): Promise<void>;
  /** Mandy again, once its pages may close. */
  restart(): void;
}

/** Those the wizard offers, in turn, so neighbors in the list are told apart. */
const PROFILE_COLORS = ['harbor', 'lagoon', 'dusk', 'aurora', 'ember', 'citrus', 'meadow'];

export class Antidetect {
  private browser: AntidetectBrowser | null = null;
  private readonly icon = new ModeIcon();
  private readonly fingerprint = new Fingerprint();
  private readonly logins = new ProxyLogins(join(app.getPath('userData'), 'Antidetect', 'proxy-logins.json'));
  private readonly book = new ProxyBook(join(app.getPath('userData'), 'Antidetect', 'saved-proxies'));
  private readonly twoFactor = new TwoFactorKeys(join(app.getPath('userData'), 'Antidetect', 'two-factor.json'));
  private readonly activity = new ActivityLog(join(app.getPath('userData'), 'Antidetect', 'activity.json'));
  private readonly profiles = new WeakMap<Session, ProfileId>();
  private shown = false;
  private limits = '';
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
    const kept = new Set([...Object.values(chords), ...deletedChords.map((d) => d.chord)].map((c) => c.profileId));
    this.logins.keepOnly(kept);
    this.twoFactor.keepOnly(kept);
    // Once the browser is made: a change can't be made while it's being.
    setImmediate(() => this.emptyTrash());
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
    const antidetect = Boolean(front && isAntidetect(state.chords[front.activeChordId]));
    this.icon.show(antidetect);
    if (antidetect !== this.shown) {
      this.shown = antidetect;
      this.browser.modeShown();
    }
    const { media, blocked } = antidetectOptions(state.settings);
    const limits = JSON.stringify([media, blocked]);
    if (limits !== this.limits) {
      this.limits = limits;
      this.fingerprint.setLimits(media, blocked);
    }
    if (before) this.activity.add(...doneBetween(before, state));
    if (!before || before.windows === state.windows) return;
    for (const [windowId, { activeChordId }] of Object.entries(state.windows)) {
      const was = before.windows[windowId];
      const chord = state.chords[activeChordId];
      if (!was || was.activeChordId === activeChordId || !chord || !isAntidetect(chord)) continue;
      const about = identityOf(state.settings, chord).about;
      const start = about?.start ?? platformStart(about?.platform);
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
      const result = chord ? await importCookies(this.browser!.profileSession(chord.profileId), cookies) : null;
      if (chord && result) this.activity.add({ chordId, name: chord.name, what: `Cookies importadas: ${result.added}` });
      return result;
    },
    look: ({ chordId, name, color }: InvokeRequest<'antidetect:look'>): void => {
      if (!this.spaceOf(chordId)) return;
      if (name?.trim()) this.browser!.dispatch({ t: 'chord.update', chordId, name: name.trim() });
      if (color) this.browser!.dispatch({ t: 'chord.theme', chordId, theme: { stops: antidetectLook(0, color).theme.stops } });
    },
    open: ({ chordId }: InvokeRequest<'antidetect:open'>): void => {
      const window = this.browser!.window();
      if (!window || !this.spaceOf(chordId)) return;
      this.browser!.page(null);
      this.start(window.id, chordId);
      window.show();
    },
    delete: ({ chordId }: InvokeRequest<'antidetect:delete'>): void => {
      if (this.spaceOf(chordId)) this.browser!.deleteSpace(chordId);
    },
    export: async ({ chordId }: InvokeRequest<'antidetect:export'>): Promise<number | null> => {
      const chord = this.spaceOf(chordId);
      const count = chord ? await exportCookies(this.browser!.profileSession(chord.profileId), chord.name) : null;
      if (chord && count !== null) this.activity.add({ chordId, name: chord.name, what: `Cookies exportadas: ${count}` });
      return count;
    },
    clear: async ({ chordId, what }: InvokeRequest<'antidetect:clear'>): Promise<void> => {
      const chord = this.spaceOf(chordId);
      if (!chord) return;
      const ses = this.browser!.profileSession(chord.profileId);
      // What its extensions keep isn't the sites'.
      const extensions = ses.extensions.getAllExtensions().map((e) => `chrome-extension://${e.id}`);
      if (what === 'cache') await ses.clearCache();
      else await ses.clearData(extensions.length > 0 ? { excludeOrigins: extensions } : {});
      this.activity.add({ chordId, name: chord.name, what: what === 'cache' ? 'Caché borrada' : 'Cookies y datos borrados' });
    },
    rename: ({ names }: InvokeRequest<'antidetect:rename'>): void => {
      this.browser!.dispatch({ t: 'antidetect.rename', names: Object.fromEntries(Object.entries(names).filter(([id]) => this.spaceOf(id))) });
    },
    quick: async ({ settings }: InvokeRequest<'antidetect:quick'>): Promise<void> => {
      const { every } = this.browser!.state().settings.identity;
      const spaces = this.spaces();
      const [name] = numberedNames('Perfil', 1, spaces.map((c) => c.name));
      const { ids, problem } = await this.create([{ name: name!, color: PROFILE_COLORS[spaces.length % PROFILE_COLORS.length]!, identity: { ...every, on: true, seed: generateSeed() }, proxy: null, login: null, saved: null, cookies: null }]);
      if (problem) this.browser!.toast(problem);
      else this.browser!.toast(`“${name}” está listo`, { t: 'antidetect.trash', chordIds: ids, trashed: true });
      if (settings && ids[0]) this.browser!.page(`${ids[0]}/info`);
    },
    twoFactor: ({ chordId, key }: InvokeRequest<'antidetect:twoFactor'>): { problem: string | null } => {
      const chord = this.spaceOf(chordId);
      if (!chord) return { problem: 'Ese perfil ya no existe.' };
      const problem = this.twoFactor.set(chord.profileId, key);
      if (!problem) this.activity.add({ chordId, name: chord.name, what: key === null ? 'Clave 2FA quitada' : 'Clave 2FA guardada' });
      return { problem };
    },
    code: ({ chordId }: InvokeRequest<'antidetect:code'>): Promise<{ code: string; until: number } | null> => {
      const chord = this.spaceOf(chordId);
      return chord ? this.twoFactor.code(chord.profileId) : Promise.resolve(null);
    },
    history: ({ chordId, query }: InvokeRequest<'antidetect:history'>): Promise<VisitedPage[]> => {
      const chord = this.spaceOf(chordId);
      return chord ? this.deps.history(chord.profileId, query) : Promise.resolve([]);
    },
    clearHistory: async ({ chordId }: InvokeRequest<'antidetect:clearHistory'>): Promise<void> => {
      const chord = this.spaceOf(chordId);
      if (!chord) return;
      await this.deps.clearHistory(chord.profileId, chordId);
      this.activity.add({ chordId, name: chord.name, what: 'Historial de navegación borrado' });
    },
    visit: ({ chordId, url }: InvokeRequest<'antidetect:visit'>): void => {
      const window = this.browser!.window();
      if (!window || !this.spaceOf(chordId) || !/^https?:/i.test(url)) return;
      this.browser!.page(null);
      this.browser!.dispatch({ t: 'chord.activate', windowId: window.id, chordId });
      this.browser!.dispatch({ t: 'tab.open', windowId: window.id, url });
      window.show();
    },
    template: async ({ sheet }: InvokeRequest<'antidetect:template'>): Promise<boolean> => {
      const parent = BaseWindow.getFocusedWindow();
      const options = { title: 'Guardar plantilla', defaultPath: 'Perfiles.xlsx', filters: [{ name: 'Excel', extensions: ['xlsx'] }] };
      const { canceled, filePath } = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options);
      if (canceled || !filePath) return false;
      await writeFile(filePath, sheet);
      return true;
    },
    atLogin: ({ open }: InvokeRequest<'antidetect:atLogin'>): { open: boolean; available: boolean } => {
      // A development build would put Electron itself there.
      const available = app.isPackaged && process.platform !== 'linux';
      if (available && open !== null) app.setLoginItemSettings({ openAtLogin: open });
      return { open: available && app.getLoginItemSettings().openAtLogin, available };
    },
    recover: async (): Promise<void> => {
      await this.handlers.clearCaches();
      this.deps.restart();
    },
    clearCaches: async (): Promise<void> => {
      for (const chord of this.spaces()) await this.browser!.profileSession(chord.profileId).clearCache();
    },
    proxies: (): SavedProxy[] => this.book.all().map(({ id, name, proxy, login }) => ({ id, name, proxy, username: login?.username ?? null, usedBy: this.usersOf(proxy).map((c) => c.id) })),
    keepProxies: ({ proxies }: InvokeRequest<'antidetect:keepProxies'>): { problem: string | null } => {
      const kept: BookedProxy[] = [];
      for (const asked of proxies) {
        const was = this.book.all().find((p) => p.id === asked.id);
        const login = asked.login === 'keep' ? (was?.login ?? null) : asked.login;
        if (asked.proxy.mode !== 'server') return { problem: 'Un proxy guardado necesita un servidor y un puerto.' };
        const problem = proxyLoginProblem(asked.proxy, login);
        if (problem) return { problem };
        kept.push({ id: was?.id ?? randomUUID(), name: asked.name.trim() || addressOf(asked.proxy)!, proxy: asked.proxy, login });
      }
      const moved = kept.flatMap((p) => {
        const was = this.book.all().find((b) => b.id === p.id);
        return was && JSON.stringify([was.proxy, was.login]) !== JSON.stringify([p.proxy, p.login]) ? this.usersOf(was.proxy).map((c) => ({ chordId: c.id, proxy: p })) : [];
      });
      this.book.put(kept);
      for (const { chordId, proxy } of moved) this.handlers.proxy({ chordId, proxy: proxy.proxy, login: proxy.login });
      return { problem: null };
    },
    forgetProxies: ({ ids }: InvokeRequest<'antidetect:forgetProxies'>): void => this.book.remove(ids),
    useProxy: ({ chordId, proxyId }: InvokeRequest<'antidetect:useProxy'>): void => {
      const saved = this.book.all().find((p) => p.id === proxyId);
      if (saved) this.handlers.proxy({ chordId, proxy: saved.proxy, login: saved.login });
    },
    testSaved: ({ id }: InvokeRequest<'antidetect:testSaved'>): Promise<ProxyTest> => {
      const saved = this.book.all().find((p) => p.id === id);
      return saved ? this.handlers.test({ proxy: saved.proxy, login: saved.login }) : Promise.resolve({ ok: false, message: 'Ese proxy ya no está guardado.' });
    },
    activity: (): AntidetectEvent[] => this.activity.all(),
    clearActivity: (): void => this.activity.clear(),
    duplicate: async ({ chordId }: InvokeRequest<'antidetect:duplicate'>): Promise<void> => {
      const chord = this.spaceOf(chordId);
      if (!chord) return;
      const { about, ...identity } = identityOf(this.browser!.state().settings, chord);
      const { trashed: _, pinned: __, ...note } = about ?? {};
      const [name] = numberedNames(`${chord.name} copia`, 1, this.spaces().map((c) => c.name));
      const space: NewSpace = {
        id: randomUUID(),
        profileId: antidetectProfileId(randomUUID()),
        name: name!,
        icon: chord.icon,
        theme: chord.theme,
        // Another device: two profiles with the same one are told to be one person's.
        identity: { ...identity, seed: generateSeed(), about: note },
        proxy: chord.proxy ?? null,
      };
      const address = addressOf(chord.proxy);
      if (address) this.logins.set(space.profileId, address, this.logins.for(chord.profileId, address));
      this.browser!.dispatch({ t: 'antidetect.create', spaces: [space], windowId: null });
    },
    pause: ({ chordIds }: InvokeRequest<'antidetect:pause'>): void => {
      const command = { t: 'antidetect.pause' as const, chordIds: chordIds.filter((id) => this.spaceOf(id)) };
      this.browser!.onceMayDo(command, () => this.browser!.dispatch(command));
    },
    trash: ({ chordIds, trashed }: InvokeRequest<'antidetect:trash'>): void => {
      const { settings } = this.browser!.state();
      const spaces = chordIds.map((id) => this.spaceOf(id)).filter((c) => c !== null && isTrashed(settings, c) !== trashed) as Chord[];
      if (spaces.length === 0) return;
      const ids = spaces.map((c) => c.id);
      if (!trashed) return this.browser!.dispatch({ t: 'antidetect.trash', chordIds: ids, trashed });
      this.browser!.onceMayDo({ t: 'antidetect.trash', chordIds: ids, trashed }, () => {
        this.browser!.dispatch({ t: 'antidetect.trash', chordIds: ids, trashed });
        this.browser!.toast(ids.length === 1 ? `“${spaces[0]!.name}” está en la papelera` : `${ids.length} perfiles están en la papelera`, { t: 'antidetect.trash', chordIds: ids, trashed: false });
      });
    },
  };

  /** The window goes to a profile: its last tab, or its start page. */
  start(windowId: string, chordId: string): void {
    const { browser } = this;
    if (!browser || !this.spaceOf(chordId)) return;
    browser.dispatch({ t: 'chord.activate', windowId, chordId });
    const state = browser.state();
    if (state.windows[windowId]?.activeChordId !== chordId || state.windows[windowId].activeTab[chordId]) return;
    const [last] = nodesOfChord(state, chordId)
      .filter((n) => n.kind === 'tab')
      .sort((a, b) => b.lastActiveAt - a.lastActiveAt);
    if (last) browser.dispatch({ t: 'tab.activate', windowId, nodeId: last.id });
  }

  /* ---------- What a profile's menu does ---------- */

  hasCode(chordId: string): boolean {
    const chord = this.spaceOf(chordId);
    return chord !== null && this.twoFactor.has(chord.profileId);
  }

  async copyCode(chordId: string): Promise<void> {
    const now = await this.handlers.code({ chordId });
    if (now) clipboard.writeText(now.code);
    this.browser!.toast(now ? 'Código 2FA copiado' : 'No se pudo abrir la clave 2FA de este perfil');
  }

  async copyCookies(chordId: string): Promise<void> {
    const chord = this.spaceOf(chordId);
    if (!chord) return;
    const count = await copyCookies(this.browser!.profileSession(chord.profileId));
    this.activity.add({ chordId, name: chord.name, what: `Cookies copiadas: ${count}` });
    this.browser!.toast(`Cookies copiadas: ${count}`);
  }

  async saveCookies(chordId: string): Promise<void> {
    const count = await this.handlers.export({ chordId }).catch(() => -1);
    if (count !== null) this.browser!.toast(count < 0 ? 'No se pudo guardar el archivo' : `Cookies guardadas: ${count}`);
  }

  async bringCookies(chordId: string): Promise<void> {
    const chord = this.spaceOf(chordId);
    if (!chord) return;
    const { chosen, result } = await importCookieFile(this.browser!.profileSession(chord.profileId));
    if (!chosen) return;
    if (result) this.activity.add({ chordId, name: chord.name, what: `Cookies importadas: ${result.added}` });
    this.browser!.toast(result ? `Cookies importadas: ${result.added}` : 'Ese archivo no tiene cookies que Mandy sepa leer');
  }

  private spaces(): Chord[] {
    return sortedChords(this.browser!.state()).filter(isAntidetect);
  }

  private usersOf(proxy: ProxySettings): Chord[] {
    const same = (p: ProxySettings | null | undefined) => p?.mode === 'server' && proxy.mode === 'server' && p.server.scheme === proxy.server.scheme && addressOf(p) === addressOf(proxy);
    return this.spaces().filter((c) => same(c.proxy));
  }

  /** Those put in the trash long enough ago go for good. */
  private emptyTrash(): void {
    const { settings } = this.browser!.state();
    const old = Date.now() - TRASH_DAYS * 24 * 60 * 60 * 1000;
    for (const { id } of this.spaces()) if ((settings.identity.chords[id]?.about?.trashed ?? Infinity) < old) this.browser!.dispatch({ t: 'chord.delete', chordId: id });
  }

  private spaceOf(chordId: string): Chord | null {
    const chord = this.browser?.state().chords[chordId];
    return chord && isAntidetect(chord) ? chord : null;
  }

  private resolve(chord: { id: string; profileId: ProfileId }, place: Place | null): ResolvedIdentity {
    return resolveIdentity(identityOf(this.browser!.state().settings, chord), { chrome: process.versions.chrome, host: this.host(), place })!;
  }

  private async create(wanted: InvokeRequest<'antidetect:create'>['spaces']): Promise<CreateSpacesResult> {
    const browser = this.browser!;
    const book = this.book.all();
    // Never made without its proxy: it would go out with this computer's address.
    if (wanted.some((w) => w.saved && !book.some((p) => p.id === w.saved))) return { ids: [], cookies: null, unread: 0, problem: 'Ese proxy ya no está guardado.' };
    const asked = wanted.map((w) => {
      const saved = book.find((p) => p.id === w.saved);
      return saved ? { ...w, proxy: saved.proxy, login: saved.login } : w;
    });
    const none = (problem: string): CreateSpacesResult => ({ ids: [], cookies: null, unread: 0, problem });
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
    let unread = 0;
    for (const [i, space] of spaces.entries()) {
      const bytes = asked[i]!.cookies;
      if (!bytes || !ids.includes(space.id)) continue;
      cookies = await importCookies(browser.profileSession(space.profileId), bytes);
      if (!cookies) unread++;
    }
    if (spaces.length === 1) {
      window?.show();
      // The guided creation is gone by now: the window is on the profile.
      if (cookies || unread) browser.toast(cookies ? `Cookies importadas: ${cookies.added}` : 'Las cookies no se pudieron leer: no son JSON ni cookies.txt');
    }
    return { ids, cookies, unread, problem: null };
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
