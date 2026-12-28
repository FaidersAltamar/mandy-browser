/** *Apariencia del sitio* (ARCHITECTURE.md §9, *Identidad*): how a site is shown in the antidetect version, or all of them. */
export const SITE_MODES = ['original', 'dark', 'light'] as const;
export interface SiteLook {
  mode: (typeof SITE_MODES)[number];
  /** Percent: 50 to 150, 50 to 150, 0 to 100. */
  brightness: number;
  contrast: number;
  sepia: number;
}
export const ORIGINAL_LOOK: SiteLook = { mode: 'original', brightness: 100, contrast: 100, sepia: 0 };
/** What it's kept under for every site; a site's own goes first. */
export const EVERY_SITE = '*';
export const MAX_LOOKS = 500;

/** Where you sign in is shown as it is: what's on it has to be told from a copy. */
const SIGN_IN = ['accounts.google.com', 'login.microsoftonline.com', 'login.live.com', 'appleid.apple.com', 'idmsa.apple.com'];
export const canLook = (host: string): boolean => host !== '' && !SIGN_IN.includes(host) && !/^(login|signin|auth|accounts?|sso)\./.test(host);

export const isOriginal = (look: SiteLook): boolean => (Object.keys(ORIGINAL_LOOK) as (keyof SiteLook)[]).every((k) => look[k] === ORIGINAL_LOOK[k]);

export function cleanLooks(value: unknown): Record<string, SiteLook> {
  const out: Record<string, SiteLook> = {};
  if (!value || typeof value !== 'object') return out;
  const within = (n: unknown, min: number, max: number, base: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(Math.max(min, Math.min(max, n))) : base);
  for (const [host, raw] of Object.entries(value as Record<string, unknown>).slice(-MAX_LOOKS)) {
    if (!host || host.length > 253 || !raw || typeof raw !== 'object') continue;
    const v = raw as Record<string, unknown>;
    out[host] = {
      mode: SITE_MODES.find((m) => m === v['mode']) ?? 'original',
      brightness: within(v['brightness'], 50, 150, 100),
      contrast: within(v['contrast'], 50, 150, 100),
      sepia: within(v['sepia'], 0, 100, 0),
    };
  }
  return out;
}

export const lookFor = (looks: Record<string, SiteLook>, host: string): SiteLook => (canLook(host) ? (looks[host] ?? looks[EVERY_SITE]) : null) ?? ORIGINAL_LOOK;

/** `dark`: what the page shows by itself. Null: nothing to change. */
export function lookCss(look: SiteLook, dark: boolean): string | null {
  const turned = (look.mode === 'dark' && !dark) || (look.mode === 'light' && dark);
  const filters = [
    ...(turned ? ['invert(1)', 'hue-rotate(180deg)'] : []),
    ...(look.brightness === 100 ? [] : [`brightness(${look.brightness}%)`]),
    ...(look.contrast === 100 ? [] : [`contrast(${look.contrast}%)`]),
    ...(look.sepia === 0 ? [] : [`sepia(${look.sepia}%)`]),
  ];
  if (filters.length === 0) return null;
  // Turned over, what's a picture is turned back. A page with no color of its own is white or black under it.
  const pictures = turned ? 'img, video, canvas, picture > img, iframe, embed, object, [style*="background-image"] { filter: invert(1) hue-rotate(180deg) !important; }' : '';
  return `html { filter: ${filters.join(' ')} !important; ${turned ? `background-color: ${dark ? '#111' : '#fff'} !important;` : ''} } ${pictures}`;
}
