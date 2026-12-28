/** The pets profiles are drawn as (core's pets.ts): white cutouts, on whatever color each profile has. */
import { PETS, type ChordThemeSpec, type PetId } from '@chord/core';
import { useRoving } from '../shared/a11y';
import { Avatar } from './look';
import styles from './look.module.css';

const RADIOS = { items: '[role="radio"]', current: '[aria-checked="true"]', activate: true } as const;

export function PetChoice({ value, theme, onChange }: { value: PetId; theme: Pick<ChordThemeSpec, 'stops'>; onChange(value: PetId): void }) {
  const group = useRoving<HTMLDivElement>(RADIOS);
  return (
    <div ref={group.ref} className={styles.pets} role="radiogroup" aria-label="Mascota del perfil" onKeyDown={group.onKeyDown}>
      {PETS.map(({ id, name }) => (
        <button key={id} type="button" role="radio" aria-checked={id === value} aria-label={name} title={name} className={styles.pet} onClick={() => onChange(id)}>
          <Avatar pet={id} theme={theme} />
        </button>
      ))}
    </div>
  );
}
