import { describe, expect, it } from 'vitest';
import {
  applyDb, DB_TOMBSTONE_MS, deriveKeys, emptyState, flattenDb, isLocalKey, localState, merge, newCode, normalizeCode, open,
  parsePayload, plan, prune, seal,
  TOMBSTONE_MS, type LocalSnapshot, type SyncState,
} from './SyncLogic';

const all = () => true;
const snap = (conf: Record<string, unknown>, watch: string[] = []): LocalSnapshot =>
  ({ conf, watch: Object.fromEntries(watch.map((id) => [id, {}])) });

function sync(base: SyncState, local: LocalSnapshot, remote: SyncState, now: number) {
  const mine = localState(base, local, now, all, true);
  const merged = prune(merge(mine, remote), now);
  return { merged, plan: plan(merged, local, all, true) };
}

describe('sync merge', () => {
  it('keeps changes made on different devices to different settings', () => {
    const base: SyncState = { conf: { theme: ['dark', 1], size: [10, 1] }, watch: {} };
    const remote: SyncState = { conf: { theme: ['dark', 1], size: [12, 50] }, watch: {} };
    const { merged, plan: p } = sync(base, snap({ theme: 'light', size: 10 }), remote, 100);
    expect(merged.conf.theme[0]).toBe('light');
    expect(merged.conf.size[0]).toBe(12);
    expect(p.set).toEqual({ size: 12 });
  });

  it('lets the newer change win when both devices change the same setting', () => {
    const base: SyncState = { conf: { theme: ['dark', 1] }, watch: {} };
    const remote: SyncState = { conf: { theme: ['blue', 200] }, watch: {} };
    expect(sync(base, snap({ theme: 'light' }), remote, 100).merged.conf.theme[0]).toBe('blue');
    expect(sync(base, snap({ theme: 'light' }), remote, 300).merged.conf.theme[0]).toBe('light');
  });

  it('spreads a reset to default and later forgets the marker', () => {
    const base: SyncState = { conf: { theme: ['dark', 1] }, watch: {} };
    const { merged } = sync(base, snap({}), base, 100);
    expect(merged.conf.theme).toEqual([null, 100, 1]);
    const other = sync(base, snap({ theme: 'dark' }), merged, 150);
    expect(other.plan.unset).toEqual(['theme']);
    expect(prune(merged, 100 + TOMBSTONE_MS + 1).conf.theme).toBeUndefined();
  });

  it('leaves groups this device does not sync untouched', () => {
    const base: SyncState = { conf: { css: ['a{}', 1], theme: ['dark', 1] }, watch: {} };
    const allowed = (k: string) => k !== 'css';
    const mine = localState(base, snap({ theme: 'dark' }), 100, allowed, true);
    expect(mine.conf.css).toEqual(['a{}', 1]);
    const p = plan(merge(mine, { conf: { css: ['b{}', 50] }, watch: {} }), snap({ theme: 'dark' }), allowed, true);
    expect(p.set).toEqual({});
  });

  it('merges watched threads both ways with removals', () => {
    const base: SyncState = { conf: {}, watch: { 'a/g/1': { t: 1 }, 'a/g/2': { t: 1 } } };
    const remote: SyncState = { conf: {}, watch: { 'a/g/1': { t: 1 }, 'a/g/2': { t: 1 }, 'a/v/9': { t: 60, x: 'new' } } };
    const { merged, plan: p } = sync(base, snap({}, ['a/g/1', 'a/g/3']), remote, 100);
    expect(merged.watch['a/g/2'].d).toBe(1);
    expect(merged.watch['a/g/3'].t).toBe(100);
    expect(p.add).toEqual({ 'a/v/9': { t: 60, x: 'new' } });
    expect(p.remove).toEqual([]);
  });

  it('agrees on ties no matter which side merges', () => {
    const a: SyncState = { conf: { k: ['x', 5] }, watch: {} };
    const b: SyncState = { conf: { k: ['y', 5] }, watch: {} };
    expect(merge(a, b)).toEqual(merge(b, a));
  });

  it('lets the synced copy win when joining, but keeps settings only this device has', () => {
    const remote: SyncState = { conf: { theme: ['blue', 5], gone: [null, 6, 1] }, watch: { 'a/g/1': { t: 5 } } };
    const local = snap({ theme: 'light', gone: 'x', mine: 1 }, ['a/g/2']);
    const mine = localState(emptyState(), local, 100, all, true, all, true);
    const merged = merge(mine, remote);
    const p = plan(merged, local, all, true);
    expect(p.set).toEqual({ theme: 'blue' });
    expect(p.unset).toEqual(['gone']);
    expect(merged.conf.mine[0]).toBe(1);
    expect(Object.keys(merged.watch).sort()).toEqual(['a/g/1', 'a/g/2']);
  });

  it('starts from nothing on a new device', () => {
    const { merged, plan: p } = sync(emptyState(), snap({ mine: 1 }), { conf: { theirs: [2, 5] }, watch: {} }, 100);
    expect(Object.keys(merged.conf).sort()).toEqual(['mine', 'theirs']);
    expect(p.set).toEqual({ theirs: 2 });
  });
});

