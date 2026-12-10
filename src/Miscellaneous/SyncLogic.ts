export type ConfEntry = [value: unknown, t: number, deleted?: 1];
export interface WatchEntry { t: number; x?: string; d?: 1 }
// db: per-thread / per-post data (your posts, hidden posts, read position...), one
// entry per item keyed `${name}|${site}/${board}/${thread}[/${post}]`, so two devices'
// lists merge item by item instead of one whole list replacing the other.
export interface SyncState { conf: Record<string, ConfEntry>; watch: Record<string, WatchEntry>; db?: Record<string, ConfEntry> }
export interface LocalSnapshot { conf: Record<string, unknown>; watch: Record<string, { x?: string }>; db?: Record<string, unknown> }
export interface SyncPayload extends SyncState { v: 1; app: string }
export interface SyncPlan {
  set: Record<string, unknown>;
  unset: string[];
  add: Record<string, WatchEntry>;
  remove: string[];
  dbSet: Record<string, unknown>;
  dbUnset: string[];
}

export const TOMBSTONE_MS = 30 * 24 * 60 * 60 * 1000;
// Most db deletions are dead threads being cleaned out, so their tombstones go sooner.
export const DB_TOMBSTONE_MS = 7 * 24 * 60 * 60 * 1000;

// DataBoard keys synced item by item, and the level an item lives at.
export const DB_KEYS = {
  yourPosts: 'post',
  hiddenPosts: 'post',
  hiddenPosterIds: 'post',
  hiddenThreads: 'thread',
  lastReadPosts: 'thread',
  customTitles: 'thread',
} as const;
export type DbName = keyof typeof DB_KEYS;
export const isDbKey = (key: string): key is DbName => Object.prototype.hasOwnProperty.call(DB_KEYS, key);
export const HEARTBEAT_MS = 30 * 24 * 60 * 60 * 1000;

export const UNSYNCED_GROUPS = ['History'];

const LOCAL_KEYS = new Set([
  'previousversion', 'boardConfig', 'cooldowns', 'siteProperties', 'archives', 'lastarchivecheck',
  'Thread Watcher Attached', 'Thread Watcher Attach Location', 'Thread Watcher Attach Controls',
  'Thread Watcher Max Height', 'Thread Watcher Max Width',
  'QR Size', 'QR.drafts', 'Mobile Bar Layout', 'Mobile Watcher View', 'Mobile Layout',
  'Comment Preview Float Position', 'Comment Preview Last Mode', 'Previous Index Mode', 'Index Sort',
  'Last Long Reply Thresholds 0', 'Last Long Reply Thresholds 1',
  'PSAseen', 'hiddenPSAList', 'passMessageClosed', 'Invisible Captcha Tip Dismissed',
  'favoriteBoardsSeeded', 'stylingSectionsInitialized',
  'captchaContributorId', 'captchaMineRegistered', 'captchaSentCount', 'captchaServiceKey', 'captchaServiceDomain',
  'soundLibrary', 'boardSounds', 'defaultSoundId', 'sounds', 'beepSource',
  'hiddenThreads', 'hiddenPosts', 'hiddenPosterIds', 'lastReadPosts', 'yourPosts',
  'watchedThreads', 'watcherBackup', 'watcherLastModified', 'customTitles',
]);
const LOCAL_PREFIXES = ['sync.', 'settings.', 'filterListCache.', 'news', 'Dogiri '];

export const EXTRA_KEYS = ['customSiteThemes', 'savedHighlightPalettes', 'easyFilters', 'favoriteBoards', 'selectedArchives'];

export function flattenDb(name: DbName, data: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!data || typeof data !== 'object') return out;
  const perPost = DB_KEYS[name] === 'post';
  for (const [siteID, site] of Object.entries(data as Record<string, any>)) {
    const boards = site?.boards;
    if (!boards || typeof boards !== 'object') continue;
    for (const [boardID, board] of Object.entries(boards as Record<string, any>)) {
      if (!board || typeof board !== 'object') continue;
      for (const [threadID, v] of Object.entries(board as Record<string, any>)) {
        const id = `${name}|${siteID}/${boardID}/${threadID}`;
        if (!perPost) {
          if (v !== undefined && v !== null) out[id] = v;
        } else if (v && typeof v === 'object') {
          for (const [postID, pv] of Object.entries(v)) if (pv !== undefined && pv !== null) out[`${id}/${postID}`] = pv;
        }
      }
    }
  }
  return out;
}

export function splitDbKey(key: string): { name: string; siteID: string; boardID: string; threadID: string; postID?: string } {
  const bar = key.indexOf('|');
  const parts = key.slice(bar + 1).split('/');
  // Poster IDs can contain '/', so everything past the thread is the post key.
  const postID = parts.length > 3 ? parts.slice(3).join('/') : undefined;
  return { name: key.slice(0, bar), siteID: parts[0], boardID: parts[1], threadID: parts[2], ...(postID !== undefined ? { postID } : {}) };
}

