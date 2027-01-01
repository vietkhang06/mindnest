import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { config } from './config.js';

export const redis = new Redis(config.REDIS_URL, { maxRetriesPerRequest: null, enableReadyCheck: true });
redis.on('error', (error) => console.error('redis error', error));
export const workspaceQueue = new Queue('workspace-sync', { connection: redis, defaultJobOptions: { removeOnComplete: 250, removeOnFail: 1000 } });
