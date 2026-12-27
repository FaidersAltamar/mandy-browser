/**
 * Live folders (core/live-folders.ts): which pinned folders are live, and from what, kept in the profile
 * (live-folders.json, this computer's only). Every 30 minutes each looks again, without cookies or sign-ins, and new
 * pages land on top. A folder you delete stops being live.
 */
import { readFile, writeFile } from 'node:fs/promises';
import {
  feedLinkIn,
  githubItems,
  isFeed,
  LIVE_FOLDER_EVERY_MS,
  liveSourceName,
  liveSourceOf,
  newLiveFolder,
  nodeOf,
  parseFeed,
  refreshLiveFolder,
  type ChordId,
  type Command,
  type LiveItem,
  type LiveSource,
  type NodeId,
  type State,
} from '@chord/core';

const FETCH_MS = 20_000;
const MAX_BYTES = 3_000_000;

export interface LiveFolderDeps {
  file: string;
  state(): State;
  dispatch(command: Command): void;
  /** A tab whose page is open: never let go to make room. */
  isOpen(nodeId: NodeId): boolean;
}

type Saved = Record<NodeId, LiveSource>;

async function fetchText(url: string, accept: string): Promise<{ text: string; url: string }> {
  const response = await fetch(url, { headers: { accept, 'user-agent': 'Mandy live folders' }, credentials: 'omit', redirect: 'follow', signal: AbortSignal.timeout(FETCH_MS) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const text = await response.text();
  return { text: text.slice(0, MAX_BYTES), url: response.url || url };
}

/** What a source holds now: its name and pages. A site's page is read for its feed first. */
export async function readSource(source: LiveSource): Promise<{ title: string; items: LiveItem[]; source: LiveSource }> {
  if (source.kind === 'github') {
    const { text } = await fetchText(`https://api.github.com/repos/${source.owner}/${source.repo}/issues?state=open&per_page=30&sort=created`, 'application/vnd.github+json');
    return { title: `GitHub · ${source.owner}/${source.repo}`, items: githubItems(JSON.parse(text)), source };
  }
  let got = await fetchText(source.url, 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/html;q=0.8');
  let feedUrl = got.url;
  if (!isFeed(got.text)) {
    const link = feedLinkIn(got.text, got.url);
    if (!link) throw new Error('no-feed');
    got = await fetchText(link, 'application/rss+xml, application/atom+xml, application/xml');
    feedUrl = got.url;
    if (!isFeed(got.text)) throw new Error('no-feed');
  }
  const feed = parseFeed(got.text, feedUrl);
  return { title: feed.title || liveSourceName(source), items: feed.items, source: { kind: 'feed', url: feedUrl } };
}

export class LiveFolders {
  private saved: Saved = {};
  private timer: ReturnType<typeof setInterval> | undefined;
  private loaded: Promise<void>;

  constructor(private readonly deps: LiveFolderDeps) {
    this.loaded = readFile(deps.file, 'utf8')
      .then((text) => {
        const data: unknown = JSON.parse(text);
        if (data && typeof data === 'object') this.saved = data as Saved;
      })
      .catch(() => undefined);
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.refreshAll(), LIVE_FOLDER_EVERY_MS);
    void this.loaded.then(() => setTimeout(() => void this.refreshAll(), 60_000));
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  /** A live folder from a page: its feed, or its GitHub repository. Returns its name, or why not. */
  async create(chordId: ChordId, pageUrl: string): Promise<{ ok: true; title: string; count: number } | { ok: false; reason: 'not-web' | 'no-feed' | 'failed' }> {
    const source = liveSourceOf(pageUrl);
    if (!source) return { ok: false, reason: 'not-web' };
    let read;
    try {
      read = await readSource(source);
    } catch (error) {
      return { ok: false, reason: (error as Error).message === 'no-feed' ? 'no-feed' : 'failed' };
    }
    await this.loaded;
    const { folderId, command } = newLiveFolder(this.deps.state(), chordId, `📡 ${read.title}`.slice(0, 120), read.items);
    this.deps.dispatch(command);
    this.saved[folderId] = read.source;
    await this.save();
    return { ok: true, title: read.title, count: Math.min(read.items.length, 30) };
  }

  isLive(folderId: NodeId): boolean {
    return folderId in this.saved;
  }

  async refreshAll(): Promise<void> {
    await this.loaded;
    let changed = false;
    for (const [folderId, source] of Object.entries(this.saved)) {
      if (nodeOf(this.deps.state(), folderId)?.kind !== 'folder') {
        delete this.saved[folderId];
        changed = true;
        continue;
      }
      try {
        const read = await readSource(source);
        const plan = refreshLiveFolder(this.deps.state(), folderId, read.items, (id) => this.deps.isOpen(id));
        if (!plan) continue;
        if (plan.add) this.deps.dispatch(plan.add);
        if (plan.drop.length) {
          for (const nodeId of plan.drop) this.deps.dispatch({ t: 'tab.unpin', nodeId });
          this.deps.dispatch({ t: 'tab.archive', nodeIds: plan.drop, reason: 'auto' });
        }
      } catch {
        // Offline, or the site's down: the next look tries again.
      }
    }
    if (changed) await this.save();
  }

  private async save(): Promise<void> {
    await writeFile(this.deps.file, JSON.stringify(this.saved), { encoding: 'utf8', mode: 0o600 }).catch(() => undefined);
  }
}
