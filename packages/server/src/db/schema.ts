import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

import type { SuggestionBrief } from '../../../shared/src/types.js';

export const usersTable = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  avatarUrl: text('avatar_url'),
  passwordHash: text('password_hash'),
  passwordSetAt: text('password_set_at'),
  role: text('role', { enum: ['admin', 'user'] })
    .notNull()
    .default('user'),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
  deletedAt: text('deleted_at'),
  emailReminderOptOut: integer('email_reminder_opt_out', { mode: 'boolean' })
    .notNull()
    .default(false),
  dayBeforeReminderOptOut: integer('day_before_reminder_opt_out', {
    mode: 'boolean',
  })
    .notNull()
    .default(false),
  // Null until the member first opens the app.
  language: text('language', { enum: ['en', 'fr'] }),
  createdAt: text('created_at')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export const authTokensTable = sqliteTable(
  'auth_tokens',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => usersTable.id),
    type: text('type', { enum: ['invite', 'password-reset'] }).notNull(),
    tokenHash: text('token_hash').notNull(),
    expiresAt: text('expires_at').notNull(),
    consumedAt: text('consumed_at'),
    createdByUserId: integer('created_by_user_id').references(
      () => usersTable.id,
    ),
    createdAt: text('created_at')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => ({
    tokenHashUnique: uniqueIndex('auth_tokens_token_hash_unique').on(
      table.tokenHash,
    ),
    userTypeIndex: index('auth_tokens_user_type_idx').on(
      table.userId,
      table.type,
    ),
  }),
);

export const booksTable = sqliteTable('books', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  author: text('author').notNull(),
  coverUrl: text('cover_url'),
  description: text('description'),
  openLibraryId: text('open_library_id'),
  status: text('status', { enum: ['wishlist', 'pipeline', 'reading', 'read'] })
    .notNull()
    .default('wishlist'),
  dateRead: text('date_read'),
  publishedYear: integer('published_year'),
  pages: integer('pages'),
  // 'YYYY-MM', for books the club has not read yet.
  plannedMonth: text('planned_month'),
  suggestedByUserId: integer('suggested_by_user_id').references(
    () => usersTable.id,
  ),
  // Names of proposers without a matching account.
  proposedBy: text('proposed_by'),
  createdAt: text('created_at')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export const ratingsTable = sqliteTable(
  'ratings',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    bookId: integer('book_id')
      .notNull()
      .references(() => booksTable.id),
    userId: integer('user_id')
      .notNull()
      .references(() => usersTable.id),
    score: integer('score').notNull(),
    createdAt: text('created_at')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    updatedAt: text('updated_at')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => ({
    bookUserUnique: uniqueIndex('ratings_book_user_unique').on(
      table.bookId,
      table.userId,
    ),
  }),
);

export const commentsTable = sqliteTable(
  'comments',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    bookId: integer('book_id')
      .notNull()
      .references(() => booksTable.id),
    userId: integer('user_id')
      .notNull()
      .references(() => usersTable.id),
    text: text('text').notNull(),
    isPrivate: integer('is_private', { mode: 'boolean' })
      .notNull()
      .default(false),
    createdAt: text('created_at')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    updatedAt: text('updated_at')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => ({
    bookIndex: index('comments_book_id_idx').on(table.bookId),
  }),
);

export const bookSurveysTable = sqliteTable('book_surveys', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  maxVotes: integer('max_votes').notNull().default(1),
  winnerCount: integer('winner_count').notNull().default(1),
  // The deadline of the current stage: suggestions first, then votes.
  closesAt: text('closes_at').notNull(),
  createdByUserId: integer('created_by_user_id')
    .notNull()
    .references(() => usersTable.id),
  status: text('status', {
    enum: ['suggesting', 'open', 'closed', 'tie-break-required'],
  })
    .notNull()
    .default('open'),
  resolvedByUserId: integer('resolved_by_user_id').references(
    () => usersTable.id,
  ),
  resolvedBookId: integer('resolved_book_id').references(() => booksTable.id),
  createdAt: text('created_at')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export const bookSurveyOptionsTable = sqliteTable('book_survey_options', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  surveyId: integer('survey_id')
    .notNull()
    .references(() => bookSurveysTable.id),
  bookId: integer('book_id')
    .notNull()
    .references(() => booksTable.id),
  chosen: integer('chosen', { mode: 'boolean' }).notNull().default(false),
});

export const bookSurveyVotesTable = sqliteTable(
  'book_survey_votes',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    surveyId: integer('survey_id')
      .notNull()
      .references(() => bookSurveysTable.id),
    surveyOptionId: integer('survey_option_id')
      .notNull()
      .references(() => bookSurveyOptionsTable.id),
    userId: integer('user_id')
      .notNull()
      .references(() => usersTable.id),
    // Points given to the book, from 1 to 5, each used once per member.
    rank: integer('rank').notNull(),
    createdAt: text('created_at')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => ({
    surveyUserRankUnique: uniqueIndex('book_survey_vote_unique').on(
      table.surveyId,
      table.userId,
      table.rank,
    ),
  }),
);

export const meetingsTable = sqliteTable(
  'meetings',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    date: text('date').notNull(),
    time: text('time').notNull(),
    location: text('location').notNull(),
    // Replaced by meeting_books; kept because older rows still have a value.
    bookId: integer('book_id').references(() => booksTable.id),
    status: text('status', { enum: ['scheduled', 'completed', 'cancelled'] })
      .notNull()
      .default('scheduled'),
    recap: text('recap'),
    createdAt: text('created_at')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    updatedAt: text('updated_at')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => ({
    meetingBookUnique: uniqueIndex('meetings_book_unique').on(table.bookId),
  }),
);

export const meetingBooksTable = sqliteTable(
  'meeting_books',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    meetingId: integer('meeting_id')
      .notNull()
      .references(() => meetingsTable.id),
    bookId: integer('book_id')
      .notNull()
      .references(() => booksTable.id),
  },
  (table) => ({
    bookUnique: uniqueIndex('meeting_books_book_unique').on(table.bookId),
    meetingIndex: index('meeting_books_meeting_idx').on(table.meetingId),
  }),
);

