/** Soporte: what's asked most, answered here with the page where each is done, and where to report the rest. */
import { api } from '../settings/api';
import { SectionHeader } from '../settings/controls';
import settings from '../settings/Settings.module.css';
import styles from './antidetect.module.css';
import pages from './pages.module.css';
import type { ProfilePage } from './views';

const ISSUES_URL = 'https://github.com/FaidersAltamar/mandy-descargas/issues/new';

const HELP: readonly { asked: string; answer: string; page: ProfilePage | 'proxies' | 'general'; button: string }[] = [
  {
    asked: 'Mi proxy no conecta',
    answer: 'Revisa el tipo, la dirección y el puerto, y pulsa Comprobar. Si pide usuario y contraseña, van en sus campos, no en la dirección.',
    page: 'proxy',
    button: 'Conexión y proxy',
  },
  {
    asked: 'Quiero cambiar la IP de un perfil',
    answer: 'Pega la URL de cambio que da tu proveedor junto al proxy. Después, clic derecho en el perfil → Proxy → Cambiar IP.',
    page: 'proxy',
    button: 'Conexión y proxy',
  },
  {
    asked: 'Quiero pasar una cuenta desde otro navegador',
    answer: 'Exporta sus cookies en formato JSON o Netscape y pégalas en el perfil. La sesión se abre sin volver a escribir la contraseña.',
    page: 'cookies',
    button: 'Gestionar cookies',
  },
  { asked: 'Un sitio pide un código de seis cifras', answer: 'Guarda la clave en Token 2FA y copia el código desde el menú del perfil.', page: 'info', button: 'Información de perfil' },
  {
    asked: 'Un sitio no carga bien o pide verificaciones',
    answer: 'Comprueba que el sistema del perfil coincide con esta computadora, y que su zona horaria es la de su IP.',
    page: 'device',
    button: 'Parámetros del dispositivo',
  },
  { asked: 'Tengo muchos proxies', answer: 'Impórtalos juntos, uno por línea, y asígnalos después a cada perfil.', page: 'proxies', button: 'Gestionar proxies' },
];

export function SupportPage({ profileId }: { profileId: string | null }) {
  return (
    <>
      <SectionHeader title="Soporte" description="Lo que más se pregunta, y dónde se hace cada cosa." />
      <div className={settings.group}>
        {HELP.map(({ asked, answer, page, button }) => {
          const view = page === 'proxies' || page === 'general' ? page : profileId && `${profileId}/${page}`;
          return (
            <details key={asked} className={pages.asked}>
              <summary>{asked}</summary>
              <p className={styles.fieldNote}>{answer}</p>
              {view && (
                <button type="button" className={styles.button} onClick={() => void api.antidetect.show(view)}>
                  {button}
                </button>
              )}
            </details>
          );
        })}
      </div>
      <p className={settings.groupNote}>¿No está aquí? Cuéntalo en GitHub: no incluyas contraseñas, cookies ni datos de tus proxies, porque es público.</p>
      <button type="button" className={`${styles.primary} ${pages.report}`} onClick={() => void api.settings.openUrl(ISSUES_URL)}>
        Informar de un problema
      </button>
    </>
  );
}
