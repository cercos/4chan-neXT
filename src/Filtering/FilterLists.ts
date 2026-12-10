import { Conf, d, g } from '../globals/globals';
import $ from '../platform/$';
import CrossOrigin from '../platform/CrossOrigin';
import { HOUR, MINUTE } from '../platform/helpers';
import { parseFilterList, type SubscribedHideRule } from './FilterListFormat';

export const SUBSCRIPTIONS = 'filterListSubscriptions';

const MAX_LISTS = 20;
const UPDATE_INTERVAL = HOUR;
const RETRY_INTERVAL = 30 * MINUTE;

interface Snapshot {
  source: string;
  count: number;
  lastSuccess: number;
  etag?: string;
  lastModified?: string;
}

interface CacheEntry {
  checkedAt: number;
  snapshot?: Snapshot;
  error?: string;
  removed?: true;
}

function listURL(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 2048) return;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.hostname.includes('*') || url.username || url.password) return;
    url.hash = '';
    return url.href;
  } catch {}
}

function subscriptions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const urls = new Set<string>();
  for (const item of value) {
    const url = listURL(item);
    if (url) urls.add(url);
    if (urls.size === MAX_LISTS) break;
  }
  return [...urls];
}

const cacheKey = (url: string) => `filterListCache.${url}`;

function read<T extends Record<string, unknown>>(keys: T): Promise<T> {
  return new Promise((resolve, reject) => {
    const result = $.get(keys, resolve);
    result?.catch?.(reject);
  });
}

function saveSubscriptions(urls: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const result = $.set(SUBSCRIPTIONS, urls, (error?: string) => error ? reject(new Error(error)) : resolve());
    result?.catch?.(reject);
  });
}

function withLock<T>(name: string, task: () => Promise<T>): Promise<T> {
  return navigator.locks?.request(g.NAMESPACE + name, task) ?? task();
}

const pending = new Map<string, Promise<void>>();
const applied = new Map<string, string>();
let checkingStarted = false;

async function readState(urls?: string[]) {
  if (!urls) {
    const items = await read({ [SUBSCRIPTIONS]: [] as string[] });
    urls = subscriptions(items[SUBSCRIPTIONS]);
  }
  if (!urls.length) return [];
  const cache = await read<Record<string, CacheEntry | null>>(Object.fromEntries(urls.map(url => [cacheKey(url), null])));
  return urls.map(url => ({ url, cache: cache[cacheKey(url)] }));
}

async function requestList(url: string, previous?: Snapshot): Promise<Snapshot> {
  const headers: Record<string, string> = {};
  if (previous?.etag) headers['If-None-Match'] = previous.etag;
  if (previous?.lastModified) headers['If-Modified-Since'] = previous.lastModified;
  const response = await CrossOrigin.getTextWithTimeout(url, headers, 15000);
  if (previous && response.status === 304) {
    // A validator can outlive a cache format or parser change. Revalidate the
    // source locally before recording success, or fetch a fresh body once.
    try {
      const { count } = parseFilterList(previous.source);
      return { ...previous, count, lastSuccess: Date.now() };
    } catch {
      return requestList(url);
    }
  }
  if (response.status !== 200 || typeof response.response !== 'string') {
    throw new Error(response.status ? `HTTP ${response.status}` : 'Could not download the list.');
  }
  const source: string = response.response;
  const { count } = parseFilterList(source);
  return {
    source,
    count,
    lastSuccess: Date.now(),
    etag: response.getResponseHeader('ETag') || undefined,
    lastModified: response.getResponseHeader('Last-Modified') || undefined,
  };
}

function requestPermission(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const result = CrossOrigin.permission(resolve,
      () => reject(new Error('Allow access to the list host to update this subscription.')),
      [`https://${new URL(url).hostname}/*`]);
    if (result) result.catch(reject);
  });
}

let settingsWrites = Promise.resolve();
function changeSubscriptions(task: () => Promise<void>): Promise<void> {
  const result = settingsWrites.then(() => withLock('filterListSubscriptions', task));
  settingsWrites = result.catch(() => {});
  return result;
}

