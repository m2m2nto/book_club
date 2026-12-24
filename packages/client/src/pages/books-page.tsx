import { useState } from 'react';

import { BookFacts } from '../components/book-facts';
import { BookForm } from '../components/book-form';
import { BookGrid } from '../components/book-row';
import { Page, PageStatus, Section } from '../components/page';
import { Button } from '../components/ui/button';
import { useToast } from '../components/ui/toast-provider';
import { useAuth } from '../hooks/use-auth';
import { useBooks, useCreateBook, type Book } from '../hooks/use-books';
import { today } from '../lib/format';
import { t } from '../lib/i18n';

const AddBook = () => {
  const { showToast } = useToast();
  const createBook = useCreateBook();
  const [isOpen, setIsOpen] = useState(false);
  const [isRead, setIsRead] = useState(false);
  const [dateRead, setDateRead] = useState(today());

  if (!isOpen) {
    return (
      <Button onClick={() => setIsOpen(true)} type="button" variant="secondary">
        {t('Add a book')}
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
                title: t('Added “{title}”.', { title: book.title }),
                variant: 'success',
              });
            },
          },
        )
      }
      submitLabel={t('Add book')}
    >
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input
          checked={isRead}
          className="h-5 w-5"
          onChange={(event) => setIsRead(event.target.checked)}
          type="checkbox"
        />
        {t('The club has already read it')}
      </label>
      {isRead ? (
        <label className="field-shell">
          {t('Date read')}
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
    const year = book.dateRead?.slice(0, 4) || t('Date unknown');
    readByYear.set(year, [...(readByYear.get(year) ?? []), book]);
  }

  return (
    <Page title={t('Books')}>
      {isAdmin ? <AddBook /> : null}
      <Section title={t('Reading list')}>
        {readingList.length ? (
          <BookGrid
            books={readingList}
            note={(book) => (
              <>
                <BookFacts book={book} />
                {book.status === 'reading' ? (
                  <span className="tag mt-1.5 inline-block">
                    {t('Planned')}
                  </span>
                ) : null}
              </>
            )}
          />
        ) : (
          <p>{t('The books chosen for the year will appear here.')}</p>
        )}
      </Section>
      {[...readByYear].map(([year, yearBooks]) => (
        <Section key={year} title={t('Read · {year}', { year })}>
          <BookGrid
            books={yearBooks}
            note={(book) => <BookFacts book={book} />}
          />
        </Section>
      ))}
    </Page>
  );
};
