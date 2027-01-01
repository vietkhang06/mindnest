import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import helmet from '@fastify/helmet';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import rawBodyPlugin from 'fastify-raw-body';
import { authenticate, clearRefreshCookie, createAccessToken, hashPassword, hashRefreshToken, newRefreshToken, refreshCookieName, setRefreshCookie, verifyPassword, type SessionUser } from './auth.js';
import { config, corsOrigins } from './config.js';
import { inWorkspace, pool } from './db.js';
import { ensureGitHubSchedule, ensureReminderSchedule, redis, removeGitHubSchedule, workspaceQueue } from './queue.js';
import { askAgent, createTaskDraft, reviewTaskDraft } from './agent.js';
import { connectGitHub, connectorStatus, disconnectGitHub, githubDigest, githubInbox, syncGitHub } from './connectors.js';

const app = Fastify({ logger: true, bodyLimit: 1_100_000, trustProxy: config.TRUST_PROXY.split(',').map((x) => x.trim()).filter(Boolean) });
await app.register(cookie);
await app.register(rawBodyPlugin, { field: 'rawBody', global: false, encoding: false });
await app.register(helmet, { strictTransportSecurity: false, contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], objectSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'self'"] } } });
await app.register(cors, { credentials: true, origin: (origin, callback) => callback(null, !origin || corsOrigins.has(origin)) });
await app.register(rateLimit, { max: 100, timeWindow: '1 minute', redis });

const authInput = z.object({ email: z.string().trim().email().max(254), password: z.string().min(10).max(200) });
const registerInput = authInput.extend({ displayName: z.string().trim().min(1).max(80), workspaceName: z.string().trim().min(1).max(80).optional() });
const allowedKeys = new Set(['mn.notes', 'mn.tasks', 'mn.projects', 'mn.events', 'mn.cards', 'mn.focusMinutes', 'mn.graphPositions', 'mn.noteHistory']);
const entityInput = z.object({ key: z.string().refine((key) => allowedKeys.has(key)), payload: z.unknown(), baseVersion: z.number().int().min(0).optional(), deleted: z.boolean().default(false) });
const pushInput = z.object({ requestId: z.string().uuid(), changes: z.array(entityInput).min(1).max(32) });
const sessionOf = (request: { user: SessionUser }) => request.user;
const isTauriOrigin = (request: { headers: { origin?: string } }) => request.headers.origin === 'http://tauri.localhost' || request.headers.origin === 'tauri://localhost';
const schedulerSetup = new Map<string, Promise<void>>();
const signedIn = async (request: Parameters<typeof authenticate>[0], reply: Parameters<typeof authenticate>[1]) => {
  await authenticate(request, reply);
  if (!request.user) return;
  const user = request.user;
  let setup = schedulerSetup.get(user.workspaceId);
  if (!setup) {
    setup = ensureReminderSchedule(user.workspaceId, user.id).then(async () => {
      const connected = await inWorkspace(user.workspaceId, async (client) => client.query<{ id: string }>(
        "SELECT id FROM integrations WHERE workspace_id=$1 AND provider='github' AND status<>'disconnected' LIMIT 1", [user.workspaceId]));
      if (connected.rows.length) await ensureGitHubSchedule(user.workspaceId, user.id);
    }).catch((error) => {
      app.log.error({ err: error, workspaceId: user.workspaceId }, 'reminder scheduler setup failed');
    });
    schedulerSetup.set(user.workspaceId, setup);
  }
  await setup;
};
const sessionBody = (user: SessionUser) => ({ accessToken: createAccessToken(user), expiresIn: config.ACCESS_TOKEN_TTL_SECONDS, user: { id: user.id, email: user.email, displayName: user.displayName, workspaceId: user.workspaceId, role: user.role } });
const addRefresh = async (user: SessionUser) => {
  const token = newRefreshToken();
  const expiresAt = new Date(Date.now() + config.REFRESH_TOKEN_TTL_DAYS * 86400_000);
  await pool.query('INSERT INTO refresh_sessions(user_id,workspace_id,token_hash,expires_at) VALUES($1,$2,$3,$4)', [user.id, user.workspaceId, hashRefreshToken(token), expiresAt]);
  return token;
};

app.get('/health/live', async () => ({ status: 'ok', service: 'mindnest-api' }));
app.get('/health/ready', async (_request, reply) => {
  try {
    await Promise.all([pool.query('SELECT 1'), redis.ping()]);
    return { status: 'ready', dependencies: { postgres: 'up', redis: 'up' } };
  } catch {
    return reply.code(503).send({ status: 'degraded', dependencies: { postgres: 'unknown', redis: 'unknown' } });
  }
});

app.post('/api/v1/auth/register', { config: { rateLimit: { max: 8, timeWindow: '1 hour' } } }, async (request, reply) => {
  const parsed = registerInput.safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: { code: 'INVALID_INPUT', message: parsed.error.issues[0]?.message ?? 'Invalid registration details.' } });
  const { email, password, displayName, workspaceName } = parsed.data;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const userResult = await client.query<{ id: string }>('INSERT INTO users(email,display_name,password_hash) VALUES($1,$2,$3) RETURNING id', [email.toLowerCase(), displayName, await hashPassword(password)]);
    const userId = userResult.rows[0]!.id;
    const name = workspaceName || `${displayName}'s workspace`;
    const slug = `${name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 36) || 'workspace'}-${randomUUID().slice(0, 8)}`;
    const workspaceResult = await client.query<{ id: string }>('INSERT INTO workspaces(name,slug) VALUES($1,$2) RETURNING id', [name, slug]);
    const workspaceId = workspaceResult.rows[0]!.id;
    await client.query("INSERT INTO memberships(workspace_id,user_id,role) VALUES($1,$2,'owner')", [workspaceId, userId]);
    await client.query('COMMIT');
    const user: SessionUser = { id: userId, email: email.toLowerCase(), displayName, workspaceId, role: 'owner' };
    setRefreshCookie(reply, await addRefresh(user), undefined, isTauriOrigin(request));
    return reply.code(201).send(sessionBody(user));
  } catch (error) {
    await client.query('ROLLBACK');
    if ((error as { code?: string }).code === '23505') return reply.code(409).send({ error: { code: 'EMAIL_IN_USE', message: 'An account already uses this email.' } });
    request.log.error(error);
    return reply.code(500).send({ error: { code: 'REGISTRATION_FAILED', message: 'Could not create the account.' } });
  } finally { client.release(); }
});

