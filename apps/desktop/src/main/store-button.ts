/**
 * The Chrome Web Store, in Mandy: the store greys out its own "Add to Chrome" and asks you to switch to Chrome. On an
 * extension's page, an "Añadir a Mandy" button takes its place and the banner goes. The script runs in its own world and
 * resolves with the page's address when you click it (a real click only): main installs from there, asking first
 * (extensions/index.ts), the same as the sidebar's Agregar a Mandy.
 */

export const STORE_WORLD = 4560;

/** `installed`: this profile has it already, and the button says so. */
export function storeButtonScript(installed: boolean): string {
  return String.raw`(() => new Promise((resolve) => {
  const INSTALLED = ${installed ? 'true' : 'false'};
  const state = (window.__mandyStore ??= { resolve: null, observer: null });
  if (state.resolve) state.resolve(null);
  state.resolve = resolve;
  const BLUE = '#0038D8';
  const isChromeButton = (el) => {
    const text = (el.textContent || '').trim();
    return text.length > 0 && text.length < 40 && /chrome\s*$/i.test(text) && !el.closest('[data-mandy-store]');
  };
  const banner = () => {
    for (const link of document.querySelectorAll('a, button')) {
      const text = (link.textContent || '').trim();
      if (!/^(instalar|install|get|descargar|baixar|installer|herunterladen)\s+chrome$/i.test(text)) continue;
      let box = link;
      while (box.parentElement && box.parentElement !== document.body && (box.parentElement.textContent || '').length < 220) box = box.parentElement;
      if (box !== link) box.style.setProperty('display', 'none', 'important');
    }
  };
  const make = () => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('data-mandy-store', '');
    button.textContent = INSTALLED ? 'Ya está en Mandy' : 'Añadir a Mandy';
    button.disabled = INSTALLED;
    button.style.cssText = [
      'all: unset',
      'box-sizing: border-box',
      'display: inline-flex',
      'align-items: center',
      'justify-content: center',
      'min-height: 40px',
      'padding: 0 24px',
      'border-radius: 999px',
      'font: 500 15px/1 system-ui, -apple-system, sans-serif',
      'background: ' + (INSTALLED ? '#E6ECFB' : BLUE),
      'color: ' + (INSTALLED ? BLUE : '#fff'),
      'cursor: ' + (INSTALLED ? 'default' : 'pointer'),
    ].join(';');
    button.addEventListener('click', (event) => {
      if (!event.isTrusted || button.disabled) return;
      button.disabled = true;
      button.textContent = 'Añadiendo…';
      button.style.opacity = '0.7';
      const done = state.resolve;
      state.resolve = null;
      if (done) done(location.href);
    });
    return button;
  };
  const place = () => {
    banner();
    if (document.querySelector('[data-mandy-store]')) return;
    const original = [...document.querySelectorAll('button, [role="button"]')].find(isChromeButton);
    if (!original) return;
    original.style.setProperty('display', 'none', 'important');
    original.setAttribute('data-mandy-hidden', '');
    original.insertAdjacentElement('beforebegin', make());
  };
  place();
  state.observer?.disconnect();
  state.observer = new MutationObserver(() => place());
  state.observer.observe(document.documentElement, { childList: true, subtree: true });
}))()`;
}

/** Takes Mandy's button off again, before the page moves on to another extension (the store doesn't reload). */
export const STORE_RESET_SCRIPT = String.raw`(() => {
  for (const el of document.querySelectorAll('[data-mandy-store]')) el.remove();
  for (const button of document.querySelectorAll('[data-mandy-hidden]')) {
    button.style.removeProperty('display');
    button.removeAttribute('data-mandy-hidden');
  }
})()`;
