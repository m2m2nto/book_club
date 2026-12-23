import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { client } from '../db/client.js';

// Sign-in sessions and invite/reset links must not end up in a backup file.
const tablesWithoutRows = new Set(['sessions', 'auth_tokens']);

const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;

export const createDatabaseExport = async () => {
  const schema = await client.execute(
    `select type, name, sql from sqlite_master
     where sql is not null and name not like 'sqlite_%' and name not like 'libsql_%'
     order by type = 'table' desc, rowid`,
  );
  const tables = schema.rows
    .filter((row) => row.type === 'table')
    .map((row) => String(row.name))
    .filter((name) => !tablesWithoutRows.has(name));

  // One read batch, so all tables come from the same moment.
  const contents = await client.batch(
    tables.map((name) => `select * from ${quote(name)}`),
    'read',
  );

  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'book-club-'));
  try {
    const file = path.join(directory, 'export.db');
    const exported = new DatabaseSync(file, {
      enableForeignKeyConstraints: false,
    });
    try {
      exported.exec('begin');
      for (const row of schema.rows) exported.exec(String(row.sql));
      contents.forEach((result, index) => {
        const columns = result.columns.map(quote).join(', ');
        const placeholders = result.columns.map(() => '?').join(', ');
        const insert = exported.prepare(
          `insert into ${quote(tables[index]!)} (${columns}) values (${placeholders})`,
        );
        for (const row of result.rows) {
          insert.run(
            ...result.columns.map((_column, position) => {
              const value = row[position] ?? null;
              if (value instanceof ArrayBuffer) return new Uint8Array(value);
              return typeof value === 'boolean' ? Number(value) : value;
            }),
          );
        }
      });
      exported.exec('commit');
    } finally {
      exported.close();
    }
    return await fs.readFile(file);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
};
