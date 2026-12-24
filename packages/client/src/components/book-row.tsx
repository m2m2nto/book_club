import type { ReactNode } from 'react';
import { BookOpen } from 'lucide-react';
import { Link } from 'react-router-dom';

type BookSummary = { title: string; author: string; coverUrl: string | null };

export const BookSummaryLine = ({ book }: { book: BookSummary }) => (
  <span className="flex min-w-0 flex-1 items-center gap-3 text-left">
    {book.coverUrl ? (
      <img
        alt=""
        className="h-16 w-11 flex-none rounded object-cover"
        loading="lazy"
        src={book.coverUrl}
      />
    ) : (
      <span className="flex h-16 w-11 flex-none items-center justify-center rounded bg-[color:var(--color-canvas-subtle)] text-[color:var(--color-text-muted)]">
        <BookOpen aria-hidden className="h-4 w-4" />
      </span>
    )}
    <span className="min-w-0">
      <span className="block font-semibold text-[color:var(--color-text-primary)]">
        {book.title}
      </span>
      <span className="block text-sm text-[color:var(--color-text-secondary)]">
        {book.author}
      </span>
    </span>
  </span>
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
  books: Array<BookSummary & { id: number }>;
  selected: number[];
  onChange: (bookIds: number[]) => void;
}) => (
  <fieldset>
    <legend className="field-shell">Books to discuss</legend>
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
            <BookSummaryLine book={book} />
          </label>
        ))}
      </div>
    ) : (
      <p className="mt-2 text-sm">
        No books are waiting on the reading list. You can add them later.
      </p>
    )}
  </fieldset>
);
