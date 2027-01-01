import { inWorkspace } from './db.js';

type ReminderItem = { id?: string; title?: string; dueAt?: string | null; start?: string; reminder?: number; done?: boolean; repeat?: string };
type Candidate = { key: string; title: string; body: string; dueAt: Date; kind: 'task' | 'event' };

function listPayload(value: unknown): ReminderItem[] {
  return Array.isArray(value) ? value.filter((item): item is ReminderItem => Boolean(item) && typeof item === 'object') : [];
}

function localParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date);
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

function localDateKey(date: Date, timeZone: string) {
  const p = localParts(date, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
}

function localDateTime(year: number, month: number, day: number, hour: number, minute: number, timeZone: string) {
  let value = Date.UTC(year, month - 1, day, hour, minute);
  for (let i = 0; i < 3; i += 1) {
    const p = localParts(new Date(value), timeZone);
    const represented = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
    value += Date.UTC(year, month - 1, day, hour, minute) - represented;
  }
  return new Date(value);
}

function eventCandidates(item: ReminderItem, timeZone: string, now: Date): Candidate[] {
  const start = item.start ? new Date(item.start) : null;
  const reminder = Number(item.reminder) || 0;
  if (!item.id || !item.title || !start || !Number.isFinite(start.getTime()) || reminder <= 0) return [];
  const repeat = item.repeat || 'none';
  const startParts = localParts(start, timeZone);
  const nowParts = localParts(now, timeZone);
  const first = new Date(Date.UTC(Number(nowParts.year), Number(nowParts.month) - 1, Number(nowParts.day) - 2));
  const out: Candidate[] = [];
  for (let offset = 0; offset < 5; offset += 1) {
    const day = new Date(first); day.setUTCDate(first.getUTCDate() + offset);
    const year = day.getUTCFullYear(), month = day.getUTCMonth() + 1, date = day.getUTCDate();
    const candidateDay = `${year}-${String(month).padStart(2, '0')}-${String(date).padStart(2, '0')}`;
    const startsDay = `${startParts.year}-${startParts.month}-${startParts.day}`;
    const weekday = day.getUTCDay(), startWeekday = new Date(Date.UTC(Number(startParts.year), Number(startParts.month) - 1, Number(startParts.day))).getUTCDay();
    const matches = candidateDay === startsDay || (repeat === 'daily' && candidateDay >= startsDay)
      || (repeat === 'weekly' && candidateDay >= startsDay && weekday === startWeekday)
      || (repeat === 'monthly' && candidateDay >= startsDay && date === Number(startParts.day));
    if (!matches) continue;
    const occurrence = localDateTime(year, month, date, Number(startParts.hour), Number(startParts.minute), timeZone);
    const fireAt = new Date(occurrence.getTime() - reminder * 60_000);
    if (fireAt <= now && fireAt > new Date(now.getTime() - 2 * 60_000)) {
      out.push({ key: `event:${item.id}:${candidateDay}`, title: item.title, body: 'Calendar event reminder', dueAt: occurrence, kind: 'event' });
    }
  }
  return out;
}

export async function scanWorkspaceReminders(workspaceId: string) {
  const now = new Date();
  return inWorkspace(workspaceId, async (client) => {
    const result = await client.query<{ entity_key: string; payload: unknown }>(
      "SELECT entity_key,payload FROM sync_entities WHERE workspace_id=$1 AND entity_key IN ('mn.tasks','mn.events') AND deleted_at IS NULL", [workspaceId]);
    const timezoneResult = await client.query<{ timezone: string }>('SELECT timezone FROM workspaces WHERE id=$1', [workspaceId]);
    const timeZone = timezoneResult.rows[0]?.timezone || 'Asia/Ho_Chi_Minh';
    const candidates: Candidate[] = [];
    for (const row of result.rows) {
      for (const item of listPayload(row.payload)) {
        const reminder = Number(item.reminder) || 0;
        if (!item.id || !item.title || reminder <= 0) continue;
        if (row.entity_key === 'mn.tasks') {
          const dueAt = item.dueAt ? new Date(item.dueAt) : null;
          if (item.done || !dueAt || !Number.isFinite(dueAt.getTime())) continue;
          const fireAt = new Date(dueAt.getTime() - reminder * 60_000);
          if (fireAt <= now && fireAt > new Date(now.getTime() - 2 * 60_000)) {
            candidates.push({ key: `task:${item.id}:${dueAt.toISOString()}`, title: item.title, body: 'Task deadline reminder', dueAt, kind: 'task' });
          }
        } else candidates.push(...eventCandidates(item, timeZone, now));
      }
    }
    let created = 0;
    for (const item of candidates) {
      const inserted = await client.query(
        `INSERT INTO notifications(workspace_id,kind,title,body,target_url,dedupe_key,scheduled_for)
         VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(workspace_id,dedupe_key) DO NOTHING RETURNING id`,
        [workspaceId, item.kind, item.title.slice(0, 180), item.body, item.kind === 'task' ? '#overview' : '#calendar', item.key, item.dueAt]);
      created += inserted.rowCount ?? 0;
    }
    return { examined: candidates.length, created };
  });
}
