import { describe, expect, it, vi } from 'vitest';

// Same Main stub as Filter.test.ts: the import graph reaches Main, which trips over the
// import cycle outside the rollup bundle.
vi.mock('../main/Main', () => ({
  default: { handleErrors: () => {}, features: [] },
}));

import Filter from './Filter';
import FilterWatch from './FilterWatch';
import { DAY } from '../platform/helpers';

describe('FilterWatch.prune', () => {
  it('keeps recent entries and drops ones older than 30 days', () => {
    const now = 100 * DAY;
    expect(FilterWatch.prune({ a: now - DAY, b: now - 31 * DAY }, now)).toEqual({ a: now - DAY });
  });
});

describe('FilterWatch.excerpt', () => {
  it('uses the subject, then the comment, then the post number', () => {
    expect(FilterWatch.excerpt('g', 1, '/hsg/ - Home Server General', 'x')).toBe('/g/ - /hsg/ - Home Server General');
    expect(FilterWatch.excerpt('g', 1, '', 'first line\n\nsecond')).toBe('/g/ - first line // second');
    expect(FilterWatch.excerpt('g', 123, '', '')).toBe('/g/ - No.123');
  });

  it('shortens long excerpts like the Thread Watcher does', () => {
    const text = FilterWatch.excerpt('g', 1, 'x'.repeat(100));
    expect(text).toHaveLength(73);
    expect(text.endsWith('...')).toBe(true);
  });
});

describe('FilterWatch.scanBoards', () => {
  const rule = (boards: Record<string, true> | false, watch = true) => ({ watch, boards });

  it('collects boards named by watch rules on this site', () => {
    const filters = [
      [rule({ '4chan.org/g': true }), rule({ '4chan.org/vg': true }, false)],
      new Map([['md5', [rule({ '4chan.org/tv': true, 'other.org/a': true })]]]),
    ];
    expect(FilterWatch.scanBoards(filters, '4chan.org').sort()).toEqual(['g', 'tv']);
  });

  it('skips rules without boards, site-wide rules and very wide rules', () => {
    const wide: Record<string, true> = {};
    for (let i = 0; i < 11; i++) wide[`4chan.org/b${i}`] = true;
    const filters = [[rule(false), rule({ '4chan.org/*': true }), rule(wide)]];
    expect(FilterWatch.scanBoards(filters, '4chan.org')).toEqual([]);
  });
});

describe('Filter.test with a watch rule', () => {
  const op = (subject: string, isReply = false) => ({
    isReply, siteID: '4chan.org', boardID: 'g', info: { subject }, files: [], file: null,
  }) as any;

  it('flags matching OPs to watch without hiding them, and ignores replies', () => {
    Filter.filters.clear();
    Filter.filters.set('subject', [{
      regexp: /\/hsg\//i, boards: { '4chan.org/g': true }, excludes: false, mask: 0,
      hide: false, stub: false, watch: true,
    }]);
    const hit = Filter.test(op('/hsg/ - Home Server General'));
    expect(hit.watch).toBe(true);
    expect(hit.hide).toBe(false);
    expect(Filter.test(op('/hsg/ thread', true)).watch).toBe(false);
    expect(Filter.test(op('/sqt/')).watch).toBe(false);
    Filter.filters.clear();
  });
});
