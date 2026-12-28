/**
 * The user and password of each antidetect space's own proxy. Mandy keeps no other proxy's (http-auth.ts asks for it over
 * the page); here there can be dozens, one a space, so each is kept sealed with the system's keychain (Electron's
 * safeStorage), in main only: Settings is told the user, never the password. Where there's no keychain they last until
 * you quit. Each is for the one proxy it was typed for: another address is never sent it. A space's last few are kept, so
 * Undo of a change of proxy can sign in to the one before.
 */
import { safeStorage } from 'electron';
import { readFileSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { ProfileId, ProxyLogin, ProxySettings } from '@chord/core';

type Kept = ProxyLogin & { address: string };
const KEPT_EACH = 3;
/** As Chromium names it: an IPv6 host has no brackets there. */
const plain = (address: string) => address.replace(/[[\]]/g, '');

/** Whom a login is for: "proxy.example:8080". Only a server that's named can have one. */
export const addressOf = (proxy: ProxySettings | null | undefined): string | null => (proxy?.mode === 'server' ? `${proxy.server.host}:${proxy.server.port}` : null);

export class ProxyLogins {
  /** Sealed, by profile, as on disk. */
  private readonly sealed = new Map<ProfileId, string>();
  /** Opened this run, or never saved. */
  private readonly open = new Map<ProfileId, Kept[]>();
  private writing: Promise<void> = Promise.resolve();

  constructor(private readonly file: string) {
    try {
      for (const [profileId, value] of Object.entries(JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>)) if (typeof value === 'string') this.sealed.set(profileId, value);
    } catch {
      // None yet.
    }
  }

  /** Newest first. */
  private kept(profileId: ProfileId): Kept[] {
    const open = this.open.get(profileId);
    if (open) return open;
    const sealed = this.sealed.get(profileId);
    if (!sealed) return [];
    try {
      const kept = JSON.parse(safeStorage.decryptString(Buffer.from(sealed, 'base64'))) as Kept[];
      this.open.set(profileId, kept);
      return kept;
    } catch {
      return [];
    }
  }

  /** The space's login, if it's for this proxy. */
  for(profileId: ProfileId, address: string | null): ProxyLogin | null {
    const kept = address === null ? undefined : this.kept(profileId).find((k) => plain(k.address) === plain(address));
    return kept ? { username: kept.username, password: kept.password } : null;
  }

  /** The space's login for this proxy; null, none. */
  set(profileId: ProfileId, address: string, login: ProxyLogin | null): void {
    const others = this.kept(profileId).filter((k) => plain(k.address) !== plain(address));
    const kept = login ? [{ ...login, address }, ...others].slice(0, KEPT_EACH) : others;
    this.open.delete(profileId);
    this.sealed.delete(profileId);
    if (kept.length > 0) {
      this.open.set(profileId, kept);
      if (safeStorage.isEncryptionAvailable()) this.sealed.set(profileId, safeStorage.encryptString(JSON.stringify(kept)).toString('base64'));
    }
    this.save();
  }

  /** Those of spaces that are gone for good. */
  keepOnly(profiles: ReadonlySet<ProfileId>): void {
    const gone = [...this.sealed.keys()].filter((profileId) => !profiles.has(profileId));
    for (const profileId of gone) this.sealed.delete(profileId);
    if (gone.length > 0) this.save();
  }

  private save(): void {
    const text = JSON.stringify(Object.fromEntries(this.sealed));
    this.writing = this.writing
      .then(async () => {
        await mkdir(dirname(this.file), { recursive: true });
        await writeFile(`${this.file}.tmp`, text, { mode: 0o600 });
        await rename(`${this.file}.tmp`, this.file);
      })
      .catch((error: unknown) => console.error('Antidetect: the proxies’ sign-ins couldn’t be saved:', (error as NodeJS.ErrnoException).code));
  }
}
