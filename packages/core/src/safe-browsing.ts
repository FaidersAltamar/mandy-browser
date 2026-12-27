/**
 * Safe Browsing (ARCHITECTURE.md §14.5, decision D7): what a warning says.
 * Google's terms for the Safe Browsing API shape every line here
 * (developers.google.com/safe-browsing/v4/usage-limits): a warning never says
 * a page is certainly unsafe, links to Google's page about the threat, and
 * credits Google with "Advisory provided by Google". Before protection is on,
 * Chord says it isn't perfect: it can miss a site, and flag one by mistake.
 */

/** The threats Chord warns about: Google's SOCIAL_ENGINEERING, MALWARE and UNWANTED_SOFTWARE. */
export type ThreatKind = 'phishing' | 'malware' | 'unwanted';

/** A page, or a frame inside it, that's on one of Google's lists (a tab's `live.threat`). */
export interface PageThreat {
  kind: ThreatKind;
  /** The page's address: where "Visit anyway" goes. */
  url: string;
  /** The frame inside the page that's on the list, when it's a frame and not the page itself. */
  frameUrl: string | null;
}

/** Shown beside the switch in Settings → Privacy, on first run's step, and on the offer to turn it on. */
export const SAFE_BROWSING_NOTICE =
  'Mandy compara las direcciones que visitas con las listas de Google en esta computadora. Solo cuando una coincide, envía a Google una huella parcial y corta de la dirección, nunca la dirección completa. Google ve tu dirección IP cuando Mandy descarga las listas o consulta una coincidencia. La protección no es perfecta: puede pasar por alto un sitio peligroso o marcar uno seguro por error.';

/** The attribution every warning carries, linked to Google's advisory. */
export const SAFE_BROWSING_ADVISORY = { label: 'Aviso proporcionado por Google', url: 'https://developers.google.com/safe-browsing/v4/advisory' } as const;

/**
 * Google's own pages about each threat, for "Learn more": the ones its terms
 * link to, at the addresses they now redirect to (checked 2026-10-23).
 */
export const THREAT_LEARN_MORE: Record<ThreatKind, { label: string; url: string }> = {
  phishing: { label: 'Más información sobre el phishing', url: 'https://developers.google.com/search/docs/monitor-debug/security/social-engineering' },
  malware: { label: 'Más información sobre el malware', url: 'https://developers.google.com/search/docs/monitor-debug/security/malware' },
  unwanted: { label: 'Más información sobre el software no deseado', url: 'https://www.google.com/about/unwanted-software-policy.html' },
};

export interface ThreatCopy {
  title: string;
  body: string;
}

/** What the frame says instead of a page on a list. `host`: the page's (or the frame's) site. Always hedged. */
export function describeThreat(threat: Pick<PageThreat, 'kind' | 'frameUrl'>, host: string, frameHost: string | null = null): ThreatCopy {
  const site = host || 'Este sitio';
  const where = threat.frameUrl ? `Parte de esta página viene de ${frameHost || 'un sitio'}, que` : site;
  switch (threat.kind) {
    case 'phishing':
      return {
        title: 'Es posible que este sitio intente engañarte.',
        body: `${where} está en la lista de Google de sitios sospechosos de phishing. Los sitios así se hacen pasar por alguien de confianza para obtener tus contraseñas, números de tarjeta u otros datos.`,
      };
    case 'malware':
      return {
        title: 'Es posible que este sitio dañe tu computadora.',
        body: `${where} está en la lista de Google de sitios sospechosos de propagar malware: software que puede robar tu información o dañar tus archivos.`,
      };
    case 'unwanted':
      return {
        title: 'Es posible que este sitio intente instalar software no deseado.',
        body: `${where} está en la lista de Google de sitios sospechosos de ofrecer programas que cambian tu navegador o tu computadora sin preguntar.`,
      };
  }
}

/** The downloads panel's line for a file Chord is holding. */
export function describeHeldDownload(kind: ThreatKind): string {
  switch (kind) {
    case 'malware':
      return 'Es posible que este archivo sea malware. Mandy lo pausó.';
    case 'unwanted':
      return 'Es posible que este archivo sea software no deseado. Mandy lo pausó.';
    case 'phishing':
      return 'Este archivo viene de un sitio sospechoso de phishing. Mandy lo pausó.';
  }
}
