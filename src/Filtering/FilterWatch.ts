// Follow generals: a filter with the `watch` option adds threads whose OP matches to the
// Thread Watcher, e.g. `/\/hsg\//i;boards:g;type:subject;watch`.
//
// Matches are caught wherever filters already run (board index, catalog, thread page) and,
// for rules that name their boards, by checking those boards' catalogs each time the Thread
// Watcher refreshes, so the next thread of a general is picked up without visiting its board.
// A thread is auto-watched at most once: unwatch it and it stays unwatched.

import Notice from '../classes/Notice';
import { Conf, g } from '../globals/globals';
import ThreadWatcher from '../Monitoring/ThreadWatcher';
import $ from '../platform/$';
import { DAY } from '../platform/helpers';
import Filter from './Filter';

const STORE = 'filterWatched';
// Threads auto-watched within this window are remembered (generals rarely live longer).
const REMEMBER = 30 * DAY;
// A rule spanning more boards than this (e.g. boards:sfw) only matches while browsing.
const MAX_SCAN_BOARDS = 10;

type Seen = Record<string, number>;

var FilterWatch = {
  pending: new Set<string>(),

  key(siteID: string, boardID: string, threadID: number | string) {
    return `${siteID}/${boardID}/${threadID}`;
  },

  // Drops remembered threads older than REMEMBER.
  prune(seen: Seen, now: number): Seen {
    const out: Seen = {};
    for (const key in seen) {
      if (now - seen[key] < REMEMBER) out[key] = seen[key];
    }
    return out;
  },

  // `/g/ - subject` (or the start of the comment), as the Thread Watcher shows it.
  excerpt(boardID: string, threadID: number | string, subject?: string, comment?: string) {
    const text = `/${decodeURIComponent(boardID)}/ - ` + (
      subject?.trim() ||
      comment?.trim().replace(/\n+/g, ' // ') ||
      `No.${threadID}`);
    return text.length > 73 ? `${text.slice(0, 70)}...` : text;
  },

  // Boards (on this site) named by watch rules, for the background catalog check.
  scanBoards(filters: Iterable<any>, siteID: string): string[] {
    const boards = new Set<string>();
    for (const entry of filters) {
      const list = Array.isArray(entry) ? entry : [...entry.values()].flat();
      for (const filter of list) {
        if (!filter.watch || !filter.boards) continue;
        const keys = Object.keys(filter.boards);
        if (keys.length > MAX_SCAN_BOARDS) continue;
        for (const key of keys) {
          const [site, board] = key.split('/');
          if (site === siteID && board !== '*') boards.add(decodeURIComponent(board));
        }
      }
    }
    return [...boards];
  },

  // Watches a thread a watch filter matched, unless it was auto-watched before.
  // `add` does the adding (ThreadWatcher.add for a live thread, addRaw from catalog JSON).
  watch(siteID: string, boardID: string, threadID: number | string, label: string, add: () => void) {
    if (!Conf['Thread Watcher'] || !ThreadWatcher.db || siteID !== g.SITE?.ID) return;
    const key = FilterWatch.key(siteID, boardID, threadID);
    if (FilterWatch.pending.has(key)) return;
    FilterWatch.pending.add(key);
    $.get(STORE, {}, (items: Record<string, Seen>) => {
      const seen = items[STORE] || {};
      if (seen[key]) return;
      const already = ThreadWatcher.isWatchedRaw(boardID, threadID);
      seen[key] = Date.now();
      $.set(STORE, FilterWatch.prune(seen, Date.now()));
      if (already) return; // watched by hand; remembering it keeps a later unwatch sticky
      add();
      new Notice('info', `Watching ${label}`, 8);
    });
  },

  // Called from Filter for a matched OP that's on the page.
  watchThread(thread: any) {
    if (thread.isDead || thread.isArchived) return;
    const boardID = thread.board.ID;
    FilterWatch.watch(g.SITE!.ID, boardID, thread.ID,
      FilterWatch.excerpt(boardID, thread.ID, thread.OP?.info.subject, thread.OP ? Filter.values('comment', thread.OP)[0] : ''),
      () => ThreadWatcher.add(thread));
  },

  // Checks the catalog of every board a watch rule names. Runs with the Thread Watcher's refresh.
  scan() {
    if (!Conf['Thread Watcher'] || !Filter.filters.size) return;
    const site = g.SITE!;
    const siteID = site.ID;
    for (const boardID of FilterWatch.scanBoards(Filter.filters.values(), siteID)) {
      const url = site.urls.catalogJSON?.({siteID, boardID} as any);
      if (!url) continue;
      $.whenModified(url, 'FilterWatch', function(this: XMLHttpRequest) {
        if (this.status !== 200 || !Array.isArray(this.response)) return;
        for (const page of this.response) {
          for (const item of page.threads || []) {
            if (item.archived || item.closed) continue;
            const post = site.Build.parseJSON(item, {siteID, boardID} as any);
            if (!Filter.test(post, false).watch) continue;
            const label = FilterWatch.excerpt(boardID, item.no, post.info.subject, Filter.values('comment', post)[0]);
            const thumbURL = ThreadWatcher.getOPThumbURL({siteID, boardID, postObj: item});
            FilterWatch.watch(siteID, boardID, item.no, label,
              () => ThreadWatcher.addRaw(boardID, item.no, thumbURL ? {excerpt: label, thumbURL} : {excerpt: label}));
          }
        }
      });
    }
  },
};

export default FilterWatch;
