import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { config } from './config.js';
import { inWorkspace, pool } from './db.js';

type GitHubUser = { id: number; login: string; html_url: string };
type GitHubRepo = { full_name: string; html_url: string; private: boolean };
type GitHubItem = { number: number; title: string; body: string | null; html_url: string; state: string; updated_at: string; assignee?: { login: string } | null; pull_request?: unknown };
type ConnectorFailure = Error & { statusCode: number; code: string };

const failure = (statusCode: number, code: string, message: string): ConnectorFailure => Object.assign(new Error(message), { statusCode, code });

function encryptionKey(): Buffer {
  const value = config.CONNECTOR_ENCRYPTION_KEY;
  if (!value) throw failure(503, 'CONNECTOR_NOT_CONFIGURED', 'Connector encryption is not configured on this server.');
  const key = /^[A-Fa-f0-9]{64}$/.test(value) ? Buffer.from(value, 'hex') : Buffer.from(value, 'base64url');
  if (key.length !== 32) throw failure(503, 'CONNECTOR_KEY_INVALID', 'Connector encryption key must be a 32-byte base64url value.');
  return key;
}

function encryptCredential(token: string): string {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), nonce);
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return [nonce, cipher.getAuthTag(), ciphertext].map((part) => part.toString('base64url')).join('.');
}

function decryptCredential(value: string): string {
  const [nonceText, tagText, ciphertextText] = value.split('.');
  if (!nonceText || !tagText || !ciphertextText) throw failure(500, 'CREDENTIAL_CORRUPT', 'Stored connector credential is unreadable.');
  try {
    const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(nonceText, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagText, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(ciphertextText, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    throw failure(500, 'CREDENTIAL_DECRYPT_FAILED', 'Stored connector credential could not be decrypted.');
  }
}

async function github<T>(path: string, token: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`https://api.github.com${path}`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'mindNest-workspace' },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw failure(502, 'GITHUB_UNAVAILABLE', 'GitHub could not be reached. Try again shortly.');
  }
  if (response.status === 401 || response.status === 403) throw failure(401, 'GITHUB_CREDENTIAL_REJECTED', 'GitHub rejected this token or it lacks the required read permissions.');
  if (response.status === 404) throw failure(404, 'GITHUB_RESOURCE_NOT_FOUND', 'The GitHub account or repository was not found or is not accessible to this token.');
  if (!response.ok) throw failure(502, 'GITHUB_REQUEST_FAILED', `GitHub returned status ${response.status}.`);
  return await response.json() as T;
}

function validRepository(value: string): boolean {
  return /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/.test(value) && !value.includes('..');
}

export async function connectGitHub(workspaceId: string, actorId: string, token: string, repository: string) {
  if (!validRepository(repository)) throw failure(400, 'INVALID_REPOSITORY', 'Enter a repository as owner/name.');
  if (!/^(?:github_pat_|gh[pousr]_)[A-Za-z0-9_]{20,}$/.test(token)) throw failure(400, 'INVALID_TOKEN_FORMAT', 'Enter a GitHub fine-grained or classic personal access token.');
  encryptionKey();
  const [user, repo] = await Promise.all([
    github<GitHubUser>('/user', token),
    github<GitHubRepo>(`/repos/${repository}`, token),
  ]);
  if (repo.full_name.toLowerCase() !== repository.toLowerCase()) throw failure(400, 'REPOSITORY_MISMATCH', 'GitHub returned a different repository than the one requested.');
  const encrypted = encryptCredential(token);
  return inWorkspace(workspaceId, async (client) => {
    const result = await client.query<{ id: string; external_account_name: string; repository: string; status: string }>(
      `INSERT INTO integrations(workspace_id,provider,external_account_id,external_account_name,repository,scopes,credentials_ciphertext,status,last_error,updated_at)
       VALUES($1,'github',$2,$3,$4,ARRAY['metadata:read','pull_requests:read','issues:read'],$5,'connected',NULL,now())
       ON CONFLICT(workspace_id,provider) DO UPDATE SET external_account_id=EXCLUDED.external_account_id,external_account_name=EXCLUDED.external_account_name,repository=EXCLUDED.repository,scopes=EXCLUDED.scopes,credentials_ciphertext=EXCLUDED.credentials_ciphertext,status='connected',last_error=NULL,updated_at=now()
       RETURNING id,external_account_name,repository,status`, [workspaceId, String(user.id), user.login, repo.full_name, encrypted]);
    await client.query("INSERT INTO audit_log(workspace_id,actor_id,action,resource_type,resource_id) VALUES($1,$2,'connector.github.connect','integration',$3)", [workspaceId, actorId, result.rows[0]!.id]);
    return { provider: 'github', account: result.rows[0]!.external_account_name, repository: result.rows[0]!.repository, status: result.rows[0]!.status, url: repo.html_url };
  });
}