app.post('/api/v1/auth/login', { config: { rateLimit: { max: 12, timeWindow: '15 minutes' } } }, async (request, reply) => {
  const parsed = authInput.safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: { code: 'INVALID_INPUT', message: 'Enter a valid email and password.' } });
  const result = await pool.query<{ id: string; email: string; display_name: string; password_hash: string; workspace_id: string; role: string }>(
    `SELECT u.id,u.email,u.display_name,u.password_hash,m.workspace_id,m.role
     FROM users u JOIN memberships m ON m.user_id=u.id WHERE lower(u.email)=lower($1)
     ORDER BY (m.role='owner') DESC,m.created_at LIMIT 1`, [parsed.data.email]);
  const row = result.rows[0];
  if (!row || !(await verifyPassword(parsed.data.password, row.password_hash))) return reply.code(401).send({ error: { code: 'BAD_CREDENTIALS', message: 'Email or password is incorrect.' } });
  const user: SessionUser = { id: row.id, email: row.email, displayName: row.display_name, workspaceId: row.workspace_id, role: row.role };
  setRefreshCookie(reply, await addRefresh(user), undefined, isTauriOrigin(request));
  return sessionBody(user);
});

app.post('/api/v1/auth/refresh', async (request, reply) => {
  if (request.headers.origin && !corsOrigins.has(request.headers.origin)) return reply.code(403).send({ error: { code: 'ORIGIN_FORBIDDEN', message: 'Request origin is not allowed.' } });
  const oldToken = request.cookies[refreshCookieName];
  if (!oldToken) return reply.code(401).send({ error: { code: 'REFRESH_REQUIRED', message: 'Sign in to continue.' } });
  const nextToken = newRefreshToken();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query<{ user_id: string; workspace_id: string }>(
      'SELECT user_id,workspace_id FROM refresh_sessions WHERE token_hash=$1 AND revoked_at IS NULL AND expires_at>now() FOR UPDATE', [hashRefreshToken(oldToken)]);
    const row = result.rows[0];
    if (!row) { await client.query('ROLLBACK'); clearRefreshCookie(reply, isTauriOrigin(request)); return reply.code(401).send({ error: { code: 'REFRESH_EXPIRED', message: 'Sign in again.' } }); }
    await client.query('UPDATE refresh_sessions SET revoked_at=now() WHERE token_hash=$1', [hashRefreshToken(oldToken)]);
    await client.query('INSERT INTO refresh_sessions(user_id,workspace_id,token_hash,expires_at) VALUES($1,$2,$3,now()+($4 * interval \'1 day\'))', [row.user_id, row.workspace_id, hashRefreshToken(nextToken), config.REFRESH_TOKEN_TTL_DAYS]);
    const userResult = await client.query<{ email: string; display_name: string; role: string }>('SELECT u.email,u.display_name,m.role FROM users u JOIN memberships m ON m.user_id=u.id AND m.workspace_id=$2 WHERE u.id=$1', [row.user_id, row.workspace_id]);
    await client.query('COMMIT');
    const profile = userResult.rows[0];
    if (!profile) { clearRefreshCookie(reply, isTauriOrigin(request)); return reply.code(401).send({ error: { code: 'ACCOUNT_UNAVAILABLE', message: 'Account is no longer available.' } }); }
    setRefreshCookie(reply, nextToken, undefined, isTauriOrigin(request));
    return sessionBody({ id: row.user_id, email: profile.email, displayName: profile.display_name, workspaceId: row.workspace_id, role: profile.role });
  } catch (error) {
    await client.query('ROLLBACK'); request.log.error(error);
    return reply.code(500).send({ error: { code: 'REFRESH_FAILED', message: 'Could not refresh this session.' } });
  } finally { client.release(); }
});