export const dateSurveysTable = sqliteTable('date_surveys', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  meetingId: integer('meeting_id').references(() => meetingsTable.id),
  title: text('title').notNull(),
  closesAt: text('closes_at').notNull(),
  createdByUserId: integer('created_by_user_id')
    .notNull()
    .references(() => usersTable.id),
  status: text('status', { enum: ['open', 'closed'] })
    .notNull()
    .default('open'),
  time: text('time').notNull(),
  location: text('location').notNull(),
  bookId: integer('book_id').references(() => booksTable.id),
  confirmedOptionId: integer('confirmed_option_id'),
  createdAt: text('created_at')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export const dateSurveyOptionsTable = sqliteTable('date_survey_options', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  dateSurveyId: integer('date_survey_id')
    .notNull()
    .references(() => dateSurveysTable.id),
  proposedDate: text('proposed_date').notNull(),
});

export const dateSurveyVotesTable = sqliteTable(
  'date_survey_votes',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    dateSurveyId: integer('date_survey_id')
      .notNull()
      .references(() => dateSurveysTable.id),
    dateSurveyOptionId: integer('date_survey_option_id')
      .notNull()
      .references(() => dateSurveyOptionsTable.id),
    userId: integer('user_id')
      .notNull()
      .references(() => usersTable.id),
    createdAt: text('created_at')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => ({
    surveyOptionUserUnique: uniqueIndex('date_survey_vote_unique').on(
      table.dateSurveyId,
      table.dateSurveyOptionId,
      table.userId,
    ),
  }),
);

export const rsvpsTable = sqliteTable(
  'rsvps',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    meetingId: integer('meeting_id')
      .notNull()
      .references(() => meetingsTable.id),
    userId: integer('user_id')
      .notNull()
      .references(() => usersTable.id),
    status: text('status', { enum: ['yes', 'no', 'maybe'] }).notNull(),
    respondedAt: text('responded_at'),
    updatedAt: text('updated_at')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => ({
    meetingUserUnique: uniqueIndex('rsvp_meeting_user_unique').on(
      table.meetingId,
      table.userId,
    ),
  }),
);

