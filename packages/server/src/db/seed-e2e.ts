import { hashPassword } from '../auth/password-auth.js';
import { resetDatabase } from './test-cleanup.js';
import { client, db } from './client.js';
import { booksTable, suggestionsTable, usersTable } from './schema.js';

const run = async () => {
  await resetDatabase();

  const adminPasswordHash = await hashPassword('AdminPass123!');
  const memberPasswordHash = await hashPassword('MemberPass123!');
  const now = new Date().toISOString();

  const users = await db
    .insert(usersTable)
    .values([
      {
        email: 'admin@example.com',
        name: 'Admin User',
        role: 'admin',
        active: true,
        emailReminderOptOut: false,
        passwordHash: adminPasswordHash,
        passwordSetAt: now,
      },
      {
        email: 'member@example.com',
        name: 'Member User',
        role: 'user',
        active: true,
        emailReminderOptOut: false,
        passwordHash: memberPasswordHash,
        passwordSetAt: now,
      },
    ])
    .returning()
    .all();

  const admin = users[0]!;

  await db
    .insert(booksTable)
    .values([
      {
        title: 'Foundation',
        author: 'Isaac Asimov',
        status: 'wishlist',
        suggestedByUserId: admin.id,
      },
      {
        title: 'Kindred',
        author: 'Octavia E. Butler',
        status: 'wishlist',
        suggestedByUserId: admin.id,
      },
    ])
    .run();

  await db
    .insert(suggestionsTable)
    .values({
      userId: admin.id,
      status: 'approved',
      brief: {
        type: 'idea',
        title: {
          en: 'Search the books we have read',
          fr: 'Rechercher parmi les livres que le club a déjà lus',
        },
        summary: {
          en: 'Find a past book by title or author.',
          fr: 'Retrouve un livre déjà lu grâce à son titre ou à son auteur.',
        },
        memberSummary: { wanted: 'Search', why: 'Speed', worksWhen: 'Found' },
        today: 'Members scroll.',
        wanted: 'Members search.',
        why: 'The list is long.',
        acceptanceCriteria: ['A search finds a book by its title.'],
        outOfScope: [],
        openQuestions: [],
        steps: null,
      },
      decidedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  console.log('E2E seed complete');
};

run()
  .finally(() => client.close())
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
