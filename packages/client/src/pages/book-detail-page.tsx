import type { BookStatus } from '@book-club/shared';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { BookCover } from '../components/book-cover';
import { BookFacts } from '../components/book-facts';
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
import { statusLabels } from '../lib/books';

const EditBook = ({ book, onDone }: { book: Book; onDone: () => void }) => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const updateBook = useUpdateBook(book.id);
  const deleteBook = useDeleteBook(book.id);
  const [status, setStatus] = useState(book.status);
  const [dateRead, setDateRead] = useState(book.dateRead ?? '');
  const [plannedMonth, setPlannedMonth] = useState(book.plannedMonth ?? '');
  const [publishedYear, setPublishedYear] = useState(
    String(book.publishedYear ?? ''),
  );
  const [pages, setPages] = useState(String(book.pages ?? ''));
  const [proposer, setProposer] = useState(book.proposer ?? '');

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
          {
            ...details,
            status,
            dateRead: status === 'read' ? dateRead : '',
            plannedMonth,
            publishedYear: Number(publishedYear) || null,
            pages: Number(pages) || null,
            proposer,
          },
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
      ) : (
        <label className="field-shell">
          Suggested month
          <input
            className="field-input"
            onChange={(event) => setPlannedMonth(event.target.value)}
            pattern="[0-9]{4}-(0[1-9]|1[0-2])"
            placeholder="2027-03"
            type="month"
            value={plannedMonth}
          />
        </label>
      )}
      <label className="field-shell">
        Proposed by
        <input
          className="field-input"
          maxLength={200}
          onChange={(event) => setProposer(event.target.value)}
          value={proposer}
        />
      </label>
      <label className="field-shell">
        Year published
        <input
          className="field-input"
          max={9999}
          min={1}
          onChange={(event) => setPublishedYear(event.target.value)}
          type="number"
          value={publishedYear}
        />
      </label>
      <label className="field-shell">
        Pages
        <input
          className="field-input"
          max={99999}
          min={1}
          onChange={(event) => setPages(event.target.value)}
          type="number"
          value={pages}
        />
      </label>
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
  const edition = [book.publishedYear, book.pages && `${book.pages} pages`]
    .filter(Boolean)
    .join(' · ');

  return (
    <Page intro={book.author} title={book.title}>
      {isEditing ? (
        <EditBook book={book} onDone={() => setIsEditing(false)} />
      ) : (
        <>
          <BookCover book={book} className="w-48" />
          <p>
            <span className="tag">{statusLabels[book.status]}</span>
          </p>
          <div>
            <BookFacts book={book} />
            {edition ? <span className="block text-sm">{edition}</span> : null}
          </div>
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
