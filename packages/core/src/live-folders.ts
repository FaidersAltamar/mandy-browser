/**
 * Live folders (Zigzag's): a pinned folder that fills itself from a feed, or from a GitHub repository's open pull
 * requests and issues. Pure: main fetches, these read what came back and say what changes in the folder. New
 * pages go on top, nothing loads until opened, and the folder keeps at most LIVE_FOLDER_MAX of them.
 */
import { generateNKeysBetween } from 'fractional-indexing';
import { uuidv7 } from './ids';
import type { ChordId, FolderNode, NodeId, SidebarNode, State, TabNode } from './model';
import { children, nodeOf } from './nodes';
import type { Command } from './reducer';

declare const URL: new (url: string, base?: string) => { protocol: string; hostname: string; pathname: string; href: string };

export const LIVE_FOLDER_MAX = 30;
/** How often each live folder looks again. */
export const LIVE_FOLDER_EVERY_MS = 30 * 60_000;

export type LiveSource = { kind: 'feed'; url: string } | { kind: 'github'; owner: string; repo: string };

export interface LiveItem {
  url: string;
  title: string;
}

/** What a page's address makes a live folder of: a GitHub repository, or (once its feed is found) the site's feed. */
export function liveSourceOf(pageUrl: string): LiveSource | null {
  let u: InstanceType<typeof URL>;
  try {
    u = new URL(pageUrl);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.hostname === 'github.com') {
    const [owner, repo] = u.pathname.split('/').filter(Boolean);
    if (owner && repo && /^[\w.-]+$/.test(owner) && /^[\w.-]+$/.test(repo)) return { kind: 'github', owner, repo: repo.replace(/\.git$/, '') };
  }
  return { kind: 'feed', url: u.href };
}

export function liveSourceName(source: LiveSource): string {
  return source.kind === 'github' ? `${source.owner}/${source.repo}` : new URL(source.url).hostname.replace(/^www\./, '');
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function decode(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, name: string) => ENTITIES[name.toLowerCase()] ?? m)
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const tag = (xml: string, name: string) => new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i').exec(xml)?.[1];

/** Whether a response's text is a feed (RSS, Atom or RDF), not a page. */
export const isFeed = (text: string) => /<(rss|feed|rdf:RDF)[\s>]/i.test(text.slice(0, 2000));

/** A feed's title and items, newest first as feeds list them. */
export function parseFeed(xml: string, base: string): { title: string; items: LiveItem[] } {
  const items: LiveItem[] = [];
  const blocks = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) ?? [];
  for (const block of blocks) {
    const title = decode(tag(block, 'title') ?? '');
    let href = decode(tag(block, 'link') ?? '');
    if (!href) {
      const links = [...block.matchAll(/<link\b([^>]*)\/?>/gi)].map((m) => m[1] ?? '');
      const chosen = links.find((a) => !/rel=["'](?!alternate)/i.test(a)) ?? links[0];
      href = decode(/href=["']([^"']+)["']/i.exec(chosen ?? '')?.[1] ?? '');
    }
    if (!href) href = decode(tag(block, 'guid') ?? '');
    try {
      const url = new URL(href, base).href;
      if (/^https?:/i.test(url)) items.push({ url, title: title || url });
    } catch {
      // An item without an address it can open.
    }
  }
  const channel = xml.replace(/<(item|entry)[\s>][\s\S]*$/i, '');
  return { title: decode(tag(channel, 'title') ?? ''), items };
}

/** The feed a page names in its head (`<link rel="alternate" type="application/rss+xml">`), or null. */
export function feedLinkIn(html: string, base: string): string | null {
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const el = m[0];
    if (!/rel=["']?alternate/i.test(el) || !/type=["']?application\/(rss|atom)\+xml/i.test(el)) continue;
    const href = /href=["']([^"']+)["']/i.exec(el)?.[1];
    if (!href) continue;
    try {
      return new URL(decode(href), base).href;
    } catch {
      continue;
    }
  }
  return null;
}

/** GitHub's issues list (pull requests are among them): open ones, newest first. */
export function githubItems(json: unknown): LiveItem[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((x: unknown) => {
    const o = x as { html_url?: unknown; title?: unknown; number?: unknown; pull_request?: unknown };
    if (typeof o?.html_url !== 'string' || typeof o.title !== 'string') return [];
    return [{ url: o.html_url, title: `${o.pull_request ? 'PR' : 'Issue'} #${String(o.number)} · ${o.title}` }];
  });
}

/** A new live folder at the end of the chord's Pinned, with its first pages: one `import.add`. */
export function newLiveFolder(state: State, chordId: ChordId, title: string, items: readonly LiveItem[], now = Date.now()): { folderId: NodeId; command: Command } {
  const folderId = uuidv7(now);
  const last = children(state, chordId, 'pinned', null).at(-1)?.rank ?? null;
  const folder: FolderNode = {
    kind: 'folder',
    id: folderId,
    chordId,
    section: 'pinned',
    parentId: null,
    rank: generateNKeysBetween(last, null, 1)[0]!,
    title,
    collapsed: false,
    createdAt: now,
  };
  const kept = items.slice(0, LIVE_FOLDER_MAX);
  const ranks = generateNKeysBetween(null, null, kept.length);
  const tabs = kept.map((item, i) => liveTab(chordId, folderId, ranks[i]!, item, now + i));
  return { folderId, command: { t: 'import.add', importId: `live:${folderId}`, nodes: [folder, ...tabs] } };
}

/**
 * What a look found, against what the folder holds: the new pages to add on top, and the oldest to let go past
 * LIVE_FOLDER_MAX (never one that's open). Null when the folder is gone.
 */
export function refreshLiveFolder(
  state: State,
  folderId: NodeId,
  items: readonly LiveItem[],
  isOpen: (id: NodeId) => boolean,
  now = Date.now(),
): { add: Command | null; drop: NodeId[] } | null {
  const folder = nodeOf(state, folderId);
  if (folder?.kind !== 'folder') return null;
  const inside = children(state, folder.chordId, 'pinned', folderId).filter((n): n is TabNode => n.kind === 'tab');
  const have = new Set(inside.map((t) => t.pinnedUrl ?? t.url));
  const fresh = items.filter((i) => !have.has(i.url)).slice(0, LIVE_FOLDER_MAX);
  let add: Command | null = null;
  if (fresh.length) {
    const ranks = generateNKeysBetween(null, inside[0]?.rank ?? null, fresh.length);
    const nodes: SidebarNode[] = fresh.map((item, i) => liveTab(folder.chordId, folderId, ranks[i]!, item, now + i));
    add = { t: 'import.add', importId: `live:${folderId}`, nodes };
  }
  const over = inside.length + fresh.length - LIVE_FOLDER_MAX;
  const drop =
    over > 0
      ? inside
          .filter((t) => !isOpen(t.id))
          .slice(-over)
          .map((t) => t.id)
      : [];
  return { add, drop };
}

function liveTab(chordId: ChordId, parentId: NodeId, rank: string, item: LiveItem, now: number): TabNode {
  return {
    kind: 'tab',
    id: uuidv7(now),
    chordId,
    section: 'pinned',
    parentId,
    rank,
    url: item.url,
    title: item.title.slice(0, 300),
    pinnedUrl: item.url,
    customTitle: null,
    favicon: null,
    lastActiveAt: now,
    createdAt: now,
  };
}
