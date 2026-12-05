import { describe, expect, it } from 'vitest';
import {
  compareVersions,
  isVisible,
  parseNewsFeed,
  prune,
  relativeDate,
  seedRead,
  sortForPage,
  unreadCount,
  type NewsFeed,
  type NewsMessage,
} from './NewsLogic';

const NOW = 1_000_000;
const V = '1.2.7.6';

const msg = (o: Partial<NewsMessage> & { id: string }): NewsMessage => ({
  type: 'news',
  title: 't',
  body: '',
  posted: 100,
  ...o,
});

const feed = (messages: NewsMessage[]): NewsFeed => ({ updated: NOW, messages });

const raw = (messages: unknown[], extra: Record<string, unknown> = {}) =>
  JSON.stringify({ version: 1, updated: '2026-12-01T00:00:00Z', messages, ...extra });

const rawMsg = (o: Record<string, unknown> = {}) => ({
  id: 'a',
  type: 'news',
  title: 'Title',
  body: 'Body',
  posted: '2026-11-30T00:00:00Z',
  ...o,
});

describe('parseNewsFeed', () => {
  it('rejects wrong version', () => {
    expect(parseNewsFeed(JSON.stringify({ version: 2, updated: '2026-12-01T00:00:00Z', messages: [] }))).toBeNull();
  });

  it('rejects non-json', () => {
    expect(parseNewsFeed('<html><body>502 Bad Gateway</body></html>')).toBeNull();
  });

  it('rejects missing messages array or bad updated', () => {
    expect(parseNewsFeed(JSON.stringify({ version: 1, updated: '2026-12-01T00:00:00Z' }))).toBeNull();
    expect(parseNewsFeed(JSON.stringify({ version: 1, updated: 'nope', messages: [] }))).toBeNull();
  });

  it('parses a valid message into ms times', () => {
    const f = parseNewsFeed(
      raw([
        rawMsg({
          link: { url: 'https://example.com/x', label: 'Go' },
          edited: '2026-12-01T00:00:00Z',
          expires: '2027-01-01T00:00:00Z',
          belowVersion: '1.2.8',
        }),
      ]),
    )!;
    expect(f.updated).toBe(Date.parse('2026-12-01T00:00:00Z'));
    expect(f.messages[0]).toEqual({
      id: 'a',
      type: 'news',
      title: 'Title',
      body: 'Body',
      link: { url: 'https://example.com/x', label: 'Go' },
      posted: Date.parse('2026-11-30T00:00:00Z'),
      edited: Date.parse('2026-12-01T00:00:00Z'),
      expires: Date.parse('2027-01-01T00:00:00Z'),
      belowVersion: '1.2.8',
    });
  });

  it('drops message with bad type but keeps others', () => {
    const f = parseNewsFeed(raw([rawMsg({ id: 'bad', type: 'spam' }), rawMsg({ id: 'ok' })]))!;
    expect(f.messages.map((m) => m.id)).toEqual(['ok']);
  });

  it('drops http link', () => {
    const f = parseNewsFeed(
      raw([
        rawMsg({ id: 'bad', link: { url: 'http://example.com', label: 'x' } }),
        rawMsg({ id: 'js', link: { url: 'javascript:alert(1)', label: 'x' } }),
        rawMsg({ id: 'ok', link: { url: 'https://example.com', label: 'x' } }),
      ]),
    )!;
    expect(f.messages.map((m) => m.id)).toEqual(['ok']);
  });

  it('drops bad lengths, dates and belowVersion', () => {
    const f = parseNewsFeed(
      raw([
        rawMsg({ id: 't0', title: '' }),
        rawMsg({ id: 't121', title: 'x'.repeat(121) }),
        rawMsg({ id: 'b1001', body: 'x'.repeat(1001) }),
        rawMsg({ id: 'l0', link: { url: 'https://e.com', label: '' } }),
        rawMsg({ id: 'l61', link: { url: 'https://e.com', label: 'x'.repeat(61) } }),
        rawMsg({ id: 'p', posted: 'garbage' }),
        rawMsg({ id: 'e', expires: 'garbage' }),
        rawMsg({ id: 'bv', belowVersion: '1.x' }),
        rawMsg({ id: 'bv5', belowVersion: '1.2.3.4.5' }),
        rawMsg({ id: 'noid', ...{ id: '' } }),
        rawMsg({ id: 'ok', title: 'x'.repeat(120), body: '' }),
      ]),
    )!;
    expect(f.messages.map((m) => m.id)).toEqual(['ok']);
  });

  it('keeps at most 50 messages', () => {
    const many = Array.from({ length: 60 }, (_, i) => rawMsg({ id: 'm' + i }));
    expect(parseNewsFeed(raw(many))!.messages).toHaveLength(50);
  });

  it('renders markup as text', () => {
    const f = parseNewsFeed(raw([rawMsg({ title: '<b>x</b><script>' })]))!;
    expect(f.messages[0].title).toBe('<b>x</b><script>');
  });
});