const FilterLists = {
  appliedRules: new Map<string, SubscribedHideRule[]>(),

  async load() {
    applied.clear();
    FilterLists.appliedRules.clear();
    for (const { url, cache } of await readState(subscriptions(Conf[SUBSCRIPTIONS]))) {
      const source = cache?.snapshot?.source;
      if (typeof source !== 'string') continue;
      try {
        const { rules } = parseFilterList(source);
        applied.set(url, source);
        for (const [field, fieldRules] of rules) {
          const existing = FilterLists.appliedRules.get(field);
          if (existing) existing.push(...fieldRules);
          else FilterLists.appliedRules.set(field, fieldRules);
        }
      } catch {
        // A cache written by another version may no longer pass validation.
      }
    }
  },

  init() {
    if (subscriptions(Conf[SUBSCRIPTIONS]).length) FilterLists.startChecking();
  },

  startChecking() {
    if (checkingStarted) return;
    if (g.VIEW !== 'index' && g.VIEW !== 'thread' && g.VIEW !== 'catalog') return;
    const check = () => {
      if (!d.hidden && Conf['Filter']) void FilterLists.check().catch(console.error);
    };
    checkingStarted = true;
    $.ready(check);
    setInterval(check, 5 * MINUTE);
    d.addEventListener('visibilitychange', check);
  },

  async check() {
    for (const { url, cache } of await readState()) {
      if (cache && !FilterLists.due(cache)) continue;
      await FilterLists.refresh(url).catch(console.error);
    }
  },

  due(cache: CacheEntry) {
    const elapsed = Date.now() - cache.checkedAt;
    return cache.removed || elapsed < 0 || elapsed >= (cache.error ? RETRY_INTERVAL : UPDATE_INTERVAL);
  },

  refresh(url: string, force = false): Promise<void> {
    const current = pending.get(url);
    if (current) return current;
    const refresh = withLock(cacheKey(url), async () => {
      const key = cacheKey(url);
      const items = await read<Record<string, unknown>>({ [SUBSCRIPTIONS]: [], [key]: null });
      if (!subscriptions(items[SUBSCRIPTIONS]).includes(url) || pending.get(url) !== refresh) return;
      const previous = items[key] as CacheEntry | null;
      if (!force && previous && !FilterLists.due(previous)) return;
      const entry: CacheEntry = { checkedAt: Date.now(), snapshot: previous?.snapshot };
      try {
        entry.snapshot = await requestList(url, entry.snapshot);
      } catch (error) {
        entry.error = (error as Error).message;
      }

      await changeSubscriptions(async () => {
        const latest = await read<Record<string, unknown>>({ [SUBSCRIPTIONS]: [], [key]: null });
        if (!subscriptions(latest[SUBSCRIPTIONS]).includes(url) || pending.get(url) !== refresh) return;
        const cached = latest[key] as CacheEntry | null;
        const removedDuringRefresh = cached?.removed && (!previous?.removed || cached.checkedAt !== previous.checkedAt);
        if (removedDuringRefresh || (cached && cached.checkedAt > entry.checkedAt && cached.checkedAt !== previous?.checkedAt)) return;
        if (entry.error) entry.snapshot = cached?.snapshot;
        await $.setLocal(key, entry);
      });
    }).finally(() => {
      if (pending.get(url) === refresh) pending.delete(url);
    });
    pending.set(url, refresh);
    return refresh;
  },

  async subscribe(input: string) {
    const url = listURL(input.trim());
    if (!url) throw new Error('Enter an HTTPS URL for a specific host.');
    await requestPermission(url);
    await changeSubscriptions(async () => {
      const items = await read({ [SUBSCRIPTIONS]: [] as string[] });
      const urls = subscriptions(items[SUBSCRIPTIONS]);
      if (urls.includes(url)) throw new Error('You already subscribe to this list.');
      if (urls.length >= MAX_LISTS) throw new Error(`You can subscribe to up to ${MAX_LISTS} lists.`);
      await saveSubscriptions([...urls, url]);
    });
    await FilterLists.refresh(url, true);
    FilterLists.startChecking();
  },

  async update(url: string) {
    await requestPermission(url);
    await FilterLists.refresh(url, true);
  },

  async remove(url: string) {
    pending.delete(url);
    await changeSubscriptions(async () => {
      const items = await read({ [SUBSCRIPTIONS]: [] as string[] });
      await saveSubscriptions(subscriptions(items[SUBSCRIPTIONS]).filter(value => value !== url));
      // Keep the removal time so a request from another site cannot restore the old list.
      await $.setLocal(cacheKey(url), { checkedAt: Date.now(), removed: true } satisfies CacheEntry);
    });
  },

  async status() {
    const lists = await readState();
    const saved = lists.filter(({ cache }) => cache?.snapshot);
    return {
      lists,
      changed: saved.length !== applied.size ||
        saved.some(({ url, cache }) => cache?.snapshot?.source !== applied.get(url)),
    };
  },
};

export default FilterLists;
