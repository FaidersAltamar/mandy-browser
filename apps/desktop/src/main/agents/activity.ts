/**
 * What outside agents did in Mandy (the home page's Actividad): each burst of an agent's work is a session, from its
 * first call until it's been quiet a while or its connection ends, with every step and a small picture of the tab after
 * the ones that act. Kept on this computer only, in the profile's folder, the newest SESSIONS_MAX; nothing is sent.
 *
 * Only an agent's steps are seen here, never your tabs: a picture is taken of the tab the step was on (its own, or one
 * you shared), and never of a site you keep private.
 */
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { hostOf, isNeverReadable, nodeOf, uuidv7, type NodeId, type State } from '@chord/core';
import type { AgentActivitySession, AgentActivityStatus, AgentActivityStep, AgentActivitySummary } from '@chord/ipc';
import type { WebContents } from 'electron';
import { pixelSize } from '../pixel-size';

/** Quiet this long, and an agent's next call starts a new session. */
const QUIET_MS = 5 * 60_000;
/** Live until this long after its last step. */
const LIVE_MS = 2 * 60_000;
const SESSIONS_MAX = 200;
const STEPS_MAX = 600;
/** A picture at most this often in a session, and this wide. */
const SHOT_EVERY_MS = 1_500;
const SHOT_WIDTH = 640;
const SHOT_QUALITY = 62;
/** Written this long after its last change. */
const SAVE_MS = 1_000;
/** Steps the lists show of each session. */
const TRAIL = 4;

/** Steps that change a page: the ones whose picture is worth taking. */
const ACTS = new Set(['click', 'type', 'press_key', 'select_option', 'hover', 'navigate', 'back', 'open_tab', 'batch', 'propose_fill']);

const LABELS: Record<string, string> = {
  snapshot: 'Leyó la página',
  read_tab: 'Leyó la página',
  read_selection: 'Leyó lo seleccionado',
  read_form: 'Leyó un formulario',
  list_tabs: 'Miró las pestañas',
  tab_screenshot: 'Tomó una captura',
  search_history: 'Buscó en el historial',
  search_archive: 'Buscó en el archivo',
  click: 'Hizo clic',
  type: 'Escribió',
  press_key: 'Presionó una tecla',
  select_option: 'Eligió una opción',
  hover: 'Pasó el puntero',
  navigate: 'Fue a otra página',
  back: 'Volvió atrás',
  wait_for: 'Esperó en la página',
  open_tab: 'Abrió una pestaña',
  close_tab: 'Cerró una pestaña',
  batch: 'Hizo varios pasos',
  propose_fill: 'Propuso rellenar un formulario',
  page_diagnostics: 'Revisó la página',
  chord: 'Revisó su espacio',
};

export interface AgentActivityDeps {
  folder: string;
  state(): State;
  page(nodeId: NodeId): WebContents | null;
  neverSites(): readonly string[];
  /** The lists changed: pages showing them ask again. */
  changed(): void;
}

interface Live {
  session: AgentActivitySession;
  agentId: string;
  stop: () => void;
  tab: NodeId | null;
  lastShot: number;
  quiet?: ReturnType<typeof setTimeout>;
}

const host = (url: string): string | null => {
  const full = hostOf(url);
  return full?.startsWith('www.') ? full.slice(4) : full;
};

export class AgentActivity {
  private readonly sessions = new Map<string, AgentActivitySession>();
  /** The session each agent (its ControlAgent's id) is in now. */
  private readonly live = new Map<string, Live>();
  private readonly dirty = new Set<string>();
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private changeTimer: ReturnType<typeof setTimeout> | undefined;
  private loaded: Promise<void> | null = null;

  constructor(private readonly deps: AgentActivityDeps) {}

  private get dir(): string {
    return join(this.deps.folder, 'sessions');
  }

  private shotDir(id: string): string {
    return join(this.deps.folder, 'shots', id);
  }

  /** The sessions kept from before, read once, the first time anything asks. */
  load(): Promise<void> {
    this.loaded ??= (async () => {
      const names = await readdir(this.dir).catch(() => [] as string[]);
      for (const name of names) {
        if (!name.endsWith('.json')) continue;
        try {
          const session = JSON.parse(await readFile(join(this.dir, name), 'utf8')) as AgentActivitySession;
          if (typeof session.id !== 'string' || !Array.isArray(session.steps)) continue;
          // One that was live as Mandy quit ended then.
          if (session.status === 'live') session.status = 'done';
          session.endedAt ??= session.lastAt;
          this.sessions.set(session.id, session);
        } catch {
          // A damaged file: left out.
        }
      }
      await this.prune();
    })();
    return this.loaded;
  }

