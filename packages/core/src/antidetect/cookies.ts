/**
 * Cookies you bring to a new antidetect space, from another browser's export: JSON (a list, or an object with `cookies`,
 * as the cookie extensions and Playwright write it) or Netscape's cookies.txt. Pure; main sets them in the space's session.
 */

export interface ImportedCookie {
  name: string;
  value: string;
  domain: string;
  /** Only that host's, not its subdomains'. */
  hostOnly: boolean;
  path: string;
  secure: boolean;
  httpOnly: boolean;
  sameSite: 'unspecified' | 'no_restriction' | 'lax' | 'strict';
  /** Seconds since 1970; none: until the space is closed. */
  expires?: number;
}

export interface ParsedCookies {
  cookies: ImportedCookie[];
  /** Entries that aren't a cookie, or are past their date. */
  skipped: number;
}

export const MAX_COOKIES = 10_000;
const DOMAIN = /^\.?[a-z0-9_-]+(\.[a-z0-9_-]+)*$/i;

function sameSite(value: unknown): ImportedCookie['sameSite'] {
  switch (typeof value === 'string' ? value.toLowerCase() : '') {
    case 'none':
    case 'no_restriction':
      return 'no_restriction';
    case 'lax':
      return 'lax';
    case 'strict':
      return 'strict';
    default:
      return 'unspecified';
  }
}

function fromJson(raw: unknown): ImportedCookie | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Record<string, unknown>;
  const { name, value, domain, path } = c;
  if (typeof name !== 'string' || typeof value !== 'string' || typeof domain !== 'string' || !DOMAIN.test(domain)) return null;
  const until = [c['expirationDate'], c['expires'], c['expiry']].find((x) => typeof x === 'number' && x > 0) as number | undefined;
  return {
    name,
    value,
    domain: domain.replace(/^\./, ''),
    hostOnly: typeof c['hostOnly'] === 'boolean' ? c['hostOnly'] : !domain.startsWith('.'),
    path: typeof path === 'string' && path.startsWith('/') ? path : '/',
    secure: c['secure'] === true,
    httpOnly: c['httpOnly'] === true,
    sameSite: sameSite(c['sameSite']),
    ...(until && c['session'] !== true ? { expires: until } : {}),
  };
}

/** domain, whether its subdomains get it, path, secure, expiry, name, value: between tabs. */
function fromLine(line: string): ImportedCookie | null {
  const httpOnly = line.startsWith('#HttpOnly_');
  const parts = (httpOnly ? line.slice(10) : line).split('\t');
  const [domain, subdomains, path, secure, expiry, name] = parts;
  if (parts.length < 7 || !domain || !name || !DOMAIN.test(domain)) return null;
  const until = Number(expiry);
  return {
    name,
    value: parts.slice(6).join('\t'),
    domain: domain.replace(/^\./, ''),
    hostOnly: subdomains?.toUpperCase() !== 'TRUE',
    path: path?.startsWith('/') ? path : '/',
    secure: secure?.toUpperCase() === 'TRUE',
    httpOnly,
    sameSite: 'unspecified',
    ...(until > 0 ? { expires: until } : {}),
  };
}

/** Null when it's neither format. `now`: seconds since 1970. */
export function parseCookies(text: string, now: number): ParsedCookies | null {
  const body = text.replace(/^\uFEFF/, '').trim();
  let read: (ImportedCookie | null)[];
  if (body.startsWith('[') || body.startsWith('{')) {
    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch {
      return null;
    }
    const list = Array.isArray(json) ? json : (json as { cookies?: unknown }).cookies;
    if (!Array.isArray(list)) return null;
    read = list.map(fromJson);
  } else {
    const lines = body.split(/\r?\n/).filter((line) => line.trim() && (!line.startsWith('#') || line.startsWith('#HttpOnly_')));
    read = lines.map(fromLine);
    if (!read.some(Boolean)) return null;
  }
  const cookies = read.filter((c): c is ImportedCookie => c !== null && (c.expires === undefined || c.expires > now)).slice(0, MAX_COOKIES);
  return { cookies, skipped: read.length - cookies.length };
}
