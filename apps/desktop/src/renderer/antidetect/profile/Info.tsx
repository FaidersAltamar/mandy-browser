/** Información de perfil: what's yours to say of it. No site is told any of this. Saved with its button. */
import { antidetectOptions, marksUsed, MAX_GROUP, MAX_LABEL, platformStart, PLATFORMS, startPage, tagName, tagOf } from '@chord/core';
import { presetStops, type PresetId } from '@chord/tokens';
import { useState } from 'react';
import { api } from '../../settings/api';
import settings from '../../settings/Settings.module.css';
import styles from '../antidetect.module.css';
import { Avatar, StateDot, TagMark } from '../look';
import pages from '../pages.module.css';
import { ColorChoice, COLORS, Field } from '../parts';
import { TwoFactor } from './TwoFactor';
import { markProfiles, Select, useIdentity, type PageProps } from './shared';

const DAY = 24 * 60 * 60 * 1000;
function createdText(at: number): string {
  const day = (t: number) => new Date(t).toDateString();
  const time = new Date(at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  if (day(at) === day(Date.now())) return `Hoy, ${time}`;
  if (day(at) === day(Date.now() - DAY)) return `Ayer, ${time}`;
  return `${new Date(at).toLocaleDateString('es', { dateStyle: 'medium' })}, ${time}`;
}

export function InfoPage(props: PageProps) {
  const { snapshot, chord } = props;
  const about = useIdentity(props).identity.about ?? {};
  const { states } = antidetectOptions(snapshot.settings);
  const used = marksUsed(snapshot.settings);
  const color: PresetId | null = COLORS.find((c) => JSON.stringify(presetStops(c.id)) === JSON.stringify(chord.theme.stops))?.id ?? null;
  const was = { name: chord.name, color, platform: about.platform ?? '', tag: tagName(about.tag ?? ''), state: about.state ?? '', group: about.group ?? '', start: about.start ?? '' };
  const key = JSON.stringify(was);
  const [draft, setDraft] = useState(was);
  // Changed from elsewhere (its menu, its card): shown here too.
  const [seen, setSeen] = useState(key);
  if (seen !== key) {
    setSeen(key);
    setDraft(was);
  }
  const edit = (change: Partial<typeof was>) => setDraft({ ...draft, ...change });
  const start = startPage(draft.start);
  const badStart = Boolean(draft.start.trim()) && !start;
  const usable = Boolean(draft.name.trim()) && !badStart;
  const changed = JSON.stringify(draft) !== key;
  const tag = tagOf(draft.tag);
  const save = () => {
    if (!changed || !usable) return;
    const name = draft.name.trim();
    const look = { ...(name !== was.name ? { name } : {}), ...(draft.color && draft.color !== was.color ? { color: draft.color } : {}) };
    if (Object.keys(look).length > 0) void api.antidetect.look(chord.id, look);
    markProfiles(snapshot, [chord], { platform: draft.platform, tag: tag ?? undefined, state: draft.state, group: draft.group.trim(), start: start ?? undefined });
  };
  return (
    <>
      <header className={pages.infoHead}>
        <h1 className={settings.sectionTitle}>Información de perfil</h1>
        <span className={styles.fieldNote}>Creado en {createdText(chord.createdAt)}</span>
      </header>
      <form
        id="profile-info"
        className={settings.group}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="Nombre del perfil">
          <div className={styles.inline}>
            <Avatar name={draft.name || chord.name} theme={{ stops: draft.color ? presetStops(draft.color) : chord.theme.stops }} />
            <input className={styles.input} value={draft.name} maxLength={64} aria-label="Nombre del perfil" onChange={(e) => edit({ name: e.target.value })} />
          </div>
        </Field>
        <Field label="Plataforma" note="Sus sitios se ofrecen al abrir una pestaña nueva, y el primero es la página de inicio si no eliges otra.">
          <div className={styles.inline}>
            <Select
              label="Plataforma"
              value={draft.platform}
              options={[{ value: '', label: 'General' }, ...PLATFORMS.map((p) => ({ value: p.id, label: p.name }))]}
              onChange={(platform) => edit({ platform })}
            />
          </div>
        </Field>
        <Field label="Etiqueta y color">
          <div className={styles.inline}>
            {tag && <TagMark tag={tag} theme={chord.theme} />}
            <input
              className={styles.input}
              value={draft.tag}
              maxLength={MAX_LABEL}
              list="profile-tags"
              placeholder="Sin etiqueta"
              aria-label="Etiqueta"
              onChange={(e) => edit({ tag: e.target.value })}
            />
            <ColorChoice value={draft.color} onChange={(next) => edit({ color: next })} />
          </div>
          <datalist id="profile-tags">
            {used.tags.map((t) => (
              <option key={t} value={tagName(t)} />
            ))}
          </datalist>
        </Field>
        <Field label="Grupo">
          <input
            className={styles.input}
            value={draft.group}
            maxLength={MAX_GROUP}
            list="profile-groups"
            placeholder="Sin grupo"
            aria-label="Grupo"
            onChange={(e) => edit({ group: e.target.value })}
          />
          <datalist id="profile-groups">
            {used.groups.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </Field>
        {states.length > 0 && (
          <Field label="Estado">
            <div className={styles.inline}>
              <StateDot color={states.find((s) => s.id === draft.state)?.color ?? null} />
              <Select label="Estado" value={draft.state} options={[{ value: '', label: 'Sin estado' }, ...states.map((s) => ({ value: s.id, label: s.name }))]} onChange={(state) => edit({ state })} />
            </div>
          </Field>
        )}
        <Field label="Página de inicio" problem={badStart ? 'Escribe una dirección, como facebook.com.' : null}>
          <input
            className={styles.input}
            value={draft.start}
            maxLength={2000}
            placeholder={platformStart(draft.platform) ?? 'https://'}
            aria-label="Página de inicio"
            spellCheck={false}
            onChange={(e) => edit({ start: e.target.value })}
          />
        </Field>
      </form>
      <TwoFactor chordId={chord.id} />
      <button type="submit" form="profile-info" className={`${styles.primary} ${pages.save}`} disabled={!changed || !usable}>
        Guardar ediciones
      </button>
    </>
  );
}
