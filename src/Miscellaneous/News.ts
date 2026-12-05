import CrossOrigin from "../platform/CrossOrigin";
import { g, Conf } from "../globals/globals";
import $ from "../platform/$";
import Header from "../General/Header";
import Icon from "../Icons/icon";
import { isVisible, parseNewsFeed, prune, relativeDate, seedRead, sortForPage } from "./NewsLogic";
import type { NewsFeed, NewsMessage } from "./NewsLogic";

export const NEWS_FEED_URL = 'https://news.4chan-next.com/feed.json';

const INTERVAL = 10 * 60 * 1000;

const load = <T>(key: string, def: T): Promise<T> =>
  new Promise((resolve) => $.get(key, def, (items: Record<string, T>) => resolve(items[key])));

const asIds = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

const parseStored = (text: unknown): NewsFeed | null => (typeof text === 'string' && text ? parseNewsFeed(text) : null);

const URL_RE = /https:\/\/[^\s<>"]+/g;

const externalLink = (href: string, text: string) =>
  $.el('a', { href, textContent: text, target: '_blank', rel: 'noopener noreferrer' });

const linkify = (text: string): Node[] => {
  const out: Node[] = [];
  let last = 0;
  for (const match of text.matchAll(URL_RE)) {
    const i = match.index ?? 0;
    if (i > last) out.push(document.createTextNode(text.slice(last, i)));
    out.push(externalLink(match[0], match[0]));
    last = i + match[0].length;
  }
  if (last < text.length) out.push(document.createTextNode(text.slice(last)));
  return out;
};

const TYPE_LABEL = { news: 'News', announcement: 'Update', urgent: 'Urgent' } as const;



const News = {
  state: { feed: null, read: [], pulsed: [] } as { feed: NewsFeed | null; read: string[]; pulsed: string[] },
  icon: null as HTMLAnchorElement | null,
  pulsed: new Set<string>(),
  urgentTimer: 0,

  init() {
    if (!Conf['neXT News']) return;
    $.sync('newsFeed', (v: unknown) => {
      News.state.feed = parseStored(v);
      News.refreshUi();
      $.event('NewsUpdated');
    });
    $.sync('newsRead', (v: unknown) => {
      News.state.read = asIds(v);
      News.refreshUi();
      $.event('NewsUpdated');
    });
    $.sync('newsPulsed', (v: unknown) => {
      News.state.pulsed = asIds(v);
    });
    $.sync('Show News Icon', (v: unknown) => {
      Conf['Show News Icon'] = !!v;
      News.refreshUi();
    });
    News.setupIcon();
    $.on(document, 'visibilitychange', () => {
      if (document.visibilityState === 'visible') News.maybeCheck();
    });
    setInterval(News.maybeCheck, INTERVAL);
    News.loadState().then(() => {
      News.refreshUi();
      $.event('NewsUpdated');
      return News.maybeCheck();
    }).catch(() => {});
  },

  shouldCheck(lastCheck: number, now: number): boolean {
    return lastCheck > now || now - lastCheck >= INTERVAL;
  },

  async loadState() {
    const [feed, read, pulsed] = await Promise.all([
      load<unknown>('newsFeed', ''),
      load<unknown>('newsRead', []),
      load<unknown>('newsPulsed', []),
    ]);
    News.state = { feed: parseStored(feed), read: asIds(read), pulsed: asIds(pulsed) };
  },

  async maybeCheck() {
    try {
      const last = await load<number>('newsLastCheck', 0);
      if (News.shouldCheck(Number(last) || 0, Date.now())) await News.check();
    } catch {}
  },

  isTestFeed(): boolean {
    return NEWS_FEED_URL.includes('feed-test');
  },

  async check(force = false): Promise<boolean> {
    try {
      const now = Date.now();
      const last = Number(await load<number>('newsLastCheck', 0)) || 0;
      if (!force && !News.shouldCheck(last, now)) {
        await News.loadState();
        News.refreshUi();
        $.event('NewsUpdated');
        return false;
      }
      await new Promise<void>((resolve) => $.set('newsLastCheck', now, resolve));
      const url = force && News.isTestFeed() ? `${NEWS_FEED_URL}?t=${now}` : NEWS_FEED_URL;
      const req = await CrossOrigin.ajaxPromise(url, { responseType: 'text', timeout: 10000, headers: { 'Cache-Control': 'no-cache' } });
      if (req.status !== 200) return false;
      const text = String(req.response ?? '');
      const feed = parseNewsFeed(text);
      if (!feed) return false;

      let read = asIds(await load<unknown>('newsRead', []));
      const seeded = (await load<unknown>('newsSeeded', false)) === true;
      if (!seeded) {
        read = Array.from(new Set([...read, ...seedRead(feed, now)]));
        $.set('newsSeeded', true);
      }
      read = prune(read, feed);
      $.set('newsFeed', text);
      $.set('newsRead', read);
      News.state = { ...News.state, feed, read };
      News.refreshUi();
      $.event('NewsUpdated');
      return true;
    } catch {
      return false;
    }
  },

  unreadIds(): string[] {
    const { feed, read } = News.state;
    if (!feed) return [];
    const now = Date.now();
    return feed.messages.filter((m) => isVisible(m, now, g.VERSION) && !read.includes(m.id)).map((m) => m.id);
  },

  unread(): number {
    return News.unreadIds().length;
  },

  markAllRead() {
    const read = Array.from(new Set([...News.state.read, ...News.unreadIds()]));
    if (read.length === News.state.read.length) return;
    News.state.read = read;
    $.set('newsRead', read);
  },

  refreshUi() {
    News.renderIcon();
  },

  setupIcon() {
    const a = $.el('a', { href: 'javascript:;', className: 'xt-news-bell' });
    Icon.set(a, 'bell', 'News');
    $.on(a, 'click', () => {
      News.markAllRead();
      News.refreshUi();
      News.openPage();
    });
    $.on(a, 'animationend', () => a.classList.remove('xt-news-pulse'));
    News.icon = a;
    Header.addShortcut('news', a, 505);
    News.renderIcon();
  },

  renderIcon() {
    const a = News.icon;
    const shortcut = a?.parentElement;
    if (!a || !shortcut) return;
    const ids = Conf['neXT News'] && Conf['Show News Icon'] ? News.unreadIds() : [];
    shortcut.hidden = !ids.length;
    const urgent = !!ids.length && (News.state.feed?.messages || []).some((m) => m.type === 'urgent' && ids.includes(m.id));
    if (urgent && !News.urgentTimer) {
      News.urgentTimer = window.setInterval(() => { if (!document.hidden) News.pulse(); }, 30000);
    } else if (!urgent && News.urgentTimer) {
      clearInterval(News.urgentTimer);
      News.urgentTimer = 0;
    }
    if (!ids.length) return;
    a.classList.toggle('xt-news-urgent', urgent);
    const iconName = urgent ? 'bellSolid' : 'bell';
    if (a.dataset.bell !== iconName) {
      Icon.set(a, iconName, 'News');
      a.dataset.bell = iconName;
    }
    a.title = `${ids.length} unread neXT news`;
    const messages = News.state.feed?.messages || [];
    const isUrgent = (id: string) => messages.some((m) => m.id === id && m.type === 'urgent');
    const newUrgent = ids.filter((id) => isUrgent(id) && !News.pulsed.has(id));
    const done = News.state.pulsed || [];
    const newRegular = ids.filter((id) => !isUrgent(id) && !done.includes(id));
    if (newUrgent.length || newRegular.length) {
      for (const id of newUrgent) News.pulsed.add(id);
      if (newRegular.length) {
        const present = new Set(messages.map((m) => m.id));
        News.state.pulsed = [...done.filter((id) => present.has(id)), ...newRegular];
        $.set('newsPulsed', News.state.pulsed);
      }
      News.pulse();
    }
  },

  pulse() {
    const a = News.icon;
    if (!a) return;
    a.classList.remove('xt-news-pulse');
    void a.offsetWidth;
    a.classList.add('xt-news-pulse');
  },

  openPage() {
    const tab = document.querySelector<HTMLElement>('#fourchanx-settings .tab-news');
    if (tab) tab.click();
    else $.event('OpenSettings', 'News');
  },

  decorateTab(link: HTMLElement) {
    link.querySelector('.xt-news-count')?.remove();
    const n = News.unread();
    if (n > 0) $.add(link, $.el('span', { className: 'xt-news-count', textContent: String(n) }));
  },

  settingsSection(section: HTMLElement) {
    const { feed } = News.state;
    const now = Date.now();
    const list = feed ? sortForPage(feed, now, g.VERSION) : [];
    const nodes: HTMLElement[] = [];
    const listEl = $.el('div', { className: 'xt-news-list' });
    if (!list.length) $.add(listEl, $.el('p', { className: 'xt-news-empty', textContent: 'No news yet.' }));
    for (const m of list) $.add(listEl, News.renderEntry(m, now));
    nodes.push(listEl);
    if (News.isTestFeed()) nodes.push(News.checkNowRow(section));
    $.add(section, nodes);

    News.markAllRead();
    News.refreshUi();
    const tab = (section.closest('#fourchanx-settings') ?? document).querySelector<HTMLElement>('.tab-news');
    if (tab) News.decorateTab(tab);
  },

  checkNowRow(section: HTMLElement): HTMLElement {
    const row = $.el('div', { className: 'xt-news-checknow' });
    const btn = $.el('button', { type: 'button', textContent: 'Check now' });
    const note = $.el('span', { className: 'xt-news-checknote', textContent: 'Testbuild only: fetches the test feed right away.' });
    $.on(btn, 'click', async () => {
      btn.disabled = true;
      note.textContent = 'Checking\u2026';
      const ok = await News.check(true);
      if (!section.isConnected) return;
      section.replaceChildren();
      News.settingsSection(section);
      const fresh = section.querySelector('.xt-news-checknote');
      if (fresh) fresh.textContent = ok ? `Checked at ${new Date().toLocaleTimeString()}.` : 'Check failed. The news server may be down.';
    });
    $.add(row, [btn, note]);
    return row;
  },

  renderEntry(m: NewsMessage, now: number): HTMLElement {
    const expired = m.expires !== undefined && m.expires <= now;
    const unread = !expired && !News.state.read.includes(m.id);
    const entry = $.el('div', { className: `xt-news-entry xt-news-${m.type}${unread ? ' unread' : ''}${expired ? ' expired' : ''}` });
    entry.dataset.newsId = m.id;
    const head = $.el('div', { className: 'xt-news-head' });
    const posted = new Date(m.posted);
    const date = [relativeDate(m.posted, now) ?? posted.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })];
    if (m.edited !== undefined) date.push('edited');
    if (expired) date.push('expired');
    const dateTag = $.el('span', { className: 'xt-news-date', textContent: date.join(' · ') });
    dateTag.title = posted.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' });
    if (m.type !== 'news') $.add(head, $.el('span', { className: 'xt-news-tag', textContent: TYPE_LABEL[m.type] }));
    $.add(head, $.el('span', { className: 'xt-news-title', textContent: m.title }));
    const parts: HTMLElement[] = [dateTag, head];
    if (m.body) {
      const body = $.el('div', { className: 'xt-news-body' });
      $.add(body, linkify(m.body));
      parts.push(body);
    }
    if (m.link) {
      const link = externalLink(m.link.url, `${m.link.label} \u2197`);
      link.className = 'xt-news-link';
      parts.push(link);
    }
    $.add(entry, parts);
    return entry;
  },
};
export default News;
