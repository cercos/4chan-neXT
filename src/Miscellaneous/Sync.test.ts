import { beforeEach, describe, expect, it, vi } from 'vitest';

// Storage writes finish later, like the extension bridge: callbacks wait in a
// queue until flush() runs them.
const { pending, setCalls, notices, saves, watcherData } = vi.hoisted(() => ({
  pending: [] as (() => void)[],
  setCalls: [] as Record<string, any>[],
  notices: [] as unknown[],
  saves: [] as { changes: number }[],
  watcherData: {} as Record<string, any>,
}));
const flush = () => { while (pending.length) pending.shift()!(); };

vi.mock('../platform/$', () => ({
  default: {
    set: vi.fn((key: string | Record<string, any>, val?: any, cb?: () => void) => {
      const items = typeof key === 'string' ? { [key]: val } : key;
      const done = typeof key === 'string' ? cb : val;
      setCalls.push(items);
      if (done) pending.push(done);
    }),
    get: vi.fn(),
    delete: vi.fn((_keys: string[], cb?: () => void) => { if (cb) pending.push(cb); }),
    sync: vi.fn(),
    on: vi.fn(),
    el: (tag: string, props: Record<string, any> = {}) => Object.assign(document.createElement(tag), props),
    add: (parent: Element, el: Node | Node[]) => parent.append(...([] as Node[]).concat(el)),
  },
}));
vi.mock('../classes/Notice', () => ({ default: vi.fn(function (this: unknown, ...a: unknown[]) { notices.push(a); }) }));
vi.mock('../platform/CrossOrigin', () => ({ default: { ajaxPromise: vi.fn() } }));
vi.mock('../General/Settings', () => ({ default: {} }));
vi.mock('../globals/globals', () => ({ g: { VERSION: 'test' }, Conf: {} as Record<string, unknown>, d: document }));

vi.mock('../Monitoring/ThreadWatcher', () => ({
  default: {
    enabled: false,
    refresh: vi.fn(),
    fetchStatus: vi.fn(),
    db: {
      data: watcherData,
      setUnsafe: ({ siteID, boardID, threadID, val }: any) => {
        ((watcherData[siteID] ||= { boards: {} }).boards[boardID] ||= {})[threadID] = val;
      },
      save(change: () => void, cb?: () => void) {
        change();
        saves.push({ changes: 1 });
        if (cb) pending.push(cb);
      },
      set: vi.fn(),
      delete: vi.fn(),
    },
  },
}));

const { boardSaves } = vi.hoisted(() => ({ boardSaves: [] as { key: string; data: Record<string, any> }[] }));
vi.mock('../classes/DataBoard', () => ({
  default: class {
    key: string;
    data: Record<string, any> = {};
    constructor(key: string) { this.key = key; }
    save(change: () => void, cb?: () => void) {
      change();
      boardSaves.push({ key: this.key, data: this.data });
      if (cb) pending.push(cb);
    }
  },
}));

import Sync from './Sync';

describe('Sync.apply', () => {
  beforeEach(() => {
    pending.length = 0;
    setCalls.length = 0;
    saves.length = 0;
    notices.length = 0;
    for (const k in watcherData) delete watcherData[k];
    boardSaves.length = 0;
  });

  it('writes synced posts into each list with one save per list, and waits for it', async () => {
    let finished = false;
    const done = Sync.apply({
      set: {}, unset: [], add: {}, remove: [],
      dbSet: { 'yourPosts|4chan.org/g/1/2': true, 'yourPosts|4chan.org/g/1/3': true, 'lastReadPosts|4chan.org/g/1': 3 },
      dbUnset: [],
    }, 'local').then(() => { finished = true; });
    await Promise.resolve();
    expect(finished).toBe(false);
    expect(boardSaves.map((b) => b.key).sort()).toEqual(['lastReadPosts', 'yourPosts']);
    expect(boardSaves.find((b) => b.key === 'yourPosts')!.data['4chan.org'].boards.g[1]).toEqual({ 2: true, 3: true });
    flush();
    await done;
    expect(finished).toBe(true);
    expect(notices).toHaveLength(0);
  });

  const syncPlan = {
    set: { 'Thread Watcher': true, 'Keybinds': false, 'JSON Index': true },
    unset: [],
    add: { '4chan.org/g/1': { t: 5 }, '4chan.org/g/2': { t: 6, x: 'hi' } },
    remove: [],
  };

  it('saves all incoming settings in one write and all watched threads in one save', async () => {
    const done = Sync.apply(syncPlan, 'join');
    flush();
    await done;
    expect(setCalls).toHaveLength(1);
    expect(Object.keys(setCalls[0]).sort()).toEqual(['JSON Index', 'Keybinds', 'Thread Watcher']);
    expect(saves).toHaveLength(1);
    expect(Object.keys(watcherData['4chan.org'].boards.g).sort()).toEqual(['1', '2']);
  });

  it('does not finish, or offer a reload, until storage has the writes', async () => {
    let finished = false;
    const done = Sync.apply(syncPlan, 'join').then(() => { finished = true; });
    await Promise.resolve();
    await Promise.resolve();
    expect(finished).toBe(false);
    expect(notices).toHaveLength(0);
    flush();
    await done;
    expect(finished).toBe(true);
    expect(notices).toHaveLength(1);
  });
});