export const reminderDeliveriesTable = sqliteTable(
  'reminder_deliveries',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    meetingId: integer('meeting_id')
      .notNull()
      .references(() => meetingsTable.id),
    userId: integer('user_id')
      .notNull()
      .references(() => usersTable.id),
    type: text('type', { enum: ['seven-day', 'one-day'] }).notNull(),
    createdAt: text('created_at')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => ({
    reminderDeliveryUnique: uniqueIndex('reminder_delivery_unique').on(
      table.meetingId,
      table.userId,
      table.type,
    ),
  }),
);

// An idea or a problem a member described to the assistant. See SPEC.md.
export const suggestionsTable = sqliteTable(
  'suggestions',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => usersTable.id),
    status: text('status', {
      enum: ['draft', 'sent', 'question', 'approved', 'declined', 'live'],
    })
      .notNull()
      .default('draft'),
    // Null until the assistant finds the request clear.
    brief: text('brief', { mode: 'json' }).$type<SuggestionBrief>(),
    declineReason: text('decline_reason'),
    issueNumber: integer('issue_number'),
    decidedByUserId: integer('decided_by_user_id').references(
      () => usersTable.id,
    ),
    sentAt: text('sent_at'),
    decidedAt: text('decided_at'),
    liveAt: text('live_at'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => ({
    userIndex: index('suggestions_user_idx').on(table.userId),
    issueUnique: uniqueIndex('suggestions_issue_unique').on(table.issueNumber),
  }),
);

export const suggestionMessagesTable = sqliteTable(
  'suggestion_messages',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    suggestionId: integer('suggestion_id')
      .notNull()
      .references(() => suggestionsTable.id),
    author: text('author', {
      enum: ['member', 'assistant', 'admin'],
    }).notNull(),
    text: text('text').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => ({
    suggestionIndex: index('suggestion_messages_suggestion_idx').on(
      table.suggestionId,
    ),
  }),
);

// Books that members buy together. See SPEC.md.
export const ordersTable = sqliteTable('orders', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  closesAt: text('closes_at').notNull(),
  createdByUserId: integer('created_by_user_id')
    .notNull()
    .references(() => usersTable.id),
  coordinatorUserId: integer('coordinator_user_id')
    .notNull()
    .references(() => usersTable.id),
  createdAt: text('created_at')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

// A copy of the book's details, as an order can hold books that are not on the
// club's list.
export const orderBooksTable = sqliteTable(
  'order_books',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orderId: integer('order_id')
      .notNull()
      .references(() => ordersTable.id),
    title: text('title').notNull(),
    author: text('author').notNull(),
    coverUrl: text('cover_url'),
  },
  (table) => ({
    orderIndex: index('order_books_order_idx').on(table.orderId),
  }),
);

export const orderChoicesTable = sqliteTable(
  'order_choices',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orderId: integer('order_id')
      .notNull()
      .references(() => ordersTable.id),
    orderBookId: integer('order_book_id')
      .notNull()
      .references(() => orderBooksTable.id),
    userId: integer('user_id')
      .notNull()
      .references(() => usersTable.id),
  },
  (table) => ({
    choiceUnique: uniqueIndex('order_choice_unique').on(
      table.orderId,
      table.orderBookId,
      table.userId,
    ),
  }),
);

// Who has answered, including those who want nothing.
export const orderAnswersTable = sqliteTable(
  'order_answers',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    orderId: integer('order_id')
      .notNull()
      .references(() => ordersTable.id),
    userId: integer('user_id')
      .notNull()
      .references(() => usersTable.id),
  },
  (table) => ({
    answerUnique: uniqueIndex('order_answer_unique').on(
      table.orderId,
      table.userId,
    ),
  }),
);

export const sessionsTable = sqliteTable('sessions', {
  sid: text('sid').primaryKey(),
  sess: text('sess').notNull(),
  expire: integer('expire').notNull(),
});

export type User = typeof usersTable.$inferSelect;
export type NewUser = typeof usersTable.$inferInsert;
export type AuthToken = typeof authTokensTable.$inferSelect;
export type NewAuthToken = typeof authTokensTable.$inferInsert;
export type Book = typeof booksTable.$inferSelect;
export type NewBook = typeof booksTable.$inferInsert;
export type Rating = typeof ratingsTable.$inferSelect;
export type Comment = typeof commentsTable.$inferSelect;
export type BookSurvey = typeof bookSurveysTable.$inferSelect;
export type Meeting = typeof meetingsTable.$inferSelect;
export type DateSurvey = typeof dateSurveysTable.$inferSelect;
