export type NewsType = 'news' | 'announcement' | 'urgent';

export interface NewsMessage {
  id: string;
  type: NewsType;
  title: string;
  body: string;
  link?: { url: string; label: string };
  posted: number;
  edited?: number;
  expires?: number;
  belowVersion?: string;
}

export interface NewsFeed {
  updated: number;
  messages: NewsMessage[];
}

const TYPES: readonly string[] = ['news', 'announcement', 'urgent'];
const MAX_MESSAGES = 50;
const VERSION_RE = /^\d+(\.\d+){0,3}$/;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const parseTime = (v: unknown): number | null => {
  if (typeof v !== 'string') return null;
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : t;
};

const parseMessage = (r: unknown): NewsMessage | null => {
  if (!isObj(r)) return null;
  const { id, type, title, body, link, posted, edited, expires, belowVersion } = r;
  if (typeof id !== 'string' || !id) return null;
  if (typeof type !== 'string' || !TYPES.includes(type)) return null;
  if (typeof title !== 'string' || title.length < 1 || title.length > 120) return null;
  if (typeof body !== 'string' || body.length > 1000) return null;
  const postedMs = parseTime(posted);
  if (postedMs === null) return null;

  const m: NewsMessage = { id, type: type as NewsType, title, body, posted: postedMs };

  if (link !== undefined) {
    if (!isObj(link) || typeof link.url !== 'string' || typeof link.label !== 'string') return null;
    if (link.label.length < 1 || link.label.length > 60) return null;
    let u: URL;
    try {
      u = new URL(link.url);
    } catch {
      return null;
    }
    if (u.protocol !== 'https:') return null;
    m.link = { url: link.url, label: link.label };
  }
  if (edited !== undefined) {
    const t = parseTime(edited);
    if (t === null) return null;
    m.edited = t;
  }
  if (expires !== undefined) {
    const t = parseTime(expires);
    if (t === null) return null;
    m.expires = t;
  }
  if (belowVersion !== undefined) {
    if (typeof belowVersion !== 'string' || !VERSION_RE.test(belowVersion)) return null;
    m.belowVersion = belowVersion;
  }
  return m;
};

export const parseNewsFeed = (text: string): NewsFeed | null => {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObj(data) || data.version !== 1 || !Array.isArray(data.messages)) return null;
  const updated = parseTime(data.updated);
  if (updated === null) return null;
  const messages: NewsMessage[] = [];
  for (const r of data.messages) {
    const m = parseMessage(r);
    if (m) messages.push(m);
    if (messages.length >= MAX_MESSAGES) break;
  }
  return { updated, messages };
};

export const compareVersions = (a: string, b: string): number => {
  const pa = a.split('.').map((s) => parseInt(s, 10) || 0);
  const pb = b.split('.').map((s) => parseInt(s, 10) || 0);
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
};

const hiddenByVersion = (m: NewsMessage, version: string): boolean =>
  m.belowVersion !== undefined && compareVersions(version, m.belowVersion) >= 0;

const isExpired = (m: NewsMessage, now: number): boolean => m.expires !== undefined && m.expires <= now;

export const isVisible = (m: NewsMessage, now: number, version: string): boolean =>
  !isExpired(m, now) && !hiddenByVersion(m, version);

export const sortForPage = (feed: NewsFeed, _now: number, version: string): NewsMessage[] =>
  feed.messages.filter((m) => !hiddenByVersion(m, version)).sort((a, b) => b.posted - a.posted);

export const unreadCount = (feed: NewsFeed, read: string[], now: number, version: string): number =>
  feed.messages.filter((m) => isVisible(m, now, version) && !read.includes(m.id)).length;

export const seedRead = (feed: NewsFeed, _now: number): string[] =>
  feed.messages.filter((m) => m.type !== 'urgent').map((m) => m.id);

export const prune = (ids: string[], feed: NewsFeed): string[] => {
  const present = new Set(feed.messages.map((m) => m.id));
  return ids.filter((id) => present.has(id));
};

export const relativeDate = (posted: number, now: number): string | null => {
  const mins = Math.floor(Math.max(0, now - posted) / 60_000);
  const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'} ago`;
  if (mins < 1) return 'Just now';
  if (mins < 60) return plural(mins, 'minute');
  const hours = Math.floor(mins / 60);
  if (hours < 24) return plural(hours, 'hour');
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return plural(days, 'day');
  if (days === 7) return '1 week ago';
  return null;
};