describe('sync codes and encryption', () => {
  it('makes readable codes and normalizes typing', () => {
    const code = newCode();
    expect(code).toMatch(/^([A-Z2-7]{4}-){7}[A-Z2-7]{4}$/);
    expect(normalizeCode(code.toLowerCase().replace(/-/g, ' '))).toBe(code);
    expect(normalizeCode('too short')).toBeNull();
  });

  it('derives the same keys from the same code and round-trips data', async () => {
    const code = newCode();
    const a = await deriveKeys(code);
    const b = await deriveKeys(normalizeCode(code.toLowerCase())!);
    expect(a.id).toBe(b.id);
    expect(a.id).not.toBe(a.auth);
    expect(a.id).toMatch(/^[0-9a-f]{64}$/);
    const payload = { v: 1, app: 'x', conf: { big: 'z'.repeat(5000) }, watch: {} };
    const sealed = await seal(a.key, payload);
    expect(sealed.length).toBeLessThan(2000);
    expect(await open(b.key, sealed)).toEqual(payload);
    await expect(open((await deriveKeys(newCode())).key, sealed)).rejects.toThrow();
  });

  it('keeps device-only keys out', () => {
    expect(isLocalKey('QR.drafts')).toBe(true);
    expect(isLocalKey('#qr.position')).toBe(true);
    expect(isLocalKey('settings.windowLayout')).toBe(true);
    expect(isLocalKey('Thread Watcher Sort')).toBe(false);
  });
});

describe('per-item db sync (your posts, hidden, read position)', () => {
  const withDb = (db: Record<string, unknown>): LocalSnapshot => ({ conf: {}, watch: {}, db });

  it('flattens post-level and thread-level lists, and writes them back', () => {
    const yours = { '4chan.org': { boards: { g: { 100: { 101: true, 105: true } } }, lastChecked: 5 }, version: 3 };
    const read = { '4chan.org': { boards: { g: { 100: 105 } } } };
    expect(flattenDb('yourPosts', yours)).toEqual({ 'yourPosts|4chan.org/g/100/101': true, 'yourPosts|4chan.org/g/100/105': true });
    expect(flattenDb('lastReadPosts', read)).toEqual({ 'lastReadPosts|4chan.org/g/100': 105 });
    const data: Record<string, any> = {};
    applyDb(data, { 'yourPosts|4chan.org/g/100/101': true, 'hiddenPosterIds|4chan.org/pol/7/ab/c+': { thisPost: true } }, []);
    expect(data['4chan.org'].boards.g[100][101]).toBe(true);
    expect(data['4chan.org'].boards.pol[7]['ab/c+']).toEqual({ thisPost: true });
    applyDb(data, {}, ['yourPosts|4chan.org/g/100/101']);
    expect(data['4chan.org'].boards.g).toBeUndefined();
  });

  it('adds both devices\' posts together instead of one list replacing the other', () => {
    const base: SyncState = { ...emptyState(), db: { 'yourPosts|4chan.org/g/1/2': [true, 1] } };
    const remote: SyncState = { ...emptyState(), db: { 'yourPosts|4chan.org/g/1/2': [true, 1], 'yourPosts|4chan.org/g/1/9': [true, 40] } };
    const local = withDb({ 'yourPosts|4chan.org/g/1/2': true, 'yourPosts|4chan.org/g/5/6': true });
    const { merged, plan: p } = sync(base, local, remote, 50);
    expect(Object.keys(merged.db!).sort()).toEqual(['yourPosts|4chan.org/g/1/2', 'yourPosts|4chan.org/g/1/9', 'yourPosts|4chan.org/g/5/6']);
    expect(p.dbSet).toEqual({ 'yourPosts|4chan.org/g/1/9': true });
    expect(p.dbUnset).toEqual([]);
  });

  it('carries an unhide to the other device', () => {
    const base: SyncState = { ...emptyState(), db: { 'hiddenThreads|4chan.org/g/1': [{ makeStub: true }, 1] } };
    const mine = localState(base, withDb({}), 60, all, true);
    expect(mine.db!['hiddenThreads|4chan.org/g/1']).toEqual([null, 60, 1]);
    const other = plan(merge(mine, base), withDb({ 'hiddenThreads|4chan.org/g/1': { makeStub: true } }), all, true);
    expect(other.dbUnset).toEqual(['hiddenThreads|4chan.org/g/1']);
  });

  it('keeps the furthest read position whichever device synced last', () => {
    const k = 'lastReadPosts|4chan.org/g/1';
    const a: SyncState = { ...emptyState(), db: { [k]: [500, 10] } };
    const b: SyncState = { ...emptyState(), db: { [k]: [300, 90] } };
    expect(merge(a, b).db![k][0]).toBe(500);
    expect(merge(b, a)).toEqual(merge(a, b));
  });

  it('drops dead-thread tombstones after a week, and old payloads without db still load', () => {
    const state: SyncState = { ...emptyState(), db: { 'lastReadPosts|4chan.org/g/1': [null, 0, 1] } };
    expect(prune(state, DB_TOMBSTONE_MS + 1).db).toEqual({});
    expect(parsePayload({ v: 1, app: 'old', conf: {}, watch: {} })!.db).toEqual({});
  });

  it('on join, keeps this device\'s items and deletes nothing', () => {
    const remote: SyncState = { ...emptyState(), db: { 'yourPosts|4chan.org/g/1/9': [true, 40] } };
    const local = withDb({ 'yourPosts|4chan.org/g/5/6': true });
    const mine = localState(emptyState(), local, 100, all, true, all, true, true);
    const p = plan(merge(mine, remote), local, all, true);
    expect(p.dbSet).toEqual({ 'yourPosts|4chan.org/g/1/9': true });
    expect(p.dbUnset).toEqual([]);
  });
});
