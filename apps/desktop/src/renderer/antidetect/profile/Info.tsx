/** Información de perfil: what's yours to say of it. No site is told any of this. Saved with its button. */
import { marksUsed, MAX_GROUP, MAX_LABEL, petOf, platformOf, PLATFORMS, startPage, tagName, tagOf, TAGS } from '@chord/core';
import { presetStops, type PresetId } from '@chord/tokens';
import { useState } from 'react';
import { api } from '../../settings/api';
import settings from '../../settings/Settings.module.css';
import { Favicon } from '../../shared/Favicon';
import styles from '../antidetect.module.css';
import { Avatar, TagMark } from '../look';
import pages from '../pages.module.css';
import { COLORS } from '../colors';
import { Form, Line, LookBox, PickBox, TextBox } from './Boxes';
import { TwoFactor } from './TwoFactor';
import { markProfiles, useIdentity, type PageProps } from './shared';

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
  const used = marksUsed(snapshot.settings);
  const color: PresetId | null = COLORS.find((c) => JSON.stringify(presetStops(c.id)) === JSON.stringify(chord.theme.stops))?.id ?? null;
  const was = { name: chord.name, color, platform: about.platform ?? '', tag: about.tag ?? '', group: about.group ?? '', start: about.start ?? '', pet: petOf(chord.id, about) };
  const key = JSON.stringify(was);
  const [draft, setDraft] = useState(was);
  // Changed from elsewhere (its menu, its card): shown here too.
  const [seen, setSeen] = useState(key);
  if (seen !== key) {
    setSeen(key);
    setDraft(was);
  }
  const [token, setToken] = useState('');
  const [tokenProblem, setTokenProblem] = useState<string | null>(null);
  const [tokens, setTokens] = useState(0);
  /** Its boxes go back to their lists as it's saved. */
  const [saves, setSaves] = useState(0);
  const edit = (change: Partial<typeof was>) => setDraft({ ...draft, ...change });
  const start = startPage(draft.start);
  const badStart = Boolean(draft.start.trim()) && !start;
  const usable = Boolean(draft.name.trim()) && !badStart;
  const changed = JSON.stringify(draft) !== key;
  const tag = tagOf(draft.tag);
  const theme = { stops: draft.color ? presetStops(draft.color) : chord.theme.stops };
  const site = platformOf(draft.platform)?.sites[0];
  const save = async () => {
    if (!usable) return;
    if (changed) {
      const name = draft.name.trim();
      const look = { ...(name !== was.name ? { name } : {}), ...(draft.color && draft.color !== was.color ? { color: draft.color } : {}) };
      if (Object.keys(look).length > 0) void api.antidetect.look(chord.id, look);
      markProfiles(snapshot, [chord], { platform: draft.platform, tag: tag ?? undefined, group: draft.group.trim(), start: start ?? undefined, pet: draft.pet });
      setSaves(saves + 1);
    }
    if (!token.trim()) return;
    const { problem } = await api.antidetect.twoFactor(chord.id, token.trim()).catch(() => ({ problem: 'No se pudo guardar la clave.' }));
    setTokenProblem(problem);
    if (problem) return;
    setToken('');
    setTokens((n) => n + 1);
  };
  return (
    <>
      <header className={pages.infoHead}>
        <h1 className={settings.sectionTitle}>Información de perfil</h1>
        <span className={styles.fieldNote}>Creado en {createdText(chord.createdAt)}</span>
      </header>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Form>
          <Line>
            <Avatar pet={draft.pet} theme={theme} large />
            <TextBox label="Nombre del perfil" value={draft.name} max={64} onChange={(name) => edit({ name })} />
          </Line>
          <PickBox
            label="Plataforma"
            value={draft.platform}
            options={[{ value: '', label: 'General' }, ...PLATFORMS.map((p) => ({ value: p.id, label: p.name }))]}
            mark={site && <Favicon url={site.url} title={site.title} favicon={null} appearance="dark" />}
            onChange={(platform) => edit({ platform })}
          />
          <TwoFactor
            chordId={chord.id}
            typed={token}
            saved={tokens}
            problem={tokenProblem}
            onType={(next) => {
              setToken(next);
              setTokenProblem(null);
            }}
          />
          <Line>
            <PickBox
              key={`tag ${saves}`}
              label="Etiqueta"
              value={draft.tag}
              options={[...TAGS.map((t) => ({ value: t.id, label: t.name })), ...used.tags.filter((t) => !TAGS.some((own) => own.id === t)).map((t) => ({ value: t, label: tagName(t) }))]}
              mark={tag && <TagMark tag={tag} theme={theme} />}
              other="Otra etiqueta…"
              max={MAX_LABEL}
              onChange={(next) => edit({ tag: next })}
            />
            <LookBox color={draft.color} stops={chord.theme.stops} pet={draft.pet} onColor={(next) => edit({ color: next })} onPet={(next) => edit({ pet: next })} />
          </Line>
          <PickBox
            key={`group ${saves}`}
            label="Grupo"
            value={draft.group}
            options={used.groups.map((g) => ({ value: g, label: g }))}
            other="Nuevo grupo…"
            max={MAX_GROUP}
            onChange={(group) => edit({ group })}
          />
          <TextBox label="Página de inicio" value={draft.start} max={2000} placeholder="Una pestaña nueva" onChange={(next) => edit({ start: next })} />
          {badStart && (
            <span className={styles.problem} role="alert">
              Escribe una dirección, como facebook.com.
            </span>
          )}
        </Form>
        <button type="submit" className={`${styles.primary} ${pages.save}`} disabled={(!changed && !token.trim()) || !usable}>
          Guardar ediciones
        </button>
      </form>
    </>
  );
}