// Writes db plan items for one DataBoard into its raw data, in place.
export function applyDb(data: Record<string, any>, set: Record<string, unknown>, unset: string[]) {
  for (const [key, val] of Object.entries(set)) {
    const { siteID, boardID, threadID, postID } = splitDbKey(key);
    const site = data[siteID] ||= { boards: {} };
    const boards = site.boards ||= {};
    const board = boards[boardID] ||= {};
    if (postID === undefined) board[threadID] = val;
    else (board[threadID] && typeof board[threadID] === 'object' ? board[threadID] : (board[threadID] = {}))[postID] = val;
  }
  for (const key of unset) {
    const { siteID, boardID, threadID, postID } = splitDbKey(key);
    const boards = data[siteID]?.boards;
    const board = boards?.[boardID];
    if (!board) continue;
    if (postID === undefined) delete board[threadID];
    else if (board[threadID] && typeof board[threadID] === 'object') {
      delete board[threadID][postID];
      if (!Object.keys(board[threadID]).length) delete board[threadID];
    }
    if (!Object.keys(board).length) delete boards[boardID];
  }
}

export function isLocalKey(key: string): boolean {
  return LOCAL_KEYS.has(key) || key.endsWith('.position') || LOCAL_PREFIXES.some((p) => key.startsWith(p));
}