app.post('/api/v1/auth/logout', async (request, reply) => {
  if (request.headers.origin && !corsOrigins.has(request.headers.origin)) return reply.code(403).send({ error: { code: 'ORIGIN_FORBIDDEN', message: 'Request origin is not allowed.' } });
  const token = request.cookies[refreshCookieName];
  if (token) await pool.query('UPDATE refresh_sessions SET revoked_at=now() WHERE token_hash=$1 AND revoked_at IS NULL', [hashRefreshToken(token)]);
  clearRefreshCookie(reply, isTauriOrigin(request));
  return reply.code(204).send();
});

app.get('/api/v1/me', { preHandler: signedIn }, async (request) => ({ user: sessionOf(request) }));

app.post('/api/v1/agent/ask', { preHandler: signedIn, config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (request, reply) => {
  const parsed = z.object({ prompt: z.string().trim().min(2).max(2000) }).safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: { code: 'INVALID_PROMPT', message: 'Enter a question between 2 and 2,000 characters.' } });
  try { return await askAgent(sessionOf(request).workspaceId, sessionOf(request).id, parsed.data.prompt); }
  catch (error) { request.log.warn({ code: (error as { code?: string }).code }, 'agent request failed'); throw error; }
});

app.post('/api/v1/agent/actions', { preHandler: signedIn, config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
  const parsed = z.object({ title: z.string().trim().min(1).max(160), project: z.string().trim().max(80).default('Inbox'), dueAt: z.iso.datetime().nullable().optional() }).safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: { code: 'INVALID_ACTION_PREVIEW', message: 'Enter a task title and a valid optional due date.' } });
  return reply.code(201).send(await createTaskDraft(sessionOf(request).workspaceId, sessionOf(request).id, parsed.data.title, parsed.data.project, parsed.data.dueAt ?? null));
});

app.post('/api/v1/agent/actions/:id/review', { preHandler: signedIn }, async (request, reply) => {
  const params = z.object({ id: z.string().uuid() }).safeParse(request.params);
  const body = z.object({ decision: z.enum(['approve','reject']) }).safeParse(request.body);
  if (!params.success || !body.success) return reply.code(400).send({ error: { code: 'INVALID_ACTION_REVIEW', message: 'This action review request is invalid.' } });
  const user = sessionOf(request);
  const result = await reviewTaskDraft(user.workspaceId, user.id, params.data.id, body.data.decision);
  if (result.status === 'approved' && result.result && typeof result.result === 'object' && 'cursor' in result.result) {
    const cursor = String((result.result as { cursor: string }).cursor);
    await workspaceQueue.add('workspace.changed', { workspaceId: user.workspaceId, cursor }, { jobId: randomUUID() });
  }
  return result;
});

