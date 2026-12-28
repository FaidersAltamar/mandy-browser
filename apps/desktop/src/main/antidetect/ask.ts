/**
 * Where a session goes out by, asked of a public service **through that session's proxy**, never around it: a session
 * that goes straight out isn't asked about (antidetect/service.ts). No cookies, no referrer, no redirects. The proxy's
 * sign-in is answered here, and Chromium then remembers it for the session: its pages aren't asked for it (measured,
 * Electron 45.8.2).
 */
import { net, type Session } from 'electron';
import { readPlace, type Place, type ProxyLogin } from '@chord/core';

/** Asked in turn: the second only when the first gives no whole answer. Neither takes a key. */
export const PLACE_SERVICES = ['https://ipinfo.io/json', 'https://ipwho.is/'] as const;
const SERVICE_MS = 8_000;
const MAX_ANSWER = 64 * 1024;

export class ProxyProblem extends Error {}

/** Chromium's error in words. Null when it's about the service, not the proxy: the next one is asked. */
export function proxyProblem(error: string): string | null {
  if (/PROXY_AUTH|INVALID_AUTH_CREDENTIALS|UNEXPECTED_PROXY_AUTH/.test(error)) return 'El proxy no aceptó el usuario o la contraseña.';
  if (/PROXY_CONNECTION_FAILED|SOCKS_CONNECTION/.test(error)) return 'No se pudo conectar con el proxy. Revisa el tipo, la dirección y el puerto.';
  if (/TUNNEL_CONNECTION_FAILED/.test(error)) return 'El proxy respondió, pero no dejó pasar la conexión. Puede faltar el usuario, haberse acabado el saldo o no estar autorizada tu IP.';
  if (/PROXY_CERTIFICATE|MANDATORY_PROXY/.test(error)) return 'El proxy no se pudo usar: su certificado o su configuración no son válidos.';
  if (/INTERNET_DISCONNECTED|NETWORK_CHANGED/.test(error)) return 'No hay conexión a internet.';
  return null;
}

function read(ses: Session, url: string, login: ProxyLogin | null): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const request = net.request({ url, session: ses, redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' });
    const timer = setTimeout(() => {
      request.abort();
      reject(new Error('timeout'));
    }, SERVICE_MS);
    const end = (run: () => void) => {
      clearTimeout(timer);
      run();
    };
    let answered = false;
    request.on('login', (info, answer) => {
      if (info.isProxy && login && !answered) {
        answered = true;
        return answer(login.username, login.password);
      }
      answer();
      if (info.isProxy) end(() => reject(new ProxyProblem(login ? 'El proxy no aceptó el usuario o la contraseña.' : 'El proxy pide usuario y contraseña.')));
    });
    request.on('response', (response) => {
      let body = '';
      response.on('data', (chunk) => {
        body += chunk.toString('utf8');
        if (body.length > MAX_ANSWER) request.abort();
      });
      response.on('end', () =>
        end(() => {
          if (response.statusCode === 407) return reject(new ProxyProblem('El proxy no aceptó el usuario o la contraseña.'));
          try {
            resolve(JSON.parse(body));
          } catch {
            resolve(null);
          }
        }),
      );
    });
    request.on('error', (error) => {
      const problem = proxyProblem(error.message);
      end(() => reject(problem ? new ProxyProblem(problem) : error));
    });
    request.end();
  });
}

/** Null when the proxy works and no service could say. Throws ProxyProblem when it's the proxy that doesn't. */
export async function askPlace(ses: Session, login: ProxyLogin | null): Promise<Place | null> {
  let silent = 0;
  for (const url of PLACE_SERVICES) {
    try {
      const place = readPlace(await read(ses, url, login));
      if (place) return place;
    } catch (error) {
      if (error instanceof ProxyProblem) throw error;
      silent++;
    }
  }
  // Two services of two companies, and neither got through.
  if (silent === PLACE_SERVICES.length) throw new ProxyProblem('El proxy no respondió a tiempo.');
  return null;
}
