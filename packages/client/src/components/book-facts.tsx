import type { Book } from '../hooks/use-books';
import { monthOf } from '../lib/books';
import { formatMonth } from '../lib/format';

export const SuggestedMonth = ({ month }: { month?: string | null }) =>
  month ? (
    <span className="mt-1 block text-sm">
      Suggested for {formatMonth(month)}
    </span>
  ) : null;

// The month, year and pages, and proposer, leaving out what is not known.
export const BookFacts = ({ book }: { book: Book }) => {
  const month = monthOf(book);
  const edition = [book.publishedYear, book.pages && `${book.pages} pages`]
    .filter(Boolean)
    .join(' · ');

  return (
    <span className="mt-1 block text-sm [overflow-wrap:anywhere]">
      {month ? (
        <span className="block">
          {book.status === 'read' ? null : 'Suggested for '}
          {formatMonth(month)}
        </span>
      ) : null}
      {edition ? <span className="block">{edition}</span> : null}
      {book.proposer ? (
        <span className="block">Proposed by {book.proposer}</span>
      ) : null}
    </span>
  );
};
