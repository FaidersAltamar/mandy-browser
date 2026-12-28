/**
 * The key each antidetect profile's 2FA codes are made from. Kept as its proxy's sign-in is (proxy-logins.ts): sealed
 * with the system's keychain, in main only. Settings and the menus are given codes, never the key. Where there's no
 * keychain, none is kept.
 */
import { safeStorage } from 'electron';
import { readFileSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { ProfileId } from '@chord/core';
import { readTwoFactor, twoFactorCode, type TwoFactorKey } from './two-factor';

export class TwoFactorKeys {
  private readonly sealed = new Map<ProfileId, string>();
  private writing: Promise<void> = Promise.resolve();

  constructor(private readonly file: string) {
    try {
      for (const [profileId, value] of Object.entries(JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>)) if (typeof value === 'string') this.sealed.set(profileId, value);
    } catch {
      // None yet.
    }
  }

  has(profileId: ProfileId): boolean {
    return this.sealed.has(profileId);
  }

  /** What went wrong, if anything. Null: the profile has no codes any more. */
  set(profileId: ProfileId, text: string | null): string | null {
    if (text === null) {
      if (this.sealed.delete(profileId)) this.save();
      return null;
    }
    const key = readTwoFactor(text);
    if (!key) return 'Esa clave no es válida. Pega la clave secreta que da el sitio, o la dirección otpauth:// de su código QR.';
    if (!safeStorage.isEncryptionAvailable()) return 'Este sistema no tiene un llavero donde guardarla cifrada.';
    this.sealed.set(profileId, safeStorage.encryptString(JSON.stringify(key)).toString('base64'));
    this.save();
    return null;
  }

  /** The code now, and when the next one comes. Null: it has no key, or its key can't be opened. */
  async code(profileId: ProfileId): Promise<{ code: string; until: number } | null> {
    const sealed = this.sealed.get(profileId);
    if (!sealed) return null;
    try {
      return await twoFactorCode(JSON.parse(safeStorage.decryptString(Buffer.from(sealed, 'base64'))) as TwoFactorKey, Date.now());
    } catch {
      return null;
    }
  }

  /** Those of profiles that are gone for good. */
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
      .catch((error: unknown) => console.error('Antidetect: the 2FA keys couldn’t be saved:', (error as NodeJS.ErrnoException).code));
  }
}
