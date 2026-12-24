import { and, eq, inArray, ne, sql } from 'drizzle-orm';

import { db } from '../db/client.js';
import { booksTable, meetingBooksTable, meetingsTable } from '../db/schema.js';

export type MeetingBook = {
  id: number;
  title: string;
  author: string;
  coverUrl: string | null;
  plannedMonth: string | null;
};

export const getMeetingBooks = async (meetingIds: number[]) => {
  const booksByMeeting = new Map<number, MeetingBook[]>();
  if (!meetingIds.length) return booksByMeeting;

  const rows = await db
    .select({
      meetingId: meetingBooksTable.meetingId,
      id: booksTable.id,
      title: booksTable.title,
      author: booksTable.author,
      coverUrl: booksTable.coverUrl,
      plannedMonth: booksTable.plannedMonth,
    })
    .from(meetingBooksTable)
    .innerJoin(booksTable, eq(booksTable.id, meetingBooksTable.bookId))
    .where(inArray(meetingBooksTable.meetingId, meetingIds))
    .orderBy(meetingBooksTable.id)
    .all();

  for (const { meetingId, ...book } of rows) {
    booksByMeeting.set(meetingId, [
      ...(booksByMeeting.get(meetingId) ?? []),
      book,
    ]);
  }
  return booksByMeeting;
};

// Returns why these books can't be discussed at this meeting, or null.
export const findBookProblem = async (
  bookIds: number[],
  meetingId: number | null,
) => {
  if (!bookIds.length) return null;

  const found = await db.$count(booksTable, inArray(booksTable.id, bookIds));
  if (found !== bookIds.length) {
    return { status: 404, code: 'NOT_FOUND', message: 'Book not found.' };
  }

  const taken = await db
    .select({ title: booksTable.title })
    .from(meetingBooksTable)
    .innerJoin(booksTable, eq(booksTable.id, meetingBooksTable.bookId))
    .where(
      and(
        inArray(meetingBooksTable.bookId, bookIds),
        meetingId === null
          ? undefined
          : ne(meetingBooksTable.meetingId, meetingId),
      ),
    )
    .get();
  return taken
    ? {
        status: 422,
        code: 'BOOK_ALREADY_SCHEDULED',
        message: `“${taken.title}” is already planned for another meeting.`,
      }
    : null;
};

// Statements for a batch that has just inserted the meeting.
export const linkBooksToNewMeeting = (bookIds: number[]) =>
  bookIds.length
    ? [
        db.insert(meetingBooksTable).values(
          bookIds.map((bookId) => ({
            meetingId: sql`(select max(id) from ${meetingsTable})`,
            bookId,
          })),
        ),
        db
          .update(booksTable)
          .set({ status: 'reading' })
          .where(inArray(booksTable.id, bookIds)),
      ]
    : [];
