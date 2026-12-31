import type { SuggestionStatus } from '@book-club/shared';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { Page, PageStatus, Section } from '../components/page';
import {
  useSuggestions,
  type ListedSuggestion,
} from '../hooks/use-suggestions';
import { getLanguage, t, type Text } from '../lib/i18n';

const statusNames: Record<SuggestionStatus, Text> = {
  draft: 'Draft',
  sent: 'Sent',
  question: 'Question for you',
  approved: 'Approved',
  declined: 'Declined',
  live: 'Live',
};

const listClass = 'divide-y divide-[color:var(--color-border-soft)]';

const SuggestionRow = ({
  suggestion,
  title,
  note,
}: {
  suggestion: ListedSuggestion;
  title: ReactNode;
  // The question or the reason, for the member's own.
  note?: string | null;
}) => (
  <li className="space-y-1 py-3">
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">{title}</div>
      <span className="tag">{t(statusNames[suggestion.status])}</span>
    </div>
    <p>
      {suggestion.summary?.[getLanguage()] ??
        (suggestion.status === 'draft' ? t('Not sent yet') : null)}
    </p>
    {note ? (
      <p className="whitespace-pre-line break-words font-semibold">{note}</p>
    ) : null}
  </li>
);

export const SuggestionsPage = () => {
  const { data, error } = useSuggestions();
  if (!data) return <PageStatus error={error} />;

  return (
    <Page
      intro={t('Tell us what would make the app better.')}
      title={t('Suggestions')}
    >
      <Link
        className="pressable flex min-h-11 items-center justify-center rounded-[var(--radius-pill)] bg-[color:var(--color-accent-primary)] px-5 py-2.5 text-base font-bold text-[color:var(--color-text-inverse)] hover:bg-[color:var(--color-accent-primary-hover)] sm:inline-flex"
        to="/suggestions/new"
      >
        {t('Make a suggestion')}
      </Link>
      <Section title={t('Yours')}>
        {data.own.length ? (
          <ul className={listClass}>
            {data.own.map((suggestion) => (
              <SuggestionRow
                key={suggestion.id}
                note={
                  suggestion.status === 'declined'
                    ? (suggestion.declineReason ??
                      t('We decided not to go ahead with this.'))
                    : suggestion.question
                }
                suggestion={suggestion}
                title={
                  <Link
                    className="inline-flex min-h-11 items-center text-lg font-bold leading-snug underline underline-offset-4"
                    to={`/suggestions/${suggestion.id}`}
                  >
                    {suggestion.title?.[getLanguage()] ?? suggestion.opening}
                  </Link>
                }
              />
            ))}
          </ul>
        ) : (
          <p>{t('You have not made a suggestion yet.')}</p>
        )}
      </Section>
      <Section title={t('From the club')}>
        {data.club.length ? (
          <ul className={listClass}>
            {data.club.map((suggestion) => (
              <SuggestionRow
                key={suggestion.id}
                suggestion={suggestion}
                title={
                  <h3 className="text-lg font-bold leading-snug">
                    {suggestion.title?.[getLanguage()]}
                  </h3>
                }
              />
            ))}
          </ul>
        ) : (
          <p>{t('Approved suggestions will appear here.')}</p>
        )}
      </Section>
    </Page>
  );
};