export function canonical(v: unknown): string {
  if (v === undefined) return 'undefined';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(',')}}`;
}

export const same = (a: unknown, b: unknown) => canonical(a) === canonical(b);

export const emptyState = (): SyncState => ({ conf: {}, watch: {}, db: {} });

export function localState(
  base: SyncState,
  local: LocalSnapshot,
  now: number,
  confAllowed: (key: string) => boolean,
  watchOn: boolean,
  adopt: (key: string) => boolean = () => false,
  adoptWatch = false,
  adoptDb = false,
): SyncState {
  const conf: Record<string, ConfEntry> = {};
  for (const [k, e] of Object.entries(base.conf)) if (!confAllowed(k)) conf[k] = e;
  const keys = new Set([...Object.keys(base.conf).filter(confAllowed), ...Object.keys(local.conf)]);
  for (const k of keys) {
    const has = Object.prototype.hasOwnProperty.call(local.conf, k) && local.conf[k] !== undefined;
    if (adopt(k)) {
      if (has) conf[k] = [local.conf[k], 0];
      continue;
    }
    const b = base.conf[k];
    if (has) conf[k] = b && !b[2] && same(b[0], local.conf[k]) ? b : [local.conf[k], now];
    else if (b) conf[k] = b[2] ? b : [null, now, 1];
  }
  const db = trackDb(base.db || {}, local.db, now, adoptDb);
  if (!watchOn) return { conf, watch: { ...base.watch }, db };
  const watch: Record<string, WatchEntry> = {};
  for (const id of new Set([...Object.keys(base.watch), ...Object.keys(local.watch)])) {
    const l = local.watch[id];
    if (adoptWatch) {
      if (l) watch[id] = { t: 0, ...(l.x ? { x: l.x } : {}) };
      continue;
    }
    const b = base.watch[id];
    if (l) watch[id] = b && !b.d ? { ...b, ...(l.x ? { x: l.x } : {}) } : { t: now, ...(l.x ? { x: l.x } : {}) };
    else if (b) watch[id] = b.d ? b : { t: now, d: 1 };
  }
  return { conf, watch, db };
}

function trackDb(base: Record<string, ConfEntry>, local: Record<string, unknown> | undefined, now: number, adopt: boolean): Record<string, ConfEntry> {
  // No local db snapshot: keep what was synced untouched.
  if (!local) return { ...base };
  const out: Record<string, ConfEntry> = {};
  for (const k of new Set([...Object.keys(base), ...Object.keys(local)])) {
    const has = Object.prototype.hasOwnProperty.call(local, k);
    if (adopt) {
      // Joining: what this device has counts as oldest, and nothing here deletes anything.
      out[k] = has ? [local[k], 0] : base[k];
      continue;
    }
    const b = base[k];
    if (has) out[k] = b && !b[2] && same(b[0], local[k]) ? b : [local[k], now];
    else if (b) out[k] = b[2] ? b : [null, now, 1];
  }
  return out;
}

// Read position only ever moves forward, so two live values keep the furthest one.
function pickDb(k: string, a: ConfEntry | undefined, b: ConfEntry | undefined): ConfEntry {
  if (a && b && !a[2] && !b[2] && k.startsWith('lastReadPosts|') && typeof a[0] === 'number' && typeof b[0] === 'number') {
    return [Math.max(a[0], b[0]), Math.max(a[1], b[1])];
  }
  return pick(a, b, (e) => e[1])!;
}

function pick<T extends ConfEntry | WatchEntry>(a: T | undefined, b: T | undefined, time: (e: T) => number): T | undefined {
  if (!a) return b;
  if (!b) return a;
  if (time(a) !== time(b)) return time(a) > time(b) ? a : b;
  return canonical(a) >= canonical(b) ? a : b;
}

export function merge(a: SyncState, b: SyncState): SyncState {
  const conf: Record<string, ConfEntry> = {};
  for (const k of new Set([...Object.keys(a.conf), ...Object.keys(b.conf)])) {
    conf[k] = pick(a.conf[k], b.conf[k], (e) => e[1])!;
  }
  const watch: Record<string, WatchEntry> = {};
  for (const k of new Set([...Object.keys(a.watch), ...Object.keys(b.watch)])) {
    watch[k] = pick(a.watch[k], b.watch[k], (e) => e.t)!;
  }
  const adb = a.db || {}, bdb = b.db || {};
  const db: Record<string, ConfEntry> = {};
  for (const k of new Set([...Object.keys(adb), ...Object.keys(bdb)])) db[k] = pickDb(k, adb[k], bdb[k]);
  return { conf, watch, db };
}

export function prune(state: SyncState, now: number): SyncState {
  const conf: Record<string, ConfEntry> = {};
  for (const [k, e] of Object.entries(state.conf)) if (!(e[2] && now - e[1] > TOMBSTONE_MS)) conf[k] = e;
  const watch: Record<string, WatchEntry> = {};
  for (const [k, e] of Object.entries(state.watch)) if (!(e.d && now - e.t > TOMBSTONE_MS)) watch[k] = e;
  const db: Record<string, ConfEntry> = {};
  for (const [k, e] of Object.entries(state.db || {})) if (!(e[2] && now - e[1] > DB_TOMBSTONE_MS)) db[k] = e;
  return { conf, watch, db };
}

export function plan(merged: SyncState, local: LocalSnapshot, confAllowed: (key: string) => boolean, watchOn: boolean): SyncPlan {
  const out: SyncPlan = { set: {}, unset: [], add: {}, remove: [], dbSet: {}, dbUnset: [] };
  for (const [k, [v, , del]] of Object.entries(merged.conf)) {
    if (!confAllowed(k)) continue;
    const has = local.conf[k] !== undefined;
    if (del) { if (has) out.unset.push(k); }
    else if (!has || !same(local.conf[k], v)) out.set[k] = v;
  }
  if (watchOn) {
    for (const [id, e] of Object.entries(merged.watch)) {
      if (e.d) { if (local.watch[id]) out.remove.push(id); }
      else if (!local.watch[id]) out.add[id] = e;
    }
  }
  if (local.db) {
    for (const [k, [v, , del]] of Object.entries(merged.db || {})) {
      const has = Object.prototype.hasOwnProperty.call(local.db, k);
      if (del) { if (has) out.dbUnset.push(k); }
      else if (!has || !same(local.db[k], v)) out.dbSet[k] = v;
    }
  }
  return out;
}

export function parsePayload(v: unknown): SyncPayload | null {
  const p = v as SyncPayload | null;
  if (!p || typeof p !== 'object' || p.v !== 1 || typeof p.conf !== 'object' || typeof p.watch !== 'object' || !p.conf || !p.watch) return null;
  if (!p.db || typeof p.db !== 'object') p.db = {};
  return p;
}

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function newCode(bytes: Uint8Array = crypto.getRandomValues(new Uint8Array(20))): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return out.match(/.{1,4}/g)!.join('-');
}

export function normalizeCode(input: string): string | null {
  const raw = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  return raw.length === 32 ? raw.match(/.{1,4}/g)!.join('-') : null;
}

const enc = new TextEncoder();
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export interface SyncKeys { id: string; auth: string; key: CryptoKey }

export async function deriveKeys(code: string): Promise<SyncKeys> {
  const material = await crypto.subtle.importKey('raw', enc.encode(code.replace(/-/g, '')), 'HKDF', false, ['deriveBits', 'deriveKey']);
  const params = (info: string): HkdfParams => ({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('neXT sync v1'), info: enc.encode(info) });
  const id = hex(await crypto.subtle.deriveBits(params('id'), material, 256));
  const auth = hex(await crypto.subtle.deriveBits(params('auth'), material, 256));
  const key = await crypto.subtle.deriveKey(params('key'), material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { id, auth, key };
}

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  writer.write(data as BufferSource).catch(() => {});
  writer.close().catch(() => {});
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

function toB64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromB64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export async function seal(key: CryptoKey, payload: unknown): Promise<string> {
  let body: Uint8Array = enc.encode(JSON.stringify(payload));
  let flag = 0;
  if (typeof CompressionStream !== 'undefined') {
    body = await pipe(body, new CompressionStream('gzip'));
    flag = 1;
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, body as BufferSource));
  const out = new Uint8Array(2 + iv.length + ct.length);
  out.set([1, flag]);
  out.set(iv, 2);
  out.set(ct, 14);
  return toB64(out);
}

export async function open(key: CryptoKey, b64: string): Promise<unknown> {
  const raw = fromB64(b64);
  if (raw[0] !== 1) throw new Error('unknown sync format');
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(2, 14) }, key, raw.subarray(14)));
  const body = raw[1] === 1 ? await pipe(plain, new DecompressionStream('gzip')) : plain;
  return JSON.parse(new TextDecoder().decode(body));
}
