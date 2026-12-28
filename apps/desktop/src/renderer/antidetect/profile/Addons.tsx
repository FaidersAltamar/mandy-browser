/** Add-ons: the extensions this profile has. No other has them. */
import { api } from '../../settings/api';
import { SectionHeader } from '../../settings/controls';
import { ExtensionRow } from '../../settings/Extensions';
import settings from '../../settings/Settings.module.css';
import styles from '../antidetect.module.css';
import type { PageProps } from './shared';

export function AddonsPage({ snapshot, chord }: PageProps) {
  const own = snapshot.extensions.filter((e) => e.profileId === chord.profileId);
  // The store installs into the profile that's open.
  const store = async () => {
    await api.antidetect.open(chord.id);
    await api.settings.openStore();
  };
  return (
    <>
      <SectionHeader title="Add-ons" description={`Las extensiones de ${chord.name}: solo están en este perfil.`} />
      {own.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.fieldLabel}>Este perfil no tiene extensiones</p>
        </div>
      ) : (
        <div className={settings.group} role="list" aria-label="Extensiones de este perfil">
          {own.map((e) => (
            <ExtensionRow key={e.id} extension={e} />
          ))}
        </div>
      )}
      <div className={styles.footer}>
        <button type="button" className={styles.primary} onClick={() => void store()}>
          Abrir la tienda de extensiones
        </button>
      </div>
    </>
  );
}
