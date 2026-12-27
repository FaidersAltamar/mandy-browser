/**
 * A link that opens another program (#712): the head of its card, whose it is and what would open, or that nothing does. The
 * popover's card and a mini window's (#904) both show it, so the words and the app's icon (or its letter) are the same in each.
 */
import type { AppLinkPrompt } from '@chord/ipc';
import styles from './AppLinkHead.module.css';

/** What the card asks, in one line: its name, and what's announced. */
export const appLinkAsks = ({ program, site }: AppLinkPrompt): string =>
  program === null ? 'Ninguna app abre este enlace' : site === null ? `¿Abrir ${program}?` : `¿Abrir ${program}? ${site} quiere abrir esta app.`;

/** `className`: the card's own room around it. `ids`: for the card's `aria-labelledby` and `aria-describedby`, where it uses them. */
export function AppLinkHead({ prompt, className, ids }: { prompt: AppLinkPrompt; className?: string; ids?: { title: string; text: string } }) {
  const { program, site, kind } = prompt;
  if (program === null)
    return (
      <div className={className}>
        <h2 id={ids?.title} className={styles.title}>
          Ninguna app abre este enlace
        </h2>
        <p id={ids?.text} className={styles.who} dir="auto">
          {site === null ? (
            <>Ninguna app de esta computadora abre enlaces “{kind}”.</>
          ) : (
            <>
              <bdi className={styles.host}>{site}</bdi> intentó abrir un enlace “{kind}”, y ninguna app de esta computadora abre ese tipo de enlaces.
            </>
          )}
        </p>
      </div>
    );
  return (
    <div className={`${styles.head} ${className ?? ''}`}>
      {prompt.icon ? (
        <img className={styles.icon} src={prompt.icon} alt="" />
      ) : (
        <span className={`${styles.icon} ${styles.letter}`} aria-hidden>
          {[...program][0]!.toLocaleUpperCase()}
        </span>
      )}
      <div>
        <h2 id={ids?.title} className={styles.title}>
          ¿Abrir <bdi>{program}</bdi>?
        </h2>
        <p id={ids?.text} className={styles.who} dir="auto">
          {site === null ? (
            'Escribiste esta dirección.'
          ) : (
            <>
              <bdi className={styles.host}>{site}</bdi> quiere abrir esta app.
            </>
          )}
        </p>
      </div>
    </div>
  );
}

/** The card's yes: *Open Zoom*, the app's name cut short with an ellipsis if it's long, in the popover's card and a mini window's. */
export function AppLinkOpenLabel({ program }: { program: string }) {
  return (
    <span className={styles.name}>
      Abrir <bdi>{program}</bdi>
    </span>
  );
}
