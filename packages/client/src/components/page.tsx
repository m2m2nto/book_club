import type { PropsWithChildren, ReactNode } from 'react';

import { t } from '../lib/i18n';
import { cn } from '../lib/utils';

// Written out in full, because Tailwind only keeps class names it can find.
const fields = {
  sky: 'field--sky',
  sun: 'field--sun',
  pink: 'field--pink',
};

export const Page = ({
  title,
  intro,
  tone = 'sky',
  children,
}: PropsWithChildren<{
  title: string;
  intro?: ReactNode;
  tone?: keyof typeof fields;
}>) => (
  <div className="space-y-8">
    <div className={cn('field space-y-2', fields[tone])}>
      <h1 className="page-title">{title}</h1>
      {intro ? <p className="text-lg leading-snug">{intro}</p> : null}
    </div>
    {children}
  </div>
);

export const Section = ({
  title,
  children,
}: PropsWithChildren<{ title: string }>) => (
  <section className="space-y-3">
    <h2 className="text-2xl font-extrabold">{title}</h2>
    {children}
  </section>
);

// Shown while a page's data is loading, or when it could not be loaded.
export const PageStatus = ({ error }: { error: Error | null }) => (
  <p role={error ? 'alert' : 'status'}>
    {error
      ? t('Could not load this page. {message}', { message: error.message })
      : t('Loading…')}
  </p>
);
