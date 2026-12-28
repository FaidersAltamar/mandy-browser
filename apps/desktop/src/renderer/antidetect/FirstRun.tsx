/**
 * The antidetect version in first run (shell/Onboarding.tsx): which of the two you start with, and that version's own
 * steps: your first profile, what makes each one apart, and where everything is. The profile is made at the end.
 */
import { randomPet, type Chord, type PetId } from '@chord/core';
import type { SystemInfo } from '@chord/ipc';
import { cssOklch, presetStops, type PresetId } from '@chord/tokens';
import { Check, Cookie, EllipsisVertical, MonitorCog, Network, Plus, Search, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useRoving } from '../shared/a11y';
import { chordStyle } from '../shared/theme';
import card from '../shell/Onboarding.module.css';
import { Primary } from '../shell/Primary';
import { COLORS } from './colors';
import styles from './first-run.module.css';
import { Avatar, TagMark } from './look';
import { ModeLogo } from './ModeLogo';
import { PetChoice } from './Pets';

const RADIOS = { items: '[role="radio"]', current: '[aria-checked="true"]', activate: true } as const;

export interface FirstProfile {
  name: string;
  color: PresetId;
  pet: PetId;
}
export const firstProfile = (): FirstProfile => ({ name: '', color: 'harbor', pet: randomPet([]) });

const VERSIONS = [
  { antidetect: false, name: 'Normal', about: 'Para tu día a día: pestañas, espacios y marcadores.' },
  { antidetect: true, name: 'Antidetect', about: 'Para manejar varias cuentas: cada perfil, separado de los demás.' },
];

/** The welcome's question: the version Mandy opens in. */
export function VersionChoice({ antidetect, onChange }: { antidetect: boolean; onChange(antidetect: boolean): void }) {
  const group = useRoving<HTMLDivElement>(RADIOS);
  return (
    <>
      <div ref={group.ref} className={styles.versions} role="radiogroup" aria-label="Con qué versión empiezas" onKeyDown={group.onKeyDown}>
        {VERSIONS.map((v) => (
          <button key={v.name} type="button" role="radio" aria-checked={v.antidetect === antidetect} className={styles.version} onClick={() => onChange(v.antidetect)}>
            <ModeLogo antidetect={v.antidetect} className={styles.versionLogo} />
            <span className={card.tipTitle}>{v.name}</span>
            <span className={card.tipBody}>{v.about}</span>
          </button>
        ))}
      </div>
      <p className={`${card.fine} ${card.lead}`}>Tienes las dos. Cambias de una a otra cuando quieras.</p>
    </>
  );
}

const NAMES = ['Personal', 'Cliente 1', 'Tienda', 'Anuncios'];

export function ProfileStep({ profile, onChange, onNext }: { profile: FirstProfile; onChange(profile: FirstProfile): void; onNext(): void }) {
  const colors = useRoving<HTMLDivElement>(RADIOS);
  return (
    <>
      <h1 className={card.title}>Crea tu primer perfil</h1>
      <p className={card.body}>Un perfil es como un navegador aparte, con sus propias cuentas. Haz uno por cada cuenta o cliente.</p>
      <input
        className={card.field}
        value={profile.name}
        placeholder="Perfil 1"
        aria-label="Nombre del perfil"
        maxLength={64}
        spellCheck={false}
        onChange={(e) => onChange({ ...profile, name: e.target.value })}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          // Or the key would press the next card's button too.
          e.preventDefault();
          onNext();
        }}
      />
      <div className={card.chips}>
        {NAMES.map((name) => (
          <button key={name} type="button" className={card.chip} aria-pressed={profile.name === name} onClick={() => onChange({ ...profile, name })}>
            {name}
          </button>
        ))}
      </div>
      <PetChoice value={profile.pet} theme={{ stops: presetStops(profile.color) }} onChange={(pet) => onChange({ ...profile, pet })} />
      <div ref={colors.ref} className={card.presets} role="radiogroup" aria-label="Color del perfil" onKeyDown={colors.onKeyDown}>
        {COLORS.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={profile.color === id}
            aria-label={name}
            title={name}
            className={card.preset}
            style={{ backgroundImage: `linear-gradient(150deg, ${presetStops(id).map(cssOklch).join(', ')})` }}
            onClick={() => onChange({ ...profile, color: id })}
          />
        ))}
      </div>
      <div className={card.actions}>
        <span className={card.spacer} />
        <Primary onClick={onNext}>Siguiente</Primary>
      </div>
    </>
  );
}

interface Point {
  icon: ReactNode;
  title: string;
  body: string;
}

