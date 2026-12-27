/**
 * The assistant's panel (DESIGN.md §7.8, §8.6): a calm second frame on the right for
 * chatting about the page and your tabs. Main owns everything (threads,
 * sessions, what may be read); this renders the view it pushes and sends
 * actions back. Patterns taken from T3 Code's conversation UI (see
 * docs/research/assistant.md §4.1): grouped tool activity per turn, follow-to-
 * bottom with a "Jump to latest" pill, queued follow-ups, ↑ to recall the
 * last message, copy, elapsed time while working.
 *
 * Nothing here loads anything remote: no images, no link previews, and links
 * show their full address and open only when clicked (research §6, rule 5).
 */
import {
  citationIsQuoted,
  contextLabel,
  contextPercent,
  ASSISTANT_DRAFT_MAX,
  ASSISTANT_FORM_AREA_MAX,
  ASSISTANT_FORM_TEXT_MAX,
  ASSISTANT_PROVIDER_NAMES,
  apiModelLabel,
  apiModelParts,
  apiService,
  ASSISTANT_PROVIDERS,
  ASSISTANT_SCOPE_HINTS,
  ASSISTANT_SCOPE_NAMES,
  ASSISTANT_SCOPE_SHORT,
  ASSISTANT_SCOPES,
  LOCAL_WARNING,
  OLLAMA_DOWNLOAD,
  OLLAMA_MODELS,
  modelSize,
  runsHere,
  fieldCount,
  fillLeftOutNote,
  nameTabs,
  splitCitations,
  stripCitations,
  timelineRows,
  toolRowLabel,
  toolRowParts,
  type AssistantActCard,
  type AssistantCli,
  type AssistantContextUsage,
  type AssistantFillCard,
  type AssistantFillField,
  type AssistantImage,
  type AssistantMessage,
  type AssistantProvider,
  type Platform,
  type TimelineRow,
  type SavedPrompt,
} from '@chord/core';
import type { AssistantAction, AssistantProviderInfo, AssistantView, SystemInfo } from '@chord/ipc';
import { ArrowDown, ArrowUp, AtSign, Check, ChevronDown, ChevronRight, Copy, Download, Ellipsis, Pencil, RotateCcw, Square, TriangleAlert, X } from 'lucide-react';
import { motion, useIsPresent, type Transition } from 'motion/react';
import {
  Fragment,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { durations } from '@chord/tokens';
import { useMenu } from '../shared/a11y';
import { AssistantIcon } from '../shared/icons';
import { announce } from './announce';
import { api } from './api';
import styles from './Assistant.module.css';
import { BoxEdge, useBoxShare } from './BoxEdge';
import { DictationCard } from './DictationCard';
import { DictateButton, DictationLive, DictationLine, LiveText, useDictation } from './Dictate';
import { boxFor } from './live-words';
import { useLateWords } from './late-words';
import { cardWait, forgetCard } from '../shared/card-guard';
import { readingName } from '../shared/site';
import { INLINE, replyBlocks, type Block } from './reply-blocks';

const act = (action: AssistantAction) => void api.assistant.act(action);
const ICON = { size: 15, strokeWidth: 1.75 } as const;
/** Follow new output unless you've scrolled further up than this (T3 Code's re-arm distance). */
const FOLLOW_PX = 40;
/** How long a quote "Preguntar a Mandy" put in the message box waits for a panel that opens for it. */
const COMPOSE_FRESH_MS = 10_000;
const NO_PROMPTS: readonly SavedPrompt[] = [];
/** The panel menu's levels for this chord (Meridian's per-space agent level). */
const CHORD_ACTING_LEVELS = [
  ['look', 'Solo mira (no hace clic ni escribe)'],
  ['ask', 'Pregunta en cada sitio'],
  ['auto', 'Actúa por su cuenta'],
] as const;

const MODELS: Record<AssistantCli, { value: string | null; label: string }[]> = {
  claude: [
    { value: null, label: 'Predeterminado' },
    { value: 'sonnet', label: 'Sonnet' },
    { value: 'opus', label: 'Opus' },
    { value: 'haiku', label: 'Haiku' },
  ],
  codex: [{ value: null, label: 'Predeterminado' }],
};

/** The models a chat can use with a provider: Ollama's are the ones on this computer, with their size. */
const modelsOf = (view: AssistantView, provider: AssistantProvider): { value: string | null; label: string; size?: string }[] =>
  provider === 'ollama'
    ? (view.providers.find((p) => p.provider === 'ollama')?.models ?? []).map((m) => ({ value: m.name, label: m.name, size: modelSize(m.bytes) }))
    : provider === 'api'
      ? (view.providers.find((p) => p.provider === 'api')?.models ?? []).map((m) => ({ value: m.name, label: apiModelLabel(m.name) }))
      : MODELS[provider];

/** The chat's model is surely one on this computer. */
const localHere = (view: AssistantView, model: string | null): boolean => runsHere(model, view.providers.find((p) => p.provider === 'ollama')?.models);

/** What answers, as the panel's notes say it: the app and your account, or the model on this computer. */
const through = (view: AssistantView, provider: AssistantProvider, model: string | null): string =>
  provider === 'api'
    ? `${apiModelParts(model) ? apiService(apiModelParts(model)!.service).name : 'el servicio'}, con tu propia clave de API`
    : provider !== 'ollama'
      ? `${ASSISTANT_PROVIDER_NAMES[provider]} a través de tu propia cuenta`
      : localHere(view, model)
        ? `${model ?? 'el modelo'}, que se ejecuta en esta computadora`
        : `${model ?? 'el modelo'}, pero solo si se ejecuta en esta computadora`;

const host = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

/* ---------- Text: a small, safe Markdown subset, no HTML, no images ---------- */

/** What Reply puts in place of a reply's marks: citations as pills, and tabs mentioned by handle as their names. */
interface Marks {
  /** `quoted`: the citation stands in for words of the sentence. */
  cite(ref: string, quote: string, quoted: boolean): ReactNode;
  /** `whole`: the words as written ("tab t1"), kept for a handle Chord doesn't know. */
  tab(ref: string, whole: string): ReactNode;
  /** Where Claude said it can't make the image asked for: the button to ask Codex, when there is one. */
  makeImage(): ReactNode;
}

/** `quoting`: the words are in a quotation. */
function Inline({ text, onLink, marks, quoting }: { text: string; onLink(url: string): void; marks: Marks; quoting: boolean }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const key = `${m.index}`;
    if (m[1]) parts.push(<Fragment key={key}>{marks.cite(m[1], m[2]!, citationIsQuoted(text.slice(0, m.index), quoting))}</Fragment>);
    else if (m[12])
      parts.push(
        m[14] === '***' ? (
          <strong key={key}>
            <em>{m[13]}</em>
          </strong>
        ) : (
          m[12]
        ),
      );
    else if (m[10]) parts.push(<Fragment key={key}>{marks.tab(m[10], m[9]!)}</Fragment>);
    else if (m[11]) parts.push(<Fragment key={key}>{marks.makeImage()}</Fragment>);
    else if (m[3]) parts.push(<code key={key}>{m[3].slice(1, -1)}</code>);
    else if (m[4]) parts.push(<strong key={key}>{m[4].slice(2, -2)}</strong>);
    else if (m[5]) parts.push(<em key={key}>{m[5].slice(1, -1)}</em>);
    else {
      const url = m[7] ?? m[8]!;
      const label = m[6];
      // The full address always shows; nothing loads until it's clicked.
      parts.push(
        <button key={key} type="button" className={styles.link} title={url} onClick={() => onLink(url)}>
          {label ? `${label} (${url})` : url}
        </button>,
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

/** A table in an answer. One wider than the panel scrolls sideways by itself, takes the keyboard, and is named for it. */
function AnswerTable({ columns, children }: { columns: number; children: ReactNode }) {
  const own = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);
  useLayoutEffect(() => {
    const el = own.current;
    if (!el) return;
    const look = () => setScrolls(el.scrollWidth > el.clientWidth);
    look();
    // The panel's width changes, and the table's own as it's written. (A page with nothing to watch with looks once.)
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(look);
    observer.observe(el);
    observer.observe(el.firstElementChild!);
    return () => observer.disconnect();
  }, []);
  const named = { tabIndex: 0, role: 'group', 'aria-label': `Tabla, ${columns} ${columns === 1 ? 'columna' : 'columnas'}, se desplaza hacia los lados` };
  return (
    <div ref={own} className={styles.table} {...(scrolls ? named : {})}>
      <table>{children}</table>
    </div>
  );
}

/** A reply's blocks (reply-blocks.ts), each in Chord's own elements. */
function Blocks({ blocks, onLink, marks, quoting = false }: { blocks: readonly Block[]; onLink(url: string): void; marks: Marks; quoting?: boolean }) {
  const inline = (text: string) => <Inline text={text} onLink={onLink} marks={marks} quoting={quoting} />;
  return (
    <>
      {blocks.map((block, n) => {
        if (block.is === 'code') return <pre key={n}>{block.text}</pre>;
        if (block.is === 'divider') return <hr key={n} />;
        if (block.is === 'quote')
          return (
            <blockquote key={n}>
              <Blocks blocks={block.blocks} onLink={onLink} marks={marks} quoting />
            </blockquote>
          );
        if (block.is === 'table')
          return (
            <AnswerTable key={n} columns={block.head.length}>
              <thead>
                <tr>
                  {block.head.map((cell, c) => (
                    <th key={c} scope="col" data-align={block.align[c]}>
                      {inline(cell)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((cell, c) => (
                      <td key={c} data-align={block.align[c]}>
                        {inline(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </AnswerTable>
          );
        if (block.is === 'list') {
          const points = block.items.map(({ mark, blocks: own }, m) => {
            const [first] = own;
            const said = first?.is === 'text' ? first.text : null;
            return (
              // A number shows as it was written, whatever came before it.
              <li key={m} {...(mark === null ? {} : { value: Number.parseInt(mark, 10), style: { listStyleType: `"${mark} "` } })}>
                {said !== null && inline(said)}
                <Blocks blocks={said === null ? own : own.slice(1)} onLink={onLink} marks={marks} quoting={quoting} />
              </li>
            );
          });
          const longest = block.items.reduce((most, { mark }) => Math.max(most, mark?.length ?? 0), 0);
          if (longest === 0) return <ul key={n}>{points}</ul>;
          return (
            // Room for the longest, or the first digit of a year is outside the panel.
            <ol key={n} style={{ paddingInlineStart: `max(var(--space-5), calc(${longest}ch + var(--space-2)))` }}>
              {points}
            </ol>
          );
        }
        return (
          <p key={n} className={block.is === 'heading' ? styles.heading : undefined}>
            {inline(block.text)}
          </p>
        );
      })}
    </>
  );
}

function Markdown({ text, writing, onLink, marks }: { text: string; writing: boolean; onLink(url: string): void; marks: Marks }) {
  return <Blocks blocks={useMemo(() => replyBlocks(text, writing), [text, writing])} onLink={onLink} marks={marks} />;
}

/** A reply: Markdown with numbered citation pills, in the sentence where the assistant quoted a tab. */
export function Reply({
  message,
  onLink,
  names,
  offerCodex,
  text: part,
  images: withImages = true,
}: {
  message: AssistantMessage;
  onLink(url: string): void;
  names: AssistantView['tabNames'];
  offerCodex: boolean;
  text?: string;
  images?: boolean;
}) {
  const whole = message.body.role === 'assistant' ? message.body.text : '';
  // Citations are numbered from the whole reply, once, whichever update of it this shows (Claude's review of #190).
  const numbers = useMemo(() => {
    const map = new Map<string, number>();
    for (const seg of splitCitations(whole)) if (seg.kind === 'citation') map.set(`${seg.ref}:${seg.quote}`, seg.n);
    return map;
  }, [whole]);
  if (message.body.role !== 'assistant') return null;
  // One update of a long turn (`part`), or the whole reply. Only its last update is still being written, which has the images.
  const shown = part ?? message.body.text;
  const citations = message.body.citations;
  const cite: Marks['cite'] = (ref, quote, quoted) => {
    const n = numbers.get(`${ref}:${quote}`);
    if (n === undefined) return null;
    // A PDF's citation names its page (found in the text the assistant read).
    const page = citations.find((c) => c.n === n)?.page;
    const pill = (
      <button
        type="button"
        className={styles.cite}
        title={`${page ? `p. ${page} · ` : ''}“${quote}”`}
        aria-label={`Fuente ${n}${page ? `, página ${page}` : ''}: “${quote}”`}
        onClick={() => act({ do: 'citation', messageId: message.id, n })}
      >
        {page ? `${n} · p. ${page}` : n}
      </button>
    );
    // Used as the words of the sentence ("Gruber called it [n] rather than…"): the quote reads in place, then its number.
    return quoted ? (
      <>
        “{quote}” {pill}
      </>
    ) : (
      pill
    );
  };
  // A tab named by its handle ("tab t1"), which the assistant is asked not to write: its title, which shows the tab.
  const tab: Marks['tab'] = (ref, whole) => {
    const name = names[ref];
    if (!name) return whole;
    return (
      <button type="button" className={styles.tabName} title={name.url} aria-label={`Pestaña: ${name.title}`} onClick={() => act({ do: 'showTab', ref })}>
        {name.title}
      </button>
    );
  };
  // Claude can't make images: where it says so, Codex is offered, on the latest reply only.
  const makeImage: Marks['makeImage'] = () =>
    offerCodex ? (
      <button type="button" className={styles.secondary} onClick={() => act({ do: 'makeWithCodex' })}>
        Hazla con Codex
      </button>
    ) : null;
  const images = withImages ? (message.body.images ?? []) : [];
  const making = withImages ? (message.body.making ?? 0) : 0;
  return (
    <div className={styles.reply}>
      {/* Once there's no offer, its mark goes with the line it took. */}
      <Markdown
        text={offerCodex ? shown : shown.replace(/\s*\[\[make-image\]\]/g, '')}
        writing={withImages && message.body.status === 'streaming'}
        onLink={onLink}
        marks={{ cite, tab, makeImage }}
      />
      {(images.length > 0 || making > 0) && (
        <div className={styles.madeImages}>
          {images.map((image) => (
            <MadeImage key={image.id} image={image} />
          ))}
          {Array.from({ length: making }, (_, i) => (
            <div key={`making-${i}`} className={styles.making} role="status">
              Creando una imagen…
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const IMAGE_EXTENSIONS: Record<AssistantImage['mime'], string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** An image Codex made: shown whole, from the chat's own files, with Copy and Save over its corner. */
function MadeImage({ image }: { image: AssistantImage }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <figure className={styles.madeImage}>
      <img
        src={`chord://shell/assistant-image/${image.id}.${IMAGE_EXTENSIONS[image.mime]}`}
        alt={image.prompt ? `Imagen generada: ${image.prompt}` : 'Imagen generada'}
        width={image.width}
        height={image.height}
        draggable={false}
      />
      <div className={styles.madeImageActions}>
        <button
          type="button"
          className={styles.imageAction}
          aria-label="Copiar imagen"
          title="Copiar"
          onClick={() => {
            act({ do: 'image', id: image.id, what: 'copy' });
            setCopied(true);
          }}
        >
          {copied ? <Check {...ICON} /> : <Copy {...ICON} />}
        </button>
        <button
          type="button"
          className={styles.imageAction}
          aria-label="Guardar imagen en Descargas"
          title="Guardar en Descargas"
          onClick={() => act({ do: 'image', id: image.id, what: 'save' })}
        >
          <Download {...ICON} />
        </button>
      </div>
    </figure>
  );
}

/* ---------- Timeline ---------- */

/**
 * *Earlier in this task (N)* (mocks/assistant-long-turns.html, approved 2026-11-25): closed, the folded steps' quiet row;
 * open, the earlier updates in place, muted, with their steps between them. Its own state, so it stays as you left it.
 */
function EarlierRow({ count, tools, notes, children }: { count: number; tools: AssistantMessage[]; notes: AssistantMessage[]; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.earlier}>
      {/* Its words are its name (Claude's review of #190). */}
      <button type="button" className={styles.earlierButton} aria-expanded={open} onClick={() => setOpen(!open)}>
        <ChevronRight size={13} strokeWidth={2} className={styles.earlierChevron} data-open={open || undefined} aria-hidden />
        Antes en esta tarea ({count})
      </button>
      {open ? (
        <div className={styles.folded}>{children}</div>
      ) : (
        <>
          {tools.length > 0 && <ToolRow messages={tools} />}
          {/* What the page set off, and your stopping it, stay in view, never in the line above (Claude's review of #190). */}
          {notes.length > 0 && <ToolRow messages={notes} />}
        </>
      )}
    </div>
  );
}

function ToolRow({ messages }: { messages: AssistantMessage[] }) {
  const [open, setOpen] = useState(false);
  // The same step again counted, never one tab as many (the owner's card-game run on 982ce10); a note said N times
  // counted once (#395). One kind of step: its count apart, never clipped off with its words; the whole label its title.
  const steps = messages.flatMap((m) =>
    m.body.role === 'tool'
      ? [{ tool: m.body.tool, summary: m.body.summary, ...((m.body.times ?? 0) > 1 ? { times: m.body.times } : {}), ...((m.body.more ?? 0) > 0 ? { more: m.body.more } : {}) }]
      : [],
  );
  // Its most repeated note's count apart, last (round 2 of #395), or a tab's “N more notes” (#412); the whole label, in
  // order, as its title.
  const { label, times, tail } = toolRowParts(steps);
  const whole = toolRowLabel(steps);
  return (
    <div className={styles.toolRow}>
      <button type="button" className={styles.toolSummary} aria-expanded={open} onClick={() => setOpen(!open)} title={whole}>
        <span className={styles.ellipsis}>{label}</span>
        {/* Its space inside, for the button's name (*… (3 times)*); the row's gap spaces it on screen. */}
        {(times ?? 0) > 1 && <span className={styles.toolTimes}>{` (${times} veces)`}</span>}
        {tail && <span className={styles.toolTimes}>{label ? ` · ${tail}` : tail}</span>}
        <ChevronDown size={13} strokeWidth={2} className={styles.chevron} aria-hidden />
      </button>
      {open && (
        <ul className={styles.toolDetails}>
          {messages.map((m) =>
            m.body.role === 'tool' ? (
              <li key={m.id}>
                {m.body.summary}
                {(m.body.times ?? 0) > 1 && ` (${m.body.times} veces)`}
                {m.body.detail && <span className={styles.muted}> · {m.body.detail}</span>}
              </li>
            ) : null,
          )}
        </ul>
      )}
    </div>
  );
}

/**
 * An acting card (S18 M2e-2a; mocks/agents-s18-m2.html §7): the first action on a site, a risky step, or what an
 * action sends. It takes no key and no click in its first moment (promptInputDelay), and keys only once it has the
 * focus, so typing in the composer can't answer it (F6).
 */
function ActApproval({ message, act: card }: { message: AssistantMessage; act: AssistantActCard }) {
  const pending = message.body.role === 'approval' && message.body.decision === 'pending';
  // Its first moment counts from when it was first shown, never from a redraw (card-guard.ts); its buttons say they
  // can't be pressed yet, so a click in it is never dropped unseen (the release check, 2026-11-25).
  const [ready, setReady] = useState(() => !pending || cardWait(message.id, performance.now(), durations.promptInputDelay) === 0);
  useEffect(() => {
    if (!pending) return void forgetCard(message.id);
    if (ready) return;
    const timer = setTimeout(() => setReady(true), cardWait(message.id, performance.now(), durations.promptInputDelay));
    return () => clearTimeout(timer);
  }, [pending, ready, message.id]);
  if (message.body.role !== 'approval') return null;
  const body = message.body;
  const answer = (decision: 'once' | 'thread' | 'always' | 'denied') => {
    if (!pending || cardWait(message.id, performance.now(), durations.promptInputDelay) > 0) return;
    act({ do: 'approve', messageId: message.id, decision });
  };
  const allow = card.kind === 'site' ? 'thread' : 'once';
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') answer('denied');
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) answer(allow);
  };
  const outcome = {
    site: {
      once: 'Permitido',
      thread: 'Puede hacer clic y escribir aquí en este chat',
      always: 'Puede hacer clic y escribir aquí siempre',
      denied: 'No puede actuar aquí',
      expired: 'Sin respuesta',
      pending: '',
    },
    step: { once: 'Permitido', thread: 'Permitido', always: 'Permitido', denied: 'No se hizo', expired: 'Sin respuesta', pending: '' },
    send: {
      once: 'Enviado',
      thread: 'Enviado y permitido en este chat',
      always: 'Enviado',
      denied: 'No se envió',
      expired: 'Sin respuesta, así que no se envió nada',
      pending: '',
    },
  }[card.kind][body.decision];
  const buttons: { label: string; look: 'primary' | 'secondary' | 'quiet' | 'danger'; decision?: 'once' | 'thread' | 'always' | 'denied'; show?: true }[] =
    card.kind === 'site'
      ? [
          { label: 'Siempre en este sitio', look: 'primary', decision: 'always' },
          { label: 'Permitir en este chat', look: 'secondary', decision: 'thread' },
          { label: 'No', look: 'quiet', decision: 'denied' },
        ]
      : card.kind === 'send'
        ? [
            { label: 'Permitir', look: card.danger ? 'danger' : 'primary', decision: 'once' },
            { label: 'Permitir en este chat', look: 'secondary', decision: 'thread' },
            { label: 'No', look: 'secondary', decision: 'denied' },
            { label: 'Muéstrame', look: 'quiet', show: true },
          ]
        : [
            { label: 'Permitir', look: card.danger ? 'danger' : 'primary', decision: 'once' },
            { label: 'No', look: 'secondary', decision: 'denied' },
            { label: 'Muéstrame', look: 'quiet', show: true },
          ];
  // Show me only where there's something to point at (a tail's or a load's card has none).
  const shown = buttons.filter((b) => !b.show || card.showable);
  const looks = { primary: styles.primary, secondary: styles.secondary, quiet: styles.quiet, danger: `${styles.primary} ${styles.allowDanger}` };
  return (
    <div
      className={styles.approval}
      data-pending={pending || undefined}
      data-act={card.kind}
      role={pending ? 'group' : undefined}
      aria-label={pending ? card.title : undefined}
      aria-describedby={pending ? `ask-${message.id}` : undefined}
      onKeyDown={onKey}
      tabIndex={pending ? 0 : -1}
    >
      <p className={styles.approvalTitle}>{card.title}</p>
      <p id={`ask-${message.id}`} className={`${styles.muted} ${styles.approvalText}`}>
        {card.note}
        {card.lines.map((line, i) => (
          <Fragment key={i}>
            <br />
            {line}
          </Fragment>
        ))}
      </p>
      {/* What it types, all of it, in a box that scrolls (Neon's B2 and SF1 on #151). */}
      {card.long !== undefined && (
        <p className={styles.approvalLong} tabIndex={0}>
          {card.long}
        </p>
      )}
      {pending ? (
        <div className={styles.approvalActions}>
          {shown.map((b) => (
            <button
              key={b.label}
              type="button"
              className={looks[b.look]}
              aria-disabled={(!ready && !b.show) || undefined}
              data-waiting={(!ready && !b.show) || undefined}
              onClick={() => (b.show ? act({ do: 'showStep', messageId: message.id }) : b.decision && answer(b.decision))}
            >
              {b.label}
            </button>
          ))}
        </div>
      ) : (
        <div className={styles.approvalOutcome}>
          <span className={styles.muted}>{outcome}</span>
        </div>
      )}
    </div>
  );
}

function Approval({ message }: { message: AssistantMessage }) {
  if (message.body.role !== 'approval') return null;
  const body = message.body;
  if (body.act) return <ActApproval message={message} act={body.act} />;
  const pending = body.decision === 'pending';
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!pending) return;
    if (e.key === 'Escape') act({ do: 'approve', messageId: message.id, decision: 'denied' });
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) act({ do: 'approve', messageId: message.id, decision: 'once' });
  };
  const outcome = { once: 'Permitido', thread: 'Permitido en este chat', always: 'Permitido en este chat', denied: 'No permitido', expired: 'Sin respuesta', pending: '' }[
    body.decision
  ];
  return (
    <div
      className={styles.approval}
      data-pending={pending || undefined}
      role={pending ? 'group' : undefined}
      aria-label={pending ? 'Pidiendo permiso' : undefined}
      aria-describedby={pending ? `ask-${message.id}` : undefined}
      onKeyDown={onKey}
      tabIndex={pending ? 0 : -1}
    >
      <p id={`ask-${message.id}`} className={styles.approvalTitle}>
        {body.description}
      </p>
      {body.target.length > 0 && (
        <ul className={styles.targets}>
          {body.target.slice(0, 8).map((t, i) => (
            <li key={i} className={styles.ellipsis} title={t}>
              {t}
            </li>
          ))}
          {body.target.length > 8 && <li className={styles.muted}>y {body.target.length - 8} más</li>}
        </ul>
      )}
      {pending ? (
        <div className={styles.approvalActions}>
          <button type="button" className={styles.primary} onClick={() => act({ do: 'approve', messageId: message.id, decision: 'once' })}>
            Permitir una vez
          </button>
          <button type="button" className={styles.secondary} onClick={() => act({ do: 'approve', messageId: message.id, decision: 'thread' })}>
            Permitir en este chat
          </button>
          <span className={styles.flex} />
          <button type="button" className={styles.quiet} onClick={() => act({ do: 'approve', messageId: message.id, decision: 'denied' })}>
            No
          </button>
        </div>
      ) : (
        <div className={styles.approvalOutcome}>
          <span className={styles.muted}>{outcome}</span>
        </div>
      )}
    </div>
  );
}

/** Text inputs whose own kind the card's editor keeps (a date picker for a date); the rest edit as text. */
const EDITOR_TYPES = new Set(['email', 'tel', 'url', 'number', 'date', 'time', 'month', 'week', 'datetime-local']);

/** One field's value on the card, editable: text, a choice, or checked or not. */
function FillEditor({ field, value, disabled, onChange }: { field: AssistantFillField; value: string | boolean; disabled: boolean; onChange(value: string | boolean): void }) {
  const common = { className: styles.fillInput, 'aria-label': field.label, disabled };
  if (field.kind === 'checkbox') {
    return (
      <select {...common} value={value ? 'yes' : 'no'} onChange={(e) => onChange(e.target.value === 'yes')}>
        <option value="yes">Marcada</option>
        <option value="no">Sin marcar</option>
      </select>
    );
  }
  if (field.kind === 'select' || field.kind === 'radio') {
    return (
      <select {...common} value={String(value)} onChange={(e) => onChange(e.target.value)}>
        {field.options.map((o, i) => (
          <option key={i} value={o}>
            {o}
          </option>
        ))}
      </select>
    );
  }
  const max = Math.min(field.kind === 'textarea' ? ASSISTANT_FORM_AREA_MAX : ASSISTANT_FORM_TEXT_MAX, field.maxLength ?? Infinity);
  if (field.kind === 'textarea') {
    return (
      <textarea {...common} rows={Math.min(5, Math.max(2, String(value).split('\n').length))} maxLength={max} value={String(value)} onChange={(e) => onChange(e.target.value)} />
    );
  }
  return <input {...common} type={EDITOR_TYPES.has(field.type) ? field.type : 'text'} maxLength={max} value={String(value)} onChange={(e) => onChange(e.target.value)} />;
}

/** How a fill card ended, in a line: its fields go once it has. */
function fillOutcome(card: AssistantFillCard): string {
  if (card.status === 'filled') return `Se rellenaron: ${fieldCount(card.filled ?? 0)}.${card.note ? ` ${card.note}` : ''}`;
  if (card.status === 'undone') return `Se rellenaron: ${fieldCount(card.filled ?? 0)}; luego se deshizo.${card.note ? ` ${card.note}` : ''}`;
  if (card.status === 'dismissed') return 'No se rellenó.';
  return card.note ?? 'No se rellenó nada.';
}

/**
 * The assistant's values for a form (D16, DESIGN.md §7.8): each field with its label
 * and value, editable, and a checkbox to leave it out. Nothing goes into the
 * page until Fill; main checks every value again. ⌘↵ / Ctrl+↵ fills and Esc
 * says not now, from inside the card only: the message field's keys never
 * write into a page.
 */
function FillCard({ message }: { message: AssistantMessage }) {
  const card = message.body.role === 'tool' ? message.body.fill : undefined;
  const [values, setValues] = useState<Record<string, string | boolean>>(() => Object.fromEntries((card?.fields ?? []).map((f) => [f.id, f.value])));
  const [kept, setKept] = useState<ReadonlySet<string>>(() => new Set(card?.fields.map((f) => f.id)));
  if (!card) return null;
  const heading = `Rellenar este formulario en ${card.site}`;
  if (card.status !== 'pending') {
    return (
      <div className={styles.approval}>
        <p className={styles.approvalTitle}>{heading}</p>
        <p className={styles.muted}>{fillOutcome(card)}</p>
      </div>
    );
  }
  const chosen = card.fields.filter((f) => kept.has(f.id));
  const fill = () => {
    if (chosen.length) act({ do: 'fill', messageId: message.id, fields: chosen.map((f) => ({ id: f.id, value: values[f.id] ?? f.value })) });
  };
  const dismiss = () => act({ do: 'dismissFill', messageId: message.id });
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      dismiss();
    } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      fill();
    }
  };
  const leftOut = fillLeftOutNote(card.leftOut);
  return (
    <div className={`${styles.approval} ${styles.fill}`} data-pending role="group" aria-label={heading} aria-describedby={`fill-${message.id}`} onKeyDown={onKey}>
      <p className={styles.approvalTitle}>{heading}</p>
      <p id={`fill-${message.id}`} className={styles.muted}>
        Nada se escribe en la página hasta que presiones Rellenar, y el formulario lo envías tú.
      </p>
      <ul className={styles.fillFields}>
        {card.fields.map((f) => {
          const on = kept.has(f.id);
          return (
            <li key={f.id} className={styles.fillField}>
              <label className={styles.fillLabel}>
                <input
                  type="checkbox"
                  className={styles.fillKeep}
                  checked={on}
                  aria-label={`Rellenar “${f.label}”`}
                  onChange={(e) => {
                    const next = new Set(kept);
                    if (e.target.checked) next.add(f.id);
                    else next.delete(f.id);
                    setKept(next);
                  }}
                />
                <span className={styles.ellipsis}>{f.label}</span>
                {f.required && <span className={styles.fillRequired}>Obligatorio</span>}
              </label>
              <FillEditor field={f} value={values[f.id] ?? f.value} disabled={!on} onChange={(value) => setValues({ ...values, [f.id]: value })} />
            </li>
          );
        })}
      </ul>
      {leftOut && <p className={styles.muted}>{leftOut}</p>}
      {card.truncated && <p className={styles.muted}>Esta página tiene más campos de los que se leen a la vez: estos son los primeros.</p>}
      {card.note && (
        <p className={styles.fillNote} role="status">
          {card.note}
        </p>
      )}
      <div className={`${styles.approvalActions} ${styles.fillActions}`}>
        <button type="button" className={styles.primary} disabled={chosen.length === 0} title="Rellenar (⌘↵ / Ctrl+↵)" onClick={fill}>
          Rellenar {fieldCount(chosen.length)}
        </button>
        <span className={styles.flex} />
        <button type="button" className={styles.quiet} title="Ahora no (Esc)" onClick={dismiss}>
          Ahora no
        </button>
      </div>
    </div>
  );
}

function MessageView({
  message,
  last,
  onLink,
  onEdit,
  view,
  update,
}: {
  message: AssistantMessage;
  last: boolean;
  onLink(url: string): void;
  onEdit(message: AssistantMessage): void;
  view: AssistantView;
  update?: { text: string; last: boolean };
}) {
  const [copied, setCopied] = useState(false);
  const copy = (text: string) => {
    void navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };
  const body = message.body;
  if (body.role === 'divider') return <p className={styles.divider}>{body.text}</p>;
  if (body.role === 'approval') return <Approval message={message} />;
  if (body.role === 'tool' && body.fill) return <FillCard message={message} />;
  if (body.role === 'user') {
    return (
      <div className={styles.userWrap}>
        {body.images && body.images.length > 0 && (
          <div className={styles.userImages}>
            {body.images.map((image) =>
              view.imageThumbs[image.id] ? (
                <img key={image.id} className={styles.userImage} src={view.imageThumbs[image.id]} alt={`Imagen que enviaste, ${image.width} × ${image.height}`} />
              ) : null,
            )}
          </div>
        )}
        <div className={styles.user}>{body.text}</div>
        {body.attachments.length > 0 && <p className={styles.attachedNote}>{body.attachments.map((a) => a.title || host(a.url)).join(' · ')}</p>}
        <div className={styles.messageActions}>
          <button type="button" className={styles.iconButton} aria-label="Copiar" title={copied ? 'Copiado' : 'Copiar'} onClick={() => copy(body.text)}>
            {copied ? <Check {...ICON} /> : <Copy {...ICON} />}
          </button>
          {last && (
            <button type="button" className={styles.iconButton} aria-label="Editar y volver a enviar" title="Editar y volver a enviar" onClick={() => onEdit(message)}>
              <Pencil {...ICON} />
            </button>
          )}
        </div>
      </div>
    );
  }
  if (body.role !== 'assistant') return null;
  // An update of a long turn that isn't its last: the paragraph alone (the reply's status, copy and images go with its last).
  if (update && !update.last) {
    return (
      <div className={styles.assistant}>
        <Reply message={message} text={update.text} images={false} onLink={onLink} names={view.tabNames} offerCodex={false} />
      </div>
    );
  }
  const working = body.status === 'streaming' && !body.text && !body.making && !body.images?.length;
  return (
    <div className={styles.assistant}>
      {!working && body.text && body.planted && (!update || update.last) && <PlantedNote passages={body.planted} />}
      {working ? (
        <Working startedAt={view.startedAt} loading={view.loading} />
      ) : (
        <Reply message={message} {...(update ? { text: update.text } : {})} onLink={onLink} names={view.tabNames} offerCodex={last && view.codexImages && !view.busy} />
      )}
      {body.status === 'interrupted' && (
        <p className={styles.statusLine}>
          Interrumpido.
          {last && (
            <button type="button" className={styles.quiet} onClick={() => act({ do: 'retry' })}>
              <RotateCcw size={13} strokeWidth={2} aria-hidden /> Reintentar
            </button>
          )}
        </p>
      )}
      {body.status === 'error' && (
        <p className={styles.errorLine} role="alert">
          {body.error ?? 'No se pudo responder.'}
          {last && (
            <button type="button" className={styles.quiet} onClick={() => act({ do: 'retry' })}>
              <RotateCcw size={13} strokeWidth={2} aria-hidden /> Reintentar
            </button>
          )}
        </p>
      )}
      {body.status === 'done' && body.text && (
        <div className={styles.messageActions}>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Copiar"
            title={copied ? 'Copiado' : 'Copiar'}
            onClick={() => copy(nameTabs(stripCitations(body.text), view.tabNames))}
          >
            {copied ? <Check {...ICON} /> : <Copy {...ICON} />}
          </button>
        </div>
      )}
    </div>
  );
}

/** What the note says, and screen readers with the answer (mocks/local-model-page-note.html, approved 2026-12-03). */
const PLANTED = 'Esta página puede tener texto escrito para una IA, no para ti.';
const PLANTED_CHECK = 'Contrasta esta respuesta con la página.';

/** Over a local model's answer: the page may have tried to steer it, and the passages themselves, to judge for yourself (S21). */
function PlantedNote({ passages }: { passages: readonly string[] }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={styles.planted} role="note">
      <TriangleAlert size={15} strokeWidth={2} aria-hidden />
      <div className={styles.plantedText}>
        <p>
          <strong>{PLANTED}</strong> {PLANTED_CHECK}
        </p>
        <button type="button" className={styles.plantedShow} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
          {open ? 'Ocultar el texto' : 'Mostrar el texto'}
        </button>
        {open && (
          <div id={id}>
            {passages.map((p) => (
              <blockquote key={p} className={styles.plantedPassage}>
                {p}
              </blockquote>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** A reply under way and how long it's been; with a local model not in memory yet, that it's being loaded first. */
function Working({ startedAt, loading }: { startedAt: number | null; loading: AssistantView['loading'] }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = startedAt ? Math.max(0, Math.round((now - startedAt) / 1000)) : 0;
  return (
    <p className={styles.working}>
      <span className={styles.pulse} aria-hidden />
      {loading ? (
        <span className={styles.loading}>
          Cargando {loading.model}
          {loading.bytes ? ` (${modelSize(loading.bytes)})` : ''}
          {seconds >= 2 ? ` · ${seconds} s.` : '…'} La primera respuesta tarda más.
        </span>
      ) : (
        `Trabajando${seconds >= 2 ? ` · ${seconds} s` : '…'}`
      )}
    </p>
  );
}

function Timeline({ view, onLink, onEdit }: { view: AssistantView; onLink(url: string): void; onEdit(message: AssistantMessage): void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [following, setFollowing] = useState(true);
  const lastUser = [...view.messages].reverse().find((m) => m.body.role === 'user');
  const lastAssistant = [...view.messages].reverse().find((m) => m.body.role === 'assistant');
  // Follow new output while you're at the bottom; scrolling up pauses it.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && following) el.scrollTop = el.scrollHeight;
  });
  // The message box grows over the chat, and gives it back: at the bottom, it stays there.
  const follows = useRef(following);
  useLayoutEffect(() => void (follows.current = following), [following]);
  useEffect(() => {
    const el = scroller.current!;
    const resized = new ResizeObserver(() => {
      if (follows.current) el.scrollTop = el.scrollHeight;
    });
    resized.observe(el);
    return () => resized.disconnect();
  }, []);
  // Up is always you, and known at once: the box may grow in this same frame, and the observer above comes after this. Not at the end
  // and not up: the chat got shorter, and the observer is about to put it right.
  const top = useRef(0);
  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight <= FOLLOW_PX;
    if (atEnd || el.scrollTop < top.current) {
      follows.current = atEnd;
      setFollowing(atEnd);
    }
    top.current = el.scrollTop;
  };
  return (
    <div className={styles.timelineWrap}>
      <div
        ref={scroller}
        className={styles.timeline}
        onScroll={onScroll}
        role="log"
        // Replies stream in a few words at a time; reading each would talk over itself. The panel
        // announces "The assistant finished answering" instead, and the log is there to read (DESIGN.md §10).
        aria-live="off"
        aria-busy={view.busy}
        aria-label="Conversación"
        tabIndex={0}
      >
        {timelineRows(view.messages).map(function row(r: TimelineRow): ReactNode {
          if (r.kind === 'tools') return <ToolRow key={r.messages[0]!.id} messages={r.messages} />;
          if (r.kind === 'earlier') {
            return (
              <EarlierRow key={`${r.message.id}:earlier`} count={r.count} tools={r.tools} notes={r.notes}>
                {r.rows.map(row)}
              </EarlierRow>
            );
          }
          if (r.kind === 'update') {
            return (
              <MessageView
                key={`${r.message.id}:${r.index}`}
                message={r.message}
                update={{ text: r.text, last: r.last }}
                view={view}
                last={!view.thread?.newer && r.last && r.message === lastAssistant}
                onLink={onLink}
                onEdit={onEdit}
              />
            );
          }
          return (
            <MessageView
              key={r.message.id}
              message={r.message}
              view={view}
              last={!view.thread?.newer && (r.message === lastUser || r.message === lastAssistant)}
              onLink={onLink}
              onEdit={onEdit}
            />
          );
        })}
        {/* A long turn under way: Working… under everything, the step under way included (the mock; Claude's review of #190). */}
        {lastAssistant?.body.role === 'assistant' && lastAssistant.body.status === 'streaming' && Boolean(lastAssistant.body.blocks?.length) && (
          <Working startedAt={view.startedAt} loading={view.loading} />
        )}
      </div>
      {!following && (
        <button
          type="button"
          className={styles.jump}
          onClick={() => {
            setFollowing(true);
            scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
          }}
        >
          <ArrowDown size={13} strokeWidth={2} aria-hidden /> Ir a lo más reciente
        </button>
      )}
    </div>
  );
}

/* ---------- Composer ---------- */

function Composer({
  view,
  provider,
  model,
  draftSeed,
  platform,
  onLink,
}: {
  onLink(url: string): void;
  view: AssistantView;
  provider: AssistantProvider;
  model: string | null;
  draftSeed: { text: string; n: number; thread: string };
  platform: Platform;
}) {
  const [box, setBox] = useState(() => boxFor(view));
  const { text } = box;
  const [picking, setPicking] = useState(false);
  const picker = useMenu(picking, () => setPicking(false));
  const input = useRef<HTMLTextAreaElement>(null);
  const [share, setShare] = useBoxShare();
  const draftTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // A different chat brings its own draft.
  const { chat } = view;
  /** Typed and not saved yet, with the chat it was typed in: saved there, whichever chat is shown by then. */
  const unsaved = useRef<{ text: string; threadId: string; late: number } | null>(null);
  const save = () => {
    clearTimeout(draftTimer.current);
    if (unsaved.current) act({ do: 'draft', ...unsaved.current, text: unsaved.current.text.slice(0, ASSISTANT_DRAFT_MAX) });
    unsaved.current = null;
  };
  useEffect(() => {
    // The first message gave a new chat its id: it's the same one, with what you've typed since.
    setBox((now) => (view.was !== null && view.was === now.chat ? { ...now, chat } : now.chat === chat ? now : boxFor(view)));
    return save;
  }, [chat]);
  // Opened again with text in it: you go on after that. (A new box has its cursor before it.)
  useLayoutEffect(() => {
    const area = input.current;
    area?.setSelectionRange(area.value.length, area.value.length);
  }, []);
  // As the panel starts to close, not once it has slid out: it may be open again by then.
  const present = useIsPresent();
  useEffect(() => {
    if (!present) save();
  }, [present]);
  /** What you do in it. */
  const set = (value: string) => setBox({ ...box, text: value, yours: true });
  const update = (value: string) => {
    set(value);
    clearTimeout(draftTimer.current);
    unsaved.current = { text: value, threadId: chat, late: box.late };
    draftTimer.current = setTimeout(save, 400);
  };
  // Words you said are kept at once: the panel may close the next moment, and come back with the last text that was.
  const dictated = (value: string) => {
    update(value);
    save();
  };
  // What's said is shown over the box and kept as it comes. What you'd typed just before is in it.
  const keep = (value: string, threadId: string) => {
    setBox((now) => ({ ...now, yours: true }));
    unsaved.current = { text: value, threadId, late: box.late };
    save();
  };
  const dictating = useDictation({ has: view.dictation, input, chat, was: view.was, put: dictated, keep });
  const lateCome = useLateWords({ view, box, setBox, input, waits: dictating.on });
  const leaveDictation = useEffectEvent(() => dictating.leave());
  useEffect(() => {
    // Another chat's text to edit (it was asked for before this one was shown) isn't this one's.
    if (draftSeed.n === 0 || draftSeed.thread !== chat) return;
    leaveDictation();
    set(draftSeed.text);
    input.current?.focus();
  }, [draftSeed]);
  const hasImages = view.pendingImages.length > 0;
  /** Messages still waiting with no reply under way (one failed): Send, with nothing typed, sends the first. */
  const stuck = !view.busy && view.queue.length > 0;
  const send = () => {
    // An image alone is a question too.
    if (!text.trim() && !hasImages) {
      if (stuck) act({ do: 'sendWaiting', threadId: chat });
      return;
    }
    dictating.moveOn();
    act({ do: 'send', text: text.trim() || (view.pendingImages.length > 1 ? 'What is in these images?' : 'What is in this image?'), threadId: chat, late: box.late });
    set('');
    unsaved.current = null;
    clearTimeout(draftTimer.current);
  };
  const lastUser = [...view.messages].reverse().find((m) => m.body.role === 'user');
  // A card asking to read more answers to its keys from here too: ⌘↵ / Ctrl+↵ allows once, Esc says no (DESIGN.md §7.8).
  const asking = view.messages.find((m) => m.body.role === 'approval' && m.body.decision === 'pending' && !m.body.act);
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Held down, Enter and Esc are the first press's: what they did then (Done, say) must not become Send, Stop or a card's answer.
    if (e.repeat && (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey))) {
      e.preventDefault();
      return;
    }
    // Dictation's first, whatever else is waiting.
    if (dictating.onKeyDown(e)) return;
    if (asking && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      act({ do: 'approve', messageId: asking.id, decision: 'once' });
    } else if (asking && e.key === 'Escape') {
      e.preventDefault();
      act({ do: 'approve', messageId: asking.id, decision: 'denied' });
    } else if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    } else if (e.key === 'ArrowUp' && !text && lastUser?.body.role === 'user') {
      // ↑ in an empty composer brings back your last message to edit.
      e.preventDefault();
      update(lastUser.body.text);
    } else if (e.key === 'Escape' && view.busy) {
      act({ do: 'stop' });
    }
  };
  const chipNote = `Esta pestaña la lee ${through(view, provider, model)} cuando envías. Si la quitas, se te preguntará antes de leerla.`;
  return (
    <div className={styles.composer}>
      {/* Not while it listens: the box isn't yours to type in then, and is drawn another way. */}
      {!dictating.on && <BoxEdge box={input} share={share} onShare={setShare} />}
      {view.queue.length > 0 && (
        <ul className={styles.queue} aria-label="En espera de envío">
          {view.queue.map((q, i) => (
            <li key={i} className={styles.queued}>
              <span className={styles.ellipsis}>{q}</span>
              <button type="button" className={styles.iconButton} aria-label="No enviar" onClick={() => act({ do: 'unqueue', index: i })}>
                <X size={12} strokeWidth={2} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {dictating.asksForModel && !dictating.on && <DictationCard go={dictating.toCard} close={dictating.closeCard} onLink={onLink} />}
      <DictationLine dictating={dictating} platform={platform} over />
      <div className={styles.chips}>
        {view.pendingImages.map((p, i) => (
          <span key={p.id} className={styles.imageChip}>
            {view.imageThumbs[p.id] && <img className={styles.imageChipThumb} src={view.imageThumbs[p.id]} alt="Imagen para enviar" />}
            <button
              type="button"
              className={styles.chipX}
              // Each × names its own image when there are several.
              aria-label={view.pendingImages.length > 1 ? `No enviar la imagen ${i + 1}` : 'No enviar esta imagen'}
              onClick={() => act({ do: 'unattachImage', id: p.id })}
            >
              <X size={11} strokeWidth={2.25} />
            </button>
          </span>
        ))}
        {view.attachments.map((a) => (
          <span key={a.nodeId} className={styles.chip} title={chipNote}>
            <span className={styles.ellipsis}>{a.current ? `Leyendo ${readingName(a)}` : a.title}</span>
            <button type="button" className={styles.chipX} aria-label={`No adjuntar ${a.title}`} onClick={() => act({ do: 'detach', nodeId: a.nodeId })}>
              <X size={11} strokeWidth={2.25} />
            </button>
          </span>
        ))}
        {!view.readsNothing && (
          <button
            type="button"
            className={styles.addChip}
            aria-label="Adjuntar una pestaña"
            aria-haspopup="menu"
            aria-expanded={picking}
            aria-controls={picking ? 'assistant-attach' : undefined}
            title="Adjuntar una pestaña"
            onClick={() => setPicking(!picking)}
          >
            <AtSign size={13} strokeWidth={2} />
          </button>
        )}
      </div>
      {picking && !view.readsNothing && (
        <ul ref={picker.ref} id="assistant-attach" className={styles.picker} role="menu" aria-label="Adjuntar una pestaña" onKeyDown={picker.onKeyDown}>
          {view.attachable.filter((t) => !view.attachments.some((a) => a.nodeId === t.nodeId)).length === 0 && (
            <li role="none">
              <span role="menuitem" aria-disabled="true" tabIndex={-1} className={styles.muted}>
                No hay otras pestañas para adjuntar.
              </span>
            </li>
          )}
          {view.attachable
            .filter((t) => !view.attachments.some((a) => a.nodeId === t.nodeId))
            .map((t) => (
              <li key={t.nodeId} role="none">
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className={styles.pickerRow}
                  onClick={() => {
                    act({ do: 'attach', nodeId: t.nodeId });
                    setPicking(false);
                  }}
                >
                  <span className={styles.ellipsis}>{t.title}</span>
                  <span className={styles.muted}>{host(t.url)}</span>
                </button>
              </li>
            ))}
        </ul>
      )}
      <div className={styles.inputRow} data-dictating={dictating.on || undefined}>
        {dictating.live && <LiveText live={dictating.live} share={share} input={input} />}
        <textarea
          ref={input}
          className={styles.input}
          data-sized={share === null ? undefined : true}
          style={share === null ? undefined : ({ '--box-share': share } as CSSProperties)}
          value={text}
          placeholder={view.busy ? 'Agrega una pregunta de seguimiento…' : 'Pregunta lo que quieras'}
          aria-label="Mensaje"
          readOnly={dictating.on}
          data-empty={!text || undefined}
          data-behind={dictating.live !== null || undefined}
          onChange={(e) => {
            if (lateCome()) return;
            dictating.moveOn();
            update(e.target.value);
          }}
          onKeyDown={onKey}
          onKeyUp={dictating.onKeyUp}
          onBlur={dictating.onBlur}
        />
        {view.dictation && !dictating.on && <DictateButton dictating={dictating} platform={platform} />}
        {dictating.on ? (
          <DictationLive dictating={dictating} />
        ) : view.busy ? (
          <button type="button" className={styles.stop} aria-label="Detener" title="Detener (Esc)" onClick={() => act({ do: 'stop' })}>
            <Square size={13} strokeWidth={2.5} fill="currentColor" />
          </button>
        ) : (
          <button type="button" className={styles.send} aria-label="Enviar" title="Enviar (Enter)" disabled={!text.trim() && !hasImages && !stuck} onClick={send}>
            <ArrowUp size={16} strokeWidth={2.25} />
          </button>
        )}
      </div>
      <DictationLine dictating={dictating} platform={platform} />
    </div>
  );
}

/* ---------- Context meter ---------- */

/**
 * How much of the model's context the chat has used, as the CLI reports it: a
 * small pie (a ring would read as a spinner), the details on hover or focus.
 */
function ContextMeter({ usage, provider }: { usage: AssistantContextUsage; provider: AssistantProvider }) {
  const percent = contextPercent(usage);
  const label = contextLabel(provider, usage);
  return (
    <span
      className={styles.meter}
      role="meter"
      tabIndex={0}
      aria-label="Contexto usado"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={label}
      title={label}
      data-full={percent >= 80 || undefined}
    >
      <svg viewBox="0 0 16 16" aria-hidden>
        <circle className={styles.meterTrack} cx="8" cy="8" r="6.5" strokeWidth="1.5" />
        {/* A stroke as wide as the circle is round draws a wedge: the used share, clockwise from the top. */}
        <circle className={styles.meterFill} cx="8" cy="8" r="2.75" strokeWidth="5.5" pathLength={100} strokeDasharray={`${percent} 100`} />
      </svg>
    </span>
  );
}

/* ---------- Setup ---------- */

/** Ollama in Setup: how to get it, or a model for it, or Use this. There's nothing to sign in to. Until it's been asked, neither. */
function OllamaSetup({ view, windowId, models }: { view: AssistantView; windowId: string; models: AssistantProviderInfo['models'] }) {
  const using = view.provider === 'ollama';
  const open = (url: string) => void api.state.dispatch({ t: 'tab.open', windowId, url });
  return (
    <li className={styles.provider} data-note>
      <div className={styles.providerText}>
        <span className={styles.providerName}>{ASSISTANT_PROVIDER_NAMES.ollama}</span>
        <span className={styles.muted}>
          {models === undefined
            ? 'Buscando…'
            : !models
              ? 'No está en ejecución'
              : models.length === 0
                ? 'En ejecución, pero aún no tiene modelos'
                : `En ejecución · ${models.length} ${models.length === 1 ? 'modelo' : 'modelos'} en esta computadora`}
        </span>
      </div>
      {models === undefined ? null : !models ? (
        <button type="button" className={styles.quiet} onClick={() => open(OLLAMA_DOWNLOAD)}>
          Cómo instalarlo
        </button>
      ) : models.length === 0 ? (
        <button type="button" className={styles.quiet} onClick={() => open(OLLAMA_MODELS)}>
          Buscar un modelo
        </button>
      ) : (
        <button type="button" className={using ? styles.secondary : styles.primary} data-autofocus={!using || undefined} onClick={() => act({ do: 'setup', provider: 'ollama' })}>
          {using ? 'En uso' : 'Usar este'}
        </button>
      )}
      <p className={styles.providerNote}>{LOCAL_WARNING}</p>
    </li>
  );
}

/** Your own key in Setup: set up in Settings → Asistente, then Use this. */
function ApiSetup({ view, models }: { view: AssistantView; models: AssistantProviderInfo['models'] }) {
  const using = view.provider === 'api';
  const services = [...new Set((models ?? []).map((m) => apiModelParts(m.name)?.service).filter((s) => s !== undefined))].map((s) => apiService(s).name);
  return (
    <li className={styles.provider}>
      <div className={styles.providerText}>
        <span className={styles.providerName}>{ASSISTANT_PROVIDER_NAMES.api}</span>
        <span className={styles.muted}>{services.length ? `Configurada · ${services.join(', ')}` : 'OpenAI, Google Gemini, OpenRouter o LM Studio'}</span>
      </div>
      {services.length ? (
        <button type="button" className={using ? styles.secondary : styles.primary} data-autofocus={!using || undefined} onClick={() => act({ do: 'setup', provider: 'api' })}>
          {using ? 'En uso' : 'Usar este'}
        </button>
      ) : (
        <button type="button" className={styles.quiet} onClick={() => void api.settings.open('assistant')}>
          Añadir una clave
        </button>
      )}
    </li>
  );
}

/** `introduced`: under the intro, which has just said what can be used. */
function Setup({ view, windowId, introduced = false }: { view: AssistantView; windowId: string; introduced?: boolean }) {
  return (
    <div className={styles.setup}>
      <p className={styles.setupTitle}>Elige una app</p>
      <p className={styles.muted}>
        {introduced ? '' : 'Usa tu propia app de Claude Code o Codex, tu clave de OpenAI, Gemini u OpenRouter, o un modelo en esta computadora. '}Elige una; puedes cambiar cuando
        quieras.
      </p>
      <ul className={styles.providers}>
        {view.providers.map((p) => {
          if (p.provider === 'ollama') return <OllamaSetup key={p.provider} view={view} windowId={windowId} models={p.models} />;
          if (p.provider === 'api') return <ApiSetup key={p.provider} view={view} models={p.models} />;
          const name = p.wsl ? `${ASSISTANT_PROVIDER_NAMES[p.provider]} en WSL (${p.wsl})` : ASSISTANT_PROVIDER_NAMES[p.provider];
          const ready = p.installed && p.signedIn;
          const inWsl = !p.installed && view.lookingInWsl.includes(p.provider);
          // Until it's been looked for, nothing is said of it or offered (#881).
          const looking = p.looking || inWsl;
          return (
            <li key={p.provider} className={styles.provider}>
              <div className={styles.providerText}>
                <span className={styles.providerName}>{name}</span>
                <span className={styles.muted}>
                  {looking
                    ? inWsl
                      ? 'Buscando en WSL…'
                      : 'Buscando…'
                    : !p.installed
                      ? 'No instalado'
                      : `Instalado ${p.version ?? ''}${p.signedIn ? ' · Sesión iniciada' : ''}${p.billing === 'api-key' ? ' · Usa tu clave de API' : ''}${p.tooOld ? ' · Necesita una actualización' : ''}`}
                </span>
              </div>
              {/* Too old to say whether it's signed in: updating comes first. */}
              {looking ? null : !p.installed || p.signedIn === null ? (
                <button
                  type="button"
                  className={styles.quiet}
                  onClick={() =>
                    void api.state.dispatch({
                      t: 'tab.open',
                      windowId,
                      url: p.provider === 'claude' ? 'https://code.claude.com/docs/en/setup' : 'https://developers.openai.com/codex',
                    })
                  }
                >
                  {p.installed ? 'Cómo actualizarlo' : 'Cómo instalarlo'}
                </button>
              ) : !p.signedIn ? (
                <button type="button" className={styles.secondary} onClick={() => act({ do: 'signIn', provider: p.provider })}>
                  Iniciar sesión
                </button>
              ) : (
                <button
                  type="button"
                  className={ready && view.provider === p.provider ? styles.secondary : styles.primary}
                  data-autofocus={view.provider !== p.provider || undefined}
                  onClick={() => act({ do: 'setup', provider: p.provider })}
                >
                  {view.provider === p.provider ? 'En uso' : 'Usar este'}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <button type="button" className={styles.quiet} onClick={() => act({ do: 'refresh' })}>
        <RotateCcw size={13} strokeWidth={2} aria-hidden /> Comprobar de nuevo
      </button>
    </div>
  );
}

/* ---------- The panel ---------- */

/**
 * What screen readers hear from the assistant (DESIGN.md §10): that it finished
 * answering (not each word as it streams), that a local model is loading, that it's asking to read more,
 * and that it suggests values for a form.
 */
function useAssistantAnnouncements(view: AssistantView): void {
  const wasBusy = useRef(view.busy);
  const loading = view.loading?.model ?? null;
  // Said once as it starts, never as its seconds count.
  useEffect(() => {
    if (loading) announce(`Cargando ${loading}. La primera respuesta tarda más.`);
  }, [loading]);
  const asked = useRef(new Set(view.messages.filter((m) => m.body.role === 'approval' || (m.body.role === 'tool' && m.body.fill)).map((m) => m.id)));
  useEffect(() => {
    if (wasBusy.current && !view.busy) {
      const last = [...view.messages].reverse().find((m) => m.body.role === 'assistant');
      if (last?.body.role === 'assistant' && last.body.status === 'done')
        announce(last.body.planted ? `El asistente terminó de responder. ${PLANTED} ${PLANTED_CHECK}` : 'El asistente terminó de responder.');
      else if (last?.body.role === 'assistant' && last.body.status === 'interrupted') announce('El asistente se detuvo.');
    }
    wasBusy.current = view.busy;
    for (const m of view.messages) {
      if (asked.current.has(m.id)) continue;
      if (m.body.role === 'approval') {
        asked.current.add(m.id);
        // An acting card says its own buttons (S18 M2e-2a).
        // Show me only where the card has it (Neon's N4 on #151).
        const show = Boolean(m.body.act?.showable);
        const choices = m.body.act
          ? {
              site: 'Siempre en este sitio, Permitir en este chat o No',
              step: show ? 'Permitir, No o Muéstrame' : 'Permitir o No',
              send: show ? 'Permitir, Permitir en este chat, No o Muéstrame' : 'Permitir, Permitir en este chat o No',
            }[m.body.act.kind]
          : 'Permitir una vez, Permitir en este chat o No';
        if (m.body.decision === 'pending') announce(`El asistente pregunta: ${m.body.description}. ${choices}.`);
      } else if (m.body.role === 'tool' && m.body.fill) {
        asked.current.add(m.id);
        if (m.body.fill.status === 'pending')
          announce(`El asistente sugiere valores para ${fieldCount(m.body.fill.fields.length)} en ${m.body.fill.site}. Revísalos y luego elige Rellenar o Ahora no.`);
      }
    }
  }, [view]);
}

/** Where the keyboard starts in the panel: the message field, else the step's main button. */
const panelStart = (panel: HTMLElement | null) =>
  panel?.querySelector<HTMLElement>('[data-autofocus]') ?? panel?.querySelector<HTMLElement>('textarea') ?? panel?.querySelector<HTMLElement>('button');

/**
 * Opened, the panel takes the keyboard (from the page too: ⌘E); closed, it
 * gives it back. In between, a step that replaces the focused button (Use
 * this → Got it → the message field) hands the keyboard to the next one.
 * A step's main button can also arrive after the step: opened while the assistant is
 * still finding Claude Code and Codex, the keyboard starts on the panel's
 * first button, and moves to "Use this" when it appears, unless the user has
 * moved it since.
 */
function usePanelFocus(panel: RefObject<HTMLElement | null>, step: string, present: boolean): void {
  // Where the panel last put the keyboard.
  const placed = useRef<HTMLElement | null>(null);
  // Without scrolling: the panel's start is always in view, and scrolling it there would lay out the panel again.
  const focusStart = () => {
    placed.current = panelStart(panel.current) ?? null;
    placed.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    // Only when the keyboard was left nowhere (its button went with the step): never taken from elsewhere.
    // A frame later, as on opening, so it never lays out a panel that's just mounted.
    const frame = requestAnimationFrame(() => {
      const now = document.activeElement;
      if (now && now !== document.body) return;
      focusStart();
    });
    return () => cancelAnimationFrame(frame);
  }, [step]);
  useEffect(() => {
    if (!present || !placed.current || document.activeElement !== placed.current) return;
    if (panelStart(panel.current) !== placed.current) focusStart();
  });
  useEffect(() => {
    if (!present) return;
    // What had the keyboard before the panel: never the panel's own button (the step's effect, run first, may
    // have focused it), which is still there, inert, while the panel slides out, so focusing it would do nothing.
    const now = document.activeElement;
    const before = document.hasFocus() && now instanceof HTMLElement && now !== document.body && !panel.current?.contains(now) ? now : null;
    // After the panel's first frame, not in the commit that mounts it: focusing then forced a layout of the whole new
    // panel in the middle of the opening frame (6.9 ms, the slowest part of opening the panel).
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (panel.current && !panel.current.contains(document.activeElement)) focusStart();
      });
    });
    void api.focus.move('shell');
    return () => {
      cancelAnimationFrame(frame);
      // Closing (sliding out, or gone): the keyboard leaves the panel now, not when the slide ends.
      if (document.activeElement instanceof HTMLElement && panel.current?.contains(document.activeElement)) document.activeElement.blur();
      setTimeout(() => {
        const now = document.activeElement;
        if (now && now !== document.body) return;
        if (before?.isConnected) before.focus();
        else void api.focus.move('page');
      }, 0);
    };
  }, [present]);
}

/** Off the window's right edge: where the panel slides in from and out to (DESIGN.md §6.5). */
const OFF_RIGHT = { x: '110%' };

export function AssistantPanel({
  view,
  windowId,
  info,
  slide,
  prompts = NO_PROMPTS,
}: {
  view: AssistantView;
  windowId: string;
  info: SystemInfo;
  slide: { enter: Transition; exit: Transition };
  prompts?: readonly SavedPrompt[];
}) {
  // Closing, it slides out (AnimatePresence keeps it a moment): the keyboard goes back as it starts to.
  const present = useIsPresent();
  const [menu, setMenu] = useState<'thread' | 'model' | 'scope' | null>(null);
  const panel = useRef<HTMLElement>(null);
  const modelMenu = useMenu(menu === 'model', () => setMenu(null));
  const threadMenu = useMenu(menu === 'thread', () => setMenu(null));
  const scopeMenu = useMenu(menu === 'scope', () => setMenu(null));
  useAssistantAnnouncements(view);
  const thread = view.thread;
  /** What this chat may read (AssistantScope; a new chat's is "The tab you're on"). */
  const scope = thread?.scope ?? 'ask';
  // With Ollama, a chat stays in view while it isn't running: sending says so, and starting it again is all it takes.
  // A newer Chord's chat is with an app this one doesn't know: none of what follows is about it, and it's only shown.
  const newer = thread?.newer ?? false;
  const ready =
    !newer &&
    view.provider !== null &&
    ((view.thread?.provider ?? view.provider) === 'ollama'
      ? Boolean(view.thread?.model)
      : view.providers.some((p) => p.provider === (view.thread?.provider ?? view.provider) && p.installed && p.signedIn));
  usePanelFocus(panel, view.chordOff ? 'off' : newer ? 'newer' : !view.provider ? 'intro' : !ready ? 'setup' : view.firstUse ? 'first-use' : 'ready', present);
  const [renaming, setRenaming] = useState(false);
  const [seed, setSeed] = useState({ text: '', n: 0, thread: '' });
  // "Preguntar a Mandy" → Preguntar…: the quote waits in the message box, once per time it was asked.
  // A panel that opens for it takes one asked just now; one asked before it was last shown isn't put back.
  const [composed, setComposed] = useState(() => (view.compose && Date.now() - view.compose.at < COMPOSE_FRESH_MS ? 0 : (view.compose?.n ?? 0)));
  if (view.compose && view.compose.n !== composed) {
    setComposed(view.compose.n);
    setSeed({ text: view.compose.text, n: seed.n + 1, thread: view.chat });
  }
  const provider = view.thread?.provider ?? view.provider ?? 'claude';
  const model = view.thread?.model ?? null;
  const openLink = (url: string) => void api.state.dispatch({ t: 'tab.open', windowId, url });
  // A local model is said to be one first: a narrow panel cuts the name, never that.
  // One that isn't surely on this computer is never called local: it isn't answered by either.
  const here = provider === 'ollama' && localHere(view, model);
  const answering =
    provider === 'ollama'
      ? `${here ? 'Local' : ASSISTANT_PROVIDER_NAMES.ollama} · ${model ?? ''}`
      : provider === 'api'
        ? model
          ? apiModelLabel(model)
          : ASSISTANT_PROVIDER_NAMES.api
        : `${ASSISTANT_PROVIDER_NAMES[provider]} · ${MODELS[provider].find((m) => m.value === model)?.label ?? model ?? 'Predeterminado'}`;
  const empty = view.messages.length === 0;

  return (
    <motion.aside
      ref={panel}
      className={styles.panel}
      aria-label="Asistente"
      data-region="assistant"
      data-still
      inert={!present}
      initial={OFF_RIGHT}
      animate={{ x: 0, transition: slide.enter }}
      exit={{ ...OFF_RIGHT, transition: slide.exit }}
    >
      <header className={styles.header}>
        {renaming && thread?.id ? (
          <input
            className={styles.rename}
            defaultValue={thread.title}
            aria-label="Nombre del chat"
            maxLength={80}
            autoFocus
            onBlur={(e) => {
              if (e.target.value.trim()) act({ do: 'rename', threadId: thread.id!, title: e.target.value });
              setRenaming(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
              if (e.key === 'Escape') setRenaming(false);
            }}
          />
        ) : (
          <span className={`${styles.title} ${styles.ellipsis}`}>{thread?.title || <AssistantIcon {...ICON} aria-hidden />}</span>
        )}
        {ready && view.context && <ContextMeter usage={view.context} provider={provider} />}
        {ready && (
          <button
            type="button"
            className={styles.chip}
            title={provider === 'ollama' ? `${model ?? ''}${here ? ', en esta computadora con Ollama' : ''}` : undefined}
            aria-haspopup="menu"
            aria-expanded={menu === 'model'}
            aria-controls={menu === 'model' ? 'assistant-model' : undefined}
            onClick={() => setMenu(menu === 'model' ? null : 'model')}
          >
            <span className={styles.ellipsis}>{answering}</span>
            <ChevronDown size={12} strokeWidth={2} aria-hidden />
          </button>
        )}
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Chats"
          title="Chats"
          aria-haspopup="menu"
          aria-expanded={menu === 'thread'}
          aria-controls={menu === 'thread' ? 'assistant-chats' : undefined}
          onClick={() => setMenu(menu === 'thread' ? null : 'thread')}
        >
          <Ellipsis {...ICON} />
        </button>
        <button type="button" className={styles.iconButton} aria-label="Cerrar asistente" title="Cerrar asistente" onClick={() => act({ do: 'toggle', open: false })}>
          <X {...ICON} />
        </button>
      </header>

      {menu === 'model' && (
        <ul ref={modelMenu.ref} id="assistant-model" className={styles.menu} role="menu" aria-label="Modelo" onKeyDown={modelMenu.onKeyDown}>
          {ASSISTANT_PROVIDERS.filter((p) => p !== 'ollama' || view.localModels)
            .filter((p) => view.providers.some((s) => s.provider === p && s.installed && s.signedIn))
            .map((p) => (
              <li key={p} role="group" aria-labelledby={`assistant-model-${p}`} className={styles.menuGroup}>
                <span id={`assistant-model-${p}`} className={styles.menuLabel}>
                  {p === 'ollama' ? 'Local, en esta computadora · Ollama' : p === 'api' ? 'Con tu clave de API' : ASSISTANT_PROVIDER_NAMES[p]}
                </span>
                {modelsOf(view, p).map((m) => (
                  <span key={`${p}:${m.label}`} role="none">
                    <button
                      type="button"
                      role="menuitemradio"
                      tabIndex={-1}
                      aria-checked={provider === p && model === m.value}
                      className={styles.menuItem}
                      onClick={() => {
                        act({ do: 'model', provider: p, model: m.value });
                        setMenu(null);
                      }}
                    >
                      <span className={styles.ellipsis}>{m.label}</span>
                      {m.size && <span className={styles.menuSize}>{m.size}</span>}
                      <Check className={styles.menuCheck} data-off={provider !== p || model !== m.value || undefined} size={16} strokeWidth={2.25} aria-hidden />
                    </button>
                  </span>
                ))}
              </li>
            ))}
        </ul>
      )}
      {menu === 'thread' && (
        <ul ref={threadMenu.ref} id="assistant-chats" className={styles.menu} role="menu" aria-label="Chats" onKeyDown={threadMenu.onKeyDown}>
          <li role="none">
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={styles.menuItem}
              onClick={() => {
                act({ do: 'new' });
                setMenu(null);
              }}
            >
              Nuevo chat
            </button>
          </li>
          {thread?.id && (
            <>
              <li role="none">
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className={styles.menuItem}
                  onClick={() => {
                    setRenaming(true);
                    setMenu(null);
                  }}
                >
                  Cambiar nombre
                </button>
              </li>
              <li role="none">
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className={styles.menuItem}
                  onClick={() => {
                    act({ do: 'export' });
                    setMenu(null);
                  }}
                >
                  Exportar como Markdown
                </button>
              </li>
              <li role="none">
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className={`${styles.menuItem} ${styles.danger}`}
                  onClick={() => {
                    act({ do: 'delete', threadId: thread.id! });
                    setMenu(null);
                  }}
                >
                  Eliminar este chat
                </button>
              </li>
            </>
          )}
          {view.threads.filter((t) => t.id !== thread?.id).length > 0 && (
            <li role="group" aria-labelledby="assistant-recent" className={styles.menuGroup}>
              <span id="assistant-recent" className={styles.menuLabel}>
                Chats recientes
              </span>
              {view.threads
                .filter((t) => t.id !== thread?.id)
                .map((t) => (
                  <span key={t.id} role="none">
                    <button
                      type="button"
                      role="menuitem"
                      tabIndex={-1}
                      className={styles.menuItem}
                      onClick={() => {
                        act({ do: 'open', threadId: t.id });
                        setMenu(null);
                      }}
                    >
                      <span className={styles.ellipsis}>{t.title}</span>
                    </button>
                  </span>
                ))}
            </li>
          )}
          {!view.chordOff && view.acting && (
            <li role="group" aria-labelledby="assistant-acting" className={styles.menuGroup}>
              <span id="assistant-acting" className={styles.menuLabel}>
                En este espacio, el asistente…
              </span>
              {CHORD_ACTING_LEVELS.map(([level, label]) => (
                <span key={level} role="none">
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={view.chordActing === level}
                    tabIndex={-1}
                    className={styles.menuItem}
                    onClick={() => {
                      act({ do: 'chordActing', level });
                      setMenu(null);
                    }}
                  >
                    <span className={styles.ellipsis}>{label}</span>
                    {view.chordActing === level && <Check size={14} strokeWidth={1.75} aria-hidden />}
                  </button>
                </span>
              ))}
            </li>
          )}
          {!view.chordOff && (
            <li role="none">
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                className={styles.menuItem}
                onClick={() => {
                  act({ do: 'chordOff', off: true });
                  setMenu(null);
                }}
              >
                Desactivar en este espacio
              </button>
            </li>
          )}
        </ul>
      )}

      {view.chordOff ? (
        <div className={styles.centerNote}>
          <p>El asistente está desactivado en este espacio. Tampoco puede leer las pestañas de este espacio desde otros espacios.</p>
          <button type="button" className={styles.secondary} onClick={() => act({ do: 'chordOff', off: false })}>
            Activar en este espacio
          </button>
        </div>
      ) : newer ? (
        <>
          <Timeline view={view} onLink={openLink} onEdit={() => undefined} />
          <div className={styles.newer} role="note">
            <p>Este chat es de una versión más reciente de Mandy. Puedes leerlo aquí. Para continuarlo, actualiza Mandy.</p>
            <button type="button" className={styles.secondary} data-autofocus onClick={() => act({ do: 'new' })}>
              Nuevo chat
            </button>
          </div>
        </>
      ) : !view.provider ? (
        <div className={styles.intro}>
          <p className={styles.introTitle}>Conversa sobre tus páginas.</p>
          <p className={styles.muted}>
            Pregunta sobre esta página y tus pestañas usando tu propia app de Claude Code o Codex, o un modelo en esta computadora. Mandy nunca ve tu inicio de sesión, y no se
            envía nada hasta que presionas Enviar.
          </p>
          <Setup view={view} windowId={windowId} introduced />
        </div>
      ) : !ready ? (
        <Setup view={view} windowId={windowId} />
      ) : (
        <>
          {view.firstUse && (
            <div className={styles.firstUse} role="note">
              <p>
                {view.readsNothing
                  ? `Lo que escribes va a ${through(view, provider, model)}. Está configurado para no leer nada, así que no puede ver tus pestañas.${provider === 'ollama' ? ' Un modelo en tu computadora comete más errores que Claude Code o Codex. Revisa lo que dice antes de confiar en ello o publicarlo.' : ''}`
                  : `Lo que adjuntas va a ${through(view, provider, model)}. Solo lee lo que está adjunto a tu mensaje, a menos que le permitas ver más. Nunca ve lo que escribes en formularios.${provider === 'ollama' ? ` ${LOCAL_WARNING}` : view.acting ? ' Cuando se lo pidas, también puede hacer clic y escribir en la pestaña que está en pantalla. Pregunta antes de actuar en un sitio nuevo, y puedes desactivarlo en Ajustes.' : ''}`}
              </p>
              <button type="button" className={styles.secondary} data-autofocus onClick={() => act({ do: 'dismissFirstUse' })}>
                Entendido
              </button>
            </div>
          )}
          {/* What the chat may read: one button saying what it does now, and a menu of the four with what each means. */}
          <div className={styles.scopeRow}>
            {view.readsNothing ? (
              <>
                <span className={styles.scopeFixed}>No lee nada</span>
                <button type="button" className={styles.quiet} onClick={() => act({ do: 'settings' })}>
                  Cambiar en Ajustes
                </button>
              </>
            ) : (
              <button
                type="button"
                className={styles.chip}
                aria-haspopup="menu"
                aria-expanded={menu === 'scope'}
                aria-controls={menu === 'scope' ? 'assistant-scope' : undefined}
                title={ASSISTANT_SCOPE_HINTS[scope]}
                onClick={() => setMenu(menu === 'scope' ? null : 'scope')}
              >
                {ASSISTANT_SCOPE_SHORT[scope]}
                <ChevronDown size={12} strokeWidth={2} aria-hidden />
              </button>
            )}
            {menu === 'scope' && (
              <ul ref={scopeMenu.ref} id="assistant-scope" className={`${styles.menu} ${styles.scopeMenu}`} role="menu" aria-label="Qué puede leer" onKeyDown={scopeMenu.onKeyDown}>
                {ASSISTANT_SCOPES.map((s) => (
                  <li key={s} role="none">
                    <button
                      type="button"
                      role="menuitemradio"
                      tabIndex={-1}
                      aria-checked={scope === s}
                      aria-label={ASSISTANT_SCOPE_NAMES[s]}
                      aria-describedby={`assistant-scope-${s}`}
                      className={`${styles.menuItem} ${styles.scopeItem}`}
                      onClick={() => {
                        act({ do: 'scope', scope: s });
                        setMenu(null);
                      }}
                    >
                      <span>{ASSISTANT_SCOPE_NAMES[s]}</span>
                      <span id={`assistant-scope-${s}`} className={styles.scopeHint}>
                        {ASSISTANT_SCOPE_HINTS[s]}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {empty ? (
            <div className={styles.empty}>
              {view.note && (
                <p className={styles.muted} role="status">
                  {view.note}
                </p>
              )}
              <p className={styles.emptyTitle}>
                {view.readsNothing
                  ? 'Pregunta lo que quieras. No puede ver tus pestañas: pega lo que quieras que lea.'
                  : 'Pregunta sobre esta página, tus pestañas o cualquier cosa en la que estés trabajando.'}
              </p>
              <div className={styles.suggestions}>
                {prompts.map((p) => (
                  <button key={p.id} type="button" className={styles.suggestion} title={p.text} onClick={() => act({ do: 'send', text: p.text })}>
                    {p.name}
                  </button>
                ))}
                {(view.readsNothing
                  ? ['Explícalo de forma sencilla', 'Ayúdame a escribir una respuesta', '¿Qué debo saber antes de decidir?']
                  : ['Resume esta página', '¿Qué debo saber antes de decidir?', 'Compara con mis otras pestañas']
                ).map((s) => (
                  <button key={s} type="button" className={styles.suggestion} onClick={() => act({ do: 'send', text: s })}>
                    {s}
                  </button>
                ))}
              </div>
              {view.continueFrom && (
                <button type="button" className={styles.quiet} onClick={() => act({ do: 'continue' })}>
                  Continuar “{view.continueFrom.title}”
                </button>
              )}
            </div>
          ) : (
            <Timeline
              view={view}
              onLink={openLink}
              onEdit={(message) => {
                if (message.body.role !== 'user') return;
                setSeed({ text: message.body.text, n: seed.n + 1, thread: view.chat });
                if (message.body.images?.length) act({ do: 'reuseImages', messageId: message.id });
              }}
            />
          )}
          <Composer onLink={openLink} view={view} provider={provider} model={model} draftSeed={seed} platform={info.platform} />
        </>
      )}
    </motion.aside>
  );
}
