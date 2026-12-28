/** What the wizard, the bulk form and a space's editor share. */
import {
  parseProxyLine,
  proxyHostProblem,
  proxyHost,
  proxyLoginProblem,
  proxyPort,
  proxyPortProblem,
  SYSTEM_NAMES,
  SYSTEMS,
  type Place,
  type ProxyLogin,
  type ProxyScheme,
  type ProxySettings,
  type SystemId,
} from '@chord/core';
import type { CookiesResult, ProxyTest } from '@chord/ipc';
import { cssOklch, presetStops, type PresetId } from '@chord/tokens';
import { useId, useRef, useState, type ClipboardEvent, type DragEvent, type ReactNode } from 'react';
import { api } from '../settings/api';
import { RadioGroup, Segmented } from '../settings/controls';
import styles from './antidetect.module.css';
import { Info } from './Hints';

export const COLORS: { id: PresetId; name: string }[] = [
  { id: 'harbor', name: 'Puerto' },
  { id: 'lagoon', name: 'Laguna' },
  { id: 'dusk', name: 'Anochecer' },
  { id: 'aurora', name: 'Aurora' },
  { id: 'ember', name: 'Brasa' },
  { id: 'citrus', name: 'Cítrico' },
  { id: 'meadow', name: 'Pradera' },
];

export function Field({ label, about, note, problem, children }: { label: string; about?: string; note?: ReactNode; problem?: string | null; children: ReactNode }) {
  return (
    <div className={styles.field}>
      <span className={styles.fieldLabel}>
        {label} {about && <Info>{`${label}\n${about}`}</Info>}
      </span>
      {children}
      {problem ? (
        <span className={styles.problem} role="alert">
          {problem}
        </span>
      ) : (
        note && <span className={styles.fieldNote}>{note}</span>
      )}
    </div>
  );
}

/** The nth profile's, until you choose: neighbors in the list are told apart at a glance. */
export const colorAt = (n: number): PresetId => COLORS[n % COLORS.length]!.id;

/** Null: colors of its own, made in the theme editor. */
export function ColorChoice({ value, onChange }: { value: PresetId | null; onChange(value: PresetId): void }) {
  return (
    <RadioGroup className={styles.colors} label="Color del perfil">
      {COLORS.map(({ id, name }) => {
        const stops = presetStops(id).map(cssOklch);
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={id === value}
            aria-label={name}
            title={name}
            className={styles.color}
            style={{ background: stops.length > 1 ? `linear-gradient(135deg, ${stops.join(', ')})` : stops[0] }}
            onClick={() => onChange(id)}
          />
        );
      })}
    </RadioGroup>
  );
}

/* ---------- The system ---------- */

const HOST: Record<string, SystemId> = { darwin: 'mac', win32: 'windows', linux: 'linux' };
/** This computer's system, as the page itself is told it. */
export const hostSystem = (platform: string): SystemId => HOST[platform] ?? 'linux';

export function SystemChoice({ value, host, onChange }: { value: SystemId; host: SystemId; onChange(value: SystemId): void }) {
  const own = SYSTEM_NAMES[host];
  return (
    <>
      <RadioGroup className={styles.cards} label="Sistema que se muestra">
        {[host, ...SYSTEMS.filter((s) => s !== host)].map((system) => (
          <button key={system} type="button" role="radio" aria-checked={system === value} className={styles.card} onClick={() => onChange(system)}>
            <span className={styles.fieldLabel}>{SYSTEM_NAMES[system]}</span>
            <span className={styles.fieldNote}>{system === host ? 'Recomendado: coincide con esta computadora.' : 'Menos creíble en esta computadora.'}</span>
          </button>
        ))}
      </RadioGroup>
      {value !== host && (
        <p className={styles.warning} role="status">
          Esta computadora usa {own}. Un sitio que compare las fuentes o cómo se dibuja la página puede notar que no es {SYSTEM_NAMES[value]}. Usa {own} salvo que necesites otro.
        </p>
      )}
    </>
  );
}

/* ---------- The proxy ---------- */

export interface ProxyDraft {
  on: boolean;
  scheme: ProxyScheme;
  host: string;
  port: string;
  username: string;
  password: string;
}
export const NO_PROXY: ProxyDraft = { on: false, scheme: 'http', host: '', port: '', username: '', password: '' };

