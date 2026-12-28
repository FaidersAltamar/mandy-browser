/** The pieces Mandy's extension store is made of: categories, stars, the install button, cards and shelves. */
import type { StoreItem } from '@chord/ipc';
import { cssOklch, SWATCHES } from '@chord/tokens';
import {
  Accessibility,
  Blocks,
  CalendarCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  CodeXml,
  Download,
  Gamepad2,
  GraduationCap,
  HeartPulse,
  House,
  Loader2,
  MessageCircle,
  Newspaper,
  Palette,
  PartyPopper,
  Plane,
  Puzzle,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import styles from './Store.module.css';

type Swatch = keyof typeof SWATCHES;

export interface Category {
  id: string | null;
  label: string;
  icon: LucideIcon;
  swatch: Swatch;
}

export const CATEGORIES: Category[] = [
  { id: null, label: 'Destacadas', icon: Sparkles, swatch: 'mandy' },
  { id: 'productivity/tools', label: 'Herramientas', icon: Wrench, swatch: 'sky' },
  { id: 'productivity/workflow', label: 'Trabajo y planificación', icon: CalendarCheck, swatch: 'periwinkle' },
  { id: 'make_chrome_yours/privacy', label: 'Privacidad y seguridad', icon: ShieldCheck, swatch: 'moss' },
  { id: 'productivity/communication', label: 'Comunicación', icon: MessageCircle, swatch: 'lagoon' },
  { id: 'productivity/developer', label: 'Desarrolladores', icon: CodeXml, swatch: 'lilac' },
  { id: 'productivity/education', label: 'Educación', icon: GraduationCap, swatch: 'honey' },
  { id: 'make_chrome_yours/functionality', label: 'Funciones', icon: Blocks, swatch: 'mint' },
  { id: 'make_chrome_yours/accessibility', label: 'Accesibilidad', icon: Accessibility, swatch: 'orchid' },
  { id: 'lifestyle/shopping', label: 'Compras', icon: ShoppingBag, swatch: 'tangerine' },
  { id: 'lifestyle/entertainment', label: 'Entretenimiento', icon: Clapperboard, swatch: 'rose' },
  { id: 'lifestyle/social', label: 'Redes sociales', icon: Users, swatch: 'coral' },
  { id: 'lifestyle/news', label: 'Noticias', icon: Newspaper, swatch: 'graphite' },
  { id: 'lifestyle/art', label: 'Arte y diseño', icon: Palette, swatch: 'lilac' },
  { id: 'lifestyle/travel', label: 'Viajes', icon: Plane, swatch: 'lagoon' },
  { id: 'lifestyle/well_being', label: 'Bienestar', icon: HeartPulse, swatch: 'mint' },
  { id: 'lifestyle/games', label: 'Juegos', icon: Gamepad2, swatch: 'coral' },
  { id: 'lifestyle/fun', label: 'Diversión', icon: PartyPopper, swatch: 'honey' },
  { id: 'lifestyle/household', label: 'Hogar', icon: House, swatch: 'moss' },
];

export const categoryOf = (id: string | null): Category | null => CATEGORIES.find((c) => c.id === id) ?? null;

/** A category's color, for `--tile` (and the brand's, for the rest of the store). */
export const tile = (swatch: Swatch): CSSProperties => ({ '--tile': cssOklch(SWATCHES[swatch]) }) as CSSProperties;

/** Mandy's blue, deeper and brighter, whatever color the chord is: the store is Mandy's own. */
export const BRAND: CSSProperties = {
  '--brand': cssOklch(SWATCHES.mandy),
  '--brand-deep': cssOklch({ l: 0.3, c: 0.17, h: 266 }),
  '--brand-bright': cssOklch({ l: 0.62, c: 0.2, h: 252 }),
  '--brand-fg': cssOklch({ l: 1, c: 0, h: 0 }),
} as CSSProperties;

const compact = new Intl.NumberFormat('es', { notation: 'compact', maximumFractionDigits: 1 });
export const countText = (n: number) => compact.format(n);
export const usersText = (n: number) => (n > 0 ? `${compact.format(n)} usuarios` : 'Nueva');
export const ratingText = (r: number) => r.toLocaleString('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function Stars({ value, size = 12 }: { value: number; size?: number }) {
  const row = Array.from({ length: 5 }, (_, i) => <Star key={i} size={size} strokeWidth={0} fill="currentColor" />);
  return (
    <span className={styles.starRow} role="img" aria-label={`${ratingText(value)} de 5 estrellas`}>
      <span className={styles.starsEmpty}>{row}</span>
      <span className={styles.starsFull} style={{ inlineSize: `${(value / 5) * 100}%` }}>
        {row}
      </span>
    </span>
  );
}

/** An image of the store's that tries again, a little later each time, when it doesn't load: the store's image host turns some of a burst away. */
function useRetried(src: string | null): { url: string | null; failed: boolean; onError(): void } {
  const [tries, setTries] = useState(0);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => {
      setWaiting(false);
      setTries((t) => t + 1);
    }, RETRY_AFTER_MS * 2 ** tries);
    return () => clearTimeout(timer);
  }, [waiting, tries]);
  return {
    url: src && !waiting ? (tries ? `${src}#${tries}` : src) : null,
    failed: !src || tries >= RETRIES,
    onError: () => {
      if (tries < RETRIES) setWaiting(true);
      else setTries(RETRIES);
    },
  };
}
const RETRIES = 3;
const RETRY_AFTER_MS = 800;

