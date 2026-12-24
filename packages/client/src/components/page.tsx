import type { PropsWithChildren, ReactNode } from 'react';

export const Page = ({
  title,
  intro,
  children,
}: PropsWithChildren<{ title: string; intro?: ReactNode }>) => (
  <div className="space-y-8">
    <div className="space-y-2">
      <h1 className="page-title">{title}</h1>
      {intro ? <p className="text-base">{intro}</p> : null}
    </div>
    {children}
  </div>
);

export const Section = ({
  title,
  children,
}: PropsWithChildren<{ title: string }>) => (
  <section className="space-y-3">
    <h2 className="text-lg font-bold">{title}</h2>
    {children}
  </section>
);

// Shown while a page's data is loading, or when it could not be loaded.
export const PageStatus = ({ error }: { error: Error | null }) => (
  <p role={error ? 'alert' : 'status'}>
    {error ? `Could not load this page. ${error.message}` : 'Loading…'}
  </p>
);
