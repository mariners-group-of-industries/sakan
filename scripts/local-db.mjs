/** A real Postgres that runs inside Node, for local work and tests. */
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { useAdapter } from '../lib/db.mjs';

export async function localDatabase(dataDir) {
  if (dataDir) fs.mkdirSync(dataDir, { recursive: true });
  const db = await PGlite.create(dataDir ? `${dataDir}/pg` : undefined);
  useAdapter({
    query: async (text, params) => (await db.query(text, params)).rows,
    transaction: (work) => db.transaction((tx) => work(async (text, params) => (await tx.query(text, params)).rows))
  });
  return db;
}
