/**
 * Chord Player's install wording, shared by the DRM notice (popover) and
 * Settings → General → Chord Player (DESIGN.md §7.14), so both say the same.
 */
import type { PlayerFailure, PlayerOffer } from '@chord/ipc';

/** Why installing or starting Chord Player failed, in a sentence. */
export const PLAYER_FAILURES: Record<PlayerFailure, string> = {
  download: 'Mandy Player no se descargó. Revisa tu conexión e inténtalo de nuevo.',
  verify: 'La descarga no coincidía con su firma, así que Mandy no la instaló.',
  unpack: 'No se pudo descomprimir Mandy Player. Revisa que haya espacio en el disco e inténtalo de nuevo.',
  start: 'Mandy Player no se inició.',
  widevine: 'Mandy Player no pudo obtener Widevine de Google. Revisa tu conexión e inténtalo de nuevo.',
};

const PLAYER_PHASES = { downloading: 'Descargando Mandy Player', checking: 'Revisando la descarga', unpacking: 'Descomprimiendo Mandy Player' } as const;

/** About this many megabytes, as file sizes are shown (decimal). */
export const megabytes = (bytes: number): number => Math.max(1, Math.round(bytes / 1_000_000));

/** The line over the progress bar: *Downloading Chord Player · 42%*, *Checking the download*, *Unpacking Chord Player · 80%*. */
export function installingLabel(offer: Extract<PlayerOffer, { state: 'installing' }>): string {
  return offer.phase === 'checking' ? PLAYER_PHASES.checking : `${PLAYER_PHASES[offer.phase]} · ${offer.percent}%`;
}
