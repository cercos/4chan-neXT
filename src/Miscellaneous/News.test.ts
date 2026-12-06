import { beforeEach, describe, expect, it, vi } from 'vitest';

const store: Record<string, any> = {};
const ajax = vi.fn();
const events: string[] = [];

vi.mock('../platform/$', () => ({
  default: {
    get: (key: string, def: any, cb: (v: any) => void) => {
      cb({ [key]: key in store ? store[key] : def });
    },
    set: vi.fn((key: string, val: any, cb?: () => void) => {
      store[key] = val;
      cb?.();
    }),
    sync: vi.fn(),
    event: (name: string) => {
      events.push(name);
      return true;
    },
    on: vi.fn(),
    cb: { checked: vi.fn() },
    el: (tag: string, props: Record<string, any> = {}) => Object.assign(document.createElement(tag), props),
    add: (parent: Element, el: Node | Node[]) => parent.append(...([] as Node[]).concat(el)),
    prepend: (parent: Element, el: Node) => parent.prepend(el),
    rm: (el: Element) => el.remove(),
  },
}));
vi.mock('../General/Header', () => {
  const bar = document.createElement('div');
  const shortcuts = document.createElement('div');
  return {
    default: {
      bar,
      shortcuts,
      addShortcut: (id: string, el: HTMLElement) => {
        const sc = document.createElement('span');
        sc.id = `shortcut-${id}`;
        sc.append(el);
        shortcuts.append(sc);
        return sc;
      },
    },
  };
});
vi.mock('../Icons/icon', () => ({ default: { get: () => '<svg class="icon"></svg>', set: (n: HTMLElement) => { n.innerHTML = '<svg class="icon"></svg>'; } } }));
vi.mock('../platform/CrossOrigin', () => ({ default: { ajaxPromise: (...a: any[]) => ajax(...a) } }));
vi.mock('../main/Main', () => ({ default: { ready: (fn: () => void) => fn() } }));
vi.mock('../globals/globals', () => ({
  g: { VERSION: '1.2.7.6' },
  Conf: {
    'neXT News': true,
    'Show News Icon': true,
  },
  doc: document.documentElement,
}));

import { Conf } from '../globals/globals';
import Header from '../General/Header';
import $ from '../platform/$';
import News, { NEWS_FEED_URL } from './News';

const feedText = (extra: object[] = []) =>
  JSON.stringify({
    version: 1,
    updated: '2026-12-01T00:00:00Z',
    messages: [
      { id: 'a', type: 'news', title: 'A', body: 'b', posted: '2026-11-30T00:00:00Z' },
      { id: 'u', type: 'urgent', title: 'U', body: 'b', posted: '2026-11-30T00:00:00Z' },
      ...extra,
    ],
  });

const resp = (status: number, text: string) => ({ status, response: text });

beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
  ajax.mockReset();
  events.length = 0;
  vi.mocked($.set).mockClear();
  (Conf as any)['neXT News'] = true;
  News.state = { feed: null, read: [], pulsed: [] };
});

describe('News.shouldCheck', () => {
  it('is true at 10 minutes, false before, true on clock change', () => {
    const t = 10_000_000;
    expect(News.shouldCheck(t - 10 * 60 * 1000, t)).toBe(true);
    expect(News.shouldCheck(t - 10 * 60 * 1000 + 1, t)).toBe(false);
    expect(News.shouldCheck(t + 5, t)).toBe(true);
  });
});

