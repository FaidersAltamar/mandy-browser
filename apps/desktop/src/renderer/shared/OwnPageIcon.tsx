import { cssOklch } from '@chord/tokens';
import { Archive, Bot, CalendarClock, House, Store, type LucideIcon } from 'lucide-react';
import type { CSSProperties } from 'react';
import styles from './Favicon.module.css';

interface OwnPage {
  icon: LucideIcon;
  hue: number;
  chroma: number;
}

/** Mandy's own pages (chord://), each with a glyph and a color of its own, so no two of them look alike in a list. */
export function ownPage(url: string): OwnPage | null {
  if (!/^chord:\/\//i.test(url)) return null;
  if (!/^chord:\/\/home\b/i.test(url)) return { icon: Archive, hue: 260, chroma: 0.03 };
  const hash = url.includes('#') ? url.slice(url.indexOf('#') + 1) : '';
  let route = hash;
  try {
    route = decodeURIComponent(hash);
  } catch {
    // A fragment that isn't escaped right is still read as it is.
  }
  switch (route.split('/')[0]) {
    case 'actividad':
      return { icon: Bot, hue: 300, chroma: 0.17 };
    case 'tareas':
      return { icon: CalendarClock, hue: 60, chroma: 0.15 };
    case 'extensiones':
      return { icon: Store, hue: 264, chroma: 0.24 };
    default:
      return { icon: House, hue: 230, chroma: 0.13 };
  }
}

/** One of Mandy's own pages' icon: its glyph, white on its color, the size of a site's icon. */
export function OwnPageIcon({ url }: { url: string }) {
  const page = ownPage(url) ?? { icon: House, hue: 230, chroma: 0.13 };
  const style = { '--own-bg': cssOklch({ l: 0.52, c: page.chroma, h: page.hue }), '--own-fg': cssOklch({ l: 1, c: 0, h: 0 }) } as CSSProperties;
  return (
    <span className={styles.own} style={style} aria-hidden>
      <page.icon size={11} strokeWidth={2.25} />
    </span>
  );
}
