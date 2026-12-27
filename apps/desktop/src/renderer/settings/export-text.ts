/**
 * What Your data's Export card says while Chord writes, and after (Settings → Your data, YourData.tsx). Plain
 * TypeScript, apart from the card, so it's tested without a renderer.
 */
import { plural } from '@chord/core';
import type { ExportProgress } from '@chord/ipc';

const numbers = new Intl.NumberFormat('es');

/** "3.8 MB", "640 KB". */
function fileSize(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  if (bytes >= 1_000) return `${Math.round(bytes / 1_000)} KB`;
  return plural(bytes, 'byte');
}

/** What the line under the bar says while Chord writes; once saved, with the passwords in it or how many were left out. */
export function exportText(p: ExportProgress): string {
  switch (p.phase) {
    case 'key':
      return 'Protegiendo el archivo con tu frase de contraseña…';
    case 'setup':
      return 'Guardando tu configuración…';
    case 'today':
      return 'Guardando pestañas no fijadas…';
    case 'history':
      return `Guardando historial: ${numbers.format(p.done)} de ${plural(p.total, 'página')}`;
    case 'assistant':
      return `Guardando chats del asistente: ${numbers.format(p.done)} de ${plural(p.total, 'chat')}`;
    case 'done':
      return `Se guardó ${p.name}, ${fileSize(p.bytes ?? 0)}${p.passwords !== undefined ? `, con ${plural(p.passwords, 'contraseña')}` : ''}${p.passwordsLeftOut ? `. ${p.passwordsLeftOut === 1 ? 'Tu' : 'Tus'} ${plural(p.passwordsLeftOut, 'contraseña')} ${p.passwordsLeftOut === 1 ? 'quedó' : 'quedaron'} fuera` : ''}${p.skipped ? `. ${plural(p.skipped, 'elemento')} demasiado ${p.skipped === 1 ? 'grande' : 'grandes'} para el archivo (más de 32 MB) ${p.skipped === 1 ? 'quedó' : 'quedaron'} fuera.` : ''}`;
    case 'failed':
      if (p.problem === 'locked') return 'Tus contraseñas se bloquearon mientras se escribía el archivo, así que no se conservó. Desbloquéalas y vuelve a guardar.';
      return p.problem === 'read' ? 'Mandy no pudo leer tus datos para escribir el archivo. Elige dónde guardarlo para intentarlo de nuevo.' : 'Mandy no pudo guardar ahí. Elige otro lugar.';
  }
}
