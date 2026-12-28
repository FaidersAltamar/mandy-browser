/** Token 2FA: the code a site asks for after the password, made here from the key it gave. The key itself is never shown again. */
import { CircleHelp } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../settings/api';
import styles from '../antidetect.module.css';
import boxes from './boxes.module.css';
import { Help, TextBox } from './Boxes';

/** `typed`: the key, kept with the rest of the form's button; `saved` counts the times it was. */
export function TwoFactor({ chordId, typed, saved, problem, onType }: { chordId: string; typed: string; saved: number; problem: string | null; onType(key: string): void }) {
  /** Undefined until it's known. */
  const [now, setNow] = useState<{ code: string; until: number } | null | undefined>(undefined);
  const [left, setLeft] = useState(0);
  const [copied, setCopied] = useState(false);
  const [sure, setSure] = useState(false);
  const read = useCallback(() => api.antidetect.code(chordId).then(setNow, () => setNow(null)), [chordId]);
  useEffect(() => void read(), [read, saved]);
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
  const forget = async () => {
    await api.antidetect.twoFactor(chordId, null).catch(() => null);
    setSure(false);
    await read();
  };
  const icon = <CircleHelp size={15} strokeWidth={2} aria-hidden />;
  if (now)
    return (
      <>
        <div className={boxes.box}>
          <span className={boxes.words}>
            <span className={boxes.name}>Token 2FA</span>
            <output className={styles.code} aria-label="Código 2FA">
              {now.code}
            </output>
          </span>
          <button type="button" className={styles.button} onClick={() => void api.settings.copyText(now.code).then(() => setCopied(true))}>
            Copiar
          </button>
          <button type="button" className={styles.danger} onBlur={() => setSure(false)} onClick={() => (sure ? void forget() : setSure(true))}>
            {sure ? 'Confirmar: quitar' : 'Quitar'}
          </button>
        </div>
        <Help icon={icon}>{copied ? 'Copiado.' : `Cambia en ${left} s. También está en el menú del perfil: Copiar código 2FA.`}</Help>
      </>
    );
  return (
    <>
      <TextBox label="Token 2FA" value={typed} max={2000} placeholder="JBSW Y3DP… u otpauth://" secret onChange={onType} />
      {problem ? (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      ) : (
        <Help icon={icon}>Añade la clave que da el sitio al activar la verificación en dos pasos. Se guarda cifrada en esta computadora.</Help>
      )}
    </>
  );
}
