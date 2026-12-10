import CrossOrigin from '../platform/CrossOrigin';
import { Conf, d, g } from '../globals/globals';
import $ from '../platform/$';
import Notice from '../classes/Notice';
import Settings from '../General/Settings';
import ThreadWatcher from '../Monitoring/ThreadWatcher';
import DataBoard from '../classes/DataBoard';
import {
  applyDb, DB_KEYS, deriveKeys, emptyState, EXTRA_KEYS, flattenDb, HEARTBEAT_MS, isDbKey, isLocalKey, localState, merge,
  newCode, normalizeCode, open, parsePayload, plan, prune, same, seal, splitDbKey, UNSYNCED_GROUPS,
  type DbName, type LocalSnapshot, type SyncKeys, type SyncPlan, type SyncState,
} from './SyncLogic';

const DEFAULT_SERVER = 'https://sync.4chan-next.com/v1/';
const DEBOUNCE_MS = 5000;
// Read position changes on every scroll; on its own it only needs to catch up now and then.
const READ_DEBOUNCE_MS = 60000;
const DB_NAMES = Object.keys(DB_KEYS) as DbName[];
const SAVE_TIMEOUT_MS = 60000;
const FOCUS_RECHECK_MS = 10 * 60 * 1000;
const WATCH_GROUP = 'Watched Threads';

type Reason = 'local' | 'load' | 'focus' | 'manual' | 'join' | 'create' | 'restore';
interface Status { ok: boolean; at: number; msg: string }
interface RunOptions { adoptGroups?: string[]; overlay?: SyncState }

const getItems = <T extends Record<string, any>>(items: T): Promise<T> => new Promise((resolve) => $.get(items, resolve));
const setItems = (items: Record<string, any>): Promise<void> => new Promise((resolve) => $.set(items, () => resolve()));

