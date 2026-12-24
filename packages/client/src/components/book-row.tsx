import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { BookCover, type BookSummary } from './book-cover';
import { SuggestedMonth } from './book-facts';
import { t } from '../lib/i18n';

export const BookSummaryLine = ({
  book,
  note,
}: {
  book: BookSummary;
  note?: ReactNode;
}) => (
  <span className="flex min-w-0 flex-1 items-center gap-3 text-left">
    <BookCover book={book} className="w-12" />
    <span className="min-w-0">
      <span className="block text-lg font-bold leading-tight">
        {book.title}
      </span>
      <span className="block text-base">{book.author}</span>
      {note}
    </span>
  </span>
);

// Covers side by side, for browsing.
export const BookGrid = <T extends BookSummary & { id: number }>({
  books,
  note,
}: {
  books: T[];
  note?: (book: T) => ReactNode;
}) => (
  <ul className="grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-x-3 gap-y-6 sm:grid-cols-5 sm:gap-x-4">
    {books.map((book) => (
      <li className="min-w-0" key={book.id}>
        <Link className="block" to={`/books/${book.id}`}>
          <BookCover book={book} />
          <span className="mt-2 block text-base font-bold leading-tight [overflow-wrap:anywhere]">
            {book.title}
          </span>
          <span className="mt-0.5 block text-sm">{book.author}</span>
        </Link>
        {note?.(book)}
      </li>
    ))}
  </ul>
);

export const BookRow = ({
  book,
  bookId,
  aside,
}: {
  book: BookSummary;
  bookId: number;
  aside?: ReactNode;
}) => (
  <li className="flex items-center gap-3 py-3">
    <Link className="flex min-w-0 flex-1" to={`/books/${bookId}`}>
      <BookSummaryLine book={book} />
    </Link>
    {aside}
  </li>
);

// Lets an organizer choose the books for a meeting.
export const BookChecklist = ({
  books,
  selected,
  onChange,
}: {
  books: Array<BookSummary & { id: number; plannedMonth: string | null }>;
  selected: number[];
  onChange: (bookIds: number[]) => void;
}) => (
  <fieldset>
    <legend className="field-shell">{t('Books to discuss')}</legend>
    {books.length ? (
      <div className="mt-2 divide-y divide-[color:var(--color-border-soft)]">
        {books.map((book) => (
          <label className="flex items-center gap-3 py-2" key={book.id}>
            <input
              checked={selected.includes(book.id)}
              className="h-5 w-5 flex-none"
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? [...selected, book.id]
                    : selected.filter((id) => id !== book.id),
                )
              }
              type="checkbox"
            />
            <BookSummaryLine
              book={book}
              note={<SuggestedMonth month={book.plannedMonth} />}
            />
          </label>
        ))}
      </div>
    ) : (
      <p className="mt-2 text-sm">
        {t('No books are waiting on the reading list. You can add them later.')}
      </p>
    )}
  </fieldset>
);
