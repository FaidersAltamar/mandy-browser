/** Small pure helpers for page actions (zoom, copy as link) and load-error copy. */

/** Chromium's zoom presets, so ⌘+ / ⌘− land where Chrome users expect. */
const ZOOM_LEVELS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5] as const;

/** The next preset above (1) or below (-1) the current factor; stays put at either end. */
export function zoomStep(factor: number, direction: 1 | -1): number {
  const epsilon = 0.001;
  if (direction > 0) return ZOOM_LEVELS.find((z) => z > factor + epsilon) ?? ZOOM_LEVELS[ZOOM_LEVELS.length - 1]!;
  return [...ZOOM_LEVELS].reverse().find((z) => z < factor - epsilon) ?? ZOOM_LEVELS[0];
}

/** `[title](url)`, with brackets in the title escaped and parentheses in the URL encoded. */
/**
 * Whether a page's `data:` icon is worth showing: an image type with some
 * bytes, under the size limit. Pages use `data:,` to mean "no icon"
 * (example.com does), which would otherwise show as a broken image.
 */
export function usableDataIcon(url: string, maxBytes: number): boolean {
  const match = /^data:(image\/[\w.+-]+)(;[^,]*)?,(.+)$/is.exec(url);
  if (!match) return false;
  const base64 = /;base64/i.test(match[2] ?? '');
  const size = base64 ? Math.floor((match[3]!.length * 3) / 4) : match[3]!.length;
  return size > 0 && size <= maxBytes;
}

export function markdownLink(title: string, url: string): string {
  const text = (title.trim() || url).replace(/([\\[\]])/g, '\\$1');
  const href = url.replace(/\(/g, '%28').replace(/\)/g, '%29');
  return `[${text}](${href})`;
}

export interface LoadErrorCopy {
  /** `proxy`: the proxy Chord sends pages through failed (the frame offers its settings too). */
  kind: 'offline' | 'not-found' | 'unreachable' | 'insecure' | 'blocked' | 'proxy' | 'failed';
  title: string;
  body: string;
  /** Certificate errors offer a way back, not a retry: retrying an insecure connection doesn't make it safe. */
  action: 'retry' | 'back';
}

/**
 * Friendly copy for a Chromium net error (net/base/net_error_list.h): the
 * frame shows this instead of a blank page. `name` is the ERR_ code, shown
 * small for people who want it.
 */
export function describeLoadError(code: number, host: string): LoadErrorCopy & { name: string } {
  const name = NET_ERROR_NAMES[code] ?? `ERR_${Math.abs(code)}`;
  const site = host || 'Este sitio';
  if (code === -106 || code === -21) {
    return { kind: 'offline', name, title: 'No tienes conexión.', body: 'Las páginas que tienes abiertas seguirán funcionando; las nuevas se cargarán cuando vuelvas a conectarte.', action: 'retry' };
  }
  if (code === -105 || code === -137) {
    return { kind: 'not-found', name, title: `No se encuentra ${site}.`, body: 'Revisa si la dirección tiene algún error o búscala.', action: 'retry' };
  }
  // The proxy (ARCHITECTURE.md §9, Proxies): its own failures, never a reason to load the page without it.
  if (code === -130) {
    return { kind: 'proxy', name, title: 'No se puede conectar con el proxy.', body: 'Mandy envía esta página a través de un proxy, y el proxy no responde. Comprueba que esté funcionando o cámbialo en los ajustes de Proxy.', action: 'retry' };
  }
  if (code === -111 || code === -120 || code === -121 || code === -186) {
    return { kind: 'proxy', name, title: `El proxy no pudo conectar con ${host || 'este sitio'}.`, body: 'El proxy respondió, pero no pudo conectarse al sitio. Puede que el sitio no funcione o que el proxy no lo permita.', action: 'retry' };
  }
  if (code === -336) {
    return { kind: 'proxy', name, title: 'Mandy no puede usar este proxy.', body: 'No es un tipo de proxy al que Mandy pueda conectarse. Revísalo en los ajustes de Proxy.', action: 'retry' };
  }
  if (code === -131 || code === -327 || code === -367) {
    return {
      kind: 'proxy',
      name,
      title: 'No se puede cargar el archivo de configuración del proxy.',
      body: 'Mandy busca su proxy en un archivo que no pudo cargar, así que no abrió la página sin él. Revisa la dirección del archivo en los ajustes de Proxy.',
      action: 'retry',
    };
  }
  if (code === -136) {
    return { kind: 'proxy', name, title: 'El certificado del proxy no es válido.', body: 'Alguien podría estar leyendo o cambiando lo que pasa por él, así que Mandy no se conectó.', action: 'back' };
  }
  if (code === -115 || code === -127 || code === -364) {
    return {
      kind: 'proxy',
      name,
      title: 'El proxy necesita que inicies sesión.',
      body: code !== -115 ? 'Vuelve a intentarlo e inicia sesión cuando el proxy te lo pida.' : 'Pide un tipo de inicio de sesión que Mandy no puede hacer. Prueba otro proxy o pregunta a quien lo administra.',
      action: 'retry',
    };
  }
  if (code <= -200 && code > -300) {
    return {
      kind: 'insecure',
      name,
      title: 'Esta conexión no es privada.',
      body: `${site} envió un certificado en el que Mandy no puede confiar, así que alguien podría estar leyendo o cambiando lo que ves. Mandy no lo abrió.`,
      action: 'back',
    };
  }
  if (code === -20 || code === -27 || code === -301 || code === -312) {
    return { kind: 'blocked', name, title: `Se bloqueó ${site}.`, body: 'Algo en esta computadora o en la red impidió que se cargara.', action: 'back' };
  }
  if ([-7, -100, -101, -102, -104, -109, -118, -324].includes(code)) {
    return { kind: 'unreachable', name, title: `No se puede acceder a ${site}.`, body: 'Puede que no funcione o que esté lento ahora. Volver a intentarlo en un momento suele funcionar.', action: 'retry' };
  }
  return { kind: 'failed', name, title: 'Esta página no se cargó.', body: 'Algo salió mal en el camino. Volver a intentarlo suele funcionar.', action: 'retry' };
}