export async function syncGitHub(workspaceId: string, actorId: string) {
  const integration = await inWorkspace(workspaceId, async (client) => {
    const result = await client.query<{ id: string; repository: string; credentials_ciphertext: string }>(
      "SELECT id,repository,credentials_ciphertext FROM integrations WHERE workspace_id=$1 AND provider='github' AND status<>'disconnected'", [workspaceId]);
    return result.rows[0];
  });
  if (!integration) throw failure(404, 'GITHUB_NOT_CONNECTED', 'Connect a GitHub repository before syncing.');
  const token = decryptCredential(integration.credentials_ciphertext);
  const encodedRepo = integration.repository.split('/').map(encodeURIComponent).join('/');
  let pullRequests: GitHubItem[], issues: GitHubItem[];
  try {
    [pullRequests, issues] = await Promise.all([
      github<GitHubItem[]>(`/repos/${encodedRepo}/pulls?state=all&sort=updated&direction=desc&per_page=100`, token),
      github<GitHubItem[]>(`/repos/${encodedRepo}/issues?state=all&sort=updated&direction=desc&per_page=100`, token),
    ]);
  } catch (error) {
    await inWorkspace(workspaceId, async (client) => { await client.query("UPDATE integrations SET status='error',last_error=$2,updated_at=now() WHERE id=$1", [integration.id, (error as Error).message.slice(0, 240)]); });
    throw error;
  }
  const items = [
    ...pullRequests.map((item) => ({ item, kind: 'pull_request' as const })),
    ...issues.filter((item) => !item.pull_request).map((item) => ({ item, kind: 'issue' as const })),
  ];
  return inWorkspace(workspaceId, async (client) => {
    for (const { item, kind } of items) {
      await client.query(
        `INSERT INTO external_items(workspace_id,integration_id,provider,kind,external_id,title,body,url,state,assignee,source_updated_at,payload,synced_at)
         VALUES($1,$2,'github',$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,now())
         ON CONFLICT(integration_id,kind,external_id) DO UPDATE SET title=EXCLUDED.title,body=EXCLUDED.body,url=EXCLUDED.url,state=EXCLUDED.state,assignee=EXCLUDED.assignee,source_updated_at=EXCLUDED.source_updated_at,payload=EXCLUDED.payload,synced_at=now()`,
        [workspaceId, integration.id, kind, String(item.number), item.title.slice(0, 500), (item.body ?? '').slice(0, 20_000), item.html_url, item.state, item.assignee?.login ?? null, item.updated_at, JSON.stringify({ number: item.number, kind, repository: integration.repository })]);
    }
    await client.query("UPDATE integrations SET status='connected',last_synced_at=now(),last_error=NULL,updated_at=now() WHERE id=$1", [integration.id]);
    await client.query("INSERT INTO audit_log(workspace_id,actor_id,action,resource_type,resource_id) VALUES($1,$2,'connector.github.sync','integration',$3)", [workspaceId, actorId, integration.id]);
    const rows = await client.query<{ open_prs: string; open_issues: string }>(
      `SELECT count(*) FILTER(WHERE kind='pull_request' AND state='open')::text AS open_prs,count(*) FILTER(WHERE kind='issue' AND state='open')::text AS open_issues FROM external_items WHERE workspace_id=$1 AND integration_id=$2`, [workspaceId, integration.id]);
    return { repository: integration.repository, synced: items.length, openPullRequests: Number(rows.rows[0]!.open_prs), openIssues: Number(rows.rows[0]!.open_issues) };
  });
}

export async function connectorStatus(workspaceId: string) {
  return inWorkspace(workspaceId, async (client) => {
    const result = await client.query<{ provider: string; external_account_name: string; repository: string; status: string; last_synced_at: Date | null; last_error: string | null }>(
      'SELECT provider,external_account_name,repository,status,last_synced_at,last_error FROM integrations WHERE workspace_id=$1 ORDER BY created_at DESC', [workspaceId]);
    return result.rows;
  });
}

export async function disconnectGitHub(workspaceId: string, actorId: string) {
  return inWorkspace(workspaceId, async (client) => {
    const result = await client.query<{ id: string }>("DELETE FROM integrations WHERE workspace_id=$1 AND provider='github' RETURNING id", [workspaceId]);
    if (result.rows[0]) await client.query("INSERT INTO audit_log(workspace_id,actor_id,action,resource_type,resource_id) VALUES($1,$2,'connector.github.disconnect','integration',$3)", [workspaceId, actorId, result.rows[0].id]);
    return { disconnected: Boolean(result.rows[0]) };
  });
}

export async function githubInbox(workspaceId: string) {
  return inWorkspace(workspaceId, async (client) => {
    const result = await client.query<{ kind: string; external_id: string; title: string; body: string; url: string; state: string; assignee: string | null; source_updated_at: Date | null; repository: string }>(
      `SELECT e.kind,e.external_id,e.title,e.body,e.url,e.state,e.assignee,e.source_updated_at,i.repository
       FROM external_items e JOIN integrations i ON i.id=e.integration_id AND i.workspace_id=e.workspace_id
       WHERE e.workspace_id=$1 AND e.provider='github' AND e.state='open' ORDER BY e.source_updated_at DESC NULLS LAST LIMIT 100`, [workspaceId]);
    return result.rows;
  });
}

export async function githubDigest(workspaceId: string) {
  return inWorkspace(workspaceId, async (client) => {
    const summary = await client.query<{ repository: string; open_prs: string; open_issues: string; updated_prs: string; updated_issues: string; last_synced_at: Date | null }>(
      `SELECT i.repository,
        count(e.id) FILTER(WHERE e.kind='pull_request' AND e.state='open')::text AS open_prs,
        count(e.id) FILTER(WHERE e.kind='issue' AND e.state='open')::text AS open_issues,
        count(e.id) FILTER(WHERE e.kind='pull_request' AND e.source_updated_at>=now()-interval '24 hours')::text AS updated_prs,
        count(e.id) FILTER(WHERE e.kind='issue' AND e.source_updated_at>=now()-interval '24 hours')::text AS updated_issues,
        i.last_synced_at
       FROM integrations i LEFT JOIN external_items e ON e.integration_id=i.id AND e.workspace_id=i.workspace_id
       WHERE i.workspace_id=$1 AND i.provider='github' GROUP BY i.id`, [workspaceId]);
    const row = summary.rows[0];
    return row ? { repository: row.repository, openPullRequests: Number(row.open_prs), openIssues: Number(row.open_issues), updatedPullRequests24h: Number(row.updated_prs), updatedIssues24h: Number(row.updated_issues), lastSyncedAt: row.last_synced_at } : null;
  });
}

export { failure as connectorFailure };
