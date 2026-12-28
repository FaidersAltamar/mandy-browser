/** Información de perfil: what's yours to say of it. No site is told any of this. */
import { MAX_GROUP, startPage } from '@chord/core';
import { presetStops } from '@chord/tokens';
import { useState } from 'react';
import { ChordIcon } from '../../shared/ChordIcon';
import { api } from '../../settings/api';
import { Row, SectionHeader } from '../../settings/controls';
import settings from '../../settings/Settings.module.css';
import styles from '../antidetect.module.css';
import { avatarStyle, ColorChoice, COLORS, Field } from '../parts';
import { Groups } from '../ProfileList';
import { TextValue, useIdentity, withAbout, type PageProps } from './shared';

export function InfoPage(props: PageProps) {
  const { snapshot, chord } = props;
  const { identity, save } = useIdentity(props);
  const [sure, setSure] = useState(false);
  const color = COLORS.find((c) => JSON.stringify(presetStops(c.id)) === JSON.stringify(chord.theme.stops))?.id ?? null;
  return (
    <>
      <SectionHeader title="Información de perfil" description="Solo para ti: ningún sitio ve estos datos." />
      <div className={settings.group}>
        <Field label="Nombre del perfil">
          <div className={styles.inline}>
            <span className={styles.avatar} style={avatarStyle(chord.theme)}>
              <ChordIcon icon={chord.icon} size={16} />
            </span>
            <TextValue wide label="Nombre del perfil" value={chord.name} max={64} usable={(t) => t.length > 0} onChange={(name) => void api.antidetect.look(chord.id, { name })} />
          </div>
        </Field>
        <Field label="Color">
          <ColorChoice value={color} onChange={(next) => void api.antidetect.look(chord.id, { color: next })} />
        </Field>
        <Field label="Grupo" note="Los perfiles del mismo grupo se muestran juntos.">
          <div className={styles.inline}>
            <TextValue wide label="Grupo" value={identity.about?.group ?? ''} placeholder="Sin grupo" list="profile-groups" max={MAX_GROUP} usable={() => true} onChange={(group) => save(withAbout(identity, { group }))} />
          </div>
        </Field>
        <Groups snapshot={snapshot} />
        <Field label="Página de inicio" note="Se abre al entrar en el perfil cuando no tiene pestañas.">
          <div className={styles.inline}>
            <TextValue wide label="Página de inicio" value={identity.about?.start ?? ''} placeholder="https://" usable={(t) => !t || startPage(t) !== null} onChange={(t) => save(withAbout(identity, { start: startPage(t) ?? undefined }))} />
          </div>
        </Field>
        <Row label="Creado" control={<span className={settings.value}>{new Date(chord.createdAt).toLocaleString('es', { dateStyle: 'long', timeStyle: 'short' })}</span>} />
      </div>
      <div className={styles.footer}>
        <button type="button" className={styles.danger} onBlur={() => setSure(false)} onClick={() => (sure ? void api.antidetect.remove(chord.id) : setSure(true))}>
          {sure ? 'Confirmar: eliminar' : 'Eliminar perfil'}
        </button>
        <button type="button" className={styles.primary} onClick={() => void api.antidetect.open(chord.id)}>
          Iniciar perfil
        </button>
      </div>
    </>
  );
}
