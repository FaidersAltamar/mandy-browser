/** Texts by profile, sealed with the system's keychain on disk and in main only. Where there's no keychain, none is kept. */
import { safeStorage } from 'electron';
import { readFileSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { ProfileId } from '@chord/core';

export class SealedTexts {
  private readonly sealed = new Map<ProfileId, string>();
  private writing: Promise<void> = Promise.resolve();

  /** `what`: how a failure to save it is named. */
  constructor(
    private readonly file: string,
    private readonly what: string,
  ) {
    try {
      for (const [profileId, value] of Object.entries(JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>)) if (typeof value === 'string') this.sealed.set(profileId, value);
    } catch {
      // None yet.
    }
  }

  has(profileId: ProfileId): boolean {
    return this.sealed.has(profileId);
  }

  /** Null when there's none, or it can't be opened. */
  get(profileId: ProfileId): string | null {
    const sealed = this.sealed.get(profileId);
    if (!sealed) return null;
    try {
      return safeStorage.decryptString(Buffer.from(sealed, 'base64'));
    } catch {
      return null;
    }
  }

  /** Whether it could be: there may be no keychain. */
  set(profileId: ProfileId, text: string | null): boolean {
    if (text === null) {
      if (this.sealed.delete(profileId)) this.save();
      return true;
    }
    if (!safeStorage.isEncryptionAvailable()) return false;
    this.sealed.set(profileId, safeStorage.encryptString(text).toString('base64'));
    this.save();
    return true;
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
      .catch((error: unknown) => console.error(`Antidetect: ${this.what} couldn’t be saved:`, (error as NodeJS.ErrnoException).code));
  }
}
