/** What a new tab opens on in an antidetect profile: its box, its platform's sites, and which profile it is. */
import type { HomeSnapshot } from '@chord/ipc';
import type { Appearance } from '@chord/tokens';
import { ArrowRight, Search } from 'lucide-react';
import { useState } from 'react';
import { api } from '../home/api';
import home from '../home/Home.module.css';
import { ChordMark } from '../shared/ChordMark';
import { Favicon } from '../shared/Favicon';
import { Hints } from './Hints';
import styles from './home.module.css';
import { Avatar } from './look';

export function AntidetectHome({ snapshot, appearance }: { snapshot: HomeSnapshot; appearance: Appearance }) {
  const [text, setText] = useState('');
  const { profile, chord, theme } = snapshot;
  return (
    <main className={styles.home}>
      <ChordMark antidetect className={styles.logo} />
      <form
        className={home.box}
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) void api.home.go(text.trim());
        }}
      >
        <Search size={18} strokeWidth={1.75} aria-hidden />
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Busca o escribe una dirección" aria-label="Buscar o escribir una dirección" spellCheck={false} autoFocus />
        <button type="submit" className={home.submit} aria-label="Ir" disabled={!text.trim()}>
          <ArrowRight size={16} strokeWidth={2} />
        </button>
      </form>
      {profile && profile.suggestions.length > 0 && (
        <section aria-labelledby="suggestions-title" className={styles.suggestions}>
          <h2 id="suggestions-title" className={styles.title}>
            Sugerencias
          </h2>
          <ul className={styles.sites}>
            {profile.suggestions.map((site) => (
              <li key={site.url}>
                <a
                  className={styles.site}
                  href={site.url}
                  title={`${site.title}\n${site.url}`}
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
      {chord && theme && (
        <p className={styles.who} title={profile ? `${chord.name}\n${profile.device}\n${profile.proxy ?? 'Sin proxy propio: los sitios ven tu IP'}` : undefined}>
          <Avatar name={chord.name} theme={theme} />
          <span>{chord.name}</span>
        </p>
      )}
      <Hints />
    </main>
  );
}
