/** The periods the activity is looked through by. */
import { dayKey, isDay } from '@chord/core';

export const PERIODS = [
  { value: 'all', label: 'Todos' },
  { value: 'today', label: 'Hoy' },
  { value: 'yesterday', label: 'Ayer' },
  { value: '7', label: 'Últimos 7 días' },
  { value: '30', label: 'Últimos 30 días' },
  { value: 'week', label: 'Esta semana' },
  { value: 'lastWeek', label: 'La semana pasada' },
  { value: 'month', label: 'Este mes' },
  { value: 'lastMonth', label: 'El mes pasado' },
  { value: 'year', label: 'Este año' },
  { value: 'lastYear', label: 'El año pasado' },
  { value: 'custom', label: 'Personalizado' },
] as const;
export type Period = (typeof PERIODS)[number]['value'];

/** Its first day and its last, both in it; null at an open end. Weeks start on Monday. */
export function daysOf(period: Period, now: number, custom: { from: string; to: string }): { from: string | null; to: string | null } {
  const at = new Date(now);
  const [y, m, d] = [at.getFullYear(), at.getMonth(), at.getDate()];
  const monday = d - ((at.getDay() + 6) % 7);
  const between = (from: Date, to: Date) => ({ from: dayKey(from), to: dayKey(to) });
  switch (period) {
    case 'all':
      return { from: null, to: null };
    case 'today':
      return between(at, at);
    case 'yesterday':
      return between(new Date(y, m, d - 1), new Date(y, m, d - 1));
    case '7':
    case '30':
      return between(new Date(y, m, d - Number(period) + 1), at);
    case 'week':
      return between(new Date(y, m, monday), at);
    case 'lastWeek':
      return between(new Date(y, m, monday - 7), new Date(y, m, monday - 1));
    case 'month':
      return between(new Date(y, m, 1), at);
    case 'lastMonth':
      return between(new Date(y, m - 1, 1), new Date(y, m, 0));
    case 'year':
      return between(new Date(y, 0, 1), at);
    case 'lastYear':
      return between(new Date(y - 1, 0, 1), new Date(y - 1, 11, 31));
    case 'custom':
      return { from: isDay(custom.from) ? custom.from : null, to: isDay(custom.to) ? custom.to : null };
  }
}

export const isWithin = (at: number, { from, to }: { from: string | null; to: string | null }): boolean => {
  const day = dayKey(at);
  return (from === null || day >= from) && (to === null || day <= to);
};
