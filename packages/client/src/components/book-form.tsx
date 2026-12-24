import type { PropsWithChildren } from 'react';
import { useDeferredValue, useState } from 'react';

import { useSearchBooks, type BookDetails } from '../hooks/use-books';
import { BookSummaryLine } from './book-row';
import { Button } from './ui/button';

const emptyBook: BookDetails = {
  title: '',
  author: '',
  coverUrl: '',
  description: '',
  openLibraryId: '',
};

type BookFormProps = PropsWithChildren<{
  initial?: BookDetails;
  submitLabel: string;
  isSaving: boolean;
  onSubmit: (book: BookDetails) => void;
}>;

export const BookForm = ({
  initial,
  submitLabel,
  isSaving,
  onSubmit,
  children,
}: BookFormProps) => {
  const [book, setBook] = useState(initial ?? emptyBook);
  const [search, setSearch] = useState('');
  const searchQuery = useSearchBooks(useDeferredValue(search));

  return (
    <form
      className="surface-base space-y-4 p-5"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(book);
      }}
    >
      {initial ? null : (
        <div>
          <label className="field-shell">
            Find a book
            <input
              className="field-input"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Title or author"
              type="search"
              value={search}
            />
          </label>
          {searchQuery.isFetching ? (
            <p className="mt-2 text-sm">Searching…</p>
          ) : searchQuery.isError ? (
            <p className="mt-2 text-sm">
              Search isn&apos;t working. Type the title and author below.
            </p>
          ) : searchQuery.data ? (
            <ul className="mt-2 max-h-72 divide-y divide-[color:var(--color-border-soft)] overflow-y-auto">
              {searchQuery.data.map((result, index) => (
                <li key={result.openLibraryId ?? index}>
                  <button
                    className="flex w-full py-2 hover:bg-[color:var(--color-canvas-subtle)]"
                    onClick={() => {
                      setBook({
                        title: result.title,
                        author: result.author,
                        coverUrl: result.coverUrl ?? '',
                        description: result.description ?? '',
                        openLibraryId: result.openLibraryId ?? '',
                      });
                      setSearch('');
                    }}
                    type="button"
                  >
                    <BookSummaryLine book={result} />
                  </button>
                </li>
              ))}
              {searchQuery.data.length ? null : (
                <li className="py-2 text-sm">
                  Nothing found. Type the title and author below.
                </li>
              )}
            </ul>
          ) : null}
        </div>
      )}

      {(['title', 'author'] as const).map((field) => (
        <label className="field-shell" key={field}>
          {field === 'title' ? 'Title' : 'Author'}
          <input
            className="field-input"
            onChange={(event) =>
              // Typing another title means it is no longer the book found.
              setBook((current) =>
                initial
                  ? { ...current, [field]: event.target.value }
                  : {
                      ...emptyBook,
                      title: current.title,
                      author: current.author,
                      [field]: event.target.value,
                    },
              )
            }
            required
            value={book[field]}
          />
        </label>
      ))}
      {initial ? (
        <>
          <label className="field-shell">
            Cover image address
            <input
              className="field-input"
              onChange={(event) =>
                setBook((current) => ({
                  ...current,
                  coverUrl: event.target.value,
                }))
              }
              type="url"
              value={book.coverUrl}
            />
          </label>
          <label className="field-shell">
            Description
            <textarea
              className="field-input field-textarea"
              onChange={(event) =>
                setBook((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
              value={book.description}
            />
          </label>
        </>
      ) : null}
      {children}
      <Button disabled={isSaving} type="submit">
        {isSaving ? 'Saving…' : submitLabel}
      </Button>
    </form>
  );
};