const NET_ERROR_NAMES: Record<number, string> = {
  [-7]: 'ERR_TIMED_OUT',
  [-20]: 'ERR_BLOCKED_BY_CLIENT',
  [-21]: 'ERR_NETWORK_CHANGED',
  [-27]: 'ERR_BLOCKED_BY_RESPONSE',
  [-100]: 'ERR_CONNECTION_CLOSED',
  [-101]: 'ERR_CONNECTION_RESET',
  [-102]: 'ERR_CONNECTION_REFUSED',
  [-104]: 'ERR_CONNECTION_FAILED',
  [-105]: 'ERR_NAME_NOT_RESOLVED',
  [-106]: 'ERR_INTERNET_DISCONNECTED',
  [-109]: 'ERR_ADDRESS_UNREACHABLE',
  [-111]: 'ERR_TUNNEL_CONNECTION_FAILED',
  [-115]: 'ERR_PROXY_AUTH_UNSUPPORTED',
  [-118]: 'ERR_CONNECTION_TIMED_OUT',
  [-120]: 'ERR_SOCKS_CONNECTION_FAILED',
  [-121]: 'ERR_SOCKS_CONNECTION_HOST_UNREACHABLE',
  [-127]: 'ERR_PROXY_AUTH_REQUESTED',
  [-130]: 'ERR_PROXY_CONNECTION_FAILED',
  [-131]: 'ERR_MANDATORY_PROXY_CONFIGURATION_FAILED',
  [-136]: 'ERR_PROXY_CERTIFICATE_INVALID',
  [-137]: 'ERR_NAME_RESOLUTION_FAILED',
  [-186]: 'ERR_PROXY_UNABLE_TO_CONNECT_TO_DESTINATION',
  [-200]: 'ERR_CERT_COMMON_NAME_INVALID',
  [-201]: 'ERR_CERT_DATE_INVALID',
  [-202]: 'ERR_CERT_AUTHORITY_INVALID',
  [-207]: 'ERR_CERT_INVALID',
  [-301]: 'ERR_DISALLOWED_URL_SCHEME',
  [-312]: 'ERR_UNSAFE_PORT',
  [-324]: 'ERR_EMPTY_RESPONSE',
  [-327]: 'ERR_PAC_SCRIPT_FAILED',
  [-336]: 'ERR_NO_SUPPORTED_PROXIES',
  [-364]: 'ERR_PROXY_AUTH_REQUESTED_WITH_NO_CONNECTION',
  [-367]: 'ERR_PAC_SCRIPT_TERMINATED',
};
