/** *Apariencia del sitio*: each antidetect page wears its site's look (core's site-look.ts), as a stylesheet of yours. No script in the page's world. */
import type { WebContents } from 'electron';
import { hostOf, lookCss, lookFor, type SiteLook } from '@chord/core';

const WORLD = 994;
/** Whether what's drawn behind the page is dark: its own color, or the one it leaves to the browser. */
const IS_DARK = `(() => { for (const el of [document.body, document.documentElement]) { const c = el && /rgba?\\(([\\d.]+), ([\\d.]+), ([\\d.]+)(?:, ([\\d.]+))?/.exec(getComputedStyle(el).backgroundColor); if (c && c[4] !== '0') return 0.3 * c[1] + 0.6 * c[2] + 0.1 * c[3] < 110; }
  return getComputedStyle(document.documentElement).colorScheme.includes('dark') && matchMedia('(prefers-color-scheme: dark)').matches; })()`;

export class SiteLooks {
  private looks: Record<string, SiteLook> = {};
  private readonly pages = new Map<WebContents, { key: string | null; css: string | null; turn: number }>();

  attach(contents: WebContents): void {
    if (this.pages.has(contents)) return;
    this.pages.set(contents, { key: null, css: null, turn: 0 });
    contents.once('destroyed', () => this.pages.delete(contents));
    contents.on('did-navigate', () => {
      // Another document: the sheet went with the one before.
      Object.assign(this.pages.get(contents) ?? {}, { key: null, css: null });
    });
    contents.on('dom-ready', () => void this.wear(contents));
  }

  set(looks: Record<string, SiteLook>): void {
    this.looks = looks;
    for (const contents of this.pages.keys()) void this.wear(contents);
  }

  private async wear(contents: WebContents): Promise<void> {
    const page = this.pages.get(contents);
    if (!page || contents.isDestroyed()) return;
    const turn = ++page.turn;
    const late = () => page.turn !== turn || contents.isDestroyed();
    const look = lookFor(this.looks, hostOf(contents.getURL()) ?? '');
    try {
      if (look.mode === 'original' && page.css === null && lookCss(look, false) === null) return;
      // Its own colors are read without the sheet, which paints behind it.
      if (page.key) {
        const { key } = page;
        Object.assign(page, { key: null, css: null });
        await contents.removeInsertedCSS(key);
      }
      if (late()) return;
      const dark = look.mode === 'original' ? false : Boolean(await contents.executeJavaScriptInIsolatedWorld(WORLD, [{ code: IS_DARK }]));
      const css = lookCss(look, dark);
      if (css === null || late()) return;
      const key = await contents.insertCSS(css, { cssOrigin: 'user' });
      if (late()) return void (contents.isDestroyed() || (await contents.removeInsertedCSS(key)));
      Object.assign(page, { key, css });
    } catch {
      // The page went meanwhile.
    }
  }
}