function Points({ title, points, action, onNext }: { title: string; points: Point[]; action: string; onNext(): void }) {
  return (
    <>
      <h1 className={card.title}>{title}</h1>
      <ul className={card.tips}>
        {points.map((p) => (
          <li key={p.title} className={card.tip}>
            <span className={card.dragGlyph} aria-hidden>
              {p.icon}
            </span>
            <span className={card.tipText}>
              <span className={card.tipTitle}>{p.title}</span>
              <span className={card.tipBody}>{p.body}</span>
            </span>
          </li>
        ))}
      </ul>
      <div className={card.actions}>
        <span className={card.spacer} />
        <Primary onClick={onNext}>{action}</Primary>
      </div>
    </>
  );
}

const icon = (Icon: LucideIcon) => <Icon size={16} strokeWidth={1.75} />;

export const ApartStep = ({ onNext }: { onNext(): void }) => (
  <Points
    title="Lo que separa a cada perfil"
    points={[
      { icon: icon(Cookie), title: 'Sus propias sesiones', body: 'Entra con una cuenta distinta en cada uno, sin cerrar las demás.' },
      { icon: icon(MonitorCog), title: 'Su propio dispositivo', body: 'Los sitios ven un equipo diferente en cada perfil.' },
      { icon: icon(Network), title: 'Su propia conexión', body: 'Ponle un proxy a cada uno. Sin proxy, los sitios ven tu IP.' },
    ]}
    action="Entendido"
    onNext={onNext}
  />
);

export const PlacesStep = ({ onNext }: { onNext(): void }) => (
  <Points
    title="Dónde está cada cosa"
    points={[
      { icon: icon(Plus), title: 'Añadir nuevo', body: 'Abajo a la izquierda: crea un perfil o muchos a la vez.' },
      { icon: icon(EllipsisVertical), title: 'El menú ⋮ de cada perfil', body: 'Proxy, cookies, historial y todos sus ajustes.' },
      { icon: <ModeLogo antidetect className={styles.pointLogo} />, title: 'El logo, abajo a la izquierda', body: 'Púlsalo para ir a la versión normal, y otra vez para volver.' },
    ]}
    action="Crear y abrir mi perfil"
    onNext={onNext}
  />
);

/** The rest of the panel, so it reads as what it's for. */
const OTHERS: { name: string; color: PresetId; pet: PetId; tag: string; platform: string; started: boolean }[] = [
  { name: 'Tienda MX', color: 'ember', pet: 'wiri', tag: 'ads', platform: 'tiktok', started: true },
  { name: 'Cliente 2', color: 'meadow', pet: 'lulu', tag: 'social', platform: 'google', started: false },
  { name: 'Cuenta nueva', color: 'dusk', pet: 'odin', tag: 'warming', platform: 'x', started: false },
];

/** Beside the cards, as OnboardingPreview.tsx is for the normal version: a small window of this one. Decoration only. */
export function AntidetectPreview({ chord, info, profile }: { chord: Chord; info: SystemInfo; profile: FirstProfile }) {
  const theme = (color: PresetId) => ({ stops: presetStops(color), grain: 0.2, appearance: 'dark' as const });
  const { style } = chordStyle({ ...chord, theme: theme(profile.color) }, info);
  const name = profile.name.trim() || 'Perfil 1';
  return (
    <div className={`${card.preview} ${styles.preview}`} style={style} aria-hidden inert>
      <div className={card.previewTint} />
      <div className={styles.top}>
        <div className={card.previewLights}>
          <span />
          <span />
          <span />
        </div>
        <span className={styles.tab}>Inicio</span>
        <Plus size={10} strokeWidth={1.75} />
      </div>
      <div className={styles.address}>Busca o escribe una dirección</div>
      <div className={card.previewSidebar}>
        <div className={styles.heading}>
          Perfiles <span>{OTHERS.length + 1}</span>
        </div>
        {[{ name, color: profile.color, pet: profile.pet, tag: 'social', platform: 'meta', started: true }, ...OTHERS].map((p, i) => (
          <div key={i} className={`${card.previewRow} ${styles.row}`} data-current={i === 0 || undefined}>
            <span className={styles.avatar}>
              <Avatar pet={p.pet} theme={theme(p.color)} platform={p.platform} started={p.started} />
            </span>
            <span className={styles.rowName}>{p.name}</span>
            <span className={styles.rowTag}>
              <TagMark tag={p.tag} theme={theme(p.color)} />
            </span>
          </div>
        ))}
        <div className={styles.foot}>
          <ModeLogo antidetect className={styles.footLogo} />
          <span className={styles.add}>
            <Plus size={10} strokeWidth={1.75} /> Añadir nuevo
          </span>
        </div>
      </div>
      <div className={styles.page}>
        <ModeLogo antidetect className={styles.pageLogo} />
        <span className={styles.search}>
          <Search size={10} strokeWidth={1.75} /> Busca en la web
        </span>
        <span className={styles.apart}>
          <Check size={10} strokeWidth={2.5} /> {name}
        </span>
      </div>
    </div>
  );
}
