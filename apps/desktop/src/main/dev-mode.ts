/**
 * Developer Mode (Zigzag's): for the sites you build, localhost to begin with. A menu with the page's console errors,
 * device sizes, light and dark, print styles, JavaScript, images or styles off, another user agent, and a QR code with
 * the computer's address on the local network, so a phone on the same Wi-Fi opens the page. Everything is per page and
 * goes with it; nothing is saved. Light, dark, print and JavaScript go through the page's debugger (Chord's clients
 * share it, debugger-queue.ts), held only while one of them is changed.
 */
import { networkInterfaces } from 'node:os';
import type { MenuItemConstructorOptions, WebContents } from 'electron';
import { withDebugger } from './debugger-queue';

const STYLES_WORLD = 4550;

type Device = 'none' | 'phone' | 'tablet' | 'laptop';
type Scheme = 'system' | 'light' | 'dark';
type Agent = 'default' | 'iphone' | 'android';

const DEVICES: Record<Exclude<Device, 'none'>, { label: string; width: number; height: number; mobile: boolean }> = {
  phone: { label: 'Teléfono (390 × 844)', width: 390, height: 844, mobile: true },
  tablet: { label: 'Tableta (820 × 1180)', width: 820, height: 1180, mobile: true },
  laptop: { label: 'Portátil (1280 × 800)', width: 1280, height: 800, mobile: false },
};

const AGENTS: Record<Exclude<Agent, 'default'>, { label: string; ua: string }> = {
  iphone: {
    label: 'Safari en iPhone',
    ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  },
  android: { label: 'Chrome en Android', ua: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' },
};

const NO_IMAGES = 'img, picture, video, svg image, canvas { visibility: hidden !important; } * { background-image: none !important; }';
const stylesScript = (off: boolean) =>
  `for (const s of document.styleSheets) { try { s.disabled = ${off}; } catch {} } for (const el of document.querySelectorAll('[style]')) { if (${off}) { el.dataset.mandyStyle = el.getAttribute('style'); el.removeAttribute('style'); } else if (el.dataset.mandyStyle !== undefined) { el.setAttribute('style', el.dataset.mandyStyle); delete el.dataset.mandyStyle; } }`;

/** Sites you build: this computer, the local network, and the names development servers use. */
export function isDevSite(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol === 'file:') return true;
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const h = u.hostname.replace(/^\[|\]$/g, '');
    return (
      h === 'localhost' ||
      h === '0.0.0.0' ||
      h === '::1' ||
      /^127\./.test(h) ||
      /^10\./.test(h) ||
      /^192\.168\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
      /\.(localhost|local|test)$/.test(h)
    );
  } catch {
    return false;
  }
}

/** The address with this computer's own name swapped for its address on the local network, for a phone to open. */
export function onLocalNetwork(url: string): string {
  try {
    const u = new URL(url);
    if (!['localhost', '127.0.0.1', '0.0.0.0', '[::1]'].includes(u.hostname)) return url;
    const ip = Object.values(networkInterfaces())
      .flat()
      .find((i) => i && i.family === 'IPv4' && !i.internal)?.address;
    if (!ip) return url;
    u.hostname = ip;
    return u.href;
  } catch {
    return url;
  }
}

interface DevPage {
  errors: number;
  device: Device;
  scheme: Scheme;
  print: boolean;
  scriptsOff: boolean;
  imagesOff: boolean;
  imagesKey: string | null;
  stylesOff: boolean;
  agent: Agent;
  ownAgent: string | null;
  /** This menu attached the page's debugger (Mandy's own): it lets it go once nothing needs it. */
  mine: boolean;
}

export interface DevActions {
  inspect(): void;
  qr(url: string): void;
  /** Through the tabs' gate, as Mandy's own reload is. */
  reload(ignoreCache: boolean): void;
}

export class DevMode {
  private readonly pages = new WeakMap<WebContents, DevPage>();

  /** Every page: its console errors are counted from each new document on, and what's switched on comes back after a load. */
  watch(contents: WebContents): void {
    const page = this.pageOf(contents);
    contents.on('console-message', (details) => {
      if (details.level === 'error') page.errors++;
    });
    contents.on('did-navigate', () => {
      page.errors = 0;
      page.imagesKey = null;
      if (page.imagesOff) void this.images(contents, page);
    });
    contents.on('dom-ready', () => {
      if (page.stylesOff) void contents.executeJavaScriptInIsolatedWorld(STYLES_WORLD, [{ code: stylesScript(true) }]).catch(() => undefined);
    });
  }

  private pageOf(contents: WebContents): DevPage {
    let page = this.pages.get(contents);
    if (!page) {
      page = {
        errors: 0,
        device: 'none',
        scheme: 'system',
        print: false,
        scriptsOff: false,
        imagesOff: false,
        imagesKey: null,
        stylesOff: false,
        agent: 'default',
        ownAgent: null,
        mine: false,
      };
      this.pages.set(contents, page);
    }
    return page;
  }

