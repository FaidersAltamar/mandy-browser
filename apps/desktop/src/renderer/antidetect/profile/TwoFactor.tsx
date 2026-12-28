/** Token 2FA: the code a site asks for after the password, made here from the key it gave. The key itself is never shown again. */
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../settings/api';
import { Row } from '../../settings/controls';
import settings from '../../settings/Settings.module.css';
import styles from '../antidetect.module.css';
import { Field } from '../parts';

export function TwoFactor({ chordId }: { chordId: string }) {
  /** Undefined until it's known. */
  const [now, setNow] = useState<{ code: string; until: number } | null | undefined>(undefined);
  const [left, setLeft] = useState(0);
  const [key, setKey] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [sure, setSure] = useState(false);
  const read = useCallback(() => api.antidetect.code(chordId).then(setNow, () => setNow(null)), [chordId]);
  useEffect(() => void read(), [read]);
  useEffect(() => {
    if (!now) return;
    const tick = () => {
      const seconds = Math.ceil((now.until - Date.now()) / 1000);
      setLeft(Math.max(0, seconds));
      if (seconds > 0) return;
      setCopied(false);
      void read();
    };
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [now, read]);
  const save = async (value: string | null) => {
    const result = await api.antidetect.twoFactor(chordId, value).catch(() => ({ problem: 'No se pudo guardar la clave.' }));
    setProblem(result.problem);
    if (result.problem) return;
    setKey('');
    setSure(false);
    await read();
  };
  return (
    <>
      <h2 className={settings.groupTitle}>Token 2FA</h2>
      <div className={settings.group}>
        {now ? (
          <Row
            label="Código"
            description={copied ? 'Copiado.' : `Cambia en ${left} s. También está en el menú del perfil: Copiar código 2FA.`}
            control={
              <span className={styles.inline}>
                <output className={styles.code} aria-label="Código 2FA">
                  {now.code}
                </output>
                <button type="button" className={styles.button} onClick={() => void api.settings.copyText(now.code).then(() => setCopied(true))}>
                  Copiar
                </button>
                <button type="button" className={styles.danger} onBlur={() => setSure(false)} onClick={() => (sure ? void save(null) : setSure(true))}>
                  {sure ? 'Confirmar: quitar' : 'Quitar'}
                </button>
              </span>
            }
          />
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (key.trim()) void save(key.trim());
            }}
          >
            <Field label="Clave secreta" problem={problem} note="La que da el sitio al activar la verificación en dos pasos. Se guarda cifrada en esta computadora y no se vuelve a mostrar.">
              <div className={styles.inline}>
                <input
                  className={styles.input}
                  type="password"
                  value={key}
                  placeholder="JBSW Y3DP… u otpauth://"
                  aria-label="Clave secreta 2FA"
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(e) => {
                    setKey(e.target.value);
                    setProblem(null);
                  }}
                />
                <button type="submit" className={styles.button} disabled={!key.trim()}>
                  Guardar
                </button>
              </div>
            </Field>
          </form>
        )}
      </div>
    </>
  );
}
