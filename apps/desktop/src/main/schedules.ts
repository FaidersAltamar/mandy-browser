/**
 * Scheduled tasks (the home page's Tareas): a question for the assistant, about a page or not, asked on its own every
 * day at a time, or every few hours or minutes. Each run is one request with no chat (the assistant's oneShot, as
 * Effects asks), so whatever chat you have open is never touched; its answer waits on the home page, and macOS says
 * it's ready. Kept on this computer in the profile's folder, the newest RESULTS_MAX answers with them.
 */
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { uuidv7 } from '@chord/core';
import type { ScheduledResult, ScheduledTask, ScheduleEvery, SchedulesView } from '@chord/ipc';

const FILE = 'schedules.json';
const TICK_MS = 30_000;
const RESULTS_MAX = 50;
const TASKS_MAX = 50;
/** A run that's still going past this is let go of (the assistant's own wait ends it first). */
const RUN_MS = 5 * 60_000;
/** A watched page: how often it's read, and how much of it is kept to compare. */
export const WATCH_EVERY = { kind: 'minutes', n: 30 } satisfies ScheduleEvery;
const WATCH_LINES = 800;
const WATCH_LINE_MAX = 300;
/** The new lines a change shows. */
const WATCH_SHOWN = 8;
export const WATCH_PROMPT = 'Avisarme cuando cambie esta página';

export interface ScheduleRun {
  ok: boolean;
  text: string;
}

export interface SchedulesDeps {
  folder: string;
  /** Asks the assistant: the task's prompt, after reading its page if it has one. */
  run(task: ScheduledTask, signal: AbortSignal): Promise<ScheduleRun>;
  /** A watched page's text as it is now, read out of sight; or why it couldn't be. */
  read(task: ScheduledTask, signal: AbortSignal): Promise<{ title: string; text: string } | { error: string }>;
  /** Why tasks can't run now, or null. */
  blocked(): string | null;
  /** The chord a new task belongs to (the window's on screen). */
  chordNow(): string | null;
  changed(): void;
  /** A run ended: the system says so. */
  finished(task: ScheduledTask, result: ScheduledResult): void;
}

interface Saved {
  tasks: ScheduledTask[];
  results: ScheduledResult[];
  /** A watched page as it was last read, by task. */
  seenPages?: Record<string, { hash: string; lines: string[] }>;
}

/** A page's text as compared: its lines, trimmed, once each. */
export function linesOf(text: string): string[] {
  const out = new Set<string>();
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s+/g, ' ').trim().slice(0, WATCH_LINE_MAX);
    if (line.length > 1) out.add(line);
    if (out.size >= WATCH_LINES) break;
  }
  return [...out];
}

/** What changed between two reads, in words; null when nothing did. */
export function changeOf(before: readonly string[], after: readonly string[], title: string, url: string): string | null {
  const old = new Set(before);
  const now = new Set(after);
  const added = after.filter((l) => !old.has(l));
  const removed = before.filter((l) => !now.has(l)).length;
  if (!added.length && !removed) return null;
  const head = `**Cambió [${title.replace(/[[\]]/g, '') || url}](${url})**`;
  if (!added.length) return `${head}\n\nSe quitó contenido (${removed === 1 ? 'una línea' : `${removed} líneas`}).`;
  const shown = added.slice(0, WATCH_SHOWN).map((l) => `- ${l}`);
  const more = added.length > WATCH_SHOWN ? `\n\n…y ${added.length - WATCH_SHOWN} líneas nuevas más.` : '';
  return `${head}\n\nNuevo:\n${shown.join('\n')}${more}`;
}

/** When a task runs next, after `from`. */
export function nextRun(every: ScheduleEvery, from: number, last: number | null): number {
  if (every.kind === 'daily') {
    const [h, m] = every.at.split(':').map(Number) as [number, number];
    const at = new Date(from);
    at.setHours(h, m, 0, 0);
    if (at.getTime() <= from) at.setDate(at.getDate() + 1);
    return at.getTime();
  }
  const step = every.kind === 'hours' ? every.n * 3_600_000 : every.n * 60_000;
  return last === null ? from + step : Math.max(from, last + step);
}