app.get('/api/v1/connectors', { preHandler: signedIn }, async (request) => ({ connectors: await connectorStatus(sessionOf(request).workspaceId) }));
app.get('/api/v1/connectors/github/inbox', { preHandler: signedIn }, async (request) => ({ items: await githubInbox(sessionOf(request).workspaceId) }));
app.get('/api/v1/connectors/github/digest', { preHandler: signedIn }, async (request) => ({ digest: await githubDigest(sessionOf(request).workspaceId) }));
app.post('/api/v1/connectors/github/connect', { preHandler: signedIn, config: { rateLimit: { max: 6, timeWindow: '1 hour' } } }, async (request, reply) => {
  const parsed = z.object({ token: z.string().min(30).max(300), repository: z.string().trim().min(3).max(201) }).safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: { code: 'INVALID_CONNECTOR_INPUT', message: 'Enter a GitHub token and repository in owner/name format.' } });
  const user = sessionOf(request);
  try {
    const connected = await connectGitHub(user.workspaceId, user.id, parsed.data.token, parsed.data.repository);
    await ensureGitHubSchedule(user.workspaceId, user.id);
    return reply.code(201).send(connected);
  }
  catch (error) { request.log.warn({ code: (error as { code?: string }).code }, 'github connector setup failed'); throw error; }
});
app.post('/api/v1/connectors/github/sync', { preHandler: signedIn, config: { rateLimit: { max: 12, timeWindow: '1 minute' } } }, async (request, reply) => {
  try { return await syncGitHub(sessionOf(request).workspaceId, sessionOf(request).id); }
  catch (error) { request.log.warn({ code: (error as { code?: string }).code }, 'github connector sync failed'); throw error; }
});
app.delete('/api/v1/connectors/github', { preHandler: signedIn }, async (request) => {
  const user = sessionOf(request);
  const result = await disconnectGitHub(user.workspaceId, user.id);
  await removeGitHubSchedule(user.workspaceId);
  return result;
});

app.get('/api/v1/notifications', { preHandler: signedIn }, async (request) => inWorkspace(sessionOf(request).workspaceId, async (client) => {
  const result = await client.query<{ id: string; kind: string; title: string; body: string; target_url: string | null; scheduled_for: Date; created_at: Date; read_at: Date | null }>(
    'SELECT id,kind,title,body,target_url,scheduled_for,created_at,read_at FROM notifications WHERE workspace_id=$1 ORDER BY created_at DESC LIMIT 50', [sessionOf(request).workspaceId]);
  const unread = await client.query<{ count: string }>('SELECT count(*)::text AS count FROM notifications WHERE workspace_id=$1 AND read_at IS NULL', [sessionOf(request).workspaceId]);
  return { items: result.rows, unreadCount: Number(unread.rows[0]?.count || 0) };
}));
app.post('/api/v1/notifications/:id/read', { preHandler: signedIn }, async (request, reply) => {
  const params = z.object({ id: z.uuid() }).safeParse(request.params);
  if (!params.success) return reply.code(400).send({ error: { code: 'INVALID_NOTIFICATION_ID', message: 'Notification id is invalid.' } });
  return inWorkspace(sessionOf(request).workspaceId, async (client) => {
    const result = await client.query('UPDATE notifications SET read_at=COALESCE(read_at,now()) WHERE workspace_id=$1 AND id=$2 RETURNING id,read_at', [sessionOf(request).workspaceId, params.data.id]);
    if (!result.rows[0]) return reply.code(404).send({ error: { code: 'NOTIFICATION_NOT_FOUND', message: 'Notification was not found.' } });
    return { notification: result.rows[0] };
  });
});
app.post('/api/v1/notifications/read-all', { preHandler: signedIn }, async (request) => inWorkspace(sessionOf(request).workspaceId, async (client) => {
  const result = await client.query('UPDATE notifications SET read_at=now() WHERE workspace_id=$1 AND read_at IS NULL', [sessionOf(request).workspaceId]);
  return { updated: result.rowCount ?? 0 };
}));

