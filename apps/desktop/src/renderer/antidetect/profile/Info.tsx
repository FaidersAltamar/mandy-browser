/** Información de perfil: what's yours to say of it. No site is told any of this. */
import { antidetectOptions, marksUsed, MAX_GROUP, MAX_LABEL, platformStart, PLATFORMS, startPage, tagName, tagOf } from '@chord/core';
import { presetStops } from '@chord/tokens';
import { useState } from 'react';
import { api } from '../../settings/api';
import { Row, SectionHeader } from '../../settings/controls';
import settings from '../../settings/Settings.module.css';
import styles from '../antidetect.module.css';
import { Avatar, StateDot, TagMark } from '../look';
import { ColorChoice, COLORS, Field } from '../parts';
import { Groups } from '../ProfileList';
import { TwoFactor } from './TwoFactor';
import { Select, TextValue, useIdentity, withAbout, type PageProps } from './shared';

export function InfoPage(props: PageProps) {
  const { snapshot, chord } = props;
  const { identity, save } = useIdentity(props);
  const [sure, setSure] = useState(false);
  const { states } = antidetectOptions(snapshot.settings);
  const state = states.find((s) => s.id === identity.about?.state);
  const color = COLORS.find((c) => JSON.stringify(presetStops(c.id)) === JSON.stringify(chord.theme.stops))?.id ?? null;
  return (
    <>
      <SectionHeader title="Información de perfil" description="Solo para ti: ningún sitio ve estos datos." />
      <div className={settings.group}>
        <Field label="Nombre del perfil">
          <div className={styles.inline}>
            <Avatar name={chord.name} theme={chord.theme} />
            <TextValue wide label="Nombre del perfil" value={chord.name} max={64} usable={(t) => t.length > 0} onChange={(name) => void api.antidetect.look(chord.id, { name })} />
          </div>
        </Field>
        <Field label="Color">
          <ColorChoice value={color} onChange={(next) => void api.antidetect.look(chord.id, { color: next })} />
        </Field>
        <Field label="Plataforma" note="Sus sitios se ofrecen al abrir una pestaña nueva, y el primero es la página de inicio si no eliges otra.">
          <div className={styles.inline}>
            <Select label="Plataforma" value={identity.about?.platform ?? ''} options={[{ value: '', label: 'General' }, ...PLATFORMS.map((p) => ({ value: p.id, label: p.name }))]} onChange={(platform) => save(withAbout(identity, { platform }))} />
          </div>
        </Field>
        <Field label="Etiqueta" note="Su icono se ve junto al perfil en la lista. Elige una o escribe la tuya.">
          <div className={styles.inline}>
            {identity.about?.tag && <TagMark tag={identity.about.tag} theme={chord.theme} />}
            <TextValue wide label="Etiqueta" value={tagName(identity.about?.tag ?? '')} placeholder="Sin etiqueta" list="profile-tags" max={MAX_LABEL} usable={() => true} onChange={(tag) => save(withAbout(identity, { tag: tagOf(tag) ?? undefined }))} />
          </div>
        </Field>
        <datalist id="profile-tags">
          {marksUsed(snapshot.settings).tags.map((tag) => (
            <option key={tag} value={tagName(tag)} />
          ))}
        </datalist>
        {states.length > 0 && (
          <Field label="Estado">
            <div className={styles.inline}>
              <StateDot color={state?.color ?? null} />
              <Select label="Estado" value={state?.id ?? ''} options={[{ value: '', label: 'Sin estado' }, ...states.map((s) => ({ value: s.id, label: s.name }))]} onChange={(next) => save(withAbout(identity, { state: next }))} />
            </div>
          </Field>
        )}
        <Field label="Grupo" note="Los perfiles del mismo grupo se muestran juntos.">
          <div className={styles.inline}>
            <TextValue wide label="Grupo" value={identity.about?.group ?? ''} placeholder="Sin grupo" list="profile-groups" max={MAX_GROUP} usable={() => true} onChange={(group) => save(withAbout(identity, { group }))} />
          </div>
        </Field>
        <Groups snapshot={snapshot} />
        <Field label="Página de inicio" note="Se abre al entrar en el perfil cuando no tiene pestañas.">
          <div className={styles.inline}>
            <TextValue wide label="Página de inicio" value={identity.about?.start ?? ''} placeholder={platformStart(identity.about?.platform) ?? 'https://'} usable={(t) => !t || startPage(t) !== null} onChange={(t) => save(withAbout(identity, { start: startPage(t) ?? undefined }))} />
          </div>
        </Field>
        <Row label="Creado" control={<span className={settings.value}>{new Date(chord.createdAt).toLocaleString('es', { dateStyle: 'long', timeStyle: 'short' })}</span>} />
      </div>
      <TwoFactor chordId={chord.id} />
      <div className={styles.footer}>
        <button type="button" className={styles.danger} onBlur={() => setSure(false)} onClick={() => (sure ? void api.antidetect.trash([chord.id], true) : setSure(true))}>
          {sure ? 'Confirmar: eliminar' : 'Eliminar perfil'}
        </button>
        <button type="button" className={styles.primary} onClick={() => void api.antidetect.open(chord.id)}>
          Iniciar perfil
        </button>
      </div>
    </>
  );
}
