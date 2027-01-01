import 'dotenv/config';
import pg from 'pg';
import { envValue } from './env.js';

const adminUrl = envValue('MIGRATION_DATABASE_URL');
const password = envValue('APP_DATABASE_PASSWORD');
if (!adminUrl) throw new Error('MIGRATION_DATABASE_URL is required.');
if (!password || !/^[A-Za-z0-9_-]{32,128}$/.test(password)) throw new Error('APP_DATABASE_PASSWORD must be 32-128 URL-safe random characters.');

const pool = new pg.Pool({ connectionString: adminUrl, max: 1, connectionTimeoutMillis: 5_000, application_name: 'mindnest-role-provisioner' });
try {
  const client = await pool.connect();
  try {
    const statement = await client.query<{ sql: string }>(
      "SELECT format('ALTER ROLE mindnest_app WITH LOGIN PASSWORD %L NOSUPERUSER NOBYPASSRLS', $1) AS sql", [password]);
    await client.query(statement.rows[0]!.sql);
    const role = await client.query<{ rolsuper: boolean; rolbypassrls: boolean }>(
      "SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname='mindnest_app'");
    if (!role.rows[0] || role.rows[0].rolsuper || role.rows[0].rolbypassrls) throw new Error('Runtime role must remain NOSUPERUSER and NOBYPASSRLS.');
    console.log('mindNest runtime DB role provisioned with least privilege.');
  } finally { client.release(); }
} finally { await pool.end(); }
