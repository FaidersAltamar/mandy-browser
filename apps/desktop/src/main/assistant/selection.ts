/**
 * "Preguntar a Mandy" on text selected in a page (the page's right-click menu): the assistant opens on that page with
 * the selection quoted, and asks one of these, or leaves the quote in the message box for your own question.
 */
export type SelectionAsk = 'explain' | 'summarize' | 'translate' | 'ask';

export const SELECTION_ASKS: readonly { kind: SelectionAsk; label: string }[] = [
  { kind: 'explain', label: 'Explicar' },
  { kind: 'summarize', label: 'Resumir' },
  { kind: 'translate', label: 'Traducir al español' },
  { kind: 'ask', label: 'Preguntar…' },
];

const QUESTIONS: Record<Exclude<SelectionAsk, 'ask'>, string> = {
  explain: 'Explícame este fragmento de la página, en palabras sencillas:',
  summarize: 'Resume este fragmento de la página:',
  translate: 'Traduce este fragmento al español:',
};

/** The most of a selection that's quoted: a long one is cut, and says so. */
export const SELECTION_QUOTE_MAX = 4000;

/** The selection as a Markdown quote, or null when there's nothing to quote. */
export function selectionQuote(text: string): string | null {
  const trimmed = text.replace(/\r\n?/g, '\n').trim();
  if (!trimmed) return null;
  const cut = trimmed.length > SELECTION_QUOTE_MAX ? `${trimmed.slice(0, SELECTION_QUOTE_MAX)}…` : trimmed;
  return cut
    .split('\n')
    .map((line) => `> ${line}`.trimEnd())
    .join('\n');
}

/** The message sent for a selection, or for `ask` what's put in the box. */
export function selectionMessage(kind: SelectionAsk, quote: string): string {
  return kind === 'ask' ? `${quote}\n\n` : `${QUESTIONS[kind]}\n\n${quote}`;
}
