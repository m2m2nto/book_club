import type { Language } from '@book-club/shared';

import { fr, serverMessages, serverPatterns } from './fr';

export type Text = keyof typeof fr;

const storageKey = 'language';
const chosen = (): string | null => {
  try {
    return localStorage.getItem(storageKey);
  } catch {
    return null; // Storage can be turned off.
  }
};

// What a visitor chose on the welcome page, or else the browser's language.
export const browserLanguage = (): Language => {
  const choice = chosen();
  if (choice === 'en' || choice === 'fr') return choice;
  return navigator.languages
    .find((tag) => /^(en|fr)\b/i.test(tag))
    ?.toLowerCase()
    .startsWith('fr')
    ? 'fr'
    : 'en';
};

const listeners = new Set<() => void>();

export const onLanguageChoice = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const chooseLanguage = (next: Language) => {
  try {
    localStorage.setItem(storageKey, next);
  } catch {
    return;
  }
  listeners.forEach((listener) => listener());
};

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
