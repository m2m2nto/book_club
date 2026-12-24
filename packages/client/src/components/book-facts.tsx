import type { Book } from '../hooks/use-books';
import { monthOf } from '../lib/books';
import { capitalize, formatMonth } from '../lib/format';
import { t } from '../lib/i18n';

export const SuggestedMonth = ({ month }: { month?: string | null }) =>
  month ? (
    <span className="mt-1 block text-sm">
      {t('Suggested for {month}', { month: formatMonth(month) })}
    </span>
  ) : null;

// The month and proposer, leaving out what is not known.
export const BookFacts = ({ book }: { book: Book }) => {
  const month = monthOf(book);

  return (
    <span className="mt-1 block text-sm [overflow-wrap:anywhere]">
      {month ? (
        <span className="block">
          {book.status === 'read'
            ? capitalize(formatMonth(month))
            : t('Suggested for {month}', { month: formatMonth(month) })}
        </span>
      ) : null}
      {book.proposer ? (
        <span className="block">
          {t('Proposed by {name}', { name: book.proposer })}
        </span>
      ) : null}
    </span>
  );
};
