/**
 * The proxies you keep by name (*Gestionar proxies*), to give to any profile. The whole list is sealed with the system's
 * keychain, since most have a password; where there's none it lasts until you quit. A profile keeps its own copy
 * (proxy-logins.ts), so forgetting one here leaves the profiles that go out by it as they are.
 */
import { safeStorage } from 'electron';
import { readFileSync, renameSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { ProxyLogin, ProxySettings } from '@chord/core';

export interface BookedProxy {
  id: string;
  name: string;
  proxy: Extract<ProxySettings, { mode: 'server' }>;
  login: ProxyLogin | null;
  /** Where its IP is changed (change-ip.ts). */
  changeUrl?: string | null;
}

export class ProxyBook {
  private list: BookedProxy[] | null = null;
  private writing: Promise<void> = Promise.resolve();

  constructor(private readonly file: string) {}

  /** Opened when first asked for: the keychain may ask you. */
  all(): readonly BookedProxy[] {
    if (this.list) return this.list;
    try {
      this.list = JSON.parse(safeStorage.decryptString(readFileSync(this.file))) as BookedProxy[];
    } catch (error) {
      this.list = [];
      // There, and not opened (another keychain, say): put aside, never written over.
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') renameSync(this.file, `${this.file}.unread`);
    }
    return this.list;
  }

  put(changed: readonly BookedProxy[]): void {
    const ids = new Map(changed.map((p) => [p.id, p]));
    const had = this.all();
    this.list = [...had.map((p) => ids.get(p.id) ?? p), ...changed.filter((p) => !had.some((h) => h.id === p.id))];
    this.save();
  }

  remove(ids: readonly string[]): void {
    this.list = this.all().filter((p) => !ids.includes(p.id));
    this.save();
  }

  private save(): void {
    if (!safeStorage.isEncryptionAvailable()) return;
    const sealed = safeStorage.encryptString(JSON.stringify(this.list));
    this.writing = this.writing
      .then(async () => {
        await mkdir(dirname(this.file), { recursive: true });
        await writeFile(`${this.file}.tmp`, sealed, { mode: 0o600 });
        await rename(`${this.file}.tmp`, this.file);
      })
      .catch((error: unknown) => console.error('Antidetect: the saved proxies couldn’t be written:', (error as NodeJS.ErrnoException).code));
  }
}
