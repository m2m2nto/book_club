import { Fragment, type PropsWithChildren } from 'react';

import { useAuth } from '../hooks/use-auth';
import { browserLanguage, setLanguage } from '../lib/i18n';

// Uses the member's own language, or the browser's before they sign in. The
// key draws everything again when it changes, so t() needs no hook.
export const LanguageRoot = ({ children }: PropsWithChildren) => {
  const language = useAuth().data?.language ?? browserLanguage();
  setLanguage(language);

  return <Fragment key={language}>{children}</Fragment>;
};