  /** A step an agent took: in its session now, or a new one when it's been quiet. */
  step(agentId: string, agentName: string, stop: () => void, step: { tool: string; nodeId: NodeId | null; ok: boolean; startedAt: number }): void {
    void this.load().then(() => this.record(agentId, agentName, stop, step));
  }

  private record(agentId: string, agentName: string, stop: () => void, step: { tool: string; nodeId: NodeId | null; ok: boolean; startedAt: number }): void {
    const now = Date.now();
    let live = this.live.get(agentId);
    if (!live || now - live.session.lastAt > QUIET_MS) {
      if (live) this.end(agentId);
      const session: AgentActivitySession = { id: uuidv7(), agent: agentName, startedAt: step.startedAt, lastAt: now, endedAt: null, status: 'live', steps: [], sites: [] };
      this.sessions.set(session.id, session);
      live = { session, agentId, stop, tab: null, lastShot: 0 };
      this.live.set(agentId, live);
      void this.prune();
    }
    const { session } = live;
    const node = step.nodeId ? nodeOf(this.deps.state(), step.nodeId) : undefined;
    const url = node?.kind === 'tab' ? node.url : '';
    const kept = url && isNeverReadable(url, this.deps.neverSites());
    const site = kept ? null : host(url);
    const title = kept || node?.kind !== 'tab' ? null : node.title || null;
    const entry: AgentActivityStep = {
      tool: step.tool,
      label: this.labelOf(step.tool, site),
      site,
      title,
      at: now,
      ms: Math.max(0, now - step.startedAt),
      ok: step.ok,
      shot: null,
    };
    if (session.steps.length < STEPS_MAX) session.steps.push(entry);
    if (site && !session.sites.includes(site)) session.sites.push(site);
    session.lastAt = now;
    session.status = 'live';
    if (node?.kind === 'tab') live.tab = node.id;
    if (step.ok && site && step.nodeId && ACTS.has(step.tool) && now - live.lastShot >= SHOT_EVERY_MS) {
      live.lastShot = now;
      void this.picture(session, entry, step.nodeId);
    }
    clearTimeout(live.quiet);
    live.quiet = setTimeout(() => this.settle(agentId), LIVE_MS);
    live.quiet.unref?.();
    this.touch(session.id);
  }

  private labelOf(tool: string, site: string | null): string {
    if ((tool === 'open_tab' || tool === 'navigate') && site) return `${tool === 'open_tab' ? 'Abrió' : 'Fue a'} ${site}`;
    return LABELS[tool] ?? tool.replaceAll('_', ' ');
  }

  /** The tab after the step, small: what it looked like when the agent was done with it. */
  private async picture(session: AgentActivitySession, step: AgentActivityStep, nodeId: NodeId): Promise<void> {
    const contents = this.deps.page(nodeId);
    if (!contents || contents.isDestroyed()) return;
    try {
      const image = await contents.capturePage();
      if (image.isEmpty()) return;
      const n = session.steps.indexOf(step);
      if (n < 0) return;
      await mkdir(this.shotDir(session.id), { recursive: true });
      const small = pixelSize(image).width > SHOT_WIDTH ? image.resize({ width: SHOT_WIDTH }) : image;
      await writeFile(join(this.shotDir(session.id), `${n}.jpg`), small.toJPEG(SHOT_QUALITY));
      step.shot = n;
      this.touch(session.id);
    } catch {
      // The tab closed or couldn't be drawn: no picture for that step.
    }
  }

  /** Quiet since its last step: no longer live, though its connection may call again (a new session, after QUIET_MS). */
  private settle(agentId: string): void {
    const live = this.live.get(agentId);
    if (!live) return;
    live.session.status = this.outcome(live.session);
    live.session.endedAt = live.session.lastAt;
    this.touch(live.session.id);
  }

  /** The agent's connection ended. */
  end(agentId: string): void {
    const live = this.live.get(agentId);
    if (!live) return;
    clearTimeout(live.quiet);
    this.live.delete(agentId);
    live.session.status = this.outcome(live.session);
    live.session.endedAt = live.session.lastAt;
    this.touch(live.session.id);
  }

  /** Failed when its last steps were all refused or went wrong. */
  private outcome(session: AgentActivitySession): AgentActivityStatus {
    const last = session.steps.slice(-3);
    return last.length > 0 && last.every((s) => !s.ok) ? 'failed' : 'done';
  }

  private liveOf(id: string): Live | undefined {
    for (const live of this.live.values()) if (live.session.id === id) return live;
    return undefined;
  }

