import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

vi.mock('../main/Main', () => ({ default: { handleErrors: () => {}, features: [] } }));

import Filter from './Filter';
import PostHiding from './PostHiding';
import Get from '../General/Get';
import Config from '../config/Config';
import { Conf, g } from '../globals/globals';
import $ from '../platform/$';
import CrossOrigin from '../platform/CrossOrigin';
import type Post from '../classes/Post';
import FilterLists, { SUBSCRIPTIONS } from './FilterLists';
import { parseFilterList } from './FilterListFormat';

const FIRST = 'https://example.test/first.txt';
const SECOND = 'https://example.test/second.txt';
const cacheKey = (url: string) => 'filterListCache.' + url;
const FIRST_RULES = '[comment]\n/sale/i;boards:g\n[MD5]\n/check/sum==/\n';
const SECOND_RULES = '[replycount]\n/<10/\n';

function response(status: number, body?: string, etag?: string): XMLHttpRequest {
  return {
    status,
    response: body,
    getResponseHeader: (name: string) => name === 'ETag' && etag || null,
  } as XMLHttpRequest;
}

function matches(comment: string, boardID: string, threadReplies = 10, hash = '') {
  return Filter.test({
    siteID: '4chan.org', boardID, threadReplies,
    info: { comment, subject: '', name: 'Anonymous' },
    files: [{ MD5: hash }],
  } as unknown as Post).hide;
}

