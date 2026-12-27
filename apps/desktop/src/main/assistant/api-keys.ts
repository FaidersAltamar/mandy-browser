/**
 * The user's own keys for model services (provider `api`, core's assistant-api.ts), and the models each offers. Kept in
 * main only, in the assistant's folder, each key sealed with the system's keychain (Electron's safeStorage); no page,
 * Settings included, ever gets one back: Settings is told only whether there is one, and its last four characters.
 */
import { safeStorage } from 'electron';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { API_MODELS_MAX, API_SERVICES, apiService, isApiService, type ApiService } from '@chord/core';
import type { ApiServiceInfo } from '@chord/ipc';

const FILE = 'api-keys.json';
const TEST_MS = 10_000;

interface Stored {
  /** The sealed key, base64; or the key itself where the system has no keychain (Linux without one). */
  key: string | null;
  sealed: boolean;
  models: string[];
  on: boolean;
}

export class ApiKeys {
  private data: Partial<Record<ApiService, Stored>> = {};
  private loaded: Promise<void> | null = null;
  /** LM Studio's models, as its server last listed them: null when it wasn't running. */
  private lmstudio: string[] | null = null;

  constructor(
    private readonly folder: string,
    private readonly changed: () => void,
  ) {}

  load(): Promise<void> {
    this.loaded ??= (async () => {
      try {
        const saved = JSON.parse(await readFile(join(this.folder, FILE), 'utf8')) as Record<string, Stored>;
        for (const [id, s] of Object.entries(saved))
          if (isApiService(id) && s && typeof s === 'object')
            this.data[id] = {
              key: typeof s.key === 'string' ? s.key : null,
              sealed: Boolean(s.sealed),
              models: Array.isArray(s.models) ? s.models.filter((m) => typeof m === 'string').slice(0, API_MODELS_MAX) : [],
              on: Boolean(s.on),
            };
      } catch {
        // None yet.
      }
    })();
    return this.loaded;
  }

  private keyOf(id: ApiService): string | null {
    const s = this.data[id];
    if (!s?.key) return null;
    if (!s.sealed) return s.key;
    try {
      return safeStorage.decryptString(Buffer.from(s.key, 'base64'));
    } catch {
      return null;
    }
  }

  /** What a request to a service needs: its base and key. Null when it isn't set up. */
  async credentials(id: ApiService): Promise<{ base: string; key: string | null } | null> {
    await this.load();
    const s = this.data[id];
    if (!s?.on) return null;
    const key = this.keyOf(id);
    if (id !== 'lmstudio' && !key) return null;
    return { base: apiService(id).base, key };
  }

  /** The models the panel's menu offers, as `service:model`, for every service that's set up. */
  async models(): Promise<string[]> {
    await this.load();
    const out: string[] = [];
    for (const spec of API_SERVICES) {
      const s = this.data[spec.id];
      if (!s?.on || (spec.id !== 'lmstudio' && !this.keyOf(spec.id))) continue;
      const list = spec.id === 'lmstudio' ? [...new Set([...(this.lmstudio ?? []), ...s.models])] : s.models.length ? s.models : [...spec.models];
      for (const m of list) out.push(`${spec.id}:${m}`);
    }
    return out;
  }

  /** LM Studio's server, asked what it has (only while it's set up). */
  async refreshLocal(): Promise<void> {
    await this.load();
    if (!this.data.lmstudio?.on) {
      this.lmstudio = null;
      return;
    }
    const found = await listModels('lmstudio', null).catch(() => null);
    this.lmstudio = found;
  }

  async list(): Promise<ApiServiceInfo[]> {
    await this.load();
    return API_SERVICES.map((spec) => {
      const s = this.data[spec.id];
      const key = this.keyOf(spec.id);
      return {
        service: spec.id,
        on: Boolean(s?.on),
        hasKey: Boolean(key),
        keyEnd: key ? key.slice(-4) : null,
        models: s?.models.length ? s.models : [...spec.models],
        found: spec.id === 'lmstudio' ? this.lmstudio : null,
      };
    });
  }

  async set(id: ApiService, change: { key?: string | null; models?: string[]; on?: boolean }): Promise<void> {
    await this.load();
    const s: Stored = this.data[id] ?? { key: null, sealed: false, models: [], on: false };
    if (change.key !== undefined) {
      const key = change.key?.trim() || null;
      if (!key) {
        s.key = null;
        s.sealed = false;
      } else if (safeStorage.isEncryptionAvailable()) {
        s.key = safeStorage.encryptString(key).toString('base64');
        s.sealed = true;
      } else {
        s.key = key;
        s.sealed = false;
      }
      // A key given turns the service on; one taken away, off.
      s.on = Boolean(key);
    }
    if (change.models) s.models = [...new Set(change.models.map((m) => m.trim()).filter(Boolean))].slice(0, API_MODELS_MAX);
    if (change.on !== undefined) s.on = change.on;
    this.data[id] = s;
    await mkdir(this.folder, { recursive: true });
    await writeFile(join(this.folder, FILE), JSON.stringify(this.data), { mode: 0o600 });
    if (id === 'lmstudio') await this.refreshLocal();
    this.changed();
  }

  /** Whether the key works: the service's model list, asked with it. */
  async test(id: ApiService): Promise<{ ok: boolean; message: string }> {
    const creds = await this.credentials(id);
    const name = apiService(id).name;
    if (!creds) return { ok: false, message: id === 'lmstudio' ? 'Activa LM Studio primero.' : 'Guarda una clave primero.' };
    try {
      const models = await listModels(id, creds.key);
      if (id === 'lmstudio') this.lmstudio = models;
      return { ok: true, message: id === 'lmstudio' ? `LM Studio responde · ${models.length} ${models.length === 1 ? 'modelo' : 'modelos'}` : `La clave funciona con ${name}.` };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : `${name} no respondió.` };
    }
  }

  async clear(): Promise<void> {
    this.data = {};
    this.lmstudio = null;
    await writeFile(join(this.folder, FILE), '{}', { mode: 0o600 }).catch(() => undefined);
    this.changed();
  }
}

async function listModels(id: ApiService, key: string | null): Promise<string[]> {
  const base = apiService(id).base;
  const headers: Record<string, string> = key ? { authorization: `Bearer ${key}` } : {};
  // Anthropic's model list answers only to its own key header.
  if (key && id === 'anthropic') Object.assign(headers, { 'x-api-key': key, 'anthropic-version': '2023-06-01' });
  const res = await fetch(`${base}/models`, { headers, signal: AbortSignal.timeout(TEST_MS) }).catch(() => {
    throw new Error(
      base.startsWith('http://localhost') ? 'LM Studio no está en ejecución, o su servidor está apagado (Developer → Start Server).' : 'No se pudo conectar. Revisa tu conexión.',
    );
  });
  if (res.status === 401 || res.status === 403) throw new Error('La clave no es válida, o no tiene permiso.');
  if (!res.ok) throw new Error(`El servicio respondió ${res.status}.`);
  const body = (await res.json()) as { data?: { id?: unknown }[] };
  return (body.data ?? []).map((m) => m.id).filter((m): m is string => typeof m === 'string');
}