export class Schedules {
  private data: Saved = { tasks: [], results: [] };
  private loaded: Promise<void> | null = null;
  private readonly running = new Map<string, AbortController>();
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(private readonly deps: SchedulesDeps) {}

  private get file(): string {
    return join(this.deps.folder, FILE);
  }

  load(): Promise<void> {
    this.loaded ??= (async () => {
      try {
        const saved = JSON.parse(await readFile(this.file, 'utf8')) as Partial<Saved>;
        this.data = {
          tasks: Array.isArray(saved.tasks) ? saved.tasks.slice(0, TASKS_MAX) : [],
          results: Array.isArray(saved.results) ? saved.results.slice(0, RESULTS_MAX) : [],
          seenPages: saved.seenPages && typeof saved.seenPages === 'object' ? saved.seenPages : {},
        };
      } catch {
        // None yet, or a damaged file: none.
      }
      // Missed while Mandy was closed: each runs once, at its next turn, not as many times as it was missed.
      const now = Date.now();
      for (const t of this.data.tasks)
        t.nextRunAt = t.enabled ? (t.nextRunAt !== null && t.nextRunAt < now ? now + TICK_MS : (t.nextRunAt ?? nextRun(t.every, now, t.lastRunAt))) : null;
    })();
    return this.loaded;
  }

  start(): void {
    if (this.timer) return;
    void this.load().then(() => this.tick());
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.timer.unref?.();
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    for (const c of this.running.values()) c.abort();
  }

  private tick(): void {
    const blocked = this.deps.blocked() !== null;
    const now = Date.now();
    for (const task of this.data.tasks)
      if (task.enabled && (task.watch || !blocked) && task.nextRunAt !== null && task.nextRunAt <= now && !this.running.has(task.id)) void this.runTask(task);
  }

  /** Watch a page (the page's *Notify me when this page changes*): its first read is what later ones are compared with. */
  async watch(input: { name: string; url: string; chordId: string | null }): Promise<'added' | 'exists' | 'full'> {
    await this.load();
    const url = normalUrl(input.url);
    if (!url) return 'full';
    const old = this.data.tasks.find((t) => t.watch && t.url === url);
    if (old) {
      if (!old.enabled) {
        old.enabled = true;
        old.nextRunAt = Date.now();
        await this.write();
        this.tick();
      }
      return 'exists';
    }
    if (this.data.tasks.length >= TASKS_MAX) return 'full';
    const now = Date.now();
    const task: ScheduledTask = {
      id: uuidv7(),
      name: input.name.slice(0, 80) || hostLabel(url),
      prompt: WATCH_PROMPT,
      url,
      every: { ...WATCH_EVERY },
      enabled: true,
      chordId: input.chordId,
      createdAt: now,
      lastRunAt: null,
      nextRunAt: now + WATCH_EVERY.n * 60_000,
      watch: true,
    };
    this.data.tasks.push(task);
    await this.write();
    void this.runTask(task);
    return 'added';
  }

  async view(): Promise<SchedulesView> {
    await this.load();
    return { tasks: this.data.tasks, results: this.data.results, running: [...this.running.keys()], blocked: this.deps.blocked() };
  }

  async save(input: { id: string | null; name: string; prompt: string; url: string | null; every: ScheduleEvery; enabled: boolean }): Promise<void> {
    await this.load();
    const url = input.url?.trim() ? normalUrl(input.url.trim()) : null;
    const now = Date.now();
    const old = input.id ? this.data.tasks.find((t) => t.id === input.id) : undefined;
    if (old) {
      Object.assign(old, { name: input.name, prompt: input.prompt, url, every: input.every, enabled: input.enabled });
      old.nextRunAt = old.enabled ? nextRun(old.every, now, old.lastRunAt) : null;
    } else {
      if (this.data.tasks.length >= TASKS_MAX) return;
      this.data.tasks.push({
        id: uuidv7(),
        name: input.name,
        prompt: input.prompt,
        url,
        every: input.every,
        enabled: input.enabled,
        chordId: this.deps.chordNow(),
        createdAt: now,
        lastRunAt: null,
        nextRunAt: input.enabled ? nextRun(input.every, now, null) : null,
      });
    }
    await this.write();
  }

