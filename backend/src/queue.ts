import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { config } from './config.js';

export const redis = new Redis(config.REDIS_URL, { maxRetriesPerRequest: null, enableReadyCheck: true });
redis.on('error', (error) => console.error('redis error', error));
export const workspaceQueue = new Queue('workspace-sync', { connection: redis, defaultJobOptions: { removeOnComplete: 250, removeOnFail: 1000 } });

const scheduleOptions = { attempts: 4, backoff: { type: 'exponential' as const, delay: 5_000 }, removeOnComplete: 100, removeOnFail: 500 };

export async function ensureReminderSchedule(workspaceId: string, actorId: string) {
  await workspaceQueue.upsertJobScheduler(`reminders:${workspaceId}`, { every: 60_000 }, {
    name: 'workspace.reminders.scan', data: { workspaceId, actorId }, opts: scheduleOptions,
  });
}

export async function ensureGitHubSchedule(workspaceId: string, actorId: string) {
  await workspaceQueue.upsertJobScheduler(`github-poll:${workspaceId}`, { every: 15 * 60_000 }, {
    name: 'github.scheduled.sync', data: { workspaceId, actorId }, opts: scheduleOptions,
  });
}

export async function removeGitHubSchedule(workspaceId: string) {
  await workspaceQueue.removeJobScheduler(`github-poll:${workspaceId}`);
}
