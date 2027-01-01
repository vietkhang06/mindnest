import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import 'dotenv/config';
import pg from 'pg';
import { envValue } from './env.js';

const dir = join(process.cwd(), 'migrations');
const migrationUrl=envValue('MIGRATION_DATABASE_URL');
if(!migrationUrl)throw new Error('MIGRATION_DATABASE_URL is required for migrations.');
const pool = new pg.Pool({connectionString:migrationUrl,max:2,connectionTimeoutMillis:5_000,application_name:'mindnest-migrations'});
const client = await pool.connect();
try {
  await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const files = (await readdir(dir)).filter((name) => /^\d+_[a-z0-9_]+\.sql$/i.test(name)).sort();
  for (const name of files) {
    const exists = await client.query('SELECT 1 FROM schema_migrations WHERE name=$1', [name]);
    if (exists.rowCount) continue;
    await client.query('BEGIN');
    try {
      await client.query(await readFile(join(dir, name), 'utf8'));
      await client.query('INSERT INTO schema_migrations(name) VALUES ($1)', [name]);
      await client.query('COMMIT');
      console.log(`applied ${name}`);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  }
} finally {
  client.release();
  await pool.end();
}
