/** A profile's round avatar: its pet on its own colors, as its space wears them, with what it's for at its foot and a ring while it's started. */
import { tagName, type ChordThemeSpec, type OwnTag, type PetId, type StateColor, type TagIcon } from '@chord/core';
import { cssOklch } from '@chord/tokens';
import { Ban, Circle, CircleAlert, CircleCheck, Flame, Hourglass, Megaphone, Tag, ThumbsUp, TriangleAlert, User, type LucideIcon } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Logo, platformLogo, platformName } from './logos';
import styles from './look.module.css';
import cookie from './pets/cookie.png';
import lulu from './pets/lulu.png';
import odin from './pets/odin.png';
import thor from './pets/thor.png';
import wiri from './pets/wiri.png';

const PICTURES: Record<PetId, string> = { cookie, lulu, odin, thor, wiri };
/** No lighter than this, so the white pet reads on it. */
const LIGHTEST = 0.55;

function avatarStyle({ stops }: Pick<ChordThemeSpec, 'stops'>): CSSProperties {
  const colors = stops.map((s) => cssOklch({ ...s, l: Math.min(s.l, LIGHTEST) }));
  return { background: colors.length > 1 ? `linear-gradient(135deg, ${colors.join(', ')})` : colors[0] };
}

export function Avatar({ pet, theme, platform, started, large }: { pet: PetId; theme: Pick<ChordThemeSpec, 'stops'>; platform?: string | null; started?: boolean; large?: boolean }) {
  const logo = platformLogo(platform);
  return (
    <span className={styles.avatar} data-large={large || undefined} style={avatarStyle(theme)}>
      <img className={styles.picture} src={PICTURES[pet]} alt="" draggable={false} />
      {started && <span className={styles.ring} role="img" aria-label="Iniciado" />}
      {logo && (
        <span className={styles.platform} role="img" aria-label={platformName(platform)}>
          <Logo id={logo} size={large ? 20 : 14} />
        </span>
      )}
    </span>
  );
}

const TAGS_AS: Record<string, LucideIcon> = { social: ThumbsUp, warming: Flame, ads: Megaphone, waiting: Hourglass, blocked: Ban, other: Circle };
const OWN_AS: Record<TagIcon, LucideIcon> = { none: Circle, attention: TriangleAlert, ok: CircleCheck, info: CircleAlert, user: User, tag: Tag };

export const TagGlyph = ({ icon }: { icon: TagIcon }) => <Glyph icon={OWN_AS[icon]} />;
/** A plain circle is full: empty, it reads as nothing chosen. */
const Glyph = ({ icon: Icon }: { icon: LucideIcon }) => <Icon size={15} strokeWidth={2} fill={Icon === Circle ? 'currentColor' : 'none'} aria-hidden />;

/** A profile's tag, in the profile's color; with no `theme`, in that of the words beside it. `own`: the tags you made. */
export function TagMark({ tag, own = [], theme }: { tag: string; own?: readonly OwnTag[]; theme?: Pick<ChordThemeSpec, 'stops'> }) {
  const first = theme?.stops[0];
  return (
    <span className={styles.tag} role="img" aria-label={`Etiqueta: ${tagName(tag)}`} title={tagName(tag)} style={first && { color: cssOklch({ ...first, l: 0.68 }) }}>
      <Glyph icon={TAGS_AS[tag] ?? OWN_AS[own.find((t) => t.name === tag)?.icon ?? 'tag']} />
    </span>
  );
}

const STATE_HUES: Record<StateColor, { name: string; c: number; h: number }> = {
  gray: { name: 'Gris', c: 0, h: 0 },
  blue: { name: 'Azul', c: 0.15, h: 250 },
  yellow: { name: 'Amarillo', c: 0.15, h: 90 },
  green: { name: 'Verde', c: 0.16, h: 150 },
  orange: { name: 'Naranja', c: 0.16, h: 55 },
  red: { name: 'Rojo', c: 0.19, h: 25 },
  purple: { name: 'Morado', c: 0.17, h: 300 },
  teal: { name: 'Turquesa', c: 0.11, h: 195 },
};
export const stateColorName = (color: StateColor) => STATE_HUES[color].name;

/** A state's color. Null: none. */
export const StateDot = ({ color }: { color: StateColor | null }) => <span className={styles.state} aria-hidden style={color ? { background: cssOklch({ l: 0.68, c: STATE_HUES[color].c, h: STATE_HUES[color].h }) } : undefined} />;
