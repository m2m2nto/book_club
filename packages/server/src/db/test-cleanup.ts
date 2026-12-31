import path from 'node:path';

import { db, databaseLocation, isRemoteDatabase } from './client.js';
import {
  authTokensTable,
  bookSurveyOptionsTable,
  bookSurveyVotesTable,
  bookSurveysTable,
  booksTable,
  commentsTable,
  dateSurveyOptionsTable,
  dateSurveyVotesTable,
  dateSurveysTable,
  meetingBooksTable,
  meetingsTable,
  orderAnswersTable,
  orderBooksTable,
  orderChoicesTable,
  ordersTable,
  ratingsTable,
  reminderDeliveriesTable,
  rsvpsTable,
  sessionsTable,
  suggestionMessagesTable,
  suggestionsTable,
  usersTable,
} from './schema.js';

const disposableDatabases = ['test.db', 'e2e.db'];

export const resetDatabase = async () => {
  if (
    isRemoteDatabase ||
    !disposableDatabases.includes(path.basename(databaseLocation))
  ) {
    throw new Error(`Refusing to erase non-test database: ${databaseLocation}`);
  }

  await db.delete(orderChoicesTable).run();
  await db.delete(orderAnswersTable).run();
  await db.delete(orderBooksTable).run();
  await db.delete(ordersTable).run();
  await db.delete(suggestionMessagesTable).run();
  await db.delete(suggestionsTable).run();
  await db.delete(reminderDeliveriesTable).run();
  await db.delete(authTokensTable).run();
  await db.delete(rsvpsTable).run();
  await db.delete(dateSurveyVotesTable).run();
  await db.delete(dateSurveyOptionsTable).run();
  await db.delete(dateSurveysTable).run();
  await db.delete(meetingBooksTable).run();
  await db.delete(meetingsTable).run();
  await db.delete(bookSurveyVotesTable).run();
  await db.delete(bookSurveyOptionsTable).run();
  await db.delete(bookSurveysTable).run();
  await db.delete(commentsTable).run();
  await db.delete(ratingsTable).run();
  await db.delete(booksTable).run();
  await db.delete(usersTable).run();
  await db.delete(sessionsTable).run();
};