  async remove(id: string): Promise<void> {
    await this.load();
    this.running.get(id)?.abort();
    this.data.tasks = this.data.tasks.filter((t) => t.id !== id);
    if (this.data.seenPages) delete this.data.seenPages[id];
    await this.write();
  }

  async runNow(id: string): Promise<void> {
    await this.load();
    const task = this.data.tasks.find((t) => t.id === id);
    if (task && !this.running.has(id) && (task.watch || !this.deps.blocked())) void this.runTask(task);
  }

  /** Results read on the home page (null: all of them). */
  async seen(id: string | null): Promise<void> {
    await this.load();
    let changed = false;
    for (const r of this.data.results)
      if ((id === null || r.id === id) && !r.seen) {
        r.seen = true;
        changed = true;
      }
    if (changed) await this.write();
  }

  async dismiss(id: string): Promise<void> {
    await this.load();
    this.data.results = this.data.results.filter((r) => r.id !== id);
    await this.write();
  }

  private async runTask(task: ScheduledTask): Promise<void> {
    const controller = new AbortController();
    this.running.set(task.id, controller);
    const timer = setTimeout(() => controller.abort(), RUN_MS);
    this.deps.changed();
    let outcome: ScheduleRun | null;
    try {
      outcome = task.watch ? await this.compare(task, controller.signal) : await this.deps.run(task, controller.signal);
    } catch (error) {
      outcome = { ok: false, text: error instanceof Error ? error.message : 'No se pudo ejecutar la tarea.' };
    } finally {
      clearTimeout(timer);
      this.running.delete(task.id);
    }
    // Deleted while it ran: its answer goes with it.
    if (!this.data.tasks.includes(task)) return this.deps.changed();
    const now = Date.now();
    task.lastRunAt = now;
    task.nextRunAt = task.enabled ? nextRun(task.every, now, now) : null;
    if (!outcome) return this.write();
    const result: ScheduledResult = { id: uuidv7(), taskId: task.id, name: task.name, at: now, ok: outcome.ok, text: outcome.text.slice(0, 20_000), seen: false };
    this.data.results = [result, ...this.data.results].slice(0, RESULTS_MAX);
    await this.write();
    this.deps.finished(task, result);
  }

  /** A watched page read again: what changed since the last read, or null when nothing did (or it's the first). */
  private async compare(task: ScheduledTask, signal: AbortSignal): Promise<ScheduleRun | null> {
    if (!task.url) return { ok: false, text: 'Esta tarea no tiene página.' };
    const read = await this.deps.read(task, signal);
    if ('error' in read) return signal.aborted ? null : { ok: false, text: `No se pudo leer la página: ${read.error}` };
    const lines = linesOf(read.text);
    if (!lines.length) return null;
    const hash = createHash('sha256').update(lines.join('\n')).digest('hex');
    const pages = (this.data.seenPages ??= {});
    const before = pages[task.id];
    pages[task.id] = { hash, lines };
    if (!before || before.hash === hash) return null;
    const change = changeOf(before.lines, lines, read.title, task.url);
    return change ? { ok: true, text: change } : null;
  }

  private async write(): Promise<void> {
    await writeFile(this.file, JSON.stringify(this.data), { mode: 0o600 }).catch(() => undefined);
    this.deps.changed();
  }
}

function hostLabel(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

/** An address as typed: `ejemplo.com` is `https://ejemplo.com/`. Only http and https. */
function normalUrl(text: string): string | null {
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
    return /^https?:$/.test(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}
