/** Estados de perfil: the steps your profiles go through, from a template or your own. Nothing changes until you apply. */
import { antidetectOptions, identityOf, isAntidetect, MAX_LABEL, MAX_STATES, STATE_COLORS, STATE_TEMPLATES, type ProfileState } from '@chord/core';
import type { SettingsSnapshot } from '@chord/ipc';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { api } from '../settings/api';
import { RadioGroup } from '../settings/controls';
import styles from './antidetect.module.css';
import { Dialog } from './Dialog';
import { StateDot, stateColorName } from './look';
import pages from './pages.module.css';
import { Select } from './profile/shared';

const ICON = { size: 14, strokeWidth: 2, 'aria-hidden': true } as const;

export function StatesDialog({ snapshot, onClose }: { snapshot: SettingsSnapshot; onClose(): void }) {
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
  const apply = () => {
    if (changed) void api.settings.set({ identity: { ...identity, options: { ...options, states: draft.map((s) => ({ ...s, name: s.name.trim() })) } } });
    onClose();
  };
  const add = () => draft.length < MAX_STATES && setDraft([...draft, { id: crypto.randomUUID(), name: '', color: STATE_COLORS[draft.length % STATE_COLORS.length]! }]);
  const names = (states: readonly string[]) => JSON.stringify(states);
  const now = names(draft.map((s) => s.name));
  const templates = [{ id: 'none', name: 'No usar estados', states: [] as (readonly [string, ProfileState['color']])[] }, ...STATE_TEMPLATES];
  const chosen = templates.find((t) => names(t.states.map(([name]) => name)) === now)?.id;
  return (
    <Dialog
      wide
      title="Estados de perfil"
      note={lost > 0 ? `${lost} ${lost === 1 ? 'perfil se quedará' : 'perfiles se quedarán'} sin estado.` : 'Enter crea el siguiente · ⌘ Enter aplica'}
      problem={usable ? null : 'Cada estado necesita un nombre.'}
      onClose={onClose}
      foot={
        <>
          <button type="button" className={styles.button} onClick={onClose}>
            Cerrar
          </button>
          <button type="button" className={styles.primary} disabled={!changed || !usable} onClick={apply}>
            Aplicar cambios
          </button>
        </>
      }
    >
      <div
        className={pages.split}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          const typing = e.target instanceof HTMLInputElement;
          if (!typing && !e.metaKey && !e.ctrlKey) return;
          e.preventDefault();
          if (e.metaKey || e.ctrlKey) {
            if (usable) apply();
          } else if (usable) add();
        }}
      >
        <RadioGroup className={pages.choices} label="Plantillas">
          {[...templates, { id: 'own', name: 'Personalizado', states: [] }].map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={t.id === (chosen ?? 'own')}
              className={pages.choice}
              title={t.states.map(([name]) => name).join(', ')}
              onClick={() => (t.id === 'own' ? chosen && add() : template(t.states))}
            >
              <span className={pages.radio} aria-hidden />
              <span className={pages.name}>{t.name}</span>
            </button>
          ))}
        </RadioGroup>
        <div className={pages.states}>
          <p className={pages.lead}>Marca en qué punto está cada perfil: se ve como un punto de color en la lista, y con un clic en él lo cambias.</p>
          {draft.map((s, i) => (
            <div key={s.id} className={styles.row}>
              <StateDot color={s.color} />
              <input
                className={styles.input}
                value={s.name}
                maxLength={MAX_LABEL}
                placeholder="Nombre"
                aria-label={`Nombre del estado ${i + 1}`}
                autoFocus={!s.name}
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
          <div className={styles.actions}>
            <button type="button" className={styles.button} disabled={draft.length >= MAX_STATES} onClick={add}>
              <Plus {...ICON} /> Agregar estado
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
