import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const testDatabasePath = path.resolve(__dirname, '../../data/test.db');

export default async () => {
  fs.mkdirSync(path.dirname(testDatabasePath), { recursive: true });
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    fs.rmSync(`${testDatabasePath}${suffix}`, { force: true });
  }

  const client = createClient({ url: pathToFileURL(testDatabasePath).href });
  await migrate(drizzle(client), {
    migrationsFolder: path.resolve(__dirname, './migrations'),
  });
  client.close();
};
