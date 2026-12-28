/** A profile's form: boxes with their name inside, lists that show the mark of what's chosen, and one button for the color. */
import type { Oklch, PetId } from '@chord/core';
import { cssOklch, presetStops, type PresetId } from '@chord/tokens';
import { ChevronDown, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import styles from './boxes.module.css';
import { ColorChoice } from '../parts';
import { PetChoice } from '../Pets';
import antidetect from '../antidetect.module.css';

export const Form = ({ children }: { children: ReactNode }) => <div className={styles.form}>{children}</div>;
export const Line = ({ children }: { children: ReactNode }) => <div className={styles.line}>{children}</div>;

export function TextBox({
  label,
  value,
  max,
  placeholder,
  secret,
  focused,
  onChange,
  children,
}: {
  label: string;
  value: string;
  max: number;
  placeholder?: string;
  secret?: boolean;
  focused?: boolean;
  onChange(value: string): void;
  children?: ReactNode;
}) {
  return (
    <div className={styles.box}>
      <label className={styles.words}>
        <span className={styles.name}>{label}</span>
        <input
          className={styles.type}
          type={secret ? 'password' : 'text'}
          value={value}
          maxLength={max}
          placeholder={placeholder}
          autoFocus={focused}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      {children}
    </div>
  );
}

const NEW = '\u0000new';

/** `other`: what its last choice says, to write one that isn't in the list. */
export function PickBox({
  label,
  value,
  options,
  mark,
  other,
  max = 0,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  mark?: ReactNode;
  other?: string;
  max?: number;
  onChange(value: string): void;
}) {
  const [writing, setWriting] = useState(false);
  if (writing)
    return (
      <TextBox label={label} value={value} max={max} focused onChange={onChange}>
        <button type="button" className={antidetect.button} aria-label="Volver a la lista" title="Volver a la lista" onClick={() => setWriting(false)}>
          <X size={14} strokeWidth={2} aria-hidden />
        </button>
      </TextBox>
    );
  const chosen = options.find((o) => o.value === value);
  const text = chosen?.label ?? value;
  const none = !value && !chosen;
  return (
    <div className={styles.box}>
      <span className={styles.words} aria-hidden>
        <span className={styles.name} data-alone={none || undefined}>
          {label}
        </span>
        {!none && (
          <span className={styles.value}>
            {mark}
            {text}
          </span>
        )}
      </span>
      <ChevronDown size={16} strokeWidth={2} aria-hidden />
      <select
        className={styles.pick}
        aria-label={label}
        value={value}
        onChange={(e) => {
          if (e.target.value !== NEW) return onChange(e.target.value);
          onChange('');
          setWriting(true);
        }}
      >
        {none && <option value="">{`Sin ${label.toLowerCase()}`}</option>}
        {!chosen && value && <option value={value}>{value}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
        {!none && !options.some((o) => o.value === '') && <option value="">{`Sin ${label.toLowerCase()}`}</option>}
        {other && <option value={NEW}>{other}</option>}
      </select>
    </div>
  );
}

/** Its color, and the pet on it. */
export function LookBox({ color, stops, pet, onColor, onPet }: { color: PresetId | null; stops: Oklch[]; pet: PetId; onColor(value: PresetId): void; onPet(value: PetId): void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const theme = { stops: color ? presetStops(color) : stops };
  const colors = theme.stops.map(cssOklch);
  return (
    <div
      ref={ref}
      className={styles.palette}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return;
        e.stopPropagation();
        setOpen(false);
      }}
    >
      <button type="button" className={styles.swatch} aria-label="Color y mascota" aria-expanded={open} title="Color y mascota" onClick={() => setOpen(!open)}>
        <span style={{ background: colors.length > 1 ? `linear-gradient(135deg, ${colors.join(', ')})` : colors[0] }} />
      </button>
      {open && (
        <div className={styles.colors}>
          <PetChoice value={pet} theme={theme} onChange={onPet} />
          <ColorChoice value={color} onChange={onColor} />
        </div>
      )}
    </div>
  );
}

export const Help = ({ icon, children }: { icon: ReactNode; children: ReactNode }) => (
  <p className={styles.help}>
    {icon}
    <span>{children}</span>
  </p>
);
