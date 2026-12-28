/** The kinds the activity is looked through by, from what each entry says was done (main/antidetect/activity.ts). */
export const KINDS = [
  { id: 'all', label: 'Todos' },
  { id: 'runs', label: 'Inicio y Pausa' },
  { id: 'made', label: 'Creaciones' },
  { id: 'edited', label: 'Ediciones' },
  { id: 'erased', label: 'Eliminaciones' },
] as const;
export type Kind = (typeof KINDS)[number]['id'];

const OWN: Record<string, Kind> = { Iniciado: 'runs', 'En pausa': 'runs', 'Perfil creado': 'made', 'Enviado a la papelera': 'erased', 'Enviado a Eliminados': 'erased', 'Eliminado para siempre': 'erased' };
export const kindOf = (what: string): Kind => OWN[what] ?? 'edited';
