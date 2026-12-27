/**
 * The assistant with the user's own key for a model service (provider `api`): OpenAI, Anthropic, Google Gemini and OpenRouter,
 * each over its OpenAI-compatible chat API, and LM Studio's server on this computer, which needs no key. A chat's model
 * is `service:model` ("openai:gpt-4.1-mini"). Keys never leave main (main/assistant/api-keys.ts).
 */

export type ApiService = 'openai' | 'anthropic' | 'gemini' | 'openrouter' | 'lmstudio';

export interface ApiServiceSpec {
  id: ApiService;
  name: string;
  /** Its OpenAI-compatible base: `${base}/chat/completions`, `${base}/models`. */
  base: string;
  /** Where to make a key; LM Studio has none. */
  keyUrl: string | null;
  /** The models offered at first: the user can change the list. LM Studio's are the ones it has loaded. */
  models: readonly string[];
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
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    base: 'https://openrouter.ai/api/v1',
    keyUrl: 'https://openrouter.ai/keys',
    models: ['openrouter/auto', 'anthropic/claude-sonnet-4', 'google/gemini-2.5-flash', 'openai/gpt-4.1-mini', 'meta-llama/llama-3.3-70b-instruct'],
  },
  { id: 'lmstudio', name: 'LM Studio', base: 'http://localhost:1234/v1', keyUrl: null, models: [] },
];

export const API_SERVICE_IDS: readonly ApiService[] = API_SERVICES.map((s) => s.id);
export const isApiService = (v: unknown): v is ApiService => API_SERVICE_IDS.includes(v as ApiService);
export const apiService = (id: ApiService): ApiServiceSpec => API_SERVICES.find((s) => s.id === id)!;

/** The longest key Chord keeps. */
export const API_KEY_MAX = 400;
/** How many models a service lists. */
export const API_MODELS_MAX = 40;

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
