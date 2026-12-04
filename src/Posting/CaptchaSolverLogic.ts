export interface TaskLike { items?: unknown[] }

export function parseAnswer(answer: string, tasks: TaskLike[]): (number | null)[] {
  return tasks.map((task, i) => {
    const ch = answer[i];
    if (ch == null || !/^[0-9]$/.test(ch)) { return null; }
    const n = +ch;
    const count = task?.items?.length ?? 0;
    return n < count ? n : null;
  });
}

export function parseServerConfidence(value: string | null | undefined): number {
  const n = parseFloat(value ?? '');
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
}

export function parseTaskConfidence(value: string | null | undefined, taskCount: number): number[] | null {
  if (!value) { return null; }
  const parts = value.split(',').map(v => parseFloat(v));
  if (parts.length !== taskCount || parts.some(n => !Number.isFinite(n) || n < 0 || n > 1)) { return null; }
  return parts;
}

export function advanceSure(picks: (number | null)[], taskId: number, response: string): {response: string, taskId: number} | null {
  if (response.length !== taskId) { return null; }
  let i = taskId;
  while (i < picks.length && picks[i] != null) { response += picks[i]; i++; }
  return { response, taskId: i };
}

export type SolverNoticeKind = 'warn' | 'limit' | 'timeout' | 'ban' | 'learning';

export interface SolverNotice {
  kind: SolverNoticeKind;
  message: string;
  until: number | null;
}

const NOTICE_KINDS: SolverNoticeKind[] = ['warn', 'limit', 'timeout', 'ban', 'learning'];

export function parseSolverNotice(raw: string | null | undefined, kind: string | null | undefined, until: string | null | undefined): SolverNotice | null {
  if (!raw || !NOTICE_KINDS.includes(kind as SolverNoticeKind)) { return null; }
  let message: string;
  try { message = decodeURIComponent(raw); } catch { message = raw; }
  message = message.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 300);
  if (!message) { return null; }
  const end = parseInt(until ?? '', 10);
  return { kind: kind as SolverNoticeKind, message, until: Number.isFinite(end) && end > 0 ? end * 1000 : null };
}

export function solverNoticeText(notice: SolverNotice, now = Date.now()): string {
  let text = `Cloud solver: ${notice.message}`;
  if (notice.until && notice.until > now) {
    const end = new Date(notice.until);
    const time = end.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    text += notice.until - now > 20 * 3600 * 1000 ? ` (until ${end.toLocaleDateString()} ${time})` : ` (until ${time})`;
  }
  if (notice.kind === 'limit') { text += ' Try again in a minute.'; }
  return text;
}
