/** What a profile's pages share: its identity and how it's saved, and the controls they're made of. */
import { changedAbout, FINGERPRINT_VECTORS, identityOf, type FingerprintVector, type Identity, type IdentityValues, type SpaceNotes } from '@chord/core';
import type { AntidetectView, SettingsSnapshot } from '@chord/ipc';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { api } from '../../settings/api';
import sites from '../../settings/Sites.module.css';
import styles from '../antidetect.module.css';

export type ProfileChord = SettingsSnapshot['chords'][number];
export interface PageProps {
  snapshot: SettingsSnapshot;
  chord: ProfileChord;
}

type Change<T> = { [K in keyof T]: T[K] | undefined };
const said = <T extends object>(value: Change<T>): T => Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined && v !== '')) as T;

export function withAbout(identity: Identity, change: Change<SpaceNotes>): Identity {
  const { about: was, ...rest } = identity;
  const about = said<SpaceNotes>({ ...was, ...change });
  return Object.keys(about).length > 0 ? { ...rest, about } : rest;
}

export function withValues(identity: Identity, change: Change<IdentityValues>): Identity {
  const { values: was, ...rest } = identity;
  const values = said<IdentityValues>({ ...was, ...change });
  return Object.keys(values).length > 0 ? { ...rest, values } : rest;
}

/** The same change to what's yours to say of several. */
export function markProfiles(snapshot: SettingsSnapshot, chosen: readonly ProfileChord[], change: Change<SpaceNotes>): void {
  const { identity } = snapshot.settings;
  const chords = { ...identity.chords };
  for (const chord of chosen) {
    const { about, ...rest } = identityOf(snapshot.settings, chord);
    chords[chord.id] = withAbout(rest, changedAbout(about, change, Date.now()));
  }
  void api.settings.set({ identity: { ...identity, chords } });
}

export const withVector = (identity: Identity, vector: FingerprintVector, on: boolean): Identity => ({ ...identity, vectors: FINGERPRINT_VECTORS.filter((v) => (v === vector ? on : identity.vectors.includes(v))) });

export function useIdentity({ snapshot, chord }: PageProps): { identity: Identity; save(next: Identity): void } {
  const all = snapshot.settings.identity;
  return { identity: identityOf(snapshot.settings, chord), save: (next) => void api.settings.set({ identity: { ...all, chords: { ...all.chords, [chord.id]: next } } }) };
}

/** What main makes of it: read again as it's saved. Null until it's known. */
export function useView(props: PageProps): { view: AntidetectView | null; read(): void } {
  const { chord } = props;
  const [view, setView] = useState<AntidetectView | null>(null);
  const read = useCallback(() => void api.antidetect.view(chord.id).then(setView, () => setView(null)), [chord.id]);
  const saved = JSON.stringify([useIdentity(props).identity, chord.proxy]);
  useEffect(read, [read, saved]);
  return { view, read };
}

export function Select({ label, value, options, disabled, onChange }: { label: string; value: string; options: readonly { value: string; label: string }[]; disabled?: boolean; onChange(value: string): void }) {
  return (
    <select className={sites.select} aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** A box saved when you leave it or press Enter, and put back if it can't be used. */
export function TextValue({ label, value, placeholder, list, max, wide, disabled, usable, onChange }: { label: string; value: string; placeholder?: string; list?: string; max?: number; wide?: boolean; disabled?: boolean; usable(text: string): boolean; onChange(text: string): void }) {
  const [typed, setTyped] = useState(value);
  // Saved from elsewhere (the chord's menu, a new mode): shown here too.
  const [was, setWas] = useState(value);
  if (was !== value) {
    setWas(value);
    setTyped(value);
  }
  const commit = () => {
    const text = typed.trim();
    if (text === value) return;
    if (usable(text)) onChange(text);
    else setTyped(value);
  };
  return (
    <input
      className={wide ? styles.input : styles.value}
      value={typed}
      placeholder={placeholder}
      list={list}
      maxLength={max}
      disabled={disabled}
      aria-label={label}
      spellCheck={false}
      autoCapitalize="off"
      onChange={(e) => setTyped(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
    />
  );
}

/** What a site is told of it: a shield, or a warning when it's this computer's own. */
export function Shield({ real = false, children }: { real?: boolean; children: ReactNode }) {
  const Icon = real ? ShieldAlert : ShieldCheck;
  return (
    <span className={styles.shield} data-real={real || undefined}>
      <Icon size={14} strokeWidth={2} aria-hidden />
      <span>{children}</span>
    </span>
  );
}
