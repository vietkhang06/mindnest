import { createHmac, randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { config } from './config.js';

export type SessionUser = { id: string; email: string; displayName: string; workspaceId: string; role: string };
type Claims = { sub: string; email: string; name: string; wid: string; role: string; iat: number; exp: number };
const b64 = (value: string | Buffer) => Buffer.from(value).toString('base64url');
const tokenSecret = config.ACCESS_TOKEN_SECRET;
if (!tokenSecret) throw new Error('ACCESS_TOKEN_SECRET is required by the API process.');
// Keep the runtime check above while exposing the narrowed value to crypto APIs.
const signingSecret: string = tokenSecret;

function derive(password: string, salt: Buffer, n: number): Promise<Buffer> {
  return new Promise((resolve, reject) => scrypt(password, salt, 64, { N: n, r: 8, p: 1, maxmem: 96 * 1024 * 1024 }, (error, key) => error ? reject(error) : resolve(key)));
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await derive(password, salt, 32768);
  return `scrypt$32768$8$1$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const [kind, n, r, p, saltText, hashText] = encoded.split('$');
  if (kind !== 'scrypt' || !saltText || !hashText) return false;
  try {
    const expected = Buffer.from(hashText, 'base64url');
    const actual = await derive(password, Buffer.from(saltText, 'base64url'), Number(n));
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch { return false; }
}

function sign(claims: Claims): string {
  const head = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64(JSON.stringify(claims));
  const unsigned = `${head}.${body}`;
  const signature = createHmac('sha256', signingSecret).update(unsigned).digest('base64url');
  return `${unsigned}.${signature}`;
}

export function createAccessToken(user: SessionUser): string {
  const now = Math.floor(Date.now() / 1000);
  return sign({ sub: user.id, email: user.email, name: user.displayName, wid: user.workspaceId, role: user.role, iat: now, exp: now + config.ACCESS_TOKEN_TTL_SECONDS });
}

export function verifyAccessToken(token: string): SessionUser | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const unsigned = `${parts[0]}.${parts[1]}`;
  const expected = createHmac('sha256', signingSecret).update(unsigned).digest();
  let actual: Buffer;
  try { actual = Buffer.from(parts[2]!, 'base64url'); } catch { return null; }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const claims = JSON.parse(Buffer.from(parts[1]!, 'base64url').toString('utf8')) as Claims;
    if (claims.exp <= Math.floor(Date.now() / 1000)) return null;
    return { id: claims.sub, email: claims.email, displayName: claims.name, workspaceId: claims.wid, role: claims.role };
  } catch { return null; }
}

export const newRefreshToken = () => randomBytes(48).toString('base64url');
export const hashRefreshToken = (value: string) => createHash('sha256').update(value).digest('hex');
export const refreshCookieName = 'mn_refresh';

export function setRefreshCookie(reply: FastifyReply, token: string, days = config.REFRESH_TOKEN_TTL_DAYS, crossSiteDesktop = false): void {
  reply.setCookie(refreshCookieName, token, {
    httpOnly: true, sameSite: crossSiteDesktop ? 'none' : 'lax', secure: crossSiteDesktop || config.NODE_ENV === 'production', path: '/api/v1/auth',
    maxAge: days * 24 * 60 * 60,
  });
}

export function clearRefreshCookie(reply: FastifyReply, crossSiteDesktop = false): void {
  reply.clearCookie(refreshCookieName, { httpOnly: true, sameSite: crossSiteDesktop ? 'none' : 'lax', secure: crossSiteDesktop || config.NODE_ENV === 'production', path: '/api/v1/auth' });
}

export async function authenticate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const header = request.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : '';
  const user = token ? verifyAccessToken(token) : null;
  if (!user) {
    reply.code(401).send({ error: { code: 'UNAUTHENTICATED', message: 'Please sign in again.' } });
    return;
  }
  request.user = user;
}
