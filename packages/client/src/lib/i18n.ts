import type { Language } from '@book-club/shared';

import { fr, serverMessages, serverPatterns } from './fr';

export type Text = keyof typeof fr;

export const browserLanguage = (): Language =>
  navigator.languages
    .find((tag) => /^(en|fr)\b/i.test(tag))
    ?.toLowerCase()
    .startsWith('fr')
    ? 'fr'
    : 'en';

// Set by LanguageRoot, which redraws the app when it changes.
let language = browserLanguage();

export const getLanguage = () => language;

export const setLanguage = (next: Language) => {
  language = next;
  document.documentElement.lang = next;
};

// French puts a space before these marks; it must not start a new line.
const keepTogether = (text: string) =>
  text.replace(/« /g, '«\u00a0').replace(/ ([?!:;»])/g, '\u00a0$1');

export const t = (
  text: Text,
  values: Record<string, string | number> = {},
): string =>
  (language === 'fr' ? keepTogether(fr[text]) : text).replace(
    /\{(\w+)\}/g,
    (_match, name: string) => String(values[name]),
  );

export const translateServerMessage = (message: string) => {
  if (language !== 'fr') return message;
  const pattern = serverPatterns.find(([english]) => english.test(message));
  return keepTogether(
    pattern
      ? message.replace(pattern[0], pattern[1])
      : (serverMessages[message] ?? message),
  );
};
