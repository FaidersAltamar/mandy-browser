/**
 * The antidetect version's hints: what a control is, and its keys, in a small card by it as you point at it. One for each
 * of its documents. What they say is the control's own `title` (or its name, where it shows only an icon), taken from it
 * while you're on it so the system's doesn't show too. Of several lines, the first is the title; `data-dot` puts the dot
 * of a started profile before it.
 */
import { durations } from '@chord/tokens';
import { CircleQuestionMark } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import styles from './hints.module.css';

const GAP = 6;
const EDGE = 4;

const plain = (text: string) => text.replace(/\s+/g, ' ').trim();

/** What it reads to who looks at it: not what's there only for a screen reader, like the names of a folded rail. */
const seen = (el: HTMLElement) => ([...el.querySelectorAll('*')].some((n) => getComputedStyle(n).clipPath !== 'none') ? '' : plain(el.innerText));

/** Cut short with an ellipsis: it, or something in it. */
const isCut = (el: Element) => [el, ...el.querySelectorAll('*')].some((n) => n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).textOverflow === 'ellipsis');

/** What's said of a control. Nothing where it already reads in full. */
function textOf(el: HTMLElement, title: string | undefined): string {
  const shown = seen(el);
  const text = title ?? (shown ? '' : (el.getAttribute('aria-label') ?? ''));
  // A tag's icon by the tag's own name says it already.
  const around = el.closest<HTMLElement>('button, a, label, li');
  const beside = around ? seen(around) : '';
  if (text && plain(text) !== shown && plain(text) !== beside) return text;
  return isCut(el) ? shown : '';
}

/** Where its card can be: in the window, its bars or its panel, as the page covers what's drawn past them. */
function areaOf(el: Element): { left: number; right: number; width: number; bottom: number } {
  const region = el.closest<HTMLElement>('[data-region]')?.dataset['region'];
  if (!region) return { left: 0, right: window.innerWidth, width: window.innerWidth, bottom: window.innerHeight };
  const all = [...document.querySelectorAll(`[data-region="${region}"]`)].map((r) => r.getBoundingClientRect());
  const left = Math.min(...all.map((r) => r.left));
  const right = Math.max(...all.map((r) => r.right));
  return { left, right, width: right - left, bottom: Math.max(...all.map((r) => r.bottom)) };
}

interface Hint {
  on: HTMLElement;
  text: string;
}

export function Hints() {
  const ref = useRef<HTMLDivElement>(null);
  const [hint, setHint] = useState<Hint | null>(null);

  useEffect(() => {
    let on: HTMLElement | null = null;
    /** The titles taken, its own and those of what it's in. */
    const taken = new Map<Element, string>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let open = false;
    let tabbed = false;
    const hide = () => {
      clearTimeout(timer);
      open = false;
      setHint(null);
    };
    const take = () => {
      for (let el: Element | null = on; el; el = el.parentElement) {
        const title = el.getAttribute('title');
        if (!title) continue;
        taken.set(el, title);
        el.removeAttribute('title');
      }
    };
    const say = () => {
      if (!on) return;
      const text = textOf(on, taken.get(on));
      open = text !== '';
      setHint(text ? { on, text } : null);
    };
    const observer = new MutationObserver(() => {
      if (!on?.isConnected) return leave();
      // It says something else now: *Añadir a favoritos* is *Quitar de favoritos* once pressed.
      const before = taken.get(on);
      take();
      if (open && taken.get(on) !== before) say();
    });
    function leave() {
      observer.disconnect();
      for (const [el, title] of taken) if (!el.hasAttribute('title')) el.setAttribute('title', title);
      taken.clear();
      on = null;
      hide();
    }
    const point = (target: EventTarget | null) => {
      const from = target instanceof Element ? target : null;
      const named = from?.closest<HTMLElement>('[title], button[aria-label]:not([role="switch"]), a[aria-label]') ?? null;
      // Its own title is gone while you're on it: what's found then is around it, or itself by its name.
      if (on?.contains(from) && (!named || named.contains(on))) return;
      const next = named ?? (from instanceof HTMLElement && from.childElementCount === 0 && isCut(from) ? from : null);
      if (next === on) return;
      const soon = open;
      leave();
      if (!next) return;
      on = next;
      take();
      observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['title'] });
      timer = setTimeout(say, soon ? 0 : durations.fadeFast);
    };
    const events = new AbortController();
    const { signal } = events;
    document.addEventListener('pointerover', (e) => e.pointerType !== 'touch' && point(e.target), { signal });
    document.documentElement.addEventListener('pointerleave', leave, { signal });
    window.addEventListener('blur', hide, { signal });
    document.addEventListener('scroll', hide, { signal, capture: true, passive: true });
    document.addEventListener(
      'pointerdown',
      () => {
        tabbed = false;
        hide();
      },
      { signal, capture: true },
    );
    document.addEventListener(
      'keydown',
      (e) => {
        tabbed = e.key === 'Tab';
        if (!tabbed) hide();
      },
      { signal, capture: true },
    );
    document.addEventListener('focusin', (e) => tabbed && point(e.target), { signal });
    return () => {
      events.abort();
      leave();
    };
  }, []);

  // Under it, or over it where there's no room: past its bar or its panel, the window's page covers what's drawn.
  useLayoutEffect(() => {
    const card = ref.current;
    if (!card || !hint) return;
    if (!card.matches(':popover-open')) card.showPopover();
    const at = hint.on.getBoundingClientRect();
    const area = areaOf(hint.on);
    card.style.maxInlineSize = `${area.width - 2 * EDGE}px`;
    const { width, height } = card.getBoundingClientRect();
    const under = at.bottom + GAP;
    const top = under + height <= area.bottom ? under : Math.max(EDGE, at.top - GAP - height);
    const left = Math.max(area.left + EDGE, Math.min(at.left + (at.width - width) / 2, area.right - EDGE - width));
    card.style.insetBlockStart = `${top}px`;
    card.style.insetInlineStart = `${left}px`;
  }, [hint]);

  if (!hint) return null;
  const [first = '', ...rest] = hint.text.split('\n').filter((line) => line.trim());
  // As `withKeys` writes them (shell/keys.ts).
  const [name, keys] = first.split(/ {2,}/);
  return (
    <div ref={ref} key={hint.text} popover="manual" role="tooltip" className={styles.hint}>
      <p className={styles.name} data-title={rest.length > 0 || undefined}>
        {hint.on.dataset['dot'] && <span className={styles.dot} data-dot={hint.on.dataset['dot']} aria-hidden />}
        <span>{name}</span>
        {keys && <kbd className={styles.keys}>{keys}</kbd>}
      </p>
      {rest.map((line) => (
        <p key={line} className={styles.more}>
          {line}
        </p>
      ))}
    </div>
  );
}

/** A question mark that explains what's beside it. */
export const Info = ({ children }: { children: string }) => (
  <span className={styles.info} role="note" tabIndex={0} aria-label={children} title={children}>
    <CircleQuestionMark size={14} strokeWidth={1.75} aria-hidden />
  </span>
);