describe('News.check', () => {
  it('skips fetch when another tab checked recently', async () => {
    store.newsLastCheck = Date.now() - 1000;
    store.newsFeed = feedText();
    await News.check();
    expect(ajax).not.toHaveBeenCalled();
    expect(News.state.feed?.messages.length).toBe(2);
  });

  it('claims slot before fetching', async () => {
    let claimed = 0;
    ajax.mockImplementation(async () => {
      claimed = store.newsLastCheck;
      return resp(500, '');
    });
    const before = Date.now();
    await News.check();
    expect(claimed).toBeGreaterThanOrEqual(before);
    expect(ajax).toHaveBeenCalledWith(NEWS_FEED_URL, { responseType: 'text', timeout: 10000, headers: { 'Cache-Control': 'no-cache' } });
  });

  it('stores feed and emits NewsUpdated on success', async () => {
    const text = feedText();
    ajax.mockResolvedValue(resp(200, text));
    await News.check();
    expect(store.newsFeed).toBe(text);
    expect(events).toContain('NewsUpdated');
    expect(News.state.feed?.messages.length).toBe(2);
  });

  it('first run seeds read without urgent', async () => {
    ajax.mockResolvedValue(resp(200, feedText()));
    await News.check();
    expect(store.newsRead).toEqual(['a']);
    expect(store.newsSeeded).toBe(true);
  });

  it('does not reseed once seeded and prunes stale ids', async () => {
    store.newsSeeded = true;
    store.newsRead = ['gone', 'u'];
    ajax.mockResolvedValue(resp(200, feedText()));
    await News.check();
    expect(store.newsRead).toEqual(['u']);
  });

  it.each([
    ['status 500', resp(500, feedText())],
    ['status 0', resp(0, '')],
    ['HTML body', resp(200, '<html></html>')],
    ['version 2', resp(200, JSON.stringify({ version: 2, updated: '2026-12-01T00:00:00Z', messages: [] }))],
  ])('keeps last good feed on failure: %s', async (_n, r) => {
    store.newsFeed = 'GOOD';
    ajax.mockResolvedValue(r);
    await News.check();
    expect(store.newsFeed).toBe('GOOD');
    expect(events).not.toContain('NewsUpdated');
  });
});

describe('News.check force', () => {
  it('fetches even when another tab checked recently', async () => {
    store.newsLastCheck = Date.now() - 1000;
    ajax.mockResolvedValue(resp(200, feedText()));
    expect(await News.check(true)).toBe(true);
    expect(ajax).toHaveBeenCalledTimes(1);
    expect(store.newsFeed).toBe(feedText());
  });

  it('skips the browser cache', async () => {
    ajax.mockResolvedValue(resp(200, feedText()));
    await News.check(true);
    expect(ajax.mock.calls[0][1].headers).toEqual({ 'Cache-Control': 'no-cache' });
  });

  it('adds a cache buster only for the test feed', async () => {
    ajax.mockResolvedValue(resp(200, feedText()));
    await News.check(true);
    expect(ajax.mock.calls[0][0]).toBe(NEWS_FEED_URL);
  });

  it('reports failure', async () => {
    ajax.mockResolvedValue(resp(500, ''));
    expect(await News.check(true)).toBe(false);
  });
});

describe('News.init', () => {
  it('does nothing when neXT News is off', () => {
    (Conf as any)['neXT News'] = false;
    News.init();
    expect(ajax).not.toHaveBeenCalled();
    expect($.sync).not.toHaveBeenCalled();
  });

  it('does not throw on garbage storage', async () => {
    store.newsFeed = '{{{';
    store.newsRead = 'x';
    ajax.mockResolvedValue(resp(500, ''));
    expect(() => News.init()).not.toThrow();
    await new Promise((r) => setTimeout(r, 0));
    expect(News.state.feed).toBeNull();
    expect(News.state.read).toEqual([]);
  });
});

