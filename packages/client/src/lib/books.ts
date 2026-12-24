import type { BookStatus } from '@book-club/shared';

import type { Row } from 'write-excel-file/browser';

import type { Book } from '../hooks/use-books';
import { t, type Text } from './i18n';

export const statusLabels: Record<BookStatus, Text> = {
  wishlist: 'Suggested',
  pipeline: 'On the reading list',
  reading: 'Planned for a meeting',
  read: 'Read',
};

// 'YYYY-MM': when the club read the book, or plans to.
export const monthOf = (book: Book) =>
  (book.status === 'read' ? book.dateRead : book.plannedMonth)?.slice(0, 7) ??
  null;

// Latest month first; books without a month come last.
export const createBookListFile = async (books: Book[]) => {
  // Loaded on demand: only admins making a backup need it.
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  const sorted = [...books].sort((a, b) =>
    (monthOf(b) ?? '').localeCompare(monthOf(a) ?? ''),
  );
  const heading = [
    t('Month'),
    t('Author'),
    t('Title'),
    t('Year'),
    t('Pages'),
    t('Proposed by'),
    t('Status'),
  ].map((value) => ({ value, fontWeight: 'bold' as const }));
  const rows = sorted.map((book): Row => {
    const month = monthOf(book);
    return [
      month
        ? {
            value: new Date(`${month}-01T00:00:00Z`),
            type: Date,
            format: 'mmmm yyyy',
          }
        : null,
      book.author,
      book.title,
      book.publishedYear,
      book.pages,
      book.proposer,
      t(statusLabels[book.status]),
    ];
  });

  return writeExcelFile(
    [heading, ...rows],
    {
      sheet: t('Books'),
      columns: [18, 28, 48, 8, 8, 28, 22].map((width) => ({ width })),
      stickyRowsCount: 1,
    },
    // The site's security policy does not allow the library's worker.
    { worker: false },
  ).toBlob();
};
