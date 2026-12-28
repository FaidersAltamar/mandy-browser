/**
 * The assistant with the user's own key for a model service (provider `api`): OpenAI, Anthropic, Google Gemini,
 * OpenRouter, Groq, Mistral and Cerebras, each over its OpenAI-compatible chat API; LM Studio's server on this
 * computer, which needs no key; and `custom`, any OpenAI-compatible endpoint whose address you type. A chat's model
 * is `service:model` ("openai:gpt-4.1-mini"). Keys never leave main (main/assistant/api-keys.ts).
 */

// Core compiles without DOM types; URL is a global in Node and every browser.
declare const URL: new (url: string) => { protocol: string; href: string; pathname: string };

export type ApiService = 'openai' | 'anthropic' | 'gemini' | 'openrouter' | 'groq' | 'mistral' | 'cerebras' | 'lmstudio' | 'custom';

export interface ApiServiceSpec {
  id: ApiService;
  name: string;
  /** Its OpenAI-compatible base: `${base}/chat/completions`, `${base}/models`. Empty for `custom` (you type it). */
  base: string;
  /** Where to make a key; LM Studio and custom have none. */
  keyUrl: string | null;
  /** The models offered at first: the user can change the list. LM Studio's are the ones it has loaded. */
  models: readonly string[];
  /** Said under the name: what this service is, or that it's free. */
  note?: string;
  /** `custom`: you type the address and (if it needs one) the key. */
  custom?: boolean;
}

export const API_SERVICES: readonly ApiServiceSpec[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    base: 'https://api.openai.com/v1',
    keyUrl: 'https://platform.openai.com/api-keys',
    models: ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o-mini', 'gpt-4o', 'o4-mini'],
  },
  {
    id: 'anthropic',
    name: 'Anthropic (Claude)',
    base: 'https://api.anthropic.com/v1',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    models: ['claude-sonnet-4-5', 'claude-haiku-4-5', 'claude-opus-4-5'],
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    base: 'https://generativelanguage.googleapis.com/v1beta/openai',
    keyUrl: 'https://aistudio.google.com/apikey',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
    note: 'Capa gratuita generosa con tu propia clave.',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    base: 'https://openrouter.ai/api/v1',
    keyUrl: 'https://openrouter.ai/keys',
    models: ['openrouter/auto', 'deepseek/deepseek-chat-v3.1:free', 'meta-llama/llama-3.3-70b-instruct:free', 'google/gemini-2.5-flash', 'openai/gpt-4.1-mini'],
    note: 'Incluye modelos marcados «:free». Una sola clave da acceso a muchos modelos.',
  },
  {
    id: 'groq',
    name: 'Groq',
    base: 'https://api.groq.com/openai/v1',
    keyUrl: 'https://console.groq.com/keys',
    models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'openai/gpt-oss-120b', 'moonshotai/kimi-k2-instruct', 'qwen/qwen3-32b'],
    note: 'Capa gratuita muy rápida con tu propia clave.',
  },
  {
    id: 'mistral',
    name: 'Mistral',
    base: 'https://api.mistral.ai/v1',
    keyUrl: 'https://console.mistral.ai/api-keys',
    models: ['mistral-large-latest', 'mistral-small-latest', 'open-mistral-nemo', 'codestral-latest'],
    note: 'Capa gratuita con tu propia clave.',
  },
  {
    id: 'cerebras',
    name: 'Cerebras',
    base: 'https://api.cerebras.ai/v1',
    keyUrl: 'https://cloud.cerebras.ai',
    models: ['llama-3.3-70b', 'llama3.1-8b', 'qwen-3-32b', 'gpt-oss-120b'],
    note: 'Capa gratuita muy rápida con tu propia clave.',
  },
  { id: 'lmstudio', name: 'LM Studio', base: 'http://localhost:1234/v1', keyUrl: null, models: [], note: 'En esta computadora. No necesita clave.' },
  {
    id: 'custom',
    name: 'Otro (compatible con OpenAI)',
    base: '',
    keyUrl: null,
    models: [],
    note: 'Cualquier servicio con API compatible con OpenAI: escribe su dirección y, si la pide, su clave.',
    custom: true,
  },
];

export const API_SERVICE_IDS: readonly ApiService[] = API_SERVICES.map((s) => s.id);
export const isApiService = (v: unknown): v is ApiService => API_SERVICE_IDS.includes(v as ApiService);
export const apiService = (id: ApiService): ApiServiceSpec => API_SERVICES.find((s) => s.id === id)!;

/** The longest key Chord keeps. */
export const API_KEY_MAX = 400;
/** The longest base address a custom service keeps. */
export const API_BASE_MAX = 300;
/** How many models a service lists. */
export const API_MODELS_MAX = 40;

/** A service's own key page, or null; `custom` has none. */
export const apiKeyUrl = (id: ApiService): string | null => apiService(id).keyUrl;

/** Whether a service must have a key to work: the ones on this computer (LM Studio, custom) may not. */
export const apiNeedsKey = (id: ApiService): boolean => id !== 'lmstudio' && id !== 'custom';

/**
 * A custom service's address, tidied: an http(s) URL with no trailing slash and no `/chat/completions` or `/models`
 * suffix (we add those). Null when it isn't a usable address.
 */
export function cleanApiBase(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  let text = input.trim().slice(0, API_BASE_MAX);
  if (!text) return null;
  if (!/^https?:\/\//i.test(text)) text = `https://${text}`;
  let url: { protocol: string; href: string; pathname: string };
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  return url.href.replace(/\/(?:chat\/completions|models)\/?$/, '').replace(/\/+$/, '');
}

/** A chat's model, `service:model`, taken apart; null for anything else. */
export function apiModelParts(model: string | null | undefined): { service: ApiService; id: string } | null {
  if (!model) return null;
  const at = model.indexOf(':');
  const service = model.slice(0, at);
  const id = model.slice(at + 1);
  return at > 0 && isApiService(service) && id ? { service, id } : null;
}

/** How the panel names a model: "gpt-4.1-mini · OpenAI". */
export function apiModelLabel(model: string | null | undefined): string {
  const parts = apiModelParts(model);
  return parts ? `${parts.id} · ${apiService(parts.service).name}` : (model ?? '');
}
