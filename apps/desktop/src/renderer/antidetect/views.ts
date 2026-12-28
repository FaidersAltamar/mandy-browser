/** The version's own pages, by name: how the window's tab and address say each. */
import { Activity, Cable, CircleHelp, Cookie, History, IdCard, Info, MonitorCog, MousePointerClick, Network, Puzzle, SlidersHorizontal, Trash2, UserPlus, type LucideIcon } from 'lucide-react';

export const PROFILE_PAGES = [
  { id: 'info', label: 'Información de perfil', icon: IdCard },
  { id: 'proxy', label: 'Conexión y proxy', icon: Cable },
  { id: 'device', label: 'Parámetros del dispositivo', icon: MonitorCog },
  { id: 'cookies', label: 'Gestionar cookies', icon: Cookie },
  { id: 'history', label: 'Historial de navegación', icon: History },
  { id: 'addons', label: 'Add-ons', icon: Puzzle },
] as const;
export type ProfilePage = (typeof PROFILE_PAGES)[number]['id'];

const VIEWS: Record<string, { tab: string; address?: string; icon: LucideIcon }> = {
  new: { tab: 'Nuevo perfil', icon: UserPlus },
  proxies: { tab: 'Gestionar proxies', icon: Network },
  general: { tab: 'Configuración general', icon: SlidersHorizontal },
  about: { tab: 'Acerca de', icon: Info },
  support: { tab: 'Soporte', icon: CircleHelp },
  activity: { tab: 'Historial de actividad', icon: Activity },
  deleted: { tab: 'Perfiles eliminados', address: 'Historial de perfiles eliminados', icon: Trash2 },
  select: { tab: 'Modo de selección', icon: MousePointerClick },
};

export function viewNamed(view: string): { tab: string; address: string; icon: LucideIcon } {
  const own = VIEWS[view];
  if (own) return { address: own.tab, ...own };
  const page = PROFILE_PAGES.find((p) => p.id === view.split('/')[1]) ?? PROFILE_PAGES[0];
  return { tab: 'Ajustes de perfil', address: page.label, icon: page.icon };
}
