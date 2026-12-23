import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';

import { env } from '../env.js';
import * as schema from './schema.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const defaultDatabasePath = path.resolve(__dirname, '../../data/book-club.db');
const configuredUrl = env.databaseUrl ?? defaultDatabasePath;

// DATABASE_URL is either a hosted database address or a local file path.
export const isRemoteDatabase = /^[a-z]+:\/\//i.test(configuredUrl);
export const databaseLocation = isRemoteDatabase
  ? configuredUrl
  : path.resolve(configuredUrl);

if (!isRemoteDatabase) {
  fs.mkdirSync(path.dirname(databaseLocation), { recursive: true });
}

export const client = createClient({
  url: isRemoteDatabase
    ? databaseLocation
    : pathToFileURL(databaseLocation).href,
  ...(env.databaseAuthToken ? { authToken: env.databaseAuthToken } : {}),
});
export const db = drizzle(client, { schema });
