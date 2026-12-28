/**
 * The Chrome Web Store, in Mandy: a banner across the top of its pages offers Mandy's own store (chord://home#extensiones),
 * which installs from the same store, verified, without the store's "switch to Chrome". The store's own banner about
 * Chrome goes. The script runs in its own world and resolves with the page's address when you click the banner's button
 * (a real click only); main opens Mandy's store at that extension, search or the store's front.
 */

export const STORE_WORLD = 4560;
const BANNER_PX = 56;

export const STORE_BANNER_SCRIPT = String.raw`(() => new Promise((resolve) => {
  const state = (window.__mandyStore ??= { resolve: null, observer: null, closed: false, moved: new Set() });
  if (state.resolve) state.resolve(null);
  state.resolve = resolve;
  if (state.closed) return;
  const H = ${BANNER_PX};
  const hideChromeBanner = () => {
    for (const link of document.querySelectorAll('a, button')) {
      const text = (link.textContent || '').trim();
      if (!/^(instalar|install|get|descargar|baixar|installer|herunterladen)\s+chrome$/i.test(text)) continue;
      let box = link;
      while (box.parentElement && box.parentElement !== document.body && (box.parentElement.textContent || '').length < 220) box = box.parentElement;
      if (box !== link) box.style.setProperty('display', 'none', 'important');
    }
  };
  const makeRoom = () => {
    document.documentElement.style.setProperty('scroll-padding-top', H + 'px');
    document.body.style.setProperty('padding-top', H + 'px', 'important');
    for (const el of document.body.querySelectorAll(':scope > *, :scope > * > *, :scope > * > * > *, :scope > * > * > * > *')) {
      if (state.moved.has(el)) continue;
      const style = getComputedStyle(el);
      if ((style.position !== 'fixed' && style.position !== 'sticky') || el.getBoundingClientRect().top > 2) continue;
      el.style.setProperty('top', (parseFloat(style.top) || 0) + H + 'px', 'important');
      state.moved.add(el);
    }
  };
  const close = () => {
    state.closed = true;
    document.getElementById('mandy-store-banner')?.remove();
    document.body.style.removeProperty('padding-top');
    for (const el of state.moved) el.style.removeProperty('top');
    state.moved.clear();
    state.observer?.disconnect();
  };
  const font = (size, weight) => 'font: ' + (weight || 400) + ' ' + size + 'px/1.3 system-ui, -apple-system, sans-serif';
  const banner = () => {
    const bar = document.createElement('div');
    bar.id = 'mandy-store-banner';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Tienda de Mandy');
    bar.style.cssText = [
      'all: initial',
      'position: fixed',
      'inset: 0 0 auto 0',
      'z-index: 2147483647',
      'height: ' + H + 'px',
      'box-sizing: border-box',
      'display: flex',
      'align-items: center',
      'gap: 14px',
      'padding: 0 16px 0 20px',
      'background: linear-gradient(90deg, #0038D8, #2D5BFF)',
      'color: #fff',
      font(14),
      'box-shadow: 0 2px 10px rgba(0, 0, 0, 0.18)',
    ].join(';');
    const icon = document.createElement('span');
    icon.textContent = '🧩';
    icon.style.cssText = 'all: initial; font-size: 20px';
    const words = document.createElement('span');
    words.style.cssText = 'all: initial; flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; color: #fff; ' + font(14);
    const strong = document.createElement('strong');
    strong.textContent = 'Instálala directamente en Mandy. ';
    strong.style.cssText = 'all: initial; color: #fff; ' + font(14, 600);
    const rest = document.createElement('span');
    rest.textContent = 'La Tienda de Mandy la descarga de aquí mismo, la verifica y te muestra qué permisos pide.';
    rest.style.cssText = 'all: initial; color: rgba(255, 255, 255, 0.85); ' + font(13);
    words.append(strong, rest);
    const open = document.createElement('button');
    open.type = 'button';
    open.textContent = 'Abrir en la Tienda de Mandy';
    open.style.cssText = 'all: initial; cursor: pointer; padding: 9px 16px; border-radius: 999px; background: #fff; color: #0038D8; white-space: nowrap; ' + font(13, 600);
    open.addEventListener('click', (event) => {
      if (!event.isTrusted) return;
      const done = state.resolve;
      state.resolve = null;
      if (done) done(location.href);
    });
    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.setAttribute('aria-label', 'Cerrar');
    dismiss.textContent = '✕';
    dismiss.style.cssText = 'all: initial; cursor: pointer; padding: 6px 8px; color: rgba(255, 255, 255, 0.85); ' + font(15);
    dismiss.addEventListener('click', (event) => {
      if (event.isTrusted) close();
    });
    bar.append(icon, words, open, dismiss);
    return bar;
  };
  const place = () => {
    if (state.closed || !document.body) return;
    hideChromeBanner();
    if (!document.getElementById('mandy-store-banner')) document.documentElement.append(banner());
    makeRoom();
  };
  place();
  state.observer?.disconnect();
  let queued = false;
  state.observer = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      place();
    });
  });
  if (document.body) state.observer.observe(document.body, { childList: true, subtree: true });
}))()`;

/** Whether an address is the Chrome Web Store's. */
export const isWebStoreUrl = (url: string): boolean => /^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)(\/|$)/i.test(url);

/** Where in Mandy's store the store page at `url` goes: an extension, a search, or the front. */
export function storeHashFor(url: string, id: string | null): string {
  if (id) return `extensiones/${id}`;
  const search = /\/search\/([^/?#]+)/.exec(url)?.[1];
  if (!search) return 'extensiones';
  try {
    return `extensiones/buscar/${encodeURIComponent(decodeURIComponent(search))}`;
  } catch {
    return 'extensiones';
  }
}
