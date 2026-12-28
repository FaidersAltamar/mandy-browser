/**
 * Cookie pop-ups turned down (Zigzag's, after DuckDuckGo's Autoconsent): on each page, the common consent tools'
 * own "reject" buttons, then any short "Reject all" / "Rechazar" button inside a box about cookies. Only ever a
 * button that says no: never one that accepts, agrees or allows. Watches the page for 15 seconds (banners come late),
 * and stops at the first one it turns down. Runs in an isolated world of its own: the page can't see or call it.
 */
export const COOKIE_WORLD = 4540;

/** Consent tools whose frame is a page of their own (Sourcepoint, Google's Funding Choices…): the script runs in those frames too. */
export const CONSENT_FRAME = /(privacy-mgmt\.com|sourcepoint|consensu\.org|cmp\.|consent\.|fundingchoicesmessages\.google\.com)/i;

export const COOKIE_SCRIPT = String.raw`(() => {
  if (window.__mandyCookies) return;
  window.__mandyCookies = true;
  const KNOWN = [
    '#onetrust-reject-all-handler', '.ot-pc-refuse-all-handler',
    '#CybotCookiebotDialogBodyButtonDecline', '#CybotCookiebotDialogBodyLevelButtonLevelOptinDeclineAll',
    '#didomi-notice-disagree-button', '.didomi-continue-without-agreeing',
    '#truste-consent-required', '.cky-btn-reject', '.cmplz-deny', '.osano-cm-denyAll',
    '.cm-btn-decline', '.cn-decline', '.iubenda-cs-reject-btn', '[data-tid="banner-decline"]',
    '#axeptio_btn_dismiss', '.fc-cta-do-not-consent', 'button.sp_choice_type_REJECT_ALL',
    '[data-testid="uc-deny-all-button"]', '#tarteaucitronAllDenied2', '.js-cookie-decline',
    '[data-cookiebanner="reject_button"]', '[data-cookie-reject]', '#cookie-reject', '#reject-cookies',
  ];
  const NO = /^(rechazar|rechazar todo|rechazar todas|rechazar todas las cookies|rechazar cookies|rechazar las cookies|rechazar opcionales|rechazar las opcionales|no aceptar|denegar|denegar todo|solo necesarias|solo las necesarias|sólo necesarias|solo esenciales|usar solo cookies necesarias|solo cookies necesarias|continuar sin aceptar|reject|reject all|reject all cookies|reject cookies|reject optional|decline|decline all|decline optional|deny|deny all|refuse|refuse all|only necessary|only essential|necessary only|essential only|use necessary cookies only|only necessary cookies|continue without accepting|ablehnen|alle ablehnen|nur notwendige|nur notwendige cookies|nur essenzielle|refuser|tout refuser|refuser tout|continuer sans accepter|rifiuta|rifiuta tutto|rifiuta tutti|rejeitar|rejeitar tudo|recusar|weigeren|alles weigeren)$/i;
  const YES = /accept|acept|agree|allow|permit|zustimm|akzept|accetta|aceitar|\bok\b|entendido|got it/i;
  const yes = (t) => YES.test(t) && !NO.test(t) && !/sin acept|no acept|without accept|sans accept|do not|don't|not consent|ohne/i.test(t);
  const ABOUT = /cookie|galleta|consent|consentimiento|privacidad|privacy|datenschutz|rgpd|gdpr/i;
  const shown = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05;
  };
  const words = (el) => (el.innerText || el.textContent || el.getAttribute('aria-label') || el.value || '').replace(/\s+/g, ' ').trim().replace(/[.!…]+$/, '');
  const roots = () => {
    const out = [document];
    for (const host of document.querySelectorAll('#usercentrics-root, #usercentrics-cmp-ui, [id*="consent" i], [class*="consent" i]')) if (host.shadowRoot) out.push(host.shadowRoot);
    return out;
  };
  const click = (el) => {
    el.click();
    return true;
  };
  const known = () => {
    for (const root of roots())
      for (const sel of KNOWN) {
        const el = root.querySelector(sel);
        if (el && shown(el) && !yes(words(el))) return click(el);
      }
    return false;
  };
  const boxOf = (el) => {
    for (let n = el.parentElement, i = 0; n && i < 12; n = n.parentElement, i++) {
      const s = getComputedStyle(n);
      const fixed = s.position === 'fixed' || s.position === 'sticky' || n.getAttribute('role') === 'dialog' || n.getAttribute('aria-modal') === 'true' || /cookie|consent|gdpr|cmp|privacy/i.test((n.id || '') + ' ' + (typeof n.className === 'string' ? n.className : ''));
      if (fixed) return n;
    }
    return null;
  };
  const generic = () => {
    for (const root of roots())
      for (const el of root.querySelectorAll('button, a[role="button"], [role="button"], input[type="button"], input[type="submit"], a')) {
        const text = words(el);
        if (!text || text.length > 45 || !NO.test(text) || !shown(el)) continue;
        const box = boxOf(el);
        if (box && ABOUT.test(box.innerText || box.textContent || '')) return click(el);
      }
    return false;
  };
  const tryNow = () => known() || generic();
  if (tryNow()) return;
  let timer = 0;
  const observer = new MutationObserver(() => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = 0;
      if (tryNow()) stop();
    }, 250);
  });
  const stop = () => {
    observer.disconnect();
    clearTimeout(timer);
  };
  observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
  setTimeout(stop, 15000);
})()`;