describe('compareVersions', () => {
  it('orders numerically per segment', () => {
    expect(compareVersions('1.2.7.6', '1.2.8')).toBeLessThan(0);
    expect(compareVersions('1.2.8', '1.2.7.6')).toBeGreaterThan(0);
    expect(compareVersions('1.2.8', '1.2.8.0')).toBe(0);
    expect(compareVersions('1.10', '1.9')).toBeGreaterThan(0);
  });
});

describe('isVisible', () => {
  it('belowVersion hides for newer and equal versions', () => {
    const m = msg({ id: 'a', belowVersion: '1.2.8' });
    expect(isVisible(m, NOW, '1.2.7.6')).toBe(true);
    expect(isVisible(m, NOW, '1.2.8')).toBe(false);
    expect(isVisible(m, NOW, '1.2.9')).toBe(false);
  });

  it('hides expired', () => {
    expect(isVisible(msg({ id: 'a', expires: NOW - 1 }), NOW, V)).toBe(false);
    expect(isVisible(msg({ id: 'a', expires: NOW + 1 }), NOW, V)).toBe(true);
  });
});

describe('unreadCount', () => {
  it('counts visible unread', () => {
    const f = feed([msg({ id: 'a' }), msg({ id: 'b' }), msg({ id: 'c', expires: NOW - 1 }), msg({ id: 'd', belowVersion: '1.0' })]);
    expect(unreadCount(f, ['a'], NOW, V)).toBe(1);
  });
});

describe('seedRead', () => {
  it('excludes urgent', () => {
    const f = feed([msg({ id: 'n' }), msg({ id: 'a', type: 'announcement' }), msg({ id: 'u', type: 'urgent' })]);
    expect(seedRead(f, NOW)).toEqual(['n', 'a']);
  });
});

describe('prune', () => {
  it('drops ids not in feed', () => {
    expect(prune(['a', 'gone', 'b'], feed([msg({ id: 'a' }), msg({ id: 'b' })]))).toEqual(['a', 'b']);
  });
});

describe('sortForPage', () => {
  it('sorts newest first regardless of type', () => {
    const f = feed([
      msg({ id: 'new', posted: 300 }),
      msg({ id: 'u', type: 'urgent', posted: 100 }),
      msg({ id: 'old', posted: 200 }),
      msg({ id: 'hidden', posted: 400, belowVersion: '1.0' }),
      msg({ id: 'expired', posted: 50, expires: NOW - 1 }),
    ]);
    expect(sortForPage(f, NOW, V).map((m) => m.id)).toEqual(['new', 'old', 'u', 'expired']);
  });

  it('does not pin urgent', () => {
    const f = feed([msg({ id: 'u', type: 'urgent', posted: 100, expires: NOW - 1 }), msg({ id: 'n', posted: 200 })]);
    expect(sortForPage(f, NOW, V).map((m) => m.id)).toEqual(['n', 'u']);
  });
});

describe('relativeDate', () => {
  const MIN = 60_000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;
  const now = new Date(2026, 11, 5, 15, 0).getTime();

  it('says just now under a minute', () => {
    expect(relativeDate(now - 30_000, now)).toBe('Just now');
  });

  it('counts minutes and hours', () => {
    expect(relativeDate(now - MIN, now)).toBe('1 minute ago');
    expect(relativeDate(now - 5 * MIN, now)).toBe('5 minutes ago');
    expect(relativeDate(now - HOUR, now)).toBe('1 hour ago');
    expect(relativeDate(now - 3 * HOUR, now)).toBe('3 hours ago');
  });

  it('counts days up to a week', () => {
    expect(relativeDate(now - DAY, now)).toBe('Yesterday');
    expect(relativeDate(now - 3 * DAY, now)).toBe('3 days ago');
    expect(relativeDate(now - 6 * DAY, now)).toBe('6 days ago');
    expect(relativeDate(now - 7 * DAY, now)).toBe('1 week ago');
  });

  it('falls back to the date after a week', () => {
    expect(relativeDate(now - 8 * DAY, now)).toBeNull();
  });

  it('treats future timestamps as just now', () => {
    expect(relativeDate(now + 5 * MIN, now)).toBe('Just now');
  });
});
