import { Worker } from 'bullmq';
import { pool } from './db.js';
import { config } from './config.js';
import { redis } from './queue.js';
import { syncGitHub } from './connectors.js';
import { scanWorkspaceReminders } from './reminders.js';

const worker = new Worker('workspace-sync', async (job) => {
  if (job.name === 'workspace.changed') {
    const { workspaceId, cursor } = job.data as { workspaceId: string; cursor: string };
    await redis.set(`mn:workspace:${workspaceId}:last-change`, cursor, 'EX', 60 * 60 * 24 * 30);
    return { acknowledged: true };
  }
  if (job.name === 'github.webhook.sync') {
    const { workspaceId, actorId } = job.data as { workspaceId: string; actorId: string };
    return await syncGitHub(workspaceId, actorId);
  }
  if (job.name === 'github.scheduled.sync') {
    const { workspaceId, actorId } = job.data as { workspaceId: string; actorId: string };
    return await syncGitHub(workspaceId, actorId);
  }
  if (job.name === 'workspace.reminders.scan') {
    const { workspaceId } = job.data as { workspaceId: string };
    return await scanWorkspaceReminders(workspaceId);
  }
  if (job.name === 'maintenance') {
    const result = await pool.query('DELETE FROM idempotency_keys WHERE expires_at < now()');
    await pool.query('DELETE FROM refresh_sessions WHERE expires_at < now() OR revoked_at < now() - interval \'14 days\'');
    return { expiredIdempotencyKeys: result.rowCount ?? 0 };
  }
  return { ignored: true };
}, { connection: redis, concurrency: 4 });

worker.on('failed', (job, error) => console.error('worker job failed', job?.name, error));
await worker.waitUntilReady();
console.log(`mindNest worker ready (${config.NODE_ENV})`);

const shutdown = async () => { await worker.close(); await redis.quit(); await pool.end(); process.exit(0); };
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