async function request(method: 'GET' | 'POST', url: string, body?: unknown): Promise<{ status: number; data: any }> {
  const xhr = await CrossOrigin.ajaxPromise(url, {
    method,
    responseType: 'json',
    timeout: 20000,
    ...(body !== undefined ? { body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain' } } : {}),
  });
  let data: any = xhr.response;
  if (typeof data === 'string') {
    try { data = JSON.parse(data); } catch (e) { data = null; }
  }
  return { status: xhr.status || 0, data };
}

const Sync = {
  state: {
    code: '',
    server: DEFAULT_SERVER,
    groups: {} as Record<string, boolean>,
    keys: null as SyncKeys | null,
    running: false,
    again: false,
    timer: 0 as any,
    timerAt: 0,
    boards: {} as Partial<Record<DbName, DataBoard>>,
    applying: false,
    lastCheck: 0,
    status: null as Status | null,
    folded: false,
    section: null as HTMLElement | null,
    keysByOption: null as Record<string, string[]> | null,
  },

  init() {
    const orig = $.set;
    $.set = function (this: any, ...args: any[]) {
      const r = (orig as any).apply(this, args);
      Sync.noteWrite(args[0]);
      return r;
    } as typeof $.set;
    $.sync('sync.code', (v: unknown) => {
      Sync.state.code = typeof v === 'string' ? v : '';
      Sync.state.keys = null;
      Sync.rerender();
    });
    $.sync('sync.groups', (v: unknown) => { Sync.state.groups = (v as Record<string, boolean>) || {}; Sync.rerender(); });
    $.sync('sync.status', (v: unknown) => { Sync.state.status = (v as Status) || null; Sync.rerender(); });
    $.sync('sync.groupsFolded', (v: unknown) => { if (!!v === Sync.state.folded) return; Sync.state.folded = !!v; Sync.rerender(); });
    $.get({ 'sync.code': '', 'sync.groups': {}, 'sync.server': '', 'sync.status': null, 'sync.groupsFolded': false }, (items: Record<string, any>) => {
      Sync.state.folded = !!items['sync.groupsFolded'];
      Sync.state.code = items['sync.code'] || '';
      Sync.state.groups = items['sync.groups'] || {};
      Sync.state.server = items['sync.server'] || DEFAULT_SERVER;
      Sync.state.status = items['sync.status'];
      if (!Sync.state.code) return;
      setTimeout(() => Sync.run('load'), 3000);
    });
    $.on(d, 'visibilitychange', () => {
      if (d.hidden || !Sync.state.code) return;
      if (Date.now() - Sync.state.lastCheck > FOCUS_RECHECK_MS) Sync.run('focus');
    });
  },

  noteWrite(key: unknown) {
    if (!Sync.state.code || Sync.state.applying) return;
    const keys = typeof key === 'string' ? [key] : key && typeof key === 'object' ? Object.keys(key) : [];
    if (keys.some((k) => k === 'watchedThreads' || (isDbKey(k) && k !== 'lastReadPosts') || !isLocalKey(k))) Sync.schedule();
    else if (keys.includes('lastReadPosts')) Sync.schedule(READ_DEBOUNCE_MS);
  },

  // A pending sync that is due sooner is kept, so a slow read-position change
  // never pushes back a settings change waiting on the short debounce.
  schedule(ms = DEBOUNCE_MS) {
    const at = Date.now() + ms;
    if (Sync.state.timerAt > Date.now() && Sync.state.timerAt <= at && ms !== DEBOUNCE_MS) return;
    clearTimeout(Sync.state.timer);
    Sync.state.timerAt = at;
    Sync.state.timer = setTimeout(() => { Sync.state.timerAt = 0; Sync.run('local'); }, ms);
  },

  board(name: DbName): DataBoard {
    if (!Conf[name]) Conf[name] = {};
    return Sync.state.boards[name] ||= new DataBoard(name, undefined, true);
  },

  groupOf(key: string): string {
    Sync.state.keysByOption ||= Settings.exportOptionKeys();
    return Settings.optionForKey(key, Sync.state.keysByOption);
  },

  groups(): string[] {
    return Settings.exportOptionOrder.filter((name: string) => !UNSYNCED_GROUPS.includes(name));
  },

  groupOn(name: string): boolean {
    return Sync.state.groups[name] !== false;
  },

  confAllowed(key: string): boolean {
    if (isLocalKey(key)) return false;
    const group = Sync.groupOf(key);
    return group !== WATCH_GROUP && !UNSYNCED_GROUPS.includes(group) && Sync.groupOn(group);
  },

  watchOn(): boolean {
    return Sync.groupOn(WATCH_GROUP) && !!ThreadWatcher.db?.data;
  },

  async snapshot(): Promise<LocalSnapshot> {
    const wanted: Record<string, undefined> = {};
    for (const key of [...Object.keys(Conf), ...EXTRA_KEYS]) if (Sync.confAllowed(key)) wanted[key] = undefined;
    const items = await getItems(wanted);
    const conf: Record<string, unknown> = {};
    for (const key in items) if (items[key] !== undefined) conf[key] = items[key];
    const watch: LocalSnapshot['watch'] = {};
    if (Sync.watchOn()) {
      const data = ThreadWatcher.db.data as Record<string, any>;
      for (const siteID in data) {
        const boards = data[siteID]?.boards || {};
        for (const boardID in boards) {
          for (const threadID in boards[boardID]) {
            const t = boards[boardID][threadID];
            if (!t || typeof t !== 'object') continue;
            watch[`${siteID}/${boardID}/${threadID}`] = t.excerpt ? { x: String(t.excerpt).slice(0, 120) } : {};
          }
        }
      }
    }
    const db: Record<string, unknown> = {};
    const raw = await getItems(Object.fromEntries(DB_NAMES.map((n) => [n, null])) as Record<string, any>);
    for (const name of DB_NAMES) Object.assign(db, flattenDb(name, raw[name]));
    return { conf, watch, db };
  },

  // Applies a plan and resolves only once storage has every write. Settings go
  // in one write and watched threads in one save: per-key writes crawl through
  // the extension bridge, and a reload before they land loses them, after which
  // the next sync mistakes the old values for fresh local edits and uploads them.
  async apply(p: SyncPlan, reason: Reason) {
    const changed = Object.keys(p.set).length + p.unset.length;
    const writes: Promise<void>[] = [];
    Sync.state.applying = true;
    try {
      if (Object.keys(p.set).length) {
        for (const [key, value] of Object.entries(p.set)) if (key in Conf) Conf[key] = value;
        writes.push(new Promise((resolve) => $.set({ ...p.set }, () => resolve())));
      }
      if (p.unset.length) $.delete(p.unset);
      const watchChanged = Object.keys(p.add).length + p.remove.length;
      if (watchChanged && ThreadWatcher.db) {
        const added: { siteID: string; boardID: string; threadID: string; data: Record<string, unknown>; force: boolean }[] = [];
        writes.push(new Promise((resolve) => ThreadWatcher.db.save(() => {
          for (const [id, e] of Object.entries(p.add)) {
            const [siteID, boardID, threadID] = Sync.splitID(id);
            ThreadWatcher.db.setUnsafe({ siteID, boardID, threadID, val: { ...(e.x ? { excerpt: e.x } : {}), addedAt: e.t || Date.now() } });
          }
          for (const id of p.remove) {
            const [siteID, boardID, threadID] = Sync.splitID(id);
            const board = ThreadWatcher.db.data[siteID]?.boards[boardID];
            if (board) {
              delete board[threadID];
              if (!Object.keys(board).length) delete ThreadWatcher.db.data[siteID].boards[boardID];
            }
          }
        }, () => resolve())));
        for (const [id, e] of Object.entries(p.add)) {
          const [siteID, boardID, threadID] = Sync.splitID(id);
          added.push({ siteID, boardID, threadID, data: { ...(e.x ? { excerpt: e.x } : {}), addedAt: e.t || Date.now() }, force: true });
        }
        ThreadWatcher.refresh();
        if (ThreadWatcher.enabled) for (const thread of added) ThreadWatcher.fetchStatus(thread);
      }
      // Your posts, hidden posts, read position...: one save per list. DataBoard.save
      // replays the change on top of newer stored data, so nothing written meanwhile is lost.
      const byName: Partial<Record<DbName, { set: Record<string, unknown>; unset: string[] }>> = {};
      const slot = (k: string) => (byName[splitDbKey(k).name as DbName] ||= { set: {}, unset: [] });
      for (const [k, v] of Object.entries(p.dbSet ?? {})) slot(k).set[k] = v;
      for (const k of p.dbUnset ?? []) slot(k).unset.push(k);
      for (const [name, items] of Object.entries(byName) as [DbName, { set: Record<string, unknown>; unset: string[] }][]) {
        if (!isDbKey(name)) continue;
        const db = Sync.board(name);
        writes.push(new Promise((resolve) => db.save(() => applyDb(db.data as Record<string, any>, items.set, items.unset), () => resolve())));
      }
    } finally {
      Sync.state.applying = false;
    }
    if (writes.length) {
      let timer: any;
      const gaveUp = new Promise<'timeout'>((resolve) => { timer = setTimeout(() => resolve('timeout'), SAVE_TIMEOUT_MS); });
      const result = await Promise.race([Promise.all(writes), gaveUp]);
      clearTimeout(timer);
      if (result === 'timeout') throw new Error('Could not save the synced settings on this device. Nothing was uploaded; try Sync now.');
    }
    if (changed && reason !== 'create') {
      const el = $.el('span', { textContent: `Synced ${changed} setting${changed === 1 ? '' : 's'} from your other devices. ` });
      const link = $.el('a', { href: 'javascript:;', textContent: 'Reload to apply' });
      $.on(link, 'click', () => location.reload());
      $.add(el, link);
      new Notice('info', el, 15);
    }
  },

  splitID(id: string): [string, string, string] {
    const parts = id.split('/');
    const threadID = parts.pop()!;
    const boardID = parts.pop()!;
    return [parts.join('/'), boardID, threadID];
  },

  async setStatus(ok: boolean, msg: string) {
    Sync.state.status = { ok, at: Date.now(), msg };
    await setItems({ 'sync.status': Sync.state.status });
    Sync.rerender();
  },

  async run(reason: Reason, opts: RunOptions = {}): Promise<boolean> {
    if (!Sync.state.code) return false;
    if (Sync.state.running) {
      Sync.state.again = true;
      return false;
    }
    Sync.state.running = true;
    clearTimeout(Sync.state.timer);
    Sync.rerender();
    let ok = false;
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const result = await Sync.once(reason, attempt ? {} : opts);
        if (result !== 'conflict') { ok = true; break; }
      }
      if (!ok) await Sync.setStatus(false, 'Another device kept changing things at the same moment. Try again.');
    } catch (err) {
      await Sync.setStatus(false, err instanceof Error ? err.message : String(err));
    } finally {
      Sync.state.running = false;
      Sync.rerender();
      if (Sync.state.again) {
        Sync.state.again = false;
        Sync.schedule();
      }
    }
    return ok;
  },

  async once(reason: Reason, opts: RunOptions): Promise<'ok' | 'conflict'> {
    const keys = Sync.state.keys ||= await deriveKeys(Sync.state.code);
    const url = Sync.state.server + keys.id;
    const stored = await getItems({ 'sync.base': null, 'sync.rev': null, 'sync.pending': false, 'sync.lastPush': 0 } as Record<string, any>);
    const base: SyncState = stored['sync.base'] || emptyState();
    const now = Date.now();
    const local = await Sync.snapshot();
    const watchOn = Sync.watchOn();
    const adoptAll = reason === 'join';
    const adoptGroups = opts.adoptGroups || [];
    const mine = localState(
      base, local, now, (k) => Sync.confAllowed(k), watchOn,
      (k) => adoptAll || adoptGroups.includes(Sync.groupOf(k)),
      adoptAll || adoptGroups.includes(WATCH_GROUP),
      adoptAll,
    );
    if (reason === 'local' && same(mine, base) && !stored['sync.pending']) return 'ok';

    Sync.state.lastCheck = now;
    const have = stored['sync.rev'] && stored['sync.base'] ? `?have=${encodeURIComponent(stored['sync.rev'])}` : '';
    const res = await request('GET', url + have);
    let remote: SyncState | null = null;
    let remoteRev: string | null = null;
    if (res.status === 200 && res.data?.same) {
      remote = base;
      remoteRev = res.data.rev;
    } else if (res.status === 200 && typeof res.data?.data === 'string') {
      const payload = parsePayload(await open(keys.key, res.data.data).catch(() => null));
      if (!payload) throw new Error('Could not read the synced data. Is the sync code right?');
      remote = { conf: payload.conf, watch: payload.watch, db: payload.db };
      remoteRev = res.data.rev;
    } else if (res.status !== 404) {
      throw new Error(res.status ? `Sync server error (${res.status}).` : 'Could not reach the sync server.');
    }
    if (reason === 'join' && !remote) throw new Error('No synced settings were found for that code.');

    let merged = prune(merge(mine, remote || emptyState()), now);
    if (opts.overlay) merged = merge(merged, opts.overlay);
    await Sync.apply(plan(merged, local, (k) => Sync.confAllowed(k), watchOn), reason);
    const needPush = !remote || !same(merged, remote) || now - (stored['sync.lastPush'] || 0) > HEARTBEAT_MS;
    await setItems({ 'sync.base': merged, 'sync.rev': remoteRev, 'sync.pending': needPush });
    if (!needPush) {
      await Sync.setStatus(true, 'Up to date.');
      return 'ok';
    }

    const data = await seal(keys.key, { v: 1, app: g.VERSION, ...merged });
    const put = await request('POST', url, { auth: keys.auth, base: remoteRev, data });
    if (put.status === 409) return 'conflict';
    if (put.status === 403) throw new Error('The server refused this sync code.');
    if (put.status === 413) throw new Error('Too much to sync (over 1 MB). Turn off Custom CSS or Filters here and try again.');
    if (put.status === 429) throw new Error('Too many uploads for now. It will catch up later.');
    if (put.status !== 200 || !put.data?.rev) throw new Error(put.status ? `Sync server error (${put.status}).` : 'Could not reach the sync server.');
    await setItems({ 'sync.rev': put.data.rev, 'sync.pending': false, 'sync.lastPush': now });
    await Sync.setStatus(true, 'Up to date.');
    return 'ok';
  },

  async start(code: string, reason: 'create' | 'join'): Promise<boolean> {
    Sync.state.code = code;
    Sync.state.keys = null;
    await setItems({ 'sync.code': code, 'sync.base': null, 'sync.rev': null, 'sync.pending': false, 'sync.lastPush': 0 });
    const ok = await Sync.run(reason);
    if (!ok && reason === 'join') await Sync.stop(false);
    return ok;
  },

  async stop(deleteFromServer: boolean) {
    if (deleteFromServer && Sync.state.code) {
      const keys = Sync.state.keys ||= await deriveKeys(Sync.state.code);
      const res = await request('POST', `${Sync.state.server}${keys.id}/delete`, { auth: keys.auth });
      if (res.status !== 200) {
        await Sync.setStatus(false, 'Could not delete from the server. Try again.');
        return;
      }
    }
    Sync.state.code = '';
    Sync.state.keys = null;
    $.delete(['sync.code', 'sync.base', 'sync.rev', 'sync.pending', 'sync.lastPush', 'sync.status']);
    Sync.state.status = null;
    Sync.rerender();
  },

  async restorePrevious() {
    const keys = Sync.state.keys ||= await deriveKeys(Sync.state.code);
    const res = await request('GET', `${Sync.state.server}${keys.id}/prev`);
    if (res.status === 404) return Sync.setStatus(false, 'There is no earlier version yet. One is kept once your settings are an hour old.');
    if (res.status !== 200 || typeof res.data?.data !== 'string') return Sync.setStatus(false, 'Could not reach the sync server.');
    const payload = parsePayload(await open(keys.key, res.data.data).catch(() => null));
    if (!payload) return Sync.setStatus(false, 'Could not read the earlier version.');
    const now = Date.now();
    const overlay: SyncState = { conf: {}, watch: {}, db: {} };
    for (const [k, e] of Object.entries(payload.conf)) overlay.conf[k] = [e[0], now, ...(e[2] ? [1 as const] : [])] as SyncState['conf'][string];
    for (const [k, e] of Object.entries(payload.db || {})) overlay.db![k] = [e[0], now, ...(e[2] ? [1 as const] : [])] as SyncState['conf'][string];
    for (const [k, e] of Object.entries(payload.watch)) overlay.watch[k] = { ...e, t: now };
    await Sync.run('restore', { overlay });
  },

  rerender() {
    const section = Sync.state.section;
    if (!section?.isConnected) return;
    section.replaceChildren();
    Sync.render(section);
  },

  toggleFold(details: HTMLDetailsElement, fold: HTMLElement) {
    const opening = !details.open;
    Sync.state.folded = !opening;
    $.set('sync.groupsFolded', !opening);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    (fold as any).xtAnim?.cancel();
    if (reduce || typeof fold.animate !== 'function') { details.open = opening; return; }
    if (opening) details.open = true;
    const full = fold.scrollHeight;
    const from = opening ? 0 : fold.getBoundingClientRect().height;
    const to = opening ? full : 0;
    fold.style.overflow = 'hidden';
    const anim = fold.animate(
      [{ height: `${from}px`, opacity: opening ? 0 : 1 }, { height: `${to}px`, opacity: opening ? 1 : 0 }],
      { duration: 200, easing: 'ease-out' },
    );
    (fold as any).xtAnim = anim;
    anim.onfinish = () => {
      fold.style.overflow = '';
      (fold as any).xtAnim = null;
      if (!opening) details.open = false;
    };
    anim.oncancel = () => { fold.style.overflow = ''; };
  },

  render(section: HTMLElement) {
    Sync.state.section = section;
    const box = $.el('div', { className: 'xt-sync' });
    const p = (text: string, className = '') => $.el('p', { textContent: text, className });
    const button = (text: string, onClick: (btn: HTMLButtonElement) => void) => {
      const btn = $.el('button', { type: 'button', textContent: text }) as HTMLButtonElement;
      $.on(btn, 'click', () => onClick(btn));
      return btn;
    };
    const busy = (btn: HTMLButtonElement, work: () => Promise<unknown>) => {
      btn.disabled = true;
      work().finally(() => { if (btn.isConnected) btn.disabled = false; });
    };

    if (!Sync.state.code) {
      $.add(box, p('Keep your neXT settings, watched threads, your posts, hidden posts and read position the same on all your devices. Everything is encrypted on this device before it is uploaded, so the sync server cannot read it.'));
      const start = $.el('div', { className: 'xt-sync-row' });
      $.add(start, [
        button('Start syncing', (btn) => busy(btn, () => Sync.start(newCode(), 'create'))),
        $.el('span', { className: 'xt-sync-note', textContent: 'Creates a sync code for this device.' }),
      ]);
      const join = $.el('div', { className: 'xt-sync-row' });
      const input = $.el('input', { type: 'text', className: 'xt-sync-input', placeholder: 'XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX', spellcheck: false }) as HTMLInputElement;
      const err = $.el('span', { className: 'xt-sync-error' });
      $.add(join, [
        $.el('span', { textContent: 'Already syncing on another device? Enter its code:' }),
        input,
        button('Join', (btn) => {
          const code = normalizeCode(input.value);
          if (!code) { err.textContent = 'That code is not complete. It has 32 letters and numbers.'; return; }
          err.textContent = '';
          busy(btn, () => Sync.start(code, 'join'));
        }),
        err,
      ]);
      $.add(box, [start, join]);
      if (Sync.state.status && !Sync.state.status.ok) $.add(box, p(Sync.state.status.msg, 'xt-sync-error'));
      $.add(section, box);
      return;
    }

    const status = Sync.state.status;
    const statusText = Sync.state.running ? 'Syncing…'
      : !status ? 'Not synced yet.'
      : `${status.msg} ${status.ok ? `Last synced ${new Date(status.at).toLocaleString()}.` : ''}`.trim();
    const statusRow = $.el('div', { className: 'xt-sync-row xt-sync-status-row' });
    $.add(statusRow, [
      $.el('span', { textContent: statusText, className: status && !status.ok ? 'xt-sync-error' : 'xt-sync-status' }),
      button('Sync now', (btn) => busy(btn, () => Sync.run('manual'))),
    ]);
    $.add(box, statusRow);

    const codeRow = $.el('div', { className: 'xt-sync-row' });
    const code = $.el('code', { className: 'xt-sync-code', textContent: Sync.state.code.slice(0, 4) + '-••••'.repeat(7) });
    $.add(codeRow, [
      $.el('span', { textContent: 'Code:' }),
      code,
      button('Show', (btn) => { code.textContent = Sync.state.code; btn.remove(); }),
      button('Copy', (btn) => {
        navigator.clipboard?.writeText(Sync.state.code).then(() => { btn.textContent = 'Copied'; }, () => { code.textContent = Sync.state.code; });
      }),
    ]);
    $.add(box, [codeRow, p('Keep this code private, like a password. Enter it on your other devices to link them. Nobody can recover it if it is lost.', 'xt-sync-note')]);

    const names = Sync.groups();
    const groupsBox = $.el('details', { className: 'xt-sync-more', open: !Sync.state.folded });
    const summary = $.el('summary', { textContent: `What this device syncs (${names.filter((n) => Sync.groupOn(n)).length} of ${names.length})` });
    const fold = $.el('div', { className: 'xt-sync-fold' }) as HTMLDivElement;
    $.add(groupsBox, [summary, fold]);
    $.on(summary, 'click', (e) => { e.preventDefault(); Sync.toggleFold(groupsBox as HTMLDetailsElement, fold); });
    const groups = $.el('div', { className: 'xt-sync-groups' });
    for (const name of names) {
      const label = $.el('label');
      const box2 = $.el('input', { type: 'checkbox', checked: Sync.groupOn(name) }) as HTMLInputElement;
      $.on(box2, 'change', async () => {
        Sync.state.groups = { ...Sync.state.groups, [name]: box2.checked };
        await setItems({ 'sync.groups': Sync.state.groups });
        Sync.run('manual', box2.checked ? { adoptGroups: [name] } : {});
      });
      $.add(label, [box2, $.tn(` ${name === WATCH_GROUP ? 'Watched Threads (which threads, not read state)' : name}`)]);
      $.add(groups, label);
    }
    $.add(fold, [groups, p('Always synced: your posts (You), hidden threads, posts and IDs, read position, and custom board titles. Never synced: post history, window positions, mobile layout, QR size, drafts, and custom sounds.', 'xt-sync-note')]);
    $.add(box, groupsBox);

    const actions = $.el('div', { className: 'xt-sync-row' });
    $.add(actions, [
      button('Restore previous version', (btn) => {
        if (confirm('Replace your synced settings on every device with the version from before your latest changes?')) busy(btn, () => Sync.restorePrevious());
      }),
      button('Stop syncing', (btn) => {
        if (confirm('Stop syncing on this device? Your settings here stay as they are.')) busy(btn, () => Sync.stop(false));
      }),
      button('Stop and delete from server', (btn) => {
        if (confirm('Delete your synced settings from the server? Other devices using this code will stop syncing. Settings on each device stay as they are.')) busy(btn, () => Sync.stop(true));
      }),
    ]);
    $.add(box, actions);
    $.add(section, box);
  },
};

export default Sync;
