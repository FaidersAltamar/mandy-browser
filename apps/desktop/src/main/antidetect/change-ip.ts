/**
 * *Cambiar IP*: the address a proxy's seller gives to ask for another one. It has your key in it, so it's sealed
 * (sealed.ts), and Settings is told its host only. Each is for the one proxy it was typed for.
 */
import type { Session } from 'electron';
import type { ProfileId } from '@chord/core';
import { SealedTexts } from './sealed';

const ANSWER_MS = 30_000;
/** For the seller's network to give it. */
export const CHANGE_MS = 6000;

export const hostOfChange = (url: string | null | undefined): string | null => (url ? (URL.parse(url)?.host ?? null) : null);

export class ChangeUrls {
  private readonly urls: SealedTexts;

  constructor(file: string) {
    this.urls = new SealedTexts(file, 'the addresses to change IP');
  }

  for(profileId: ProfileId, address: string | null): string | null {
    const kept = this.urls.get(profileId);
    if (!kept || address === null) return null;
    const { address: its, url } = JSON.parse(kept) as { address: string; url: string };
    return its === address ? url : null;
  }

  set(profileId: ProfileId, address: string | null, url: string | null): void {
    this.urls.set(profileId, address && url ? JSON.stringify({ address, url }) : null);
  }

  keepOnly(profiles: ReadonlySet<ProfileId>): void {
    this.urls.keepOnly(profiles);
  }
}

/** Asked straight from this computer, as the seller's panel would be: the proxy is what's about to change. What went wrong, if anything. */
export async function askAnotherIp(session: Session, url: string): Promise<string | null> {
  try {
    const answer = await session.fetch(url, { signal: AbortSignal.timeout(ANSWER_MS), credentials: 'omit', cache: 'no-store' });
    await answer.body?.cancel();
    return answer.ok ? null : `Tu proveedor respondió con un error (${answer.status}). Algunos piden esperar unos minutos entre cambios.`;
  } catch {
    return 'Tu proveedor no respondió. Revisa la URL para cambiar la IP.';
  }
}