app.post('/api/v1/webhooks/github/:workspaceId', { config: { rawBody: true }, bodyLimit: 1_100_000 }, async (request, reply) => {
  const secret = config.GITHUB_WEBHOOK_SECRET;
  if (!secret) return reply.code(503).send({ error: { code: 'WEBHOOK_NOT_CONFIGURED', message: 'GitHub webhook verification is not configured.' } });
  const signature = request.headers['x-hub-signature-256'];
  const deliveryId = request.headers['x-github-delivery'];
  const eventName = request.headers['x-github-event'];
  if (typeof signature !== 'string' || !/^sha256=[a-f0-9]{64}$/i.test(signature) || typeof deliveryId !== 'string' || !z.uuid().safeParse(deliveryId).success || typeof eventName !== 'string') {
    return reply.code(400).send({ error: { code: 'INVALID_WEBHOOK_HEADERS', message: 'GitHub webhook headers are incomplete or malformed.' } });
  }
  const raw = request.rawBody;
  if (!raw) return reply.code(400).send({ error: { code: 'WEBHOOK_BODY_UNAVAILABLE', message: 'Could not read the signed webhook body.' } });
  const expected = createHmac('sha256', secret).update(raw).digest();
  const actual = Buffer.from(signature.slice('sha256='.length), 'hex');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return reply.code(401).send({ error: { code: 'INVALID_WEBHOOK_SIGNATURE', message: 'GitHub webhook signature did not match.' } });
  const params = z.object({ workspaceId: z.uuid() }).safeParse(request.params);
  const body = z.object({ repository: z.object({ full_name: z.string().min(3).max(201) }), action: z.string().max(80).optional() }).passthrough().safeParse(request.body);
  if (!params.success || !body.success) return reply.code(400).send({ error: { code: 'INVALID_WEBHOOK_BODY', message: 'GitHub webhook payload is invalid.' } });
  if (!['pull_request','issues'].includes(eventName)) return reply.code(202).send({ accepted: true, ignored: true });
  const workspaceId = params.data.workspaceId;
  const event = await inWorkspace(workspaceId, async (client) => {
    const integration = await client.query<{ id: string; repository: string; actor_id: string }>(
      `SELECT i.id,i.repository,m.user_id AS actor_id FROM integrations i
       JOIN memberships m ON m.workspace_id=i.workspace_id AND m.role IN ('owner','admin')
       WHERE i.workspace_id=$1 AND i.provider='github' ORDER BY (m.role='owner') DESC,m.created_at LIMIT 1`, [workspaceId]);
    const row = integration.rows[0];
    if (!row || row.repository.toLowerCase() !== body.data.repository.full_name.toLowerCase()) return null;
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO github_webhook_deliveries(workspace_id,integration_id,delivery_id,event_name,action_name)
       VALUES($1,$2,$3,$4,$5) ON CONFLICT(integration_id,delivery_id) DO NOTHING RETURNING id`,
      [workspaceId, row.id, deliveryId, eventName, body.data.action ?? null]);
    return { integrationId: row.id, actorId: row.actor_id, newDelivery: Boolean(inserted.rows[0]) };
  });
  if (!event) return reply.code(404).send({ error: { code: 'WEBHOOK_REPOSITORY_UNKNOWN', message: 'No connected repository matches this webhook.' } });
  await workspaceQueue.add('github.webhook.sync', { workspaceId, actorId: event.actorId, integrationId: event.integrationId, deliveryId }, {
    jobId: `github-${workspaceId}-${deliveryId}`, attempts: 5, backoff: { type: 'exponential', delay: 1_000 },
  });
  return reply.code(202).send({ accepted: true, duplicate: !event.newDelivery });
});

app.get('/api/v1/sync/pull', { preHandler: signedIn }, async (request, reply) => {
  const query = z.object({ cursor: z.string().regex(/^\d+$/).default('0'), limit: z.coerce.number().int().min(1).max(500).default(200) }).safeParse(request.query);
  if (!query.success) return reply.code(400).send({ error: { code: 'INVALID_CURSOR', message: 'Invalid sync cursor.' } });
  const { cursor, limit } = query.data;
  const rows = await inWorkspace(sessionOf(request).workspaceId, async (client) => {
    const result = await client.query<{ seq: string; entity_key: string; version: string; payload: unknown; deleted: boolean; created_at: Date }>(
      `SELECT seq::text,entity_key,version::text,payload,deleted,created_at FROM sync_changes
       WHERE workspace_id=$1 AND seq>$2 ORDER BY seq LIMIT $3`, [sessionOf(request).workspaceId, cursor, limit]);
    return result.rows;
  });
  const nextCursor = rows.length ? rows[rows.length - 1]!.seq : cursor;
  return { changes: rows.map((row) => ({ cursor: row.seq, key: row.entity_key, version: Number(row.version), payload: row.payload, deleted: row.deleted, updatedAt: row.created_at })), cursor: nextCursor, hasMore: rows.length === limit };
});

app.post('/api/v1/sync/push', { preHandler: signedIn }, async (request, reply) => {
  const parsed = pushInput.safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: { code: 'INVALID_SYNC_BATCH', message: parsed.error.issues[0]?.message ?? 'Invalid sync batch.' } });
  for (const change of parsed.data.changes) {
    if (Buffer.byteLength(JSON.stringify(change.payload ?? null), 'utf8') > 850_000) return reply.code(413).send({ error: { code: 'ENTITY_TOO_LARGE', message: 'A sync item exceeds the 850 KB limit.' } });
  }
  const { workspaceId, id } = sessionOf(request);
  try {
    const response = await inWorkspace(workspaceId, async (client) => {
      const prior = await client.query<{ response: unknown }>('SELECT response FROM idempotency_keys WHERE workspace_id=$1 AND request_id=$2', [workspaceId, parsed.data.requestId]);
      if (prior.rows[0]) return prior.rows[0].response;
      const accepted: Array<{ key: string; version: number; cursor: string }> = [];
      const conflicts: Array<{ key: string; version: number; payload: unknown; deleted: boolean }> = [];
      for (const change of parsed.data.changes) {
        const current = await client.query<{ version: string; payload: unknown; deleted_at: Date | null }>(
          'SELECT version::text,payload,deleted_at FROM sync_entities WHERE workspace_id=$1 AND entity_key=$2 FOR UPDATE', [workspaceId, change.key]);
        const stored = current.rows[0];
        const storedVersion = stored ? Number(stored.version) : 0;
        if ((change.baseVersion ?? 0) !== storedVersion) {
          conflicts.push({ key: change.key, version: storedVersion, payload: stored?.payload ?? null, deleted: Boolean(stored?.deleted_at) });
          continue;
        }
        const nextVersion = storedVersion + 1;
        await client.query(
          `INSERT INTO sync_entities(workspace_id,entity_key,payload,version,updated_by,updated_at,deleted_at)
           VALUES($1,$2,$3::jsonb,$4,$5,now(),CASE WHEN $6 THEN now() ELSE NULL END)
           ON CONFLICT(workspace_id,entity_key) DO UPDATE SET payload=EXCLUDED.payload,version=EXCLUDED.version,updated_by=EXCLUDED.updated_by,updated_at=now(),deleted_at=EXCLUDED.deleted_at`,
          [workspaceId, change.key, JSON.stringify(change.payload ?? null), nextVersion, id, change.deleted]);
        const log = await client.query<{ seq: string }>(
          'INSERT INTO sync_changes(workspace_id,entity_key,version,payload,deleted,actor_id) VALUES($1,$2,$3,$4::jsonb,$5,$6) RETURNING seq::text',
          [workspaceId, change.key, nextVersion, JSON.stringify(change.payload ?? null), change.deleted, id]);
        accepted.push({ key: change.key, version: nextVersion, cursor: log.rows[0]!.seq });
      }
      const result = { accepted, conflicts };
      await client.query('INSERT INTO idempotency_keys(workspace_id,request_id,response) VALUES($1,$2,$3::jsonb)', [workspaceId, parsed.data.requestId, JSON.stringify(result)]);
      if (accepted.length) await client.query('INSERT INTO audit_log(workspace_id,actor_id,action,resource_type,resource_id) VALUES($1,$2,\'sync.push\',\'sync_batch\',$3)', [workspaceId, id, parsed.data.requestId]);
      return result;
    });
    const shaped = response as { accepted: Array<{ cursor: string }>; conflicts: unknown[] };
    if (shaped.accepted.length) {
      const cursor = shaped.accepted[shaped.accepted.length - 1]!.cursor;
      await workspaceQueue.add('workspace.changed', { workspaceId, cursor }, { jobId: parsed.data.requestId });
    }
    return { ...shaped, serverTime: new Date().toISOString() };
  } catch (error) {
    request.log.error(error);
    return reply.code(500).send({ error: { code: 'SYNC_PUSH_FAILED', message: 'This batch was not confirmed; retry it with the same request id.' } });
  }
});

app.setErrorHandler((error, request, reply) => {
  request.log.error(error);
  const statusCode = error && typeof error === 'object' && 'statusCode' in error ? Number(error.statusCode) : 500;
  const status = statusCode > 0 && statusCode < 500 ? statusCode : 500;
  const message = status === 500 ? 'The request could not be completed.' : error instanceof Error ? error.message : 'Invalid request.';
  return reply.code(status).send({ error: { code: status === 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR', message } });
});

const shutdown = async () => {
  await app.close(); await workspaceQueue.close(); await redis.quit(); await pool.end(); process.exit(0);
};
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);

try {
  await app.listen({ host: config.HOST, port: config.PORT });
  app.log.info(`mindNest API listening at http://${config.HOST}:${config.PORT}`);
} catch (error) {
  app.log.error(error); process.exit(1);
}