describe('News.settingsSection', () => {
  const msg = (id: string, type: string, title: string, posted: string, extra: object = {}) => ({
    id, type, title, body: '', posted: Date.parse(posted), ...extra,
  });
  const render = () => {
    const section = document.createElement('section');
    News.settingsSection(section);
    return section;
  };

  beforeEach(() => {
    (Conf as any)['neXT News'] = true;
  });

  it('entries sorted newest first', () => {
    News.state.feed = { updated: 0, messages: [
      msg('n1', 'news', 'N1', '2026-11-20T00:00:00Z'),
      msg('u1', 'urgent', 'U1', '2026-11-01T00:00:00Z'),
      msg('n2', 'news', 'N2', '2026-11-25T00:00:00Z'),
    ] } as any;
    const ids = [...render().querySelectorAll<HTMLElement>('.xt-news-entry')].map((e) => e.dataset.newsId);
    expect(ids).toEqual(['n2', 'n1', 'u1']);
  });

  it('renders markup as text', () => {
    News.state.feed = { updated: 0, messages: [
      msg('x', 'news', '<i>t</i>', '2026-11-20T00:00:00Z', { body: '<img src=x onerror=alert(1)>' }),
    ] } as any;
    const s = render();
    expect(s.querySelector('img')).toBeNull();
    expect(s.querySelector('i')).toBeNull();
    expect(s.querySelector('.xt-news-body')?.textContent).toBe('<img src=x onerror=alert(1)>');
  });

  it('bare https url becomes link with noopener', () => {
    News.state.feed = { updated: 0, messages: [
      msg('x', 'news', 'T', '2026-11-20T00:00:00Z', { body: 'See https://4chan-next.com/x for more' }),
    ] } as any;
    const a = render().querySelector('.xt-news-body a') as HTMLAnchorElement;
    expect(a.href).toBe('https://4chan-next.com/x');
    expect(a.rel).toBe('noopener noreferrer');
    expect(a.target).toBe('_blank');
    expect(render().querySelector('.xt-news-body')?.textContent).toBe('See https://4chan-next.com/x for more');
  });

  it('http url stays text', () => {
    News.state.feed = { updated: 0, messages: [
      msg('x', 'news', 'T', '2026-11-20T00:00:00Z', { body: 'See http://example.com now' }),
    ] } as any;
    expect(render().querySelector('.xt-news-body a')).toBeNull();
  });

  it('opening marks read', () => {
    News.state.feed = { updated: 0, messages: [
      msg('a', 'news', 'A', '2026-11-20T00:00:00Z'),
      msg('u', 'urgent', 'U', '2026-11-21T00:00:00Z'),
    ] } as any;
    News.state.read = [];
    const s = render();
    expect(s.querySelectorAll('.xt-news-entry.unread').length).toBe(2);
    expect([...store.newsRead].sort()).toEqual(['a', 'u']);
  });

  it('empty state', () => {
    News.state.feed = null;
    expect(render().querySelector('.xt-news-empty')?.textContent).toBe('No news yet.');
  });

});

describe('News header icon', () => {
  const msg = (id: string, type: string) => ({ id, type, title: id, body: '', posted: Date.parse('2026-11-20T00:00:00Z') });
  const shortcut = () => (Header as any).shortcuts.querySelector('#shortcut-news') as HTMLElement | null;

  beforeEach(() => {
    (Header as any).shortcuts.replaceChildren();
    (Conf as any)['Show News Icon'] = true;
    News.pulsed.clear();
    News.state.pulsed = [];
    News.setupIcon();
  });

  it('shows only when there is unread news', () => {
    News.state.feed = { updated: 0, messages: [msg('a', 'news')] } as any;
    News.renderIcon();
    expect(shortcut()!.hidden).toBe(false);
    expect(News.icon!.classList.contains('xt-news-pulse')).toBe(true);
    News.state.read = ['a'];
    News.renderIcon();
    expect(shortcut()!.hidden).toBe(true);
  });

  it('hides when the setting is off', () => {
    News.state.feed = { updated: 0, messages: [msg('a', 'news')] } as any;
    (Conf as any)['Show News Icon'] = false;
    News.renderIcon();
    expect(shortcut()!.hidden).toBe(true);
  });

  it('pulses only for news it has not pulsed for', () => {
    News.state.feed = { updated: 0, messages: [msg('a', 'news')] } as any;
    News.renderIcon();
    News.icon!.classList.remove('xt-news-pulse');
    News.renderIcon();
    expect(News.icon!.classList.contains('xt-news-pulse')).toBe(false);
  });

  it('regular news pulses once across page loads, urgent pulses every load', () => {
    News.state.feed = { updated: 0, messages: [msg('a', 'news'), msg('u', 'urgent')] } as any;
    News.state.read = ['u'];
    News.renderIcon();
    expect(News.icon!.classList.contains('xt-news-pulse')).toBe(true);
    expect(News.state.pulsed).toEqual(['a']);
    News.icon!.classList.remove('xt-news-pulse');
    News.pulsed.clear();
    News.renderIcon();
    expect(News.icon!.classList.contains('xt-news-pulse')).toBe(false);
    News.state.read = [];
    News.pulsed.clear();
    News.renderIcon();
    expect(News.icon!.classList.contains('xt-news-pulse')).toBe(true);
  });

  it('marks urgent', () => {
    News.state.feed = { updated: 0, messages: [msg('u', 'urgent')] } as any;
    News.renderIcon();
    expect(News.icon!.classList.contains('xt-news-urgent')).toBe(true);
  });
});
