/**
 * Point at something for the assistant (Meridian's point-and-note): a picker over the page, in Mandy's own isolated
 * world, that outlines what's under the pointer; a click picks it and asks for a note, and what it says goes to the
 * assistant's chat with the note. Esc, or leaving the page, puts it away.
 */

/** Mandy's isolated world for the picker. */
export const POINT_WORLD = 4530;
/** How long the picker waits for a pick. */
export const POINT_MS = 5 * 60_000;
const TEXT_MAX = 2_000;

/** The picker: resolves with JSON `{ text, selector, tag, note }`, or null when it's put away. */
export const POINT_SCRIPT = String.raw`new Promise((resolve) => {
  if (!document.body) return resolve(null);
  globalThis.__mandyPointStop?.();
  const host = document.createElement('mandy-point');
  host.style.cssText = 'all: initial; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none;';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = '<style>' +
    ':host { all: initial; }' +
    '.box { position: fixed; border: 2px solid #0038d8; background: rgb(0 56 216 / 12%); border-radius: 4px; pointer-events: none; transition: all 60ms ease-out; }' +
    '.tip { position: fixed; inset-block-start: 12px; inset-inline-start: 50%; transform: translateX(-50%); padding: 6px 12px; border-radius: 999px; background: #0038d8; color: #fff; font: 13px/1.3 system-ui, sans-serif; pointer-events: none; }' +
    '.card { position: fixed; inline-size: 300px; padding: 10px; border-radius: 10px; background: #fff; color: #111; box-shadow: 0 8px 30px rgb(0 0 0 / 25%); font: 13px/1.4 system-ui, sans-serif; pointer-events: auto; }' +
    '.card p { margin: 0 0 6px; color: #555; }' +
    '.card textarea { box-sizing: border-box; inline-size: 100%; min-block-size: 60px; padding: 6px 8px; border: 1px solid #ccd; border-radius: 6px; font: inherit; resize: vertical; }' +
    '.row { display: flex; gap: 6px; justify-content: flex-end; margin-block-start: 8px; }' +
    '.row button { padding: 5px 12px; border: 0; border-radius: 6px; font: inherit; cursor: pointer; }' +
    '.send { background: #0038d8; color: #fff; } .cancel { background: #eef; color: #111; }' +
    '</style><div class="box" hidden></div><div class="tip">Señala algo y haz clic · Esc para salir</div>';
  const box = root.querySelector('.box');
  const tip = root.querySelector('.tip');
  document.documentElement.append(host);
  let current = null;
  let picked = false;
  const place = (el) => {
    const r = el.getBoundingClientRect();
    box.hidden = false;
    Object.assign(box.style, { left: r.left - 2 + 'px', top: r.top - 2 + 'px', width: r.width + 4 + 'px', height: r.height + 4 + 'px' });
  };
  const selectorOf = (el) => {
    const parts = [];
    for (let node = el; node && node.nodeType === 1 && node !== document.documentElement && parts.length < 6; node = node.parentElement) {
      if (node.id && /^[A-Za-z][\w-]*$/.test(node.id)) { parts.unshift('#' + node.id); break; }
      let part = node.localName;
      const parent = node.parentElement;
      if (parent) {
        const same = [...parent.children].filter((c) => c.localName === node.localName);
        if (same.length > 1) part += ':nth-of-type(' + (same.indexOf(node) + 1) + ')';
      }
      parts.unshift(part);
    }
    return parts.join(' > ');
  };
  const SWALLOW = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'dblclick', 'contextmenu'];
  const swallow = (e) => {
    if (picked) return;
    e.preventDefault();
    e.stopPropagation();
  };
  const finish = (value) => {
    SWALLOW.forEach((type) => removeEventListener(type, swallow, true));
    removeEventListener('mousemove', move, true);
    removeEventListener('click', click, true);
    removeEventListener('keydown', key, true);
    removeEventListener('pagehide', away, true);
    host.remove();
    globalThis.__mandyPointStop = undefined;
    resolve(value);
  };
  const away = () => finish(null);
  globalThis.__mandyPointStop = away;
  const move = (e) => {
    if (picked) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el || el === host) return;
    current = el;
    place(el);
  };
  const key = (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    finish(null);
  };
  const click = (e) => {
    if (picked || !current) return;
    e.preventDefault();
    e.stopPropagation();
    picked = true;
    tip.remove();
    const el = current;
    const text = (el.innerText || el.textContent || el.getAttribute('alt') || el.getAttribute('aria-label') || '').replace(/\s+\n/g, '\n').trim().slice(0, ${TEXT_MAX});
    const r = el.getBoundingClientRect();
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = '<p>¿Qué quieres decirle al asistente sobre esto?</p><textarea placeholder="Por ejemplo: explícame esto, o ¿esto es fiable?"></textarea><div class="row"><button class="cancel" type="button">Cancelar</button><button class="send" type="button">Enviar</button></div>';
    const top = r.bottom + 8 + 150 < innerHeight ? r.bottom + 8 : Math.max(8, r.top - 158);
    Object.assign(card.style, { left: Math.min(Math.max(8, r.left), innerWidth - 316) + 'px', top: top + 'px' });
    ['keydown', 'keyup', 'keypress', 'input'].forEach((type) => card.addEventListener(type, (k) => k.stopPropagation()));
    root.append(card);
    const note = card.querySelector('textarea');
    const send = () => finish(JSON.stringify({ text, selector: selectorOf(el), tag: el.localName, note: note.value.trim().slice(0, 2000) }));
    card.querySelector('.send').addEventListener('click', send);
    card.querySelector('.cancel').addEventListener('click', () => finish(null));
    note.addEventListener('keydown', (k) => {
      if (k.key === 'Enter' && !k.shiftKey && !k.isComposing) { k.preventDefault(); send(); }
      if (k.key === 'Escape') { k.preventDefault(); finish(null); }
    });
    note.focus();
  };
  SWALLOW.forEach((type) => addEventListener(type, swallow, true));
  addEventListener('mousemove', move, true);
  addEventListener('click', click, true);
  addEventListener('keydown', key, true);
  addEventListener('pagehide', away, true);
})`;

/** What's sent to the chat: the element's words, where it is, and the note. */
export function pointMessage(page: { title: string; url: string }, picked: { text: string; selector: string; tag: string; note: string }): string {
  const quoted = picked.text
    ? picked.text
        .split('\n')
        .map((l) => `> ${l}`)
        .join('\n')
    : `> (un elemento <${picked.tag}> sin texto)`;
  return [`Señalé esto en «${page.title || page.url}» (${page.url}):`, quoted, `Elemento: \`${picked.selector || picked.tag}\``, picked.note || '¿Qué es esto? Explícamelo.'].join(
    '\n\n',
  );
}

/** Puts a picker away (Point again while it's out). */
export const POINT_STOP_SCRIPT = `(globalThis.__mandyPointStop?.(), true)`;
