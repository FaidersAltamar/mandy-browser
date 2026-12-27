/**
 * Open on your phone: the page's address as a QR code to scan with the phone's camera (Meridian's "Open on phone").
 * Drawn here, from the address main sends (already without trackers while Clean links is on): nothing leaves the computer.
 */
import { Check, Copy, X } from 'lucide-react';
import { motion, type Transition } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { encode } from 'uqr';
import styles from './CommandBar.module.css';
import local from './QrPanel.module.css';

const ICON = { size: 16, strokeWidth: 1.75 } as const;

export function QrPanel({ url, transition, onClose }: { url: string; transition: Transition; onClose(dismissed?: boolean): void }) {
  const panel = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => panel.current?.focus(), []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const code = useMemo(() => {
    try {
      return encode(url, { ecc: 'M', border: 2 });
    } catch {
      return null;
    }
  }, [url]);
  const path = useMemo(() => {
    if (!code) return '';
    let d = '';
    code.data.forEach((row, y) => row.forEach((dark, x) => dark && (d += `M${x} ${y}h1v1h-1z`)));
    return d;
  }, [code]);

  const copy = () => {
    void navigator.clipboard.writeText(url).then(() => setCopied(true));
  };

  return (
    <motion.div
      ref={panel}
      className={`${styles.downloadsPanel} ${local.panel}`}
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={transition}
      role="dialog"
      aria-modal="true"
      aria-label="Abrir en el teléfono"
      tabIndex={-1}
    >
      <header className={styles.downloadsHeader}>
        <span className={styles.downloadsTitle}>Abrir en el teléfono</span>
        <button type="button" className={styles.smallButton} aria-label="Cerrar" title="Cerrar" onClick={() => onClose(true)}>
          <X {...ICON} />
        </button>
      </header>
      {code ? (
        <svg className={local.code} viewBox={`0 0 ${code.size} ${code.size}`} role="img" aria-label={`Código QR de ${url}`} shapeRendering="crispEdges">
          <rect width={code.size} height={code.size} fill="#fff" />
          <path d={path} fill="#000" />
        </svg>
      ) : (
        <p className={styles.downloadsEmpty}>Esta dirección es demasiado larga para un código QR.</p>
      )}
      <p className={local.hint}>Apunta la cámara del teléfono al código para abrir esta página.</p>
      <div className={local.address}>
        <span className={local.url} title={url}>
          {url}
        </span>
        <button type="button" className={styles.smallButton} aria-label="Copiar la dirección" title={copied ? 'Copiada' : 'Copiar la dirección'} onClick={copy}>
          {copied ? <Check {...ICON} /> : <Copy {...ICON} />}
        </button>
      </div>
    </motion.div>
  );
}