  menu(contents: WebContents, actions: DevActions): MenuItemConstructorOptions[] {
    const page = this.pageOf(contents);
    const url = contents.getURL();
    const radio = <T extends string>(current: T, value: T, label: string, set: (v: T) => void): MenuItemConstructorOptions => ({
      label,
      type: 'radio',
      checked: current === value,
      click: () => set(value),
    });
    const changed = page.device !== 'none' || page.scheme !== 'system' || page.print || page.scriptsOff || page.imagesOff || page.stylesOff || page.agent !== 'default';
    return [
      { label: page.errors ? `Consola e inspector · ${page.errors} ${page.errors === 1 ? 'error' : 'errores'}` : 'Consola e inspector', click: () => actions.inspect() },
      { type: 'separator' },
      {
        label: 'Tamaño de dispositivo',
        submenu: [
          radio(page.device, 'none', 'El de la ventana', (d) => this.device(contents, page, d)),
          ...(Object.keys(DEVICES) as (keyof typeof DEVICES)[]).map((d) => radio<Device>(page.device, d, DEVICES[d].label, (v) => this.device(contents, page, v))),
        ],
      },
      {
        label: 'Apariencia',
        submenu: [
          radio(page.scheme, 'system', 'La del sistema', (s) => this.media(contents, page, actions, () => (page.scheme = s))),
          radio(page.scheme, 'light', 'Clara', (s) => this.media(contents, page, actions, () => (page.scheme = s))),
          radio(page.scheme, 'dark', 'Oscura', (s) => this.media(contents, page, actions, () => (page.scheme = s))),
        ],
      },
      { label: 'Estilos de impresión', type: 'checkbox', checked: page.print, click: () => this.media(contents, page, actions, () => (page.print = !page.print)) },
      { type: 'separator' },
      { label: 'Desactivar JavaScript', type: 'checkbox', checked: page.scriptsOff, click: () => this.media(contents, page, actions, () => (page.scriptsOff = !page.scriptsOff), true) },
      { label: 'Ocultar imágenes', type: 'checkbox', checked: page.imagesOff, click: () => ((page.imagesOff = !page.imagesOff), void this.images(contents, page)) },
      { label: 'Quitar estilos', type: 'checkbox', checked: page.stylesOff, click: () => this.styles(contents, page) },
      {
        label: 'Agente de usuario',
        submenu: [
          radio(page.agent, 'default', 'El de Mandy', (a) => this.agent(contents, page, actions, a)),
          ...(Object.keys(AGENTS) as (keyof typeof AGENTS)[]).map((a) => radio<Agent>(page.agent, a, AGENTS[a].label, (v) => this.agent(contents, page, actions, v))),
        ],
      },
      { type: 'separator' },
      { label: 'Recargar sin caché', click: () => actions.reload(true) },
      { label: 'Abrir en el teléfono (misma red Wi-Fi)', enabled: /^https?:/i.test(url), click: () => actions.qr(onLocalNetwork(url)) },
      { label: 'Restablecer todo', enabled: changed, click: () => this.reset(contents, page, actions) },
    ];
  }

  private device(contents: WebContents, page: DevPage, device: Device): void {
    page.device = device;
    if (device === 'none') return contents.disableDeviceEmulation();
    const d = DEVICES[device];
    contents.enableDeviceEmulation({
      screenPosition: d.mobile ? 'mobile' : 'desktop',
      screenSize: { width: d.width, height: d.height },
      viewPosition: { x: 0, y: 0 },
      deviceScaleFactor: 0,
      viewSize: { width: d.width, height: d.height },
      scale: 1,
    });
  }

  /** Light or dark, print, and JavaScript: through the debugger, attached while any is changed. */
  private media(contents: WebContents, page: DevPage, actions: DevActions, change: () => void, reload = false): void {
    change();
    void withDebugger(contents, async () => {
      if (contents.isDestroyed()) return;
      const debug = contents.debugger;
      const needed = page.scheme !== 'system' || page.print || page.scriptsOff;
      if (!debug.isAttached()) {
        if (!needed) return;
        debug.attach('1.3');
        page.mine = true;
      }
      await debug.sendCommand('Emulation.setEmulatedMedia', {
        media: page.print ? 'print' : '',
        features: [{ name: 'prefers-color-scheme', value: page.scheme === 'system' ? '' : page.scheme }],
      });
      await debug.sendCommand('Emulation.setScriptExecutionDisabled', { value: page.scriptsOff });
      const mine = page.mine;
      if (!needed && mine) {
        debug.detach();
        page.mine = false;
      }
    })
      .catch(() => undefined)
      .then(() => {
        if (reload && !contents.isDestroyed()) actions.reload(false);
      });
  }

  private async images(contents: WebContents, page: DevPage): Promise<void> {
    if (page.imagesKey) {
      const key = page.imagesKey;
      page.imagesKey = null;
      await contents.removeInsertedCSS(key).catch(() => undefined);
    }
    if (page.imagesOff && !contents.isDestroyed()) page.imagesKey = await contents.insertCSS(NO_IMAGES, { cssOrigin: 'user' }).catch(() => null);
  }

  private styles(contents: WebContents, page: DevPage): void {
    page.stylesOff = !page.stylesOff;
    void contents.executeJavaScriptInIsolatedWorld(STYLES_WORLD, [{ code: stylesScript(page.stylesOff) }]).catch(() => undefined);
  }

  private agent(contents: WebContents, page: DevPage, actions: DevActions, agent: Agent): void {
    page.ownAgent ??= contents.getUserAgent();
    page.agent = agent;
    contents.setUserAgent(agent === 'default' ? page.ownAgent : AGENTS[agent].ua);
    actions.reload(false);
  }

  private reset(contents: WebContents, page: DevPage, actions: DevActions): void {
    if (page.device !== 'none') this.device(contents, page, 'none');
    if (page.stylesOff) this.styles(contents, page);
    if (page.imagesOff) {
      page.imagesOff = false;
      void this.images(contents, page);
    }
    if (page.agent !== 'default') this.agent(contents, page, actions, 'default');
    if (page.scheme !== 'system' || page.print || page.scriptsOff) {
      const reload = page.scriptsOff;
      this.media(contents, page, actions, () => ((page.scheme = 'system'), (page.print = false), (page.scriptsOff = false)), reload);
    }
  }
}
