/** A profile's form: boxes with their name inside, lists that show the mark of what's chosen, and one button for the color. */
import type { Oklch, PetId } from '@chord/core';
import { cssOklch, presetStops, type PresetId } from '@chord/tokens';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useRoving } from '../../shared/a11y';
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
          data-first={focused || undefined}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      {children}
    </div>
  );
}

/** Closes what's open when you press or go elsewhere. */
function useAway<T extends HTMLElement>(open: boolean, close: () => void) {
  const ref = useRef<T>(null);
  const latest = useRef(close);
  useLayoutEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => !ref.current?.contains(e.target as Node) && latest.current();
    document.addEventListener('pointerdown', away);
    document.addEventListener('focusin', away);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('focusin', away);
    };
  }, [open]);
  return ref;
}

export interface Choice {
  value: string;
  label: string;
  mark?: ReactNode;
}
const OPTIONS = { items: '[role="option"]', current: '[aria-selected="true"]', orientation: 'vertical' } as const;

/** Its choices, over everything: a small box they're in doesn't cut them. */
function Options({ label, value, options, more, onPick }: { label: string; value: string; options: readonly Choice[]; more?: ReactNode; onPick(value: string): void }) {
  const menu = useRef<HTMLDivElement>(null);
  const list = useRoving<HTMLDivElement>(OPTIONS);
  useLayoutEffect(() => {
    const el = menu.current;
    if (!el || el.matches(':popover-open')) return;
    el.showPopover({ source: el.parentElement! });
    (el.querySelector<HTMLElement>('[aria-selected="true"]') ?? el.querySelector<HTMLElement>('[role="option"]'))?.focus();
  }, []);
  /** A letter goes to the next that starts with it, as in the system's lists. */
  const byLetter = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key.length !== 1 || e.key === ' ' || e.metaKey || e.ctrlKey || e.altKey) return;
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="option"]')];
    const from = all.indexOf(e.target as HTMLElement) + 1;
    [...all.slice(from), ...all.slice(0, from)].find((o) => o.innerText.trim().toLowerCase().startsWith(e.key.toLowerCase()))?.focus();
  };
  return (
    <div ref={menu} popover="manual" className={styles.menu}>
      <div
        ref={list.ref}
        className={styles.options}
        role="listbox"
        aria-label={label}
        onKeyDown={(e) => {
          list.onKeyDown(e);
          byLetter(e);
        }}
      >
        {options.map((o) => (
          <button key={o.value} type="button" role="option" aria-selected={o.value === value} className={styles.option} onClick={() => onPick(o.value)}>
            <span className={styles.mark}>{o.mark}</span>
            <span className={styles.optionName}>{o.label}</span>
          </button>
        ))}
      </div>
      {more}
    </div>
  );
}

/** `more`: under its list, a way to have one that isn't there; with `max`, by writing it in the box. `small`: only its mark shows. */
export function PickBox({
  label,
  value,
  options,
  more,
  small,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly Choice[];
  more?: { label: string; max: number } | { label: string; open(): void };
  small?: boolean;
  onChange(value: string): void;
}) {
  const [writing, setWriting] = useState(false);
  const [open, setOpen] = useState(false);
  const ref = useAway<HTMLDivElement>(open, () => setOpen(false));
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  if (writing && more && 'max' in more)
    return (
      <TextBox label={label} value={value} max={more.max} focused onChange={onChange}>
        <button type="button" className={antidetect.button} aria-label="Volver a la lista" title="Volver a la lista" onClick={() => setWriting(false)}>
          <X size={14} strokeWidth={2} aria-hidden />
        </button>
      </TextBox>
    );
  const none = `Sin ${label.toLowerCase()}`;
  const all = [
    ...options,
    ...(value && !options.some((o) => o.value === value) ? [{ value, label: value }] : []),
    ...(options.some((o) => o.value === '') || small ? [] : [{ value: '', label: none }]),
  ];
  const chosen = value || options.some((o) => o.value === '') ? all.find((o) => o.value === value) : undefined;
  return (
    <div
      ref={ref}
      className={styles.box}
      data-small={small || undefined}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return;
        e.preventDefault();
        e.stopPropagation();
        close();
      }}
    >
      <span className={styles.words} aria-hidden>
        {!small && (
          <span className={styles.name} data-alone={!chosen || undefined}>
            {label}
          </span>
        )}
        {chosen && (
          <span className={styles.value}>
            {chosen.mark}
            {!small && chosen.label}
          </span>
        )}
      </span>
      {open ? <ChevronUp size={16} strokeWidth={2} aria-hidden /> : <ChevronDown size={16} strokeWidth={2} aria-hidden />}
      <button
        ref={button}
        type="button"
        className={styles.pick}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${chosen?.label ?? none}`}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
          e.preventDefault();
          setOpen(true);
        }}
      />
      {open && (
        <Options
          label={label}
          value={value}
          options={all}
          more={
            more && (
              <button
                type="button"
                className={styles.more}
                onClick={() => {
                  close();
                  if ('open' in more) return more.open();
                  onChange('');
                  setWriting(true);
                }}
              >
                {more.label}
              </button>
            )
          }
          onPick={(next) => {
            close();
            if (next !== value) onChange(next);
          }}
        />
      )}
    </div>
  );
}

/** Its color, and the pet on it. */
export function LookBox({ color, stops, pet, onColor, onPet }: { color: PresetId | null; stops: Oklch[]; pet: PetId; onColor(value: PresetId): void; onPet(value: PetId): void }) {
  const [open, setOpen] = useState(false);
  const ref = useAway<HTMLDivElement>(open, () => setOpen(false));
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
