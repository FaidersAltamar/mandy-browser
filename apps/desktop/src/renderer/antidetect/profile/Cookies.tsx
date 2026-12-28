/** Gestionar cookies: brought in, taken out, or cleared, for this profile alone. */
import { useState } from 'react';
import { api } from '../../settings/api';
import { Row, SectionHeader } from '../../settings/controls';
import settings from '../../settings/Settings.module.css';
import styles from '../antidetect.module.css';
import { Info } from '../Hints';
import { CookieFields, cookieBytes, cookiesText, NO_COOKIES } from '../parts';
import type { PageProps } from './shared';

const HOW = 'Cómo importar cookies\nEn el otro navegador, abre el sitio con tu cuenta y exporta sus cookies con una extensión, como Cookie-Editor.\nPega aquí el texto o elige el archivo: vale JSON y cookies.txt.\nQuien tenga esas cookies puede entrar en tu cuenta: borra el archivo al terminar.';

export function CookiesPage({ chord }: PageProps) {
  const [draft, setDraft] = useState(NO_COOKIES);
  const [said, setSaid] = useState({ import: '', export: '', clear: '' });
  const [sure, setSure] = useState(false);
  const bytes = cookieBytes(draft);
  const say = (of: keyof typeof said, text: string) => setSaid({ import: '', export: '', clear: '', [of]: text });
  const add = async () => {
    if (!bytes) return;
    const result = await api.antidetect.cookies(chord.id, bytes).catch(() => null);
    say('import', cookiesText(result));
    if (result) setDraft(NO_COOKIES);
  };
  const take = () =>
    api.antidetect.exportCookies(chord.id).then(
      (count) => say('export', count === null ? '' : `Cookies exportadas: ${count}.`),
      () => say('export', 'No se pudo guardar el archivo.'),
    );
  const clear = (what: 'all' | 'cache') => {
    if (what === 'all' && !sure) return setSure(true);
    setSure(false);
    void api.antidetect.clear(chord.id, what).then(
      () => say('clear', what === 'all' ? 'Datos borrados. Recarga las pestañas abiertas de este perfil.' : 'Caché borrada.'),
      () => say('clear', 'No se pudo borrar.'),
    );
  };
  return (
    <>
      <SectionHeader title="Gestionar cookies" description={`Las de ${chord.name}: ningún otro perfil las comparte.`} />
      <h2 className={settings.groupTitle}>
        Importar cookies
        <Info>{HOW}</Info>
      </h2>
      <div className={settings.group}>
        <CookieFields
          draft={draft}
          onChange={(next) => {
            setDraft(next);
            say('import', '');
          }}
        />
        <div className={styles.footer}>
          <span className={styles.fieldNote} role="status">
            {said.import}
          </span>
          <button type="button" className={styles.primary} disabled={!bytes} onClick={() => void add()}>
            Importar
          </button>
        </div>
      </div>

      <h2 className={settings.groupTitle}>Exportar cookies</h2>
      <div className={settings.group}>
        <Row
          label="Guardar en un archivo JSON"
          description={said.export || 'Quien tenga ese archivo puede entrar en tus cuentas: guárdalo en un lugar seguro.'}
          control={
            <button type="button" className={styles.button} onClick={() => void take()}>
              Exportar…
            </button>
          }
        />
      </div>

      <h2 className={settings.groupTitle}>Limpiar datos de navegación</h2>
      <div className={settings.group}>
        <Row
          label="Caché"
          description="Lo que los sitios vuelven a descargar solos."
          control={
            <button type="button" className={styles.button} onClick={() => clear('cache')}>
              Borrar caché
            </button>
          }
        />
        <Row
          label="Cookies y datos de sitios"
          description={said.clear || 'Cierra la sesión de todas las cuentas de este perfil. No se puede deshacer.'}
          control={
            <button type="button" className={styles.danger} onBlur={() => setSure(false)} onClick={() => clear('all')}>
              {sure ? 'Confirmar: borrar todo' : 'Borrar todo'}
            </button>
          }
        />
      </div>
    </>
  );
}
