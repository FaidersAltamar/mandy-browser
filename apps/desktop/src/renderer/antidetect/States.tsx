/** Estados de perfil: the steps your profiles go through, from a template or your own. Nothing changes until you apply. */
import { antidetectOptions, identityOf, isAntidetect, MAX_LABEL, MAX_STATES, STATE_COLORS, STATE_TEMPLATES, type ProfileState } from '@chord/core';
import type { SettingsSnapshot } from '@chord/ipc';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { api } from '../settings/api';
import { SectionHeader } from '../settings/controls';
import settings from '../settings/Settings.module.css';
import styles from './antidetect.module.css';
import { StateDot, stateColorName } from './look';
import { Select } from './profile/shared';

const ICON = { size: 14, strokeWidth: 2, 'aria-hidden': true } as const;

export function StatesPage({ snapshot }: { snapshot: SettingsSnapshot }) {
  const { identity } = snapshot.settings;
  const options = antidetectOptions(snapshot.settings);
  const saved = options.states;
  const [draft, setDraft] = useState<ProfileState[]>(saved);
  const changed = JSON.stringify(draft) !== JSON.stringify(saved);
  const usable = draft.every((s) => s.name.trim());
  const using = (id: string) => snapshot.chords.filter((c) => isAntidetect(c) && identityOf(snapshot.settings, c).about?.state === id).length;
  const lost = saved.filter((s) => !draft.some((d) => d.id === s.id)).reduce((n, s) => n + using(s.id), 0);
  const edit = (id: string, change: Partial<ProfileState>) => setDraft(draft.map((s) => (s.id === id ? { ...s, ...change } : s)));
  const move = (from: number, to: number) => {
    const next = [...draft];
    next.splice(to, 0, ...next.splice(from, 1));
    setDraft(next);
  };
  const template = (states: readonly (readonly [string, ProfileState['color']])[]) =>
    // One of the same name keeps the profiles in it.
    setDraft(states.map(([name, color]) => ({ id: saved.find((s) => s.name === name)?.id ?? crypto.randomUUID(), name, color })));
  return (
    <>
      <SectionHeader title="Estados de perfil" description="Marca en qué punto está cada perfil. Se ve como un punto de color en la lista: haz clic en él para cambiarlo." />
      <h2 className={settings.groupTitle}>Plantillas</h2>
      <div className={settings.group}>
        <div className={styles.templates}>
          <button type="button" className={styles.button} onClick={() => setDraft([])}>
            No usar estados
          </button>
          {STATE_TEMPLATES.map((t) => (
            <button key={t.id} type="button" className={styles.button} title={t.states.map(([name]) => name).join(', ')} onClick={() => template(t.states)}>
              {t.name}
            </button>
          ))}
        </div>
      </div>
      <h2 className={settings.groupTitle}>Estados</h2>
      <div className={settings.group}>
        {draft.map((s, i) => (
          <div key={s.id} className={styles.row}>
            <StateDot color={s.color} />
            <input
              className={styles.input}
              value={s.name}
              maxLength={MAX_LABEL}
              placeholder="Nombre"
              aria-label={`Nombre del estado ${i + 1}`}
              onChange={(e) => edit(s.id, { name: e.target.value })}
            />
            <Select
              label={`Color de ${s.name}`}
              value={s.color}
              options={STATE_COLORS.map((c) => ({ value: c, label: stateColorName(c) }))}
              onChange={(color) => edit(s.id, { color: STATE_COLORS.find((c) => c === color) ?? 'gray' })}
            />
            <button type="button" className={styles.button} disabled={i === 0} aria-label={`Subir ${s.name}`} title="Subir" onClick={() => move(i, i - 1)}>
              <ArrowUp {...ICON} />
            </button>
            <button type="button" className={styles.button} disabled={i === draft.length - 1} aria-label={`Bajar ${s.name}`} title="Bajar" onClick={() => move(i, i + 1)}>
              <ArrowDown {...ICON} />
            </button>
            <button type="button" className={styles.button} aria-label={`Quitar ${s.name}`} title="Quitar" onClick={() => setDraft(draft.filter((d) => d.id !== s.id))}>
              <X {...ICON} />
            </button>
          </div>
        ))}
        {draft.length === 0 && <p className={settings.groupNote}>Sin estados. Elige una plantilla o agrega el primero.</p>}
        <div className={styles.footer}>
          <span className={styles.fieldNote} role="status">
            {!usable ? 'Cada estado necesita un nombre.' : lost > 0 ? `${lost} ${lost === 1 ? 'perfil se quedará' : 'perfiles se quedarán'} sin estado.` : changed ? 'Sin aplicar' : ''}
          </span>
          <button
            type="button"
            className={styles.button}
            disabled={draft.length >= MAX_STATES}
            onClick={() => setDraft([...draft, { id: crypto.randomUUID(), name: '', color: STATE_COLORS[draft.length % STATE_COLORS.length]! }])}
          >
            <Plus {...ICON} /> Agregar estado
          </button>
          <button type="button" className={styles.button} disabled={!changed} onClick={() => setDraft(saved)}>
            Descartar
          </button>
          <button
            type="button"
            className={styles.primary}
            disabled={!changed || !usable}
            onClick={() => void api.settings.set({ identity: { ...identity, options: { ...options, states: draft.map((s) => ({ ...s, name: s.name.trim() })) } } })}
          >
            Aplicar cambios
          </button>
        </div>
      </div>
    </>
  );
}
