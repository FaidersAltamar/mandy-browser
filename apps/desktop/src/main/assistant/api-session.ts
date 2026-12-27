/**
 * A chat with a model service and the user's own key (provider `api`, core's assistant-api.ts): OpenAI's chat
 * completions API, which OpenAI, Gemini, OpenRouter and LM Studio all speak. The chat is kept here, as a list of
 * messages; each turn streams the reply and runs the tools it asks for through Chord's own (the same gate and scope as
 * Claude Code's and Codex's), until it answers in words.
 */
import { apiService, type ApiService, type AssistantToolSpec } from '@chord/core';
import type { AssistantSession, ProviderError, SessionEvents, SessionImage, ToolOutput } from './adapter';

const MAX_STEPS = 24;
/** The first word, then each next one: a model that thinks first can take a while. */
const FIRST_MS = 120_000;
const NEXT_MS = 60_000;

type Content = string | ({ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } })[];

interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

type Message =
  { role: 'system' | 'user'; content: Content } | { role: 'assistant'; content: string | null; tool_calls?: ToolCall[] } | { role: 'tool'; tool_call_id: string; content: string };

export interface ApiOptions {
  service: ApiService;
  base: string;
  key: string | null;
  /** The service's own name for the model ("gpt-4.1-mini"). */
  model: string;
  instructions: string;
  tools: readonly AssistantToolSpec[];
}

class ApiError extends Error {
  constructor(readonly error: ProviderError) {
    super(error.message);
  }
}

export class ApiSession implements AssistantSession {
  readonly provider = 'api' as const;
  private readonly messages: Message[];
  private running: AbortController | null = null;
  private ended = false;
  /** Where the running turn starts in `messages`: the user's own. */
  private asked = 0;

  constructor(
    private readonly options: ApiOptions,
    private readonly events: SessionEvents,
  ) {
    this.messages = [{ role: 'system', content: options.instructions }];
  }

  get busy(): boolean {
    return this.running !== null;
  }

  get alive(): boolean {
    return !this.ended;
  }

  send(text: string, images: readonly SessionImage[] = []): void {
    if (this.ended || this.running) return;
    const turn = new AbortController();
    this.running = turn;
    this.asked = this.messages.length;
    const content: Content = images.length
      ? [...images.map((i) => ({ type: 'image_url' as const, image_url: { url: `data:${i.mime};base64,${i.data}` } })), { type: 'text', text }]
      : text;
    this.messages.push({ role: 'user', content });
    void this.turn(turn.signal).then(
      () => this.end(turn, { status: 'done' }),
      (error: unknown) => {
        if (turn.signal.aborted) return this.end(turn, { status: 'interrupted' });
        const known =
          error instanceof ApiError
            ? error.error
            : {
                kind: 'other' as const,
                message: `${apiService(this.options.service).name} no pudo responder${error instanceof Error && error.message ? `: ${error.message}` : ''}. Inténtalo de nuevo.`,
              };
        this.end(turn, { status: 'error', error: known });
      },
    );
  }

  stop(): void {
    const turn = this.running;
    if (!turn) return;
    this.end(turn, { status: 'interrupted' });
    turn.abort();
  }

  close(): void {
    this.stop();
    this.ended = true;
  }

  private end(turn: AbortController, outcome: Parameters<SessionEvents['onTurnEnd']>[0]): void {
    if (this.running !== turn) return;
    this.running = null;
    // One that didn't finish keeps only the user's words: never a tool call without its result.
    if (outcome.status !== 'done') this.messages.splice(this.asked + 1);
    this.events.onTurnEnd(outcome);
  }