  async list(query: string, status: 'all' | AgentActivityStatus, limit: number): Promise<AgentActivitySummary[]> {
    await this.load();
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return [...this.sessions.values()]
      .filter((s) => status === 'all' || s.status === status)
      .filter((s) => words.every((w) => s.agent.toLowerCase().includes(w) || s.sites.some((site) => site.includes(w)) || s.steps.some((st) => st.title?.toLowerCase().includes(w))))
      .sort((a, b) => (a.status === 'live' ? 0 : 1) - (b.status === 'live' ? 0 : 1) || b.lastAt - a.lastAt)
      .slice(0, limit)
      .map((s) => this.summary(s));
  }

  private summary(s: AgentActivitySession): AgentActivitySummary {
    const last = s.steps.at(-1);
    const shot = s.steps.findLast((st) => st.shot !== null)?.shot ?? null;
    const live = s.status === 'live' ? this.liveOf(s.id) : undefined;
    return {
      id: s.id,
      agent: s.agent,
      startedAt: s.startedAt,
      lastAt: s.lastAt,
      endedAt: s.endedAt,
      status: s.status,
      sites: s.sites,
      count: s.steps.length,
      trail: s.steps.slice(-TRAIL).map((st) => st.label),
      lastTitle: s.steps.findLast((st) => st.title)?.title ?? null,
      lastSite: last?.site ?? s.sites.at(-1) ?? null,
      shot,
      tab: live?.tab && nodeOf(this.deps.state(), live.tab)?.kind === 'tab' ? live.tab : null,
    };
  }

  async get(id: string): Promise<AgentActivitySession | null> {
    await this.load();
    return this.sessions.get(id) ?? null;
  }

  /** A step's picture, as a data URL. */
  async shot(id: string, n: number): Promise<string | null> {
    if (!this.sessions.has(id)) return null;
    try {
      const bytes = await readFile(join(this.shotDir(id), `${n}.jpg`));
      return `data:image/jpeg;base64,${bytes.toString('base64')}`;
    } catch {
      return null;
    }
  }

  /** The tab a live session is in now. */
  tabOf(id: string): NodeId | null {
    return this.liveOf(id)?.tab ?? null;
  }

  stop(id: string): void {
    this.liveOf(id)?.stop();
  }

  async remove(id: string): Promise<void> {
    await this.load();
    const live = this.liveOf(id);
    if (live) {
      clearTimeout(live.quiet);
      this.live.delete(live.agentId);
    }
    this.sessions.delete(id);
    this.dirty.delete(id);
    await Promise.all([rm(join(this.dir, `${id}.json`), { force: true }), rm(this.shotDir(id), { recursive: true, force: true })]).catch(() => undefined);
    this.notify();
  }

  async clear(): Promise<void> {
    await this.load();
    for (const live of this.live.values()) clearTimeout(live.quiet);
    this.live.clear();
    this.sessions.clear();
    this.dirty.clear();
    await rm(this.deps.folder, { recursive: true, force: true }).catch(() => undefined);
    this.notify();
  }

  /** Only the newest SESSIONS_MAX are kept, their pictures with them. */
  private async prune(): Promise<void> {
    const old = [...this.sessions.values()].sort((a, b) => b.lastAt - a.lastAt).slice(SESSIONS_MAX);
    for (const s of old) {
      this.sessions.delete(s.id);
      await Promise.all([rm(join(this.dir, `${s.id}.json`), { force: true }), rm(this.shotDir(s.id), { recursive: true, force: true })]).catch(() => undefined);
    }
  }

  private touch(id: string): void {
    this.dirty.add(id);
    if (!this.saveTimer) {
      this.saveTimer = setTimeout(() => void this.save(), SAVE_MS);
      this.saveTimer.unref?.();
    }
    this.notify();
  }

  private notify(): void {
    if (this.changeTimer) return;
    this.changeTimer = setTimeout(() => {
      this.changeTimer = undefined;
      this.deps.changed();
    }, 300);
    this.changeTimer.unref?.();
  }

  /** What changed, to disk (also as Mandy quits). */
  async save(): Promise<void> {
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    const ids = [...this.dirty];
    this.dirty.clear();
    if (ids.length === 0) return;
    await mkdir(this.dir, { recursive: true }).catch(() => undefined);
    for (const id of ids) {
      const session = this.sessions.get(id);
      if (session) await writeFile(join(this.dir, `${id}.json`), JSON.stringify(session), { mode: 0o600 }).catch(() => undefined);
    }
  }
}
