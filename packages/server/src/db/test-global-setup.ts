import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const testDatabasePath = path.resolve(__dirname, '../../data/test.db');

export default () => {
  fs.mkdirSync(path.dirname(testDatabasePath), { recursive: true });
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    fs.rmSync(`${testDatabasePath}${suffix}`, { force: true });
  }

  const sqlite = new Database(testDatabasePath);
  migrate(drizzle(sqlite), {
    migrationsFolder: path.resolve(__dirname, './migrations'),
  });
  sqlite.close();
};