const loginOf = (d: ProxyDraft): ProxyLogin | null => (d.username.trim() ? { username: d.username.trim(), password: d.password } : null);

/** What's typed as a proxy; `problem` says why it can't be used (empty while nothing's been typed). */
export function readDraft(d: ProxyDraft): { proxy: ProxySettings | null; login: ProxyLogin | null; problem: string | null } {
  if (!d.on) return { proxy: null, login: null, problem: null };
  const host = proxyHost(d.host);
  const port = proxyPort(d.port);
  if (!host || !port) return { proxy: null, login: null, problem: !d.host.trim() && !d.port.trim() ? '' : (proxyHostProblem(d.host) ?? proxyPortProblem(d.port)) };
  const proxy: ProxySettings = { mode: 'server', server: { scheme: d.scheme, host, port, bypass: [] }, pac: null };
  const login = loginOf(d);
  return { proxy, login, problem: proxyLoginProblem(proxy, login) };
}

const SCHEMES: { value: ProxyScheme; label: string }[] = [
  { value: 'http', label: 'HTTP' },
  { value: 'https', label: 'HTTPS' },
  { value: 'socks5', label: 'SOCKS5' },
];

/** `savedPassword`: one is kept for this proxy; left empty, it stays. */
export function ProxyFields({ draft, onChange, savedPassword = false }: { draft: ProxyDraft; onChange(next: ProxyDraft): void; savedPassword?: boolean }) {
  const { problem } = readDraft(draft);
  const set = (change: Partial<ProxyDraft>) => onChange({ ...draft, ...change });
  /** A seller's whole line goes to the fields it belongs in. */
  const spread = (text: string): boolean => {
    const line = parseProxyLine(text);
    if (!line) return false;
    const { scheme, host, port } = line.proxy.server;
    set({ scheme, host, port: String(port), ...(line.login ?? {}) });
    return true;
  };
  const onPaste = (e: ClipboardEvent) => {
    if (spread(e.clipboardData.getData('text'))) e.preventDefault();
  };
  return (
    <>
      <Field label="Tipo">
        <Segmented label="Tipo de proxy" value={draft.scheme} options={SCHEMES} onChange={(scheme) => set({ scheme })} />
      </Field>
      <Field label="Dirección y puerto" problem={problem} note="Pega aquí la línea completa de tu proveedor (host:puerto:usuario:contraseña) y Mandy la reparte en los campos.">
        <div className={styles.inline}>
          <input className={styles.input} value={draft.host} placeholder="proxy.example" aria-label="Dirección del proxy" spellCheck={false} autoCapitalize="off" onPaste={onPaste} onBlur={() => spread(draft.host)} onChange={(e) => set({ host: e.target.value })} />
          <input className={styles.port} value={draft.port} placeholder="8080" aria-label="Puerto del proxy" inputMode="numeric" onChange={(e) => set({ port: e.target.value })} />
        </div>
      </Field>
      <Field label="Usuario y contraseña" note="Solo si tu proxy los pide. Se guardan cifrados en esta computadora y solo se envían a este proxy.">
        <div className={styles.inline}>
          <input className={styles.input} value={draft.username} placeholder="Usuario" aria-label="Usuario del proxy" autoComplete="off" spellCheck={false} autoCapitalize="off" onChange={(e) => set({ username: e.target.value })} />
          <input className={styles.input} type="password" value={draft.password} placeholder={savedPassword ? 'Guardada' : 'Contraseña'} aria-label="Contraseña del proxy" autoComplete="new-password" onChange={(e) => set({ password: e.target.value })} />
        </div>
      </Field>
    </>
  );
}

export const placeText = (place: Place): string => `${[place.city, place.country].filter(Boolean).join(', ')} · ${place.ip} · ${place.timezone}`;

