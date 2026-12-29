import { Fragment, useSyncExternalStore, type PropsWithChildren } from 'react';

import { useAuth } from '../hooks/use-auth';
import { browserLanguage, onLanguageChoice, setLanguage } from '../lib/i18n';

// Uses the member's own language, or the browser's before they sign in. The
// key draws everything again when it changes, so t() needs no hook.
export const LanguageRoot = ({ children }: PropsWithChildren) => {
  const visitorLanguage = useSyncExternalStore(
    onLanguageChoice,
    browserLanguage,
  );
  const language = useAuth().data?.language ?? visitorLanguage;
  setLanguage(language);

  return <Fragment key={language}>{children}</Fragment>;
};
