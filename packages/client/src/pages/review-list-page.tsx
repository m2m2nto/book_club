import { Link } from 'react-router-dom';

import { Page, PageStatus } from '../components/page';
import { useSentSuggestions, type SentSuggestion } from '../hooks/use-review';
import { formatDay } from '../lib/format';
import { getLanguage, t, type Text } from '../lib/i18n';

const statusNames: Record<SentSuggestion['status'], Text> = {
  sent: 'To decide',
  question: 'Question asked',
  approved: 'Approved',
  declined: 'Declined',
  live: 'Live',
};

export const describeSender = ({ type, author, sentAt }: SentSuggestion) =>
  t(
    type === 'problem'
      ? 'Problem from {name}, sent {date}'
      : 'Idea from {name}, sent {date}',
    { name: author, date: formatDay(sentAt) },
  );

export const SentSuggestions = ({
  suggestions,
}: {
  suggestions: SentSuggestion[];
}) => (
  <ul className="divide-y divide-[color:var(--color-border-soft)]">
    {suggestions.map((suggestion) => (
      <li key={suggestion.id}>
        <Link
          className="flex items-center justify-between gap-3 py-3"
          to={`/manage/suggestions/${suggestion.id}`}
        >
          <span className="min-w-0 break-words">
            <span className="block font-semibold text-[color:var(--color-text-accent)]">
              {suggestion.title?.[getLanguage()] ?? suggestion.opening}
            </span>
            <span className="block text-sm text-[color:var(--color-text-secondary)]">
              {describeSender(suggestion)}
            </span>
          </span>
          <span className="tag">{t(statusNames[suggestion.status])}</span>
        </Link>
      </li>
    ))}
  </ul>
);

export const ReviewListPage = () => {
  const { data, error } = useSentSuggestions();
  if (!data) return <PageStatus error={error} />;

  return (
    <Page title={t('Suggestions')}>
      {data.length ? (
        <SentSuggestions suggestions={data} />
      ) : (
        <p>{t('Nobody has sent a suggestion yet.')}</p>
      )}
    </Page>
  );
};