/** The address a seller gives to change the proxy's IP. `savedAt`: the host of the one that's kept, whose text is never shown again. */
export function ChangeUrlField({ value, savedAt, onChange, onForget }: { value: string; savedAt: string | null; onChange(value: string): void; onForget?(): void }) {
  return (
    <Field label="URL para cambiar la IP (opcional)" about="Los proxies móviles y residenciales con IP dinámica suelen traer un enlace que pide una IP nueva. Lo encuentras en el panel de tu proveedor, a veces como «rotación» o «reset»." problem={changeUrlOf(value) === undefined ? 'Escribe una dirección que empiece por http:// o https://.' : null} note="Si tu proveedor te da una, el menú del perfil la usa en Cambiar IP. Se guarda cifrada.">
      <div className={styles.inline}>
        <input className={styles.input} value={value} placeholder={savedAt ? `Guardada (${savedAt})` : 'https://'} aria-label="URL para cambiar la IP" autoComplete="off" spellCheck={false} onChange={(e) => onChange(e.target.value)} />
        {savedAt && !value && onForget && (
          <button type="button" className={styles.button} onClick={onForget}>
            Quitar
          </button>
        )}
      </div>
    </Field>
  );
}
/** What's typed, null when it's empty; undefined when it can't be one. */
export const changeUrlOf = (text: string): string | null | undefined => (!text.trim() ? null : /^https?:\/\/[^\s/]+\S*$/i.test(text.trim()) && text.trim().length <= 2000 ? text.trim() : undefined);

/** *Probar proxy*, and what came of it. Another proxy typed since: its answer is no longer this one's, and goes. */
export function ProxyTester({ draft }: { draft: ProxyDraft }) {
  const { proxy, login, problem } = readDraft(draft);
  const key = JSON.stringify([proxy, login]);
  const [result, setResult] = useState<{ key: string; test: ProxyTest | null } | null>(null);
  const shown = result?.key === key ? result : null;
  const running = shown !== null && shown.test === null;
  const run = async () => {
    if (!proxy) return;
    setResult({ key, test: null });
    const test = await api.antidetect.test(proxy, login).catch((): ProxyTest => ({ ok: false, message: 'No se pudo probar el proxy.' }));
    setResult((now) => (now?.key === key ? { key, test } : now));
  };
  return (
    <div className={styles.actions}>
      <button type="button" className={styles.button} disabled={!proxy || problem !== null || running} onClick={() => void run()}>
        {running ? 'Probando…' : 'Probar proxy'}
      </button>
      <span className={shown?.test?.ok === false ? styles.problem : styles.fieldNote} role="status">
        {shown?.test ? (shown.test.ok ? `Funciona (${shown.test.ms} ms). ${shown.test.place ? placeText(shown.test.place) : 'No se pudo saber desde dónde sale.'}` : shown.test.message) : ''}
      </span>
    </div>
  );
}

/* ---------- Cookies ---------- */

export interface CookieDraft {
  text: string;
  /** The file it's from, named instead of shown. */
  file: string | null;
}
export const NO_COOKIES: CookieDraft = { text: '', file: null };
export const cookieBytes = (d: CookieDraft): Uint8Array | null => (d.text.trim() ? new TextEncoder().encode(d.text) : null);

export function CookieFields({ draft, onChange }: { draft: CookieDraft; onChange(next: CookieDraft): void }) {
  const picker = useRef<HTMLInputElement>(null);
  const id = useId();
  const take = async (file: File | undefined) => {
    if (file) onChange({ text: await file.text(), file: file.name });
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    void take(e.dataTransfer.files[0]);
  };
  return (
    <Field label="Cookies" note="JSON (de una extensión de cookies o de Playwright) o cookies.txt de Netscape.">
      {draft.file ? (
        <div className={styles.actions}>
          <span className={styles.fieldNote}>{draft.file}</span>
          <button type="button" className={styles.button} onClick={() => onChange(NO_COOKIES)}>
            Quitar
          </button>
        </div>
      ) : (
        <>
          <textarea className={styles.area} rows={5} value={draft.text} placeholder="Pega las cookies aquí, o suelta el archivo" aria-label="Cookies" spellCheck={false} onDragOver={(e) => e.preventDefault()} onDrop={onDrop} onChange={(e) => onChange({ text: e.target.value, file: null })} />
          <div className={styles.actions}>
            <input
              ref={picker}
              id={id}
              type="file"
              accept=".json,.txt"
              hidden
              onChange={(e) => {
                void take(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button type="button" className={styles.button} onClick={() => picker.current?.click()}>
              Elegir archivo…
            </button>
          </div>
        </>
      )}
    </Field>
  );
}

export function cookiesText(result: CookiesResult): string {
  if (!result) return 'Las cookies no se pudieron leer: no son JSON ni cookies.txt.';
  const skipped = result.skipped > 0 ? ` Se omitieron ${result.skipped}, caducadas o no válidas.` : '';
  return `Cookies añadidas: ${result.added}.${skipped}`;
}
