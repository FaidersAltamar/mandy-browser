/**
 * A proxy as sellers give it, on one line and mostly with its user and password. Those are kept apart from the proxy
 * itself (proxy.ts holds none, and is saved in the open): main seals them with the system's keychain.
 */
import { proxyHost, proxyPort, splitProxyAddress, type ProxyScheme, type ProxySettings } from '../proxy';

export interface ProxyLogin {
  username: string;
  password: string;
}

export interface ProxyLine {
  proxy: Extract<ProxySettings, { mode: 'server' }>;
  login: ProxyLogin | null;
}

export const PROXY_LOGIN_MAX = 500;

const made = (scheme: ProxyScheme, host: string, port: number, login: ProxyLogin | null): ProxyLine => ({
  proxy: { mode: 'server', server: { scheme, host, port, bypass: [] }, pac: null },
  login,
});

const decoded = (text: string): string => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

/** `[scheme://]user:password@host:port`, `[scheme://]host:port:user:password` or `[scheme://]host:port`; HTTP unless it says. */
export function parseProxyLine(text: string): ProxyLine | null {
  const line = text.trim();
  if (!line || line.length > 1200 || /\s/.test(line)) return null;
  const [, named, rest] = /^(?:([a-z0-9]+):\/\/)?(.+?)\/?$/i.exec(line) ?? [];
  if (!rest) return null;
  const kind = named?.toLowerCase() ?? 'http';
  const scheme: ProxyScheme | null = kind === 'http' || kind === 'https' ? kind : kind === 'socks5' || kind === 'socks5h' || kind === 'socks' ? 'socks5' : null;
  if (!scheme) return null;

  const at = rest.lastIndexOf('@');
  if (at >= 0) {
    const address = splitProxyAddress(rest.slice(at + 1));
    const colon = rest.indexOf(':');
    if (!address?.port || colon <= 0 || colon > at) return null;
    return made(scheme, address.host, address.port, { username: decoded(rest.slice(0, colon)), password: decoded(rest.slice(colon + 1, at)) });
  }
  const plain = splitProxyAddress(rest);
  if (plain?.port) return made(scheme, plain.host, plain.port, null);
  const [host, port, username, ...password] = rest.split(':');
  const name = proxyHost(host ?? '');
  const number = proxyPort(port ?? '');
  if (!name || !number || !username || password.length === 0) return null;
  return made(scheme, name, number, { username, password: password.join(':') });
}

/** Chromium signs in to HTTP and HTTPS proxies only. Said before one is made that could never connect. */
export function proxyLoginProblem(proxy: ProxySettings | null, login: ProxyLogin | null): string | null {
  if (!login || proxy?.mode !== 'server' || proxy.server.scheme !== 'socks5') return null;
  return 'Mandy no puede iniciar sesión en un proxy SOCKS5. Usa el puerto HTTP de tu proveedor, o autoriza tu IP en su panel y deja vacíos el usuario y la contraseña.';
}

/** The proxies in a pasted list, one a line, and what's wrong with the first that can't be used. */
export function readProxyLines(text: string, most: number): { proxies: ProxyLine[]; problem: string | null } {
  const lines = text.split(/\r?\n/).flatMap((line, i) => (line.trim() ? [{ n: i + 1, read: parseProxyLine(line) }] : []));
  const bad = lines.find((l) => !l.read || proxyLoginProblem(l.read.proxy, l.read.login));
  const problem = bad ? `Línea ${bad.n}: ${bad.read ? proxyLoginProblem(bad.read.proxy, bad.read.login) : 'no es un proxy que Mandy pueda leer.'}` : lines.length > most ? `Como máximo ${most} a la vez.` : null;
  return { proxies: lines.flatMap((l) => (l.read ? [l.read] : [])), problem };
}
