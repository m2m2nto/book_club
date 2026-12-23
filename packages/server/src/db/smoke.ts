import { eq } from 'drizzle-orm';

import { db, databaseLocation, client } from './client.js';
import { usersTable } from './schema.js';

const email = `smoke-${Date.now()}@example.com`;

const insertResult = await db
  .insert(usersTable)
  .values({
    email,
    name: 'Smoke Test User',
    role: 'user',
    active: true,
  })
  .run();

if (!insertResult.rowsAffected) {
  throw new Error('Failed to insert smoke test user.');
}

const selectedUser = await db
  .select()
  .from(usersTable)
  .where(eq(usersTable.email, email))
  .get();

if (!selectedUser) {
  throw new Error('Failed to select smoke test user.');
}

console.log(
  `Inserted and selected user ${selectedUser.email} in ${databaseLocation}`,
);

client.close();
