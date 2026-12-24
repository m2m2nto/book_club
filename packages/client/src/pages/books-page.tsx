import { useState } from 'react';

import { BookForm } from '../components/book-form';
import { BookRow } from '../components/book-row';
import { Page, PageStatus, Section } from '../components/page';
import { Button } from '../components/ui/button';
import { useToast } from '../components/ui/toast-provider';
import { useAuth } from '../hooks/use-auth';
import { useBooks, useCreateBook, type Book } from '../hooks/use-books';
import { today } from '../lib/format';

const AddBook = () => {
  const { showToast } = useToast();
  const createBook = useCreateBook();
  const [isOpen, setIsOpen] = useState(false);
  const [isRead, setIsRead] = useState(false);
  const [dateRead, setDateRead] = useState(today());

  if (!isOpen) {
    return (
      <Button onClick={() => setIsOpen(true)} type="button" variant="secondary">
        Add a book
      </Button>
    );
  }

  return (
    <BookForm
      isSaving={createBook.isPending}
      onSubmit={(book) =>
        createBook.mutate(
          {
            ...book,
            status: isRead ? 'read' : 'pipeline',
            dateRead: isRead ? dateRead : '',
          },
          {
            onSuccess: () => {
              setIsOpen(false);
              showToast({
                title: `Added “${book.title}”.`,
                variant: 'success',
              });
            },
          },
        )
      }
      submitLabel="Add book"
    >
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input
          checked={isRead}
          className="h-5 w-5"
          onChange={(event) => setIsRead(event.target.checked)}
          type="checkbox"
        />
        The club has already read it
      </label>
      {isRead ? (
        <label className="field-shell">
          Date read
          <input
            className="field-input"
            onChange={(event) => setDateRead(event.target.value)}
            required
            type="date"
            value={dateRead}
          />
        </label>
      ) : null}
    </BookForm>
  );
};

const BookList = ({ books }: { books: Book[] }) => (
  <ul className="divide-y divide-[color:var(--color-border-soft)]">
    {books.map((book) => (
      <BookRow
        aside={
          book.status === 'reading' ? (
            <span className="tag">Meeting planned</span>
          ) : null
        }
        book={book}
        bookId={book.id}
        key={book.id}
      />
    ))}
  </ul>
);

export const BooksPage = () => {
  const isAdmin = useAuth().data?.role === 'admin';
  const { data: books, error } = useBooks();
  if (!books) return <PageStatus error={error} />;

  const readingList = [
    ...books.filter((book) => book.status === 'reading'),
    ...books.filter((book) => book.status === 'pipeline'),
  ];
  // The server sorts by date read, newest first, so the years stay in order.
  const readByYear = new Map<string, Book[]>();
  for (const book of books.filter((item) => item.status === 'read')) {
    const year = book.dateRead?.slice(0, 4) || 'Date unknown';
    readByYear.set(year, [...(readByYear.get(year) ?? []), book]);
  }

  return (
    <Page title="Books">
      {isAdmin ? <AddBook /> : null}
      <Section title="Reading list">
        {readingList.length ? (
          <BookList books={readingList} />
        ) : (
          <p>The books chosen for the year will appear here.</p>
        )}
      </Section>
      {[...readByYear].map(([year, yearBooks]) => (
        <Section key={year} title={`Read · ${year}`}>
          <BookList books={yearBooks} />
        </Section>
      ))}
    </Page>
  );
};
