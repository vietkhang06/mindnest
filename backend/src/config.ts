import 'dotenv/config';
import { z } from 'zod';
import { envValue } from './env.js';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(38701),
  TRUST_PROXY: z.string().default('127.0.0.1,::1'),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  ACCESS_TOKEN_SECRET: z.string().min(32).optional(),
  AGENT_API_URL: z.string().url().optional(),
  AGENT_API_KEY: z.string().min(8).optional(),
  AGENT_MODEL: z.string().min(1).max(120).optional(),
  CONNECTOR_ENCRYPTION_KEY: z.string().optional(),
  GITHUB_WEBHOOK_SECRET: z.string().min(20).optional(),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  CORS_ORIGINS: z.string().default('http://127.0.0.1:38467,http://localhost:38467,http://tauri.localhost,tauri://localhost'),
});

export const config = schema.parse({ ...process.env, DATABASE_URL:envValue('DATABASE_URL'), REDIS_URL:envValue('REDIS_URL'), ACCESS_TOKEN_SECRET:envValue('ACCESS_TOKEN_SECRET'), AGENT_API_KEY:envValue('AGENT_API_KEY') || undefined, CONNECTOR_ENCRYPTION_KEY:envValue('CONNECTOR_ENCRYPTION_KEY') || undefined, GITHUB_WEBHOOK_SECRET:envValue('GITHUB_WEBHOOK_SECRET') || undefined });
export const corsOrigins = new Set(config.CORS_ORIGINS.split(',').map((x) => x.trim()).filter(Boolean));