export function Icon({ src, size, className, eager }: { src: string | null; size: number; className?: string; eager?: boolean }) {
  const image = useRetried(src);
  const classes = [styles.icon, className].filter(Boolean).join(' ');
  return !image.failed ? (
    image.url ? (
      <img className={classes} src={image.url} alt="" width={size} height={size} loading={eager ? 'eager' : 'lazy'} draggable={false} onError={image.onError} />
    ) : (
      <span className={classes} style={{ inlineSize: size, blockSize: size }} aria-hidden />
    )
  ) : (
    <span className={[styles.iconFallback, className].filter(Boolean).join(' ')} style={{ inlineSize: size, blockSize: size }} aria-hidden>
      <Puzzle size={size / 2} strokeWidth={1.75} />
    </span>
  );
}

/** A listing's wide picture, or its icon on its category's color when it has none. */
export function Banner({ item, className }: { item: StoreItem; className?: string }) {
  const image = useRetried(item.banner);
  const category = categoryOf(item.category) ?? CATEGORIES[0]!;
  return (
    <span className={[styles.banner, className].filter(Boolean).join(' ')} style={tile(category.swatch)} aria-hidden>
      {!image.failed ? (
        image.url && <img className={styles.bannerImage} src={image.url} alt="" loading="lazy" draggable={false} onError={image.onError} />
      ) : (
        <span className={styles.bannerFallback}>
          <Icon src={item.icon} size={56} />
        </span>
      )}
    </span>
  );
}

/** Install: what it's doing for each extension, and the error of its last try. */
export interface Installing {
  busy: Set<string>;
  errors: Record<string, string>;
  install(id: string): void;
}

export function InstallButton({ item, installing, size = 'small' }: { item: { id: string; installed: boolean }; installing: Installing; size?: 'small' | 'large' }) {
  const busy = installing.busy.has(item.id);
  if (item.installed)
    return (
      <span className={styles.installed} data-size={size}>
        <Check size={size === 'large' ? 16 : 14} strokeWidth={2.5} aria-hidden />
        Instalada
      </span>
    );
  return (
    <button
      type="button"
      className={styles.install}
      data-size={size}
      disabled={busy}
      onClick={(e) => {
        e.stopPropagation();
        installing.install(item.id);
      }}
    >
      {busy ? (
        <Loader2 className={styles.spin} size={size === 'large' ? 16 : 14} strokeWidth={2.25} aria-hidden />
      ) : (
        <Download size={size === 'large' ? 16 : 14} strokeWidth={2.25} aria-hidden />
      )}
      {busy ? 'Instalando…' : size === 'large' ? 'Instalar en Mandy' : 'Instalar'}
    </button>
  );
}

/** An extension in a grid or on a shelf: its picture, icon, name, stars and users; all of it opens its page. */
export function Card({ item, installing, onOpen, wide }: { item: StoreItem; installing: Installing; onOpen(id: string): void; wide?: boolean }) {
  const category = categoryOf(item.category);
  const error = installing.errors[item.id];
  return (
    <li className={styles.card} data-wide={wide || undefined}>
      <button type="button" className={styles.cardHit} aria-label={item.name} onClick={() => onOpen(item.id)} />
      <Banner item={item} className={styles.cardBanner} />
      <div className={styles.cardBody}>
        <Icon src={item.icon} size={44} className={styles.cardIcon} />
        <div className={styles.cardText}>
          <span className={styles.cardName}>{item.name}</span>
          {category && category.id && <span className={styles.cardCategory}>{category.label}</span>}
        </div>
      </div>
      {wide && item.summary && <p className={styles.summary}>{item.summary}</p>}
      <div className={styles.cardFoot}>
        <span className={styles.meta}>
          {item.rating !== null ? (
            <span className={styles.rating}>
              <Star size={12} strokeWidth={0} fill="currentColor" aria-hidden />
              {ratingText(item.rating)}
            </span>
          ) : null}
          <span className={styles.users} title={usersText(item.users)}>
            <Users size={12} strokeWidth={2} aria-hidden />
            {item.users ? countText(item.users) : 'Nueva'}
          </span>
        </span>
        <InstallButton item={item} installing={installing} />
      </div>
      {error && <p className={styles.cardError}>{error}</p>}
    </li>
  );
}

export function CardSkeletons({ count, wide }: { count: number; wide?: boolean }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className={styles.cardSkeleton} data-wide={wide || undefined} aria-hidden>
          <span className={styles.boneImage} />
          <span className={styles.boneLine} />
          <span className={styles.boneShort} />
        </li>
      ))}
    </>
  );
}

/** A row of cards that scrolls sideways, with arrows that page through it. */
export function Shelf({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  const scroller = useRef<HTMLUListElement>(null);
  const [ends, setEnds] = useState({ start: true, end: false });
  const update = () => {
    const el = scroller.current;
    if (!el) return;
    setEnds({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  };
  const page = (direction: 1 | -1) => scroller.current?.scrollBy({ left: direction * scroller.current.clientWidth * 0.85, behavior: 'smooth' });
  return (
    <section className={styles.shelf}>
      <header className={styles.shelfHead}>
        <h2 className={styles.shelfTitle}>{title}</h2>
        <div className={styles.shelfTools}>
          {action}
          <button type="button" className={styles.arrow} aria-label="Anteriores" disabled={ends.start} onClick={() => page(-1)}>
            <ChevronLeft size={16} strokeWidth={2} aria-hidden />
          </button>
          <button type="button" className={styles.arrow} aria-label="Siguientes" disabled={ends.end} onClick={() => page(1)}>
            <ChevronRight size={16} strokeWidth={2} aria-hidden />
          </button>
        </div>
      </header>
      <ul ref={scroller} className={styles.shelfRow} onScroll={update}>
        {children}
      </ul>
    </section>
  );
}
