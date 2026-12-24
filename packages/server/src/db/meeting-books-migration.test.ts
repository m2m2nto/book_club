import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createClient } from '@libsql/client';
import { expect, it } from 'vitest';

const folder = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  'migrations',
);
const NEW = '0008_yearly_session_and_meeting_books.sql';

it('carries existing meeting books and survey winners over', async () => {
  const client = createClient({ url: ':memory:' });
  const run = async (file: string) => {
    const sql = fs.readFileSync(path.join(folder, file), 'utf8');
    for (const statement of sql.split('--> statement-breakpoint')) {
      await client.execute(statement);
    }
  };
  const older = fs
    .readdirSync(folder)
    .filter((file) => file.endsWith('.sql') && file < NEW)
    .sort();
  for (const file of older) await run(file);

  await client.executeMultiple(`
    insert into users (id, email, name) values (1, 'a@example.com', 'A');
    insert into books (id, title, author) values (1, 'Dune', 'H'), (2, 'Emma', 'A'), (3, 'It', 'K');
    insert into meetings (id, date, time, location, book_id, status) values
      (1, '2026-01-01', '19:00', 'Cafe', 1, 'scheduled'),
      (2, '2026-02-01', '19:00', 'Cafe', 2, 'cancelled'),
      (3, '2026-03-01', '19:00', 'Cafe', null, 'scheduled');
    insert into book_surveys (id, title, closes_at, created_by_user_id, status, resolved_book_id)
      values (1, 'Old', '2026-01-01', 1, 'closed', 1);
    insert into book_survey_options (survey_id, book_id) values (1, 1), (1, 2);
  `);
  await run(NEW);

  const links = await client.execute(
    'select meeting_id, book_id from meeting_books',
  );
  expect(links.rows.map((row) => [row.meeting_id, row.book_id])).toEqual([
    [1, 1],
  ]);
  const chosen = await client.execute(
    'select book_id from book_survey_options where chosen = 1',
  );
  expect(chosen.rows.map((row) => row.book_id)).toEqual([1]);
  client.close();
});
