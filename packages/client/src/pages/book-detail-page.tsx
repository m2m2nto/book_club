import type { BookStatus } from '@book-club/shared';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { BookForm } from '../components/book-form';
import { Page, PageStatus } from '../components/page';
import { Button } from '../components/ui/button';
import { useToast } from '../components/ui/toast-provider';
import { useAuth } from '../hooks/use-auth';
import {
  useBook,
  useDeleteBook,
  useUpdateBook,
  type Book,
} from '../hooks/use-books';
import { formatDate } from '../lib/format';

const statusLabels: Record<BookStatus, string> = {
  wishlist: 'Suggested',
  pipeline: 'On the reading list',
  reading: 'Planned for a meeting',
  read: 'Read',
};

const EditBook = ({ book, onDone }: { book: Book; onDone: () => void }) => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const updateBook = useUpdateBook(book.id);
  const deleteBook = useDeleteBook(book.id);
  const [status, setStatus] = useState(book.status);
  const [dateRead, setDateRead] = useState(book.dateRead ?? '');

  return (
    <BookForm
      initial={{
        title: book.title,
        author: book.author,
        coverUrl: book.coverUrl ?? '',
        description: book.description ?? '',
        openLibraryId: book.openLibraryId ?? '',
      }}
      isSaving={updateBook.isPending}
      onSubmit={(details) =>
        updateBook.mutate(
          { ...details, status, dateRead: status === 'read' ? dateRead : '' },
          {
            onSuccess: () => {
              onDone();
              showToast({ title: 'Saved the book.', variant: 'success' });
            },
          },
        )
      }
      submitLabel="Save"
    >
      {/* Meetings decide when a book is planned, so it isn't offered here. */}
      {book.status === 'reading' ? null : (
        <label className="field-shell">
          Status
          <select
            className="field-input"
            onChange={(event) => setStatus(event.target.value as BookStatus)}
            value={status}
          >
            {(['wishlist', 'pipeline', 'read'] as const).map((value) => (
              <option key={value} value={value}>
                {statusLabels[value]}
              </option>
            ))}
          </select>
        </label>
      )}
      {status === 'read' ? (
        <label className="field-shell">
          Date read
          <input
            className="field-input"
            onChange={(event) => setDateRead(event.target.value)}
            type="date"
            value={dateRead}
          />
        </label>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button onClick={onDone} type="button" variant="ghost">
          Cancel
        </Button>
        <Button
          className="text-[color:var(--color-error-base)]"
          onClick={() => {
            if (window.confirm(`Delete “${book.title}”?`)) {
              deleteBook.mutate(undefined, {
                onSuccess: () => navigate('/books'),
              });
            }
          }}
          type="button"
          variant="ghost"
        >
          Delete book
        </Button>
      </div>
    </BookForm>
  );
};

export const BookDetailPage = () => {
  const { data: book, error } = useBook(Number(useParams().id));
  const isAdmin = useAuth().data?.role === 'admin';
  const [isEditing, setIsEditing] = useState(false);
  if (!book) return <PageStatus error={error} />;

  return (
    <Page intro={book.author} title={book.title}>
      {isEditing ? (
        <EditBook book={book} onDone={() => setIsEditing(false)} />
      ) : (
        <>
          {book.coverUrl ? (
            <img
              alt={`Cover of ${book.title}`}
              className="max-h-72 rounded-[var(--radius-md)]"
              src={book.coverUrl}
            />
          ) : null}
          <p>
            <span className="tag">{statusLabels[book.status]}</span>
            {book.status === 'read' && book.dateRead
              ? ` ${formatDate(book.dateRead.slice(0, 10))}`
              : null}
          </p>
          {book.description ? (
            <p className="whitespace-pre-line leading-7">{book.description}</p>
          ) : null}
          <div className="flex flex-wrap items-center gap-4">
            {isAdmin ? (
              <Button
                onClick={() => setIsEditing(true)}
                type="button"
                variant="secondary"
              >
                Edit
              </Button>
            ) : null}
            <Link className="text-link" to="/books">
              All books
            </Link>
          </div>
        </>
      )}
    </Page>
  );
};