describe('subscribed filter lists', () => {
  let store: Record<string, unknown>;
  let fetchList: MockInstance<typeof CrossOrigin.ajaxPromise>;

  beforeEach(() => {
    store = {};
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T08:00:00Z'));
    vi.spyOn($, 'get').mockImplementation((keys, callback) => {
      for (const key of Object.keys(keys)) {
        if (key in store) (keys as Record<string, unknown>)[key] = store[key];
      }
      callback(keys);
    });
    vi.spyOn($, 'set').mockImplementation((key, value, callback) => {
      store[key as string] = value;
      callback?.();
    });
    vi.spyOn($, 'setLocal').mockImplementation(async (key, value) => { store[key] = value; });
    fetchList = vi.spyOn(CrossOrigin, 'ajaxPromise');
    Object.assign(Conf, Config.filter, { comment: '/personal/', Filter: true });
    Object.assign(g, { VIEW: 'index', sites: { '4chan.org': {} } });
  });

  afterEach(() => {
    Filter.filters.clear();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  async function reload() {
    Conf[SUBSCRIPTIONS] = store[SUBSCRIPTIONS];
    await FilterLists.load();
    Filter.filters.clear();
    Filter.init();
  }

  it('schedules no periodic checks without a subscription', () => {
    Conf[SUBSCRIPTIONS] = [];
    const start = vi.spyOn(FilterLists, 'startChecking');
    FilterLists.init();
    expect(start).not.toHaveBeenCalled();
    expect(fetchList).not.toHaveBeenCalled();
  });

  it('replaces an unusable cache even when the server initially reports it unchanged', async () => {
    store[SUBSCRIPTIONS] = [FIRST];
    store[cacheKey(FIRST)] = { snapshot: { source: '[unknown]', etag: '"old"' } };
    fetchList.mockResolvedValueOnce(response(304)).mockResolvedValueOnce(response(200, FIRST_RULES));
    await FilterLists.update(FIRST);
    expect(fetchList).toHaveBeenNthCalledWith(2, FIRST, expect.objectContaining({headers: {}}));
    await reload();
    expect(matches('sale', 'g')).toBe(true);
  });

  it('adds independent sources to the existing matcher and removes stale rules after reload', async () => {
    fetchList.mockResolvedValueOnce(response(200, FIRST_RULES)).mockResolvedValueOnce(response(200, SECOND_RULES));
    await FilterLists.subscribe(FIRST);
    await FilterLists.subscribe(SECOND);
    await reload();

    expect(matches('personal', 'a')).toBe(true);
    expect(matches('Sale', 'g')).toBe(true);
    expect(matches('Sale', 'a')).toBe(false);
    expect(matches('other', 'a', 10, 'check/sum==')).toBe(true);
    expect(matches('other', 'a', 5)).toBe(true);

    fetchList.mockResolvedValueOnce(response(200, '[comment]\n/changed/'));
    await FilterLists.update(FIRST);
    expect((await FilterLists.status()).changed).toBe(true);
    expect(matches('Sale', 'g')).toBe(true);
    await reload();

    expect(matches('Sale', 'g')).toBe(false);
    expect(matches('changed', 'g')).toBe(true);
    expect(matches('personal', 'a')).toBe(true);
    expect(matches('other', 'a', 5)).toBe(true);
  });

  it('uses validators when due and keeps the last good rules after malformed or offline responses', async () => {
    fetchList.mockResolvedValueOnce(response(200, FIRST_RULES, '"version1"'));
    await FilterLists.subscribe(FIRST);
    await reload();

    const dueAt = Date.now() + 60 * 60_000;
    vi.setSystemTime(dueAt - 1);
    await FilterLists.check();
    expect(fetchList).toHaveBeenCalledTimes(1);

    vi.setSystemTime(dueAt);
    fetchList.mockResolvedValueOnce(response(304));
    await FilterLists.check();
    expect(fetchList).toHaveBeenLastCalledWith(FIRST, expect.objectContaining({
      headers: { 'If-None-Match': '"version1"' },
    }));
    expect((await FilterLists.status()).changed).toBe(false);

    fetchList.mockResolvedValueOnce(response(200, '[comment]\n/invalid/;watch'));
    await FilterLists.update(FIRST);
    expect((await FilterLists.status()).lists[0].cache?.error).toContain('Line 2');
    await FilterLists.check();
    expect(fetchList).toHaveBeenCalledTimes(3);

    vi.setSystemTime(Date.now() + 30 * 60000);
    fetchList.mockResolvedValueOnce(response(0));
    await FilterLists.check();
    expect(fetchList).toHaveBeenCalledTimes(4);
    await reload();
    expect(matches('sale', 'g')).toBe(true);
  });

  it('renders a publisher reason as literal text in a matched reply stub', async () => {
    const reason = '<b title="list">weekly / sale</b> & offers';
    fetchList.mockResolvedValueOnce(response(200, '[general]\n/foo/i;type:comment;op:no;stub:yes;reason:' + reason));
    await FilterLists.subscribe(FIRST);
    await reload();

    const root = document.createElement('div');
    const post = {
      isReply: true, siteID: '4chan.org', boardID: 'g', info: { comment: 'FOO' },
      files: [], nodes: { root },
    } as unknown as Post;
    const result = Filter.test(post);
    expect(result).toMatchObject({ hide: true, stub: true, watch: false, noti: false, reasons: [reason] });
    expect(matches('foo', 'g')).toBe(false);

    vi.spyOn(Get, 'allQuotelinksLinkingTo').mockReturnValue([]);
    Object.assign(Conf, { 'Filter Reason': true, Menu: false });
    PostHiding.hide(post, result.stub, false);
    const label = root.querySelector('.stub-reason')!;
    expect(label.textContent).toBe(reason);
    expect(label.childElementCount).toBe(0);
  });

  it('drops a whole invalid cached list during startup while still applying valid lists', async () => {
    store[SUBSCRIPTIONS] = [FIRST, SECOND];
    store[cacheKey(FIRST)] = { snapshot: { source: '[comment]\n/invalid-source/\n[constructor]\n/no/' } };
    store[cacheKey(SECOND)] = { snapshot: { source: SECOND_RULES } };
    await reload();
    expect(matches('invalid-source', 'g')).toBe(false);
    expect(matches('other', 'g', 5)).toBe(true);
    expect(fetchList).not.toHaveBeenCalled();
  });

  it('only requests permission for a concrete HTTPS host', async () => {
    const permission = vi.spyOn(CrossOrigin, 'permission');
    for (const url of ['https://*/list', 'https://*.example.test/list', 'data:text/plain,example']) {
      await expect(FilterLists.subscribe(url)).rejects.toThrow();
    }
    expect(permission).not.toHaveBeenCalled();
    expect(fetchList).not.toHaveBeenCalled();
  });

  it('coalesces requests and discards a response after removing and re-adding the same URL', async () => {
    store[SUBSCRIPTIONS] = [FIRST];
    let finish!: (value: XMLHttpRequest) => void;
    fetchList.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const refresh = FilterLists.refresh(FIRST);
    expect(FilterLists.refresh(FIRST)).toBe(refresh);
    await Promise.resolve();
    await FilterLists.remove(FIRST);
    expect(store[cacheKey(FIRST)]).toEqual({ checkedAt: Date.now(), removed: true });

    fetchList.mockResolvedValueOnce(response(200, '[comment]\n/replacement/'));
    await FilterLists.subscribe(FIRST);
    finish(response(200, FIRST_RULES));
    await refresh;
    await reload();

    expect(matches('sale', 'g')).toBe(false);
    expect(matches('replacement', 'g')).toBe(true);
  });
});

describe('list format', () => {
  it('accepts CRLF, comments, repeated sections and intentionally empty lists', () => {
    const result = parseFilterList('\uFEFF# Example\r\n[comment]\r\n/one/\r\n[comment]\r\n/two/\r\n');
    expect(result.rules.get('comment')?.map(rule => rule.regexp)).toEqual([/one/, /two/]);
    expect(parseFilterList('[comment]\n').count).toBe(0);
  });

  it.each([
    ['[comment]\n/ok/;watch;reason:See /g/', 'Line 2'],
    ['[comment]\n/ok/;reason:hello\u2028next', 'Line 2'],
    ['[comment]\n/ok/;constructor:item', 'Line 2'],
    ['[comment]\n/ok/;stub:yes;stub:no', 'Line 2'],
    ['[comment]\n<example>value</example>', 'Line 2'],
    ['# No section', 'must contain a filter field'],
    ['[unexpected]\n', 'Line 1'],
    ['[replycount]\n/<dogs/', 'Line 2'],
    ['[comment]\n/[/i', 'Line 2'],
    ['[comment]\n/stuff/;highlight', 'Line 2'],
    ['[general]\n/stuff/;type:MD5', 'Line 2'],
  ])('rejects an invalid list %j', (source, error) => {
    expect(() => parseFilterList(source)).toThrow(error);
  });
});
