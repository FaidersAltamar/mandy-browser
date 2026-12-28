/**
 * Where an antidetect space seems to be: what a site can tell from the address it goes out by, so its clock, its
 * languages and its location say the same. Only behind a proxy (main's antidetect/ask.ts asks, through that proxy);
 * without one the address is this computer's, and so is everything else.
 */

export interface Place {
  ip: string;
  /** ISO 3166, two capitals. */
  country: string;
  city: string;
  timezone: string;
  latitude: number;
  longitude: number;
}

/** The language each country's browsers are mostly set to. English is added after it (languagesFor). */
const LANGUAGES: Record<string, string> = {
  es: 'AR BO CL CO CR CU DO EC ES GQ GT HN MX NI PA PE PR PY SV UY VE',
  pt: 'AO BR CV MZ PT',
  fr: 'BF BJ CD CG CI CM FR GA LU MC MG ML NE SN TG',
  de: 'AT CH DE LI',
  it: 'IT SM VA',
  nl: 'BE NL SR',
  ar: 'AE BH DZ EG IQ JO KW LB LY MA OM PS QA SA SY TN YE',
  ru: 'BY KG KZ RU',
  uk: 'UA',
  pl: 'PL',
  cs: 'CZ',
  sk: 'SK',
  hu: 'HU',
  ro: 'MD RO',
  bg: 'BG',
  el: 'CY GR',
  tr: 'TR',
  he: 'IL',
  fa: 'IR',
  sr: 'RS',
  hr: 'HR',
  sl: 'SI',
  sq: 'AL',
  sv: 'SE',
  da: 'DK',
  nb: 'NO',
  fi: 'FI',
  et: 'EE',
  lv: 'LV',
  lt: 'LT',
  ja: 'JP',
  ko: 'KR',
  zh: 'CN HK MO TW',
  th: 'TH',
  vi: 'VN',
  id: 'ID',
  ms: 'MY',
  ka: 'GE',
  hy: 'AM',
  az: 'AZ',
  uz: 'UZ',
};
const LANGUAGE_OF = new Map(Object.entries(LANGUAGES).flatMap(([language, countries]) => countries.split(' ').map((country) => [country, language] as const)));
/** English-speaking countries whose browsers have an English of their own; anywhere else unlisted is set to American English. */
const ENGLISH = new Set(['AU', 'CA', 'GB', 'IE', 'IN', 'NZ', 'ZA']);

/** A country's languages, in the order a browser there asks for them. */
export function languagesFor(country: string): string[] {
  const code = country.toUpperCase();
  const language = LANGUAGE_OF.get(code);
  if (language) return [`${language}-${code}`, language, 'en-US', 'en'];
  return ENGLISH.has(code) ? [`en-${code}`, 'en-US', 'en'] : ['en-US', 'en'];
}

export function validTimezone(value: string): boolean {
  if (!value || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** A language tag as a browser gives it ("es-CO"), or null. */
export function languageTag(value: string): string | null {
  if (value.length > 20) return null;
  try {
    return Intl.getCanonicalLocales(value.trim())[0] ?? null;
  } catch {
    return null;
  }
}

/** The answer of either service main asks (ipinfo.io, ipwho.is): null unless it's whole, since half a place contradicts itself. */
export function readPlace(value: unknown): Place | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const text = (key: string) => (typeof v[key] === 'string' ? (v[key] as string).trim() : '');
  const zone = v['timezone'];
  const timezone = typeof zone === 'string' ? zone : zone && typeof zone === 'object' ? String((zone as Record<string, unknown>)['id'] ?? '') : '';
  const loc = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(text('loc'));
  const latitude = loc ? Number(loc[1]) : v['latitude'];
  const longitude = loc ? Number(loc[2]) : v['longitude'];
  const country = (text('country_code') || text('country')).toUpperCase();
  const ip = text('ip');
  if (!/^[0-9a-fA-F.:]{3,45}$/.test(ip) || !/^[A-Z]{2}$/.test(country) || !validTimezone(timezone)) return null;
  if (typeof latitude !== 'number' || typeof longitude !== 'number' || !(Math.abs(latitude) <= 90) || !(Math.abs(longitude) <= 180)) return null;
  return { ip, country, city: text('city').slice(0, 80), timezone, latitude, longitude };
}
