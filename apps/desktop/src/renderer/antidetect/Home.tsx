/** What a new tab opens on in an antidetect profile: which one it is and what it shows, its box, and its own sites. */
import type { HomeSite, HomeSnapshot } from '@chord/ipc';
import type { Appearance } from '@chord/tokens';
import { ArrowRight, Cable, MonitorCog, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../home/api';
import styles from '../home/Home.module.css';
import { Sites } from '../home/Home';
import { ChordMark } from '../shared/ChordMark';
import { Favicon } from '../shared/Favicon';

export function AntidetectHome({ snapshot, appearance }: { snapshot: HomeSnapshot; appearance: Appearance }) {
  const [text, setText] = useState('');
  const [sites, setSites] = useState<HomeSite[] | null>(null);
  useEffect(() => void api.home.sites().then(setSites), []);
  return (
    <main className={styles.inicio}>
      <div className={styles.hero}>
        <ChordMark antidetect className={styles.logo} />
        <h1 className={styles.greeting}>{snapshot.chord?.name}</h1>
        <p className={styles.tagline}>Perfil antidetect</p>
      </div>
      <form
        className={styles.box}
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) void api.home.go(text.trim());
        }}
      >
        <Search size={18} strokeWidth={1.75} aria-hidden />
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Busca o escribe una dirección" aria-label="Buscar o escribir una dirección" spellCheck={false} autoFocus />
        <button type="submit" className={styles.submit} aria-label="Ir" disabled={!text.trim()}>
          <ArrowRight size={16} strokeWidth={2} />
        </button>
      </form>
      {snapshot.profile && (
        <div className={styles.notes}>
          <span className={styles.note}>
            <MonitorCog size={14} strokeWidth={1.75} aria-hidden />
            <span className={styles.noteName}>Dispositivo</span>
            <span className={styles.noteText}>{snapshot.profile.device}</span>
          </span>
          <span className={styles.note}>
            <Cable size={14} strokeWidth={1.75} aria-hidden />
            <span className={styles.noteName}>Conexión</span>
            <span className={styles.noteText}>{snapshot.profile.proxy ?? 'Sin proxy propio: los sitios ven tu IP'}</span>
          </span>
        </div>
      )}
      {snapshot.profile && (
        <section aria-labelledby="suggestions-title" className={styles.sitesSection}>
          <h2 id="suggestions-title" className={styles.sectionTitle}>
            Sugerencias
          </h2>
          <ul className={styles.sites}>
            {snapshot.profile.suggestions.map((site) => (
              <li key={site.url}>
                <a
                  className={styles.site}
                  href={site.url}
                  title={site.url}
                  onClick={(e) => {
                    e.preventDefault();
                    void api.home.go(site.url);
                  }}
                >
                  <span className={styles.siteIcon}>
                    <Favicon url={site.url} title={site.title} favicon={null} appearance={appearance} />
                  </span>
                  <span className={styles.siteName}>{site.title}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Sites sites={sites} appearance={appearance} />
    </main>
  );
}
