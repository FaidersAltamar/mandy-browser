/**
 * Each antidetect session's place, as last asked. A page waits for the first answer (page-gate.ts), so its clock and its
 * languages are right from its first script; never for a later one, asked in the background when the last is old, as some
 * proxies change address. A proxy that's changed is a new place, waited for again.
 */
import type { Session } from 'electron';
import type { Place } from '@chord/core';

export const PLACE_WAIT_MS = 12_000;
export const PLACE_AGE_MS = 10 * 60_000;

interface Kept {
  proxy: string;
  place: Place | null;
  problem: string | null;
  at: number;
  /** While a page has to wait. */
  waiting: Promise<void> | null;
  asking: Promise<Place | null> | null;
}

export interface PlacesDeps<S> {
  /** The session's proxy, as a text that changes with it. */
  proxyOf(session: S): string;
  /** Asks, through the session's proxy; null when it goes straight out, or it can't be told. */
  ask(session: S): Promise<Place | null>;
  now?(): number;
}

export class Places<S extends object = Session> {
  private readonly kept = new WeakMap<S, Kept>();

  constructor(private readonly deps: PlacesDeps<S>) {}

  private now(): number {
    return this.deps.now?.() ?? Date.now();
  }

  private entry(session: S): Kept {
    const proxy = this.deps.proxyOf(session);
    const was = this.kept.get(session);
    if (was?.proxy === proxy) return was;
    const kept: Kept = { proxy, place: null, problem: null, at: 0, waiting: null, asking: null };
    this.kept.set(session, kept);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<void>((resolve) => (timer = setTimeout(resolve, PLACE_WAIT_MS)));
    kept.waiting = Promise.race([this.refresh(session, kept).then(() => undefined), late]).then(() => {
      clearTimeout(timer);
      kept.waiting = null;
    });
    return kept;
  }

  private refresh(session: S, kept: Kept): Promise<Place | null> {
    kept.asking ??= this.deps
      .ask(session)
      .then(
        (place) => [place, null] as const,
        (error: unknown) => [null, error instanceof Error ? error.message : String(error)] as const,
      )
      .then(([place, problem]) => {
        kept.at = this.now();
        kept.problem = problem;
        // One that couldn't be told again is still the last one known.
        if (place) kept.place = place;
        kept.asking = null;
        return place;
      });
    return kept.asking;
  }

  /** What a page of this session waits for first; null once it's known, or known not to be. Never rejects. */
  ready(session: S): Promise<void> | null {
    const kept = this.entry(session);
    if (!kept.waiting && !kept.asking && this.now() - kept.at > PLACE_AGE_MS) void this.refresh(session, kept);
    return kept.waiting;
  }

  /** As known now, without asking. */
  last(session: S): Place | null {
    return this.known(session)?.place ?? null;
  }

  /** Why the last time it was asked it couldn't be told. */
  problem(session: S): string | null {
    return this.known(session)?.problem ?? null;
  }

  private known(session: S): Kept | null {
    const kept = this.kept.get(session);
    return kept?.proxy === this.deps.proxyOf(session) ? kept : null;
  }

  /** Asked again now (Settings' *Comprobar*). */
  async check(session: S): Promise<void> {
    await this.refresh(session, this.entry(session));
  }

  /** Its proxy's sign-in changed: the same proxy may now answer, or give another address. */
  forget(session: S): void {
    this.kept.delete(session);
  }
}
