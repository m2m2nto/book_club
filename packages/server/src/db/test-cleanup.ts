import path from 'node:path';

import { db, databaseFilePath } from './client.js';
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
  meetingsTable,
  ratingsTable,
  reminderDeliveriesTable,
  rsvpsTable,
  usersTable,
} from './schema.js';

const disposableDatabases = ['test.db', 'e2e.db'];

export const resetDatabase = () => {
  if (!disposableDatabases.includes(path.basename(databaseFilePath))) {
    throw new Error(`Refusing to erase non-test database: ${databaseFilePath}`);
  }

  db.delete(reminderDeliveriesTable).run();
  db.delete(authTokensTable).run();
  db.delete(rsvpsTable).run();
  db.delete(dateSurveyVotesTable).run();
  db.delete(dateSurveyOptionsTable).run();
  db.delete(dateSurveysTable).run();
  db.delete(meetingsTable).run();
  db.delete(bookSurveyVotesTable).run();
  db.delete(bookSurveyOptionsTable).run();
  db.delete(bookSurveysTable).run();
  db.delete(commentsTable).run();
  db.delete(ratingsTable).run();
  db.delete(booksTable).run();
  db.delete(usersTable).run();
};
