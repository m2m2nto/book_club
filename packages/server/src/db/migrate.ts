import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { migrate } from 'drizzle-orm/libsql/migrator';

import { client, databaseLocation, db } from './client.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

await migrate(db, {
  migrationsFolder: path.resolve(__dirname, './migrations'),
});

console.log(`Applied migrations to ${databaseLocation}`);

client.close();