  private async turn(signal: AbortSignal): Promise<void> {
    const tools = this.options.tools.map((t) => ({ type: 'function' as const, function: { name: t.name, description: t.description, parameters: t.inputSchema } }));
    for (let step = 0; step < MAX_STEPS; step++) {
      const last = step === MAX_STEPS - 1;
      const reply = await this.reply(signal, last ? [] : tools);
      signal.throwIfAborted();
      this.messages.push({ role: 'assistant', content: reply.text || null, ...(reply.calls.length ? { tool_calls: reply.calls } : {}) });
      if (reply.calls.length === 0) {
        if (!reply.text.trim())
          throw new ApiError({ kind: 'other', message: `${apiService(this.options.service).name} respondió sin texto. Inténtalo de nuevo, o elige otro modelo.` });
        return;
      }
      for (const call of reply.calls) {
        let args: Record<string, unknown> = {};
        try {
          const parsed: unknown = call.function.arguments.trim() ? JSON.parse(call.function.arguments) : {};
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) args = parsed as Record<string, unknown>;
        } catch {
          this.messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify({ error: 'The arguments were not valid JSON.' }) });
          continue;
        }
        const known = this.options.tools.some((t) => t.name === call.function.name);
        const out: ToolOutput = known
          ? await this.events.onTool(call.function.name, args)
          : { text: JSON.stringify({ error: `Unknown tool ${call.function.name}` }), isError: true };
        signal.throwIfAborted();
        this.messages.push({
          role: 'tool',
          tool_call_id: call.id,
          content: out.text ?? (out.image ? '{"note":"A picture of the page was taken, but this chat gets text only. Read the page instead."}' : '{}'),
        });
      }
    }
    throw new ApiError({ kind: 'other', message: 'El modelo dio demasiados pasos sin responder. Inténtalo de nuevo con una petición más concreta.' });
  }

  /** One request, streamed: its text as it comes (each piece said at once), and the tools it asks for. */
  private async reply(signal: AbortSignal, tools: readonly object[]): Promise<{ text: string; calls: ToolCall[] }> {
    const { base, key, model, service } = this.options;
    const name = apiService(service).name;
    const headers: Record<string, string> = { 'content-type': 'application/json', accept: 'text/event-stream' };
    if (key) headers['authorization'] = `Bearer ${key}`;
    // Anthropic's OpenAI-compatible API takes its own key header too.
    if (key && service === 'anthropic') {
      headers['x-api-key'] = key;
      headers['anthropic-version'] = '2023-06-01';
    }
    if (service === 'openrouter') {
      headers['http-referer'] = 'https://mandy.app';
      headers['x-title'] = 'Mandy';
    }
    const body = { model, messages: this.messages, stream: true, ...(tools.length ? { tools, tool_choice: 'auto' } : {}) };
    const wait = new AbortController();
    const abort = () => wait.abort();
    signal.addEventListener('abort', abort, { once: true });
    let timer = setTimeout(abort, FIRST_MS);
    try {
      const res = await fetch(`${base}/chat/completions`, { method: 'POST', headers, body: JSON.stringify(body), signal: wait.signal }).catch((error: unknown) => {
        if (signal.aborted) throw error;
        throw new ApiError({
          kind: 'other',
          message:
            service === 'lmstudio'
              ? 'LM Studio no está en ejecución, o su servidor está apagado (Developer → Start Server).'
              : `No se pudo conectar con ${name}. Revisa tu conexión.`,
        });
      });
      if (!res.ok) throw new ApiError(httpError(name, res.status, await res.text().catch(() => '')));
      if (!res.body) throw new ApiError({ kind: 'other', message: `${name} no envió respuesta.` });
      let text = '';
      const calls: ToolCall[] = [];
      const decoder = new TextDecoder();
      let buffer = '';
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        clearTimeout(timer);
        timer = setTimeout(abort, NEXT_MS);
        buffer += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (!line.startsWith('data:')) continue;
          const data = line.slice(5).trim();
          if (data === '[DONE]') continue;
          let chunk: {
            choices?: { delta?: { content?: string | null; tool_calls?: { index?: number; id?: string; function?: { name?: string; arguments?: string } }[] } }[];
            error?: { message?: string };
          };
          try {
            chunk = JSON.parse(data);
          } catch {
            continue;
          }
          if (chunk.error) throw new ApiError({ kind: 'other', message: `${name}: ${chunk.error.message ?? 'error'}` });
          const delta = chunk.choices?.[0]?.delta;
          if (!delta) continue;
          if (delta.content) {
            text += delta.content;
            this.events.onText(delta.content);
          }
          for (const c of delta.tool_calls ?? []) {
            const i = c.index ?? calls.length;
            const call = (calls[i] ??= { id: c.id ?? `call_${i}`, type: 'function', function: { name: '', arguments: '' } });
            if (c.id) call.id = c.id;
            if (c.function?.name) call.function.name += c.function.name;
            if (c.function?.arguments) call.function.arguments += c.function.arguments;
          }
        }
      }
      return { text, calls: calls.filter((c) => c && c.function.name) };
    } catch (error) {
      if (wait.signal.aborted && !signal.aborted) throw new ApiError({ kind: 'overloaded', message: `${name} tardó demasiado en responder. Inténtalo de nuevo.` });
      throw error;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
    }
  }
}

function httpError(name: string, status: number, text: string): ProviderError {
  const detail = (() => {
    try {
      const body = JSON.parse(text) as { error?: { message?: string } | string };
      return typeof body.error === 'string' ? body.error : (body.error?.message ?? '');
    } catch {
      return '';
    }
  })().slice(0, 300);
  if (status === 401 || status === 403) return { kind: 'signed-out', message: `${name} rechazó la clave. Revísala en Ajustes → Asistente.` };
  if (status === 402) return { kind: 'usage-limit', message: `Tu cuenta de ${name} no tiene saldo o crédito suficiente.${detail ? ` ${detail}` : ''}` };
  if (status === 429) return { kind: 'rate-limit', message: `${name} limitó las peticiones por ahora. Inténtalo en un minuto.${detail ? ` ${detail}` : ''}` };
  if (status === 404) return { kind: 'model', message: `${name} no tiene ese modelo, o tu clave no puede usarlo. Elige otro en el menú de modelos.${detail ? ` ${detail}` : ''}` };
  if (status >= 500) return { kind: 'overloaded', message: `El servicio de ${name} está ocupado. Inténtalo en un momento.` };
  return { kind: 'other', message: `${name} respondió ${status}.${detail ? ` ${detail}` : ''}` };
}
