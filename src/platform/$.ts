// loosely follows the jquery api:
// http://api.jquery.com/

import Notice from "../classes/Notice";
import { c, Conf, d, doc, g } from "../globals/globals";
import { debounce, dict, MINUTE, platform, SECOND } from "./helpers";
import meta from '../../package.json';
import PageContextFunctions from "../PageContext/pageContext";
import {
  BRIDGE_EVENT,
  BRIDGE_HELLO,
  BRIDGE_READY,
  BRIDGE_REQUEST,
  BRIDGE_RESPONSE,
  decodeDetail,
  encodeDetail,
  SYNC_QUOTA_BYTES_PER_ITEM_FALLBACK,
  type BridgeReadyInfo,
} from '../meta/bridgeProtocol';

// The `$` singleton is built by incremental (and conditional, platform-dependent)
// property assignment below. TypeScript cannot infer a stable, complete type from
// that, so we declare the full surface here once and cast the base callable to it.
// Properties are loosely typed (the singleton is depended on by hundreds of call
// sites); precise types are a later phase. Signatures err on the side of permissive
// (genuinely-optional trailing params are `?`, callbacks are loose) so they match
// the many call patterns across the codebase without changing runtime behavior.
interface $Static {
  (selector: string, root?: Element | Document | DocumentFragment): any;
  id(id: string): HTMLElement;
  ready(fc: () => any): void;
  formData(form: any): FormData;
  extend(object: any, properties: any): void;
  hasOwn(obj: any, key: string): boolean;
  getOwn(obj: any, key: string): any;
  ajax(url: string, options?: any): any;
  lastModified: any;
  whenModified(url: string, bucket: any, cb: (...args: any[]) => any, options?: any): any;
  cache(url: string, cb: (...args: any[]) => any, options?: any): any;
  cleanCache(testf: (url: string) => any): void;
  cb: { checked(this: any): any; value(this: any): any };
  asap(test: () => any, cb: (...args: any[]) => any): any;
  onExists(root: any, selector: string, cb: (el: any) => any): void;
  addStyle(css: string, id?: string, test?: string): HTMLStyleElement;
  getCSPNonce(): string;
  addCSP(policy: string): any;
  x(path: string, root?: any): any;
  X(path: string, root?: any): any;
  addClass(el: any, ...classNames: string[]): void;
  rmClass(el: any, ...classNames: string[]): void;
  toggleClass(el: any, className: string): boolean;
  hasClass(el: any, className: string): boolean;
  rm(el: any): void;
  rmAll(root: any): any;
  tn(s: any): Text;
  frag(): DocumentFragment;
  nodes(nodes: any): any;
  add(parent: any, el: any): any;
  prepend(parent: any, el: any): any;
  after(root: any, el: any): any;
  before(root: any, el: any): any;
  replace(root: any, el: any): any;
  el<K extends keyof HTMLElementTagNameMap>(tag: K, properties?: Record<string, any>, properties2?: Record<string, any>): HTMLElementTagNameMap[K];
  el(tag: string, properties?: Record<string, any>, properties2?: Record<string, any>): any;
  on(el: any, events: string, handler: (...args: any[]) => any): void;
  off(el: any, events: string, handler: (...args: any[]) => any): void;
  one(el: any, events: string, handler: (...args: any[]) => any): void;
  event(event: string, detail?: any, root?: EventTarget): boolean;
  modifiedClick(e: any): boolean;
  open(url: string, ...args: any[]): any;
  debounce(wait: number, fn: (...args: any[]) => any): (...args: any[]) => any;
  queueTask(fn: (...args: any[]) => any, ...args: any[]): void;
  eventPageRequest(params: any): Promise<any>;
  hasExtensionAPIs?: boolean;
  bridgeRequest?(msg: Record<string, any>): Promise<{ data?: any; error?: string }>;
  bridgeInfo?: BridgeReadyInfo | null;
  bridgeInvalidated?: boolean;
  bridgeStorageChanged?: (changes: Record<string, any>, area: 'local' | 'sync') => void;
  global(fn: string, data?: Record<string, any>): Promise<any>;
  bytesToString(size: number): string;
  minmax(value: number, min: number, max: number): number;
  hasAudio(video: any): boolean;
  luma(rgb: any): number;
  unescape(text: any): any;
  isImage(url: string): boolean;
  isVideo(url: string): boolean;
  engine: string;
  hasStorage: boolean;
  item(key: string, val: any): any;
  oneItemSugar(fn: (...args: any[]) => any): any;
  syncing: any;
  securityCheck(data: any): any;
  // Assigned later; declared so the singleton's type includes them. Loosely typed
  // where a precise type would cascade; tighten during the strict pass.
  oldValue?: any;
  sync(key: string, cb?: (...args: any[]) => any): any;
  forceSync(key?: string): any;
  crxWorking(): boolean;
  crxWarningShown?: boolean;
  get(key: string | Record<string, any>, value?: any, cb?: (...args: any[]) => any): any;
  set(key: string | Record<string, any>, value?: any, cb?: (...args: any[]) => any): any;
  setLocal(key: string, value: unknown): Promise<void>;
  delete(keys: string | string[], cb?: (...args: any[]) => any): any;
  clear(cb?: (...args: any[]) => any): any;
  syncChannel?: any;
  getValue(key: string, ...args: any[]): any;
  setValue(key: string, val?: any, ...args: any[]): any;
  deleteValue(key: string, ...args: any[]): any;
  listValues(): any[];
  getSync(items: any, cb: (...args: any[]) => any): any;
  cantSync?: boolean;
  cantSet?: boolean;
}

// not chainable
const $ = ((selector, root = document.body) => root.querySelector(selector)) as $Static;

$.id = id => d.getElementById(id) as HTMLElement;

$.ready = function(fc) {
  if (d.readyState !== 'loading') {
    $.queueTask(fc);
    return;
  }
  var cb = function() {
    $.off(d, 'DOMContentLoaded', cb);
    fc();
  };
  $.on(d, 'DOMContentLoaded', cb);
};

$.formData = function(form) {
  if (form instanceof HTMLFormElement) {
    return new FormData(form);
  }
  const fd = new FormData();
  for (var key in form) {
    var val = form[key];
    if (val) {
      if ((typeof val === 'object') && 'newName' in val) {
        fd.append(key, val, val.newName);
      } else {
        fd.append(key, val);
      }
    }
  }
  return fd;
};

$.extend = function(object, properties) {
  for (var key in properties) {
    var val = properties[key];
    object[key] = val;
  }
};

$.hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

$.getOwn = function(obj, key) {
  if (Object.prototype.hasOwnProperty.call(obj, key)) { return obj[key]; } else { return undefined; }
};

$.ajax = (function() {
  let pageXHR = XMLHttpRequest;
  if ((window as any).wrappedJSObject && !(XMLHttpRequest as any).wrappedJSObject) {
    try {
      pageXHR = XPCNativeWrapper((window as any).wrappedJSObject.XMLHttpRequest);
    } catch (e) {}
  }

  return function (url, options={}) {
    if (options.responseType == null) { options.responseType = 'json'; }
    if (!options.type) { options.type = (options.form && 'post') || 'get'; }
    // XXX https://forums.lanik.us/viewtopic.php?f=64&t=24173&p=78310
    url = url.replace(/^((?:https?:)?\/\/(?:\w+\.)?(?:4chan|4channel|4cdn)\.org)\/adv\//, '$1//adv/');
    const {onloadend, timeout, responseType, withCredentials, type, onprogress, form, headers} = options;
    const r = new pageXHR();
    try {
      r.open(type, url, true);
      const object = headers || {};
      for (var key in object) {
        var value = object[key];
        r.setRequestHeader(key, value);
      }
      $.extend(r, {onloadend, timeout, responseType, withCredentials});
      $.extend(r.upload, {onprogress});
      // connection error or content blocker
      $.on(r, 'error', function() { if (!r.status) { c.warn(`${meta.name} failed to load: ${url}`); } });
      r.send(form);
    } catch (err) {
      // XXX Some content blockers in Firefox (e.g. Adblock Plus and NoScript) throw an exception instead of simulating a connection error.
      if ((err as { result?: number }).result !== 0x805e0006) { throw err; }
      r.onloadend = onloadend;
      $.queueTask($.event, 'error',   null, r);
      $.queueTask($.event, 'loadend', null, r);
    }
    return r;
  };
})();

// Status Code 304: Not modified
// With the `If-Modified-Since` header we only receive the HTTP headers and no body for 304 responses.
// This saves a lot of bandwidth and CPU time for both the users and the servers.
$.lastModified = dict();
$.whenModified = function(url, bucket, cb, options={}) {
  let t;
  const {timeout, ajax} = options;
  const headers = dict();
  if ((t = $.lastModified[bucket]?.[url]) != null) {
    headers['If-Modified-Since'] = t;
  }
  const r = (ajax || $.ajax)(url, {
    onloadend() {
      ($.lastModified[bucket] || ($.lastModified[bucket] = dict()))[url] = this.getResponseHeader('Last-Modified');
      return cb.call(this);
    },
    timeout,
    headers
  });
  return r;
};

(function() {
  const reqs = dict();
  $.cache = function(url, cb, options={}) {
    let req: any; // loose: dynamic XHR-like object with .callbacks attached at runtime
    const {ajax} = options;
    if (req = reqs[url]) {
      if (req.callbacks) {
        req.callbacks.push(cb);
      } else {
        $.queueTask(() => cb.call(req, {isCached: true}));
      }
      return req;
    }
    const onloadend = function(this: XMLHttpRequest & { callbacks?: any[] }) {
      if (!this.status) {
        delete reqs[url];
      }
      for (cb of this.callbacks!) {
        (cb => $.queueTask(() => cb.call(this, {isCached: false})))(cb);
      }
      return delete this.callbacks;
    };
    req = (ajax || $.ajax)(url, {onloadend});
    req.callbacks = [cb];
    return reqs[url] = req;
  };
  return $.cleanCache = function(testf) {
    for (var url in reqs) {
      if (testf(url)) {
        delete reqs[url];
      }
    }
  };
})();

$.cb = {
  checked(this: HTMLInputElement) {
    if ($.hasOwn(Conf, this.name)) {
      $.set(this.name, this.checked);
      return Conf[this.name] = this.checked;
    }
  },
  value(this: HTMLInputElement | HTMLTextAreaElement) {
    if ($.hasOwn(Conf, this.name)) {
      $.set(this.name, this.value.trim());
      return Conf[this.name] = this.value;
    }
  }
};

$.asap = function(test, cb) {
  if (test()) {
    return cb();
  } else {
    return setTimeout($.asap, 25, test, cb);
  }
};

$.onExists = function(root, selector, cb) {
  let el;
  if (el = $(selector, root)) {
    cb(el);
    return;
  }
  var observer = new MutationObserver(function() {
    if (el = $(selector, root)) {
      observer.disconnect();
      cb(el);
    }
  });
  observer.observe(root, {childList: true, subtree: true});
};

$.addStyle = function(css, id, test='head') {
  const style = $.el('style',
    {textContent: css});
  if (id != null) { style.id = id; }
  $.onExists(doc, test, () => $.add(d.head, style));
  return style;
};

// A per-session nonce so the extension's own injected scripts can run under the
// restrictive CSP added by the "Enforce JS whitelist" feature. Generated once and
// cached, so $.addCSP and $.global always agree on the value regardless of call order.
let cspNonce: string | null = null;
$.getCSPNonce = function() {
  if (cspNonce == null) {
    const bytes = new Uint8Array(16);
    (self.crypto || window.crypto).getRandomValues(bytes);
    cspNonce = btoa(String.fromCharCode(...bytes));
  }
  return cspNonce;
};

$.addCSP = function(policy) {
  const meta = $.el('meta', {
    httpEquiv: 'Content-Security-Policy',
    content:   policy
  }
  );
  if (d.head) {
    $.add(d.head, meta);
    return $.rm(meta);
  } else {
    const head = $.add((doc || d), $.el('head'));
    $.add(head, meta);
    return $.rm(head);
  }
};

$.x = function(path, root) {
  if (!root) { root = d.body; }
  // XPathResult.ANY_UNORDERED_NODE_TYPE === 8
  return d.evaluate(path, root, null, 8, null).singleNodeValue;
};

$.X = function(path, root) {
  if (!root) { root = d.body; }
  // XPathResult.ORDERED_NODE_SNAPSHOT_TYPE === 7
  return d.evaluate(path, root, null, 7, null);
};

$.addClass = function(el, ...classNames) {
  el.classList.add(...classNames);
};

$.rmClass = function(el, ...classNames) {
  el.classList.remove(...classNames);
};

$.toggleClass = (el, className) => el.classList.toggle(className);

$.hasClass = (el, className) => el.classList.contains(className);

$.rm = el => el?.remove();

$.rmAll = root => root.textContent = null;

$.tn = s => d.createTextNode(s);

$.frag = () => d.createDocumentFragment();

$.nodes = function(nodes) {
  if (!(nodes instanceof Array)) {
    return nodes;
  }
  const frag = $.frag();
  for (var node of nodes) {
    frag.appendChild(node);
  }
  return frag;
};

$.add = (parent, el) => parent.appendChild($.nodes(el));

$.prepend = (parent, el) => parent.insertBefore($.nodes(el), parent.firstChild);

$.after = (root, el) => root.parentNode.insertBefore($.nodes(el), root.nextSibling);

$.before = (root, el) => root.parentNode.insertBefore($.nodes(el), root);

$.replace = (root, el) => root.parentNode.replaceChild($.nodes(el), root);

$.el = function <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  properties?: Record<string, any>,
  properties2?: Record<string, any>
): HTMLElementTagNameMap[K] {
  const el = d.createElement(tag);
  if (properties) $.extend(el, properties);
  if (properties2) $.extend(el, properties2);
  return el;
};

$.on = function (el: EventTarget, events: string, handler: (event: Event) => void) {
  for (var event of events.split(' ')) {
    el.addEventListener(event, handler, false);
  }
};

$.off = function(el, events, handler) {
  for (var event of events.split(' ')) {
    el.removeEventListener(event, handler, false);
  }
};

// Many legacy UI controls are anchors with `href="javascript:;"` plus a click
// listener. Under 4chan's strict CSP, letting that inert URL navigate still logs
// a violation after the listener runs. Block only no-op JS URLs; real site links
// such as `javascript:quote(...)` are intentionally left alone.
d.addEventListener('click', function(e) {
  const anchor = (e.target as Element | null)?.closest?.('a[href]');
  const href = anchor?.getAttribute('href') || '';
  const control = (e.target as Element | null)?.closest?.('input, select, textarea, label');
  if (control && anchor?.contains(control)) return;
  if (/^javascript:\s*;?\s*$/i.test(href)) {
    e.preventDefault();
  }
}, true);

$.one = function(el, events, handler) {
  var cb = function(this: EventTarget, e: Event) {
    $.off(el, events, cb);
    return handler.call(this, e);
  };
  return $.on(el, events, cb);
};

$.event = function(event, detail, root: EventTarget = d) {
  if (!globalThis.chrome?.extension) {
    if ((detail != null) && (typeof cloneInto === 'function')) {
      detail = cloneInto(detail, d.defaultView);
    }
  }
  return root.dispatchEvent(new CustomEvent(event, {bubbles: true, cancelable: true, detail}));
};

if (platform === 'userscript') {
  // XXX Make $.event work in Pale Moon with GM 3.x (no cloneInto function).
  (function() {
    if (!/PaleMoon\//.test(navigator.userAgent) || (+GM_info?.version?.split('.')[0] < 2) || (typeof cloneInto !== 'undefined')) { return; }

    try {
      return new CustomEvent('x', {detail: {}});
    } catch (err) {
      const unsafeConstructors: Record<string, any> = {
        Object: (unsafeWindow as any).Object,
        Array:  (unsafeWindow as any).Array
      };
      var clone = function(obj: any) { // loose: recursively clones arbitrary structured-clone data
        let constructor;
        if ((obj != null) && (typeof obj === 'object') && (constructor = unsafeConstructors[obj.constructor.name])) {
          const obj2 = new constructor();
          for (var key in obj) { var val = obj[key]; obj2[key] = clone(val); }
          return obj2;
        } else {
          return obj;
        }
      };
      return $.event = (event, detail, root=d) => root.dispatchEvent(new CustomEvent(event, {bubbles: true, cancelable: true, detail: clone(detail)}));
    }
  })();
}

$.modifiedClick = e => e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || (e.button !== 0);

if (!globalThis.chrome?.extension) {
  $.open =
    (typeof GM !== 'undefined' && GM?.openInTab != null) ?
      GM.openInTab
    : (typeof GM_openInTab !== 'undefined' && GM_openInTab !== null) ?
      GM_openInTab
    :
      url => window.open(url, '_blank');
} else {
  $.open =
    url => window.open(url, '_blank');
}

$.debounce = function(wait, fn) {
  let lastCall = 0;
  let timeout: ReturnType<typeof setTimeout> | null = null;
  let that: any = null;
  let args: IArguments | null = null;
  const exec = function() {
    lastCall = Date.now();
    return fn.apply(that, args as any);
  };
  return function(this: any) {
    args = arguments;
    that = this;
    if (lastCall < (Date.now() - wait)) {
      return exec();
    }
    // stop current reset
    if (timeout !== null) clearTimeout(timeout);
    // after wait, let next invocation execute immediately
    return timeout = setTimeout(exec, wait);
  };
};

$.queueTask = (function() {
  const taskQueue: IArguments[] = [];
  const execTask = function() {
    const task = taskQueue.shift();
    if (!task) return;
    const [func, ...args] = Array.from(task) as [(...args: any[]) => any, ...any[]];
    func(...args);
  };
  return function() {
    taskQueue.push(arguments);
    // setTimeout is throttled in background tabs on firefox
    Promise.resolve().then(execTask);
  };
})() as (fn: (fn: any) => any, ...args: any[]) => void;

if (platform === 'crx') {
  $.hasExtensionAPIs = typeof chrome !== 'undefined' && !!chrome.storage?.onChanged;

  if ($.hasExtensionAPIs) {
    const callbacks = new Map<number, ((...args: any[]) => any)>();

    chrome.runtime.onMessage.addListener(({ id, data }) => {
      callbacks.get(id)?.(data);
      callbacks.delete(id);
    });

    $.eventPageRequest = (params) => new Promise(resolve => {
      chrome.runtime.sendMessage(params, id => { callbacks.set(id, resolve); });
    });
  } else {
    // MV3 MAIN world: no chrome APIs here. Talk to the isolated-world bridge
    // (src/meta/bridge.ts) over CustomEvents. Requests are queued until the
    // bridge announces itself, since content script order across worlds is
    // not guaranteed at document_start.
    const pending = new Map<number, (res: { data?: any; error?: string }) => void>();
    let requestID = 0;
    let sendQueue: (() => void)[] | null = [];
    $.bridgeInfo = null;
    $.bridgeInvalidated = false;

    document.addEventListener(BRIDGE_READY, ev => {
      try { $.bridgeInfo = decodeDetail(ev); } catch (error) { return; }
      const queued = sendQueue;
      sendQueue = null;
      if (queued) { for (const send of queued) send(); }
    });

    document.addEventListener(BRIDGE_RESPONSE, ev => {
      let res;
      try { res = decodeDetail(ev); } catch (error) { return; }
      const cb = pending.get(res.id);
      if (!cb) return;
      pending.delete(res.id);
      cb(res);
    });

    document.addEventListener(BRIDGE_EVENT, ev => {
      let event;
      try { event = decodeDetail(ev); } catch (error) { return; }
      if (event.kind === 'invalidated') {
        $.bridgeInvalidated = true;
      } else if (event.kind === 'storageChanged') {
        $.bridgeStorageChanged?.(event.changes, event.area);
      }
    });

    $.bridgeRequest = msg => new Promise(resolve => {
      const id = requestID++;
      pending.set(id, resolve);
      const send = () => document.dispatchEvent(
        new CustomEvent(BRIDGE_REQUEST, { detail: encodeDetail({ ...msg, id }) })
      );
      if (sendQueue) { sendQueue.push(send); } else { send(); }
    });

    document.dispatchEvent(new CustomEvent(BRIDGE_HELLO));

    $.eventPageRequest = params =>
      $.bridgeRequest!({ type: 'message', params }).then(({ data }) => data);
  }
}

/**
 * Runs a function on the page instead of the user script or extension context.
 * @param fn The name of the function in pageContext.ts. It must be defined there to run in a manifest V3 context.
 * @param data Data to pass to the function. Will be passed as `this`.
 * @returns A promise with the data object, which might be mutated by the function. If you're not using that, you can
 * still await it to make sure the function is done.
 */
$.global = async function(fn: string, data?: Record<string, string>) {
  if (platform === 'crx' && !$.hasExtensionAPIs) {
    try {
      (PageContextFunctions[fn as keyof typeof PageContextFunctions] as (data?: any) => void)(data);
    } catch (error) {
      console.error(error);
    }
    return data;
  }
  if (platform === 'crx' && chrome.runtime.getManifest().manifest_version === 3) {
    return $.eventPageRequest({ type: 'runInPageContext', fn, data });
  } else {
    if (doc) {
      const script = $.el('script',
        {textContent: `(${PageContextFunctions[fn as keyof typeof PageContextFunctions]})(document.currentScript.dataset);`});
      // Allow this script through the extension's own whitelist CSP (no-op if no CSP is set).
      script.nonce = $.getCSPNonce();
      if (data) { $.extend(script.dataset, data); }
      $.add((d.head || doc), script);
      $.rm(script);
      return script.dataset;
    } else {
    // XXX dwb
      try {
        (PageContextFunctions[fn as keyof typeof PageContextFunctions] as (data?: any) => void)(data);
      } catch (error) {
        console.error(error);
      }
      return data;
    }
  }
};

$.bytesToString = function(size) {
  let unit = 0; // Bytes
  while (size >= 1024) {
    size /= 1024;
    unit++;
  }
  // Remove trailing 0s.
  size =
    unit > 1 ?
      // Keep the size as a float if the size is greater than 2^20 B.
      // Round to hundredth.
      Math.round(size * 100) / 100
    :
      // Round to an integer otherwise.
      Math.round(size);
  return `${size} ${['B', 'KB', 'MB', 'GB'][unit]}`;
};

$.minmax = (value, min, max) => value < min ?
  min
:
  value > max ?
    max
  :
    value;

$.hasAudio = video =>
  video.mozHasAudio || !!video.webkitAudioDecodedByteCount ||
  video.nextElementSibling?.tagName === 'AUDIO'; // sound posts

$.luma = rgb => (rgb[0] * 0.299) + (rgb[1] * 0.587) + (rgb[2] * 0.114);

$.unescape = function(text) {
  if (text == null) { return text; }
  return text.replace(/<[^>]*>/g, '').replace(/&(amp|#039|quot|lt|gt|#44);/g, (c: string) => ({'&amp;': '&', '&#039;': "'", '&quot;': '"', '&lt;': '<', '&gt;': '>', '&#44;': ','} as Record<string, string>)[c]);
};

$.isImage = url => /\.(jpe?g|jfif|png|gif|bmp|webp|avif|jxl)$/i.test(url);
$.isVideo = url => /\.(webm|mp4|ogv)$/i.test(url);

$.engine = (function() {
  if (/Edge\//.test(navigator.userAgent)) { return 'edge'; }
  if (/Chrome\//.test(navigator.userAgent)) { return 'blink'; }
  if (/WebKit\//.test(navigator.userAgent)) { return 'webkit'; }
  if (/Gecko\/|Goanna/.test(navigator.userAgent)) { return 'gecko'; } // Goanna = Pale Moon 26+
  return 'unknown';
})();

$.hasStorage = (function() {
  try {
    if (localStorage.getItem(g.NAMESPACE + 'hasStorage') === 'true') { return true; }
    localStorage.setItem(g.NAMESPACE + 'hasStorage', 'true');
    return localStorage.getItem(g.NAMESPACE + 'hasStorage') === 'true';
  } catch (error) {
    return false;
  }
})();

$.item = function(key, val) {
  const item = dict();
  item[key] = val;
  return item;
};

$.oneItemSugar = fn => (function(key, val, cb) {
  if (typeof key === 'string') {
    return fn($.item(key, val), cb);
  } else {
    return fn(key, val);
  }
}) as (
  ((key: string, value: any, callback?: (() => void)) => void) &
  ((values: Record<string, any>, callback?: (() => void)) => void)
);

$.syncing = dict();

$.securityCheck = function(data) {
  if (location.protocol !== 'https:') {
    return delete data['Redirect to HTTPS'];
  }
};

if (platform === 'crx') {
  // https://developer.chrome.com/extensions/storage.html
  $.oldValue = {
    local: dict(),
    sync:  dict()
  };

  type StorageGetCb = (result: Record<string, any>, err?: string) => void;
  type StorageDoneCb = (err?: string) => void;

  let ext: {
    quotaItem(): number;
    get(area: 'local' | 'sync', keys: string[] | null, cb: StorageGetCb): void;
    set(area: 'local' | 'sync', data: Record<string, any>, cb: StorageDoneCb): void;
    remove(area: 'local' | 'sync', keys: string[]): void;
    clear(area: 'local' | 'sync', cb: StorageDoneCb): void;
    onChanged(listener: (changes: Record<string, any>, area: 'local' | 'sync') => void): void;
    working(): boolean;
  };

  if ($.hasExtensionAPIs) {
    ext = {
      quotaItem: () => chrome.storage.sync.QUOTA_BYTES_PER_ITEM,
      get: (area, keys, cb) =>
        chrome.storage[area].get(keys, result => cb(result, chrome.runtime.lastError?.message)),
      set: (area, data, cb) =>
        chrome.storage[area].set(data, () => cb(chrome.runtime.lastError?.message)),
      remove: (area, keys) => chrome.storage[area].remove(keys),
      clear: (area, cb) =>
        chrome.storage[area].clear(() => cb(chrome.runtime.lastError?.message)),
      onChanged: listener =>
        chrome.storage.onChanged.addListener((changes, area) =>
          listener(changes, area as 'local' | 'sync')),
      working: () => {
        try {
          return !!chrome.runtime.getManifest();
        } catch (error) {
          return false;
        }
      },
    };
  } else {
    ext = {
      quotaItem: () => $.bridgeInfo?.quotaBytesPerItem ?? SYNC_QUOTA_BYTES_PER_ITEM_FALLBACK,
      get: (area, keys, cb) =>
        $.bridgeRequest!({ type: 'storageGet', area, keys })
          .then(({ data, error }) => cb(data ?? dict(), error)),
      set: (area, data, cb) =>
        $.bridgeRequest!({ type: 'storageSet', area, data }).then(({ error }) => cb(error)),
      remove: (area, keys) => { $.bridgeRequest!({ type: 'storageRemove', area, keys }); },
      clear: (area, cb) =>
        $.bridgeRequest!({ type: 'storageClear', area }).then(({ error }) => cb(error)),
      onChanged: listener => { $.bridgeStorageChanged = listener; },
      working: () => !$.bridgeInvalidated,
    };
  }

  $.setLocal = (key, value) => new Promise((resolve, reject) => {
    ext.set('local', $.item(key, value), error => error ? reject(new Error(error)) : resolve());
  });

  ext.onChanged(function(changes, area) {
    for (var key in changes) {
      var oldValue = $.oldValue.local[key] ?? $.oldValue.sync[key];
      $.oldValue[area][key] = dict.clone(changes[key].newValue);
      var newValue = $.oldValue.local[key] ?? $.oldValue.sync[key];
      var cb = $.syncing[key];
      if (cb && (JSON.stringify(newValue) !== JSON.stringify(oldValue))) {
        cb(newValue, key);
      }
    }
  });
  $.sync = (key, cb) => $.syncing[key] = cb;
  $.forceSync = function() {  };

  $.crxWorking = function() {
    if (ext.working()) {
      return true;
    }
    if (!$.crxWarningShown) {
      const msg = $.el('div',
        {innerHTML: `${meta.name} seems to have been updated. You will need to <a href="javascript:;">reload</a> the page.`});
      $.on($('a', msg), 'click', () => location.reload());
      new Notice('warning', msg);
      $.crxWarningShown = true;
    }
    return false;
  };

  $.get = $.oneItemSugar(function(data, cb) {
    if (!$.crxWorking()) { return; }
    const results: any = {};
    const get = function(area: 'local' | 'sync') {
      let keys: string[] | null = Object.keys(data);
      // XXX slow performance in Firefox
      if (($.engine === 'gecko') && (area === 'sync') && (keys.length > 3)) {
        keys = null;
      }
      return ext.get(area, keys, function(result: Record<string, any>, err?: string) {
        let key;
        result = dict.clone(result);
        if (err) {
          c.error(err);
        }
        if (keys === null) {
          const result2 = dict();
          for (key in result) { var val = result[key]; if ($.hasOwn(data, key)) { result2[key] = val; } }
          result = result2;
        }
        for (key in data) {
          $.oldValue[area][key] = result[key];
        }
        results[area] = result;
        if (results.local && results.sync) {
          $.extend(data, results.sync);
          $.extend(data, results.local);
          return cb(data);
        }
      });
    };
    get('local');
    return get('sync');
  });

  (function() {
    const items = {
      local: dict(),
      sync:  dict()
    };

    const exceedsQuota = (key: string, value: any) => // bytes in UTF-8
    unescape(encodeURIComponent(JSON.stringify(key))).length + unescape(encodeURIComponent(JSON.stringify(value))).length > ext.quotaItem();

    $.delete = function(keys) {
      if (!$.crxWorking()) { return; }
      if (typeof keys === 'string') {
        keys = [keys];
      }
      for (var key of keys) {
        delete items.local[key];
        delete items.sync[key];
      }
      ext.remove('local', keys);
      return ext.remove('sync', keys);
    };

    const timeout: Record<string, number> = {};
    var setArea = function(area: 'local' | 'sync', cb?: (err?: any) => void) {
      const data = dict();
      $.extend(data, items[area]);
      if (!Object.keys(data).length || (timeout[area] > Date.now())) { return; }
      return ext.set(area, data, function(errMsg?: string) {
        let key;
        if (errMsg) {
          c.error(errMsg);
          setTimeout(setArea, MINUTE, area);
          timeout[area] = Date.now() + MINUTE;
          return cb?.(errMsg);
        }

        delete timeout[area];
        for (key in data) { if (items[area][key] === data[key]) { delete items[area][key]; } }
        if (area === 'local') {
          for (key in data) { var val = data[key]; if (!exceedsQuota(key, val)) { items.sync[key] = val; } }
          setSync();
        } else {
          ext.remove('local', ((() => {
            const result: string[] = [];
            for (key in data) {
              if (!(key in items.local)) {
                result.push(key);
              }
            }
            return result;
          })()));
        }
        return cb?.();
      });
    };

    var setSync = debounce(SECOND, () => setArea('sync'));

    $.set = $.oneItemSugar(function(data, cb) {
      if (!$.crxWorking()) { return; }
      $.securityCheck(data);
      $.extend(items.local, data);
      return setArea('local', cb);
    });

    return $.clear = function(cb) {
      if (!$.crxWorking()) { return; }
      items.local = dict();
      items.sync =  dict();
      let count = 2;
      let err: string | undefined;
      const done = function(errMsg?: string) {
        if (errMsg) { c.error(errMsg); }
        if (err == null) { err = errMsg; }
        if (!--count) { return cb?.(err); }
      };
      ext.clear('local', done);
      return ext.clear('sync', done);
    };
  })();
} else {

  // http://wiki.greasespot.net/Main_Page
  // https://tampermonkey.net/documentation.php

  if ((GM?.deleteValue != null) && window.BroadcastChannel && (typeof GM_addValueChangeListener === 'undefined' || GM_addValueChangeListener === null)) {

    $.syncChannel = new BroadcastChannel(g.NAMESPACE + 'sync');

    $.on($.syncChannel, 'message', e => (() => {
      const result: any[] = [];
      for (var key in e.data) {
        var cb;
        var val = e.data[key];
        if (cb = $.syncing[key]) {
          result.push(cb(dict.json(JSON.stringify(val)), key));
        }
      }
      return result;
    })());

    $.sync = (key, cb) => $.syncing[key] = cb;

    $.forceSync = function() {};

    $.delete = function(keys, cb) {
      let key;
      if (!(keys instanceof Array)) {
        keys = [keys];
      }
      Promise.all(keys.map(key => GM.deleteValue(g.NAMESPACE + key))).then(function() {
        const items = dict();
        for (key of keys) items[key] = undefined;
        $.syncChannel.postMessage(items);
        cb?.();
      });
    };

    $.get = $.oneItemSugar(function(items, cb) {
      const keys = Object.keys(items);
      return Promise.all(keys.map((key) => GM.getValue(g.NAMESPACE + key))).then(function(values) {
        for (let i = 0; i < values.length; i++) {
          var val = values[i];
          if (val) {
            items[keys[i]] = dict.json(val as string);
          }
        }
        return cb(items);
      });
    });

    $.set = $.oneItemSugar(function(items, cb) {
      $.securityCheck(items);
      return Promise.all((() => {
        const result: Promise<void>[] = [];
        for (var key in items) {
          var val = items[key];
          result.push(GM.setValue(g.NAMESPACE + key, JSON.stringify(val)));
        }
        return result;
      })()).then(function() {
        $.syncChannel.postMessage(items);
        return cb?.();
      });
    });

    $.setLocal = (key, value) => GM.setValue(g.NAMESPACE + key, JSON.stringify(value));

    $.clear = cb => GM.listValues().then(keys => $.delete(keys.map(key => key.replace(g.NAMESPACE, '')), cb)).catch( () => $.delete(Object.keys(Conf).concat(['previousversion', 'QR Size', 'QR.persona']), cb));
  } else {
    if (typeof GM_deleteValue !== 'undefined' && GM_deleteValue !== null) {
      $.getValue   = GM_getValue;
      $.listValues = () => GM_listValues(); // error when called if missing
    } else if ($.hasStorage) {
      $.getValue = key => localStorage.getItem(key);
      $.listValues = () => (() => {
        const result: string[] = [];
        for (var key in localStorage) {
          if (key.slice(0, g.NAMESPACE.length) === g.NAMESPACE) {
            result.push(key);
          }
        }
        return result;
      })();
    } else {
      $.getValue   = function() {};
      $.listValues = () => [];
    }

    if (typeof GM_addValueChangeListener !== 'undefined' && GM_addValueChangeListener !== null) {
      $.setValue    = GM_setValue;
      $.deleteValue = GM_deleteValue;
    } else if (typeof GM_deleteValue !== 'undefined' && GM_deleteValue !== null) {
      $.oldValue = dict();
      $.setValue = function(key, val) {
        GM_setValue(key, val);
        if (key in $.syncing) {
          $.oldValue[key]   = val;
          if ($.hasStorage) { return localStorage.setItem(key, val); } // for `storage` events
        }
      };
      $.deleteValue = function(key) {
        GM_deleteValue(key);
        if (key in $.syncing) {
          delete $.oldValue[key];
          if ($.hasStorage) { return localStorage.removeItem(key); } // for `storage` events
        }
      };
      if (!$.hasStorage) { $.cantSync = true; }
    } else if ($.hasStorage) {
      $.oldValue = dict();
      $.setValue = function(key, val) {
        if (key in $.syncing) { $.oldValue[key]   = val; }
        return localStorage.setItem(key, val);
      };
      $.deleteValue = function(key) {
        if (key in $.syncing) { delete $.oldValue[key]; }
        return localStorage.removeItem(key);
      };
    } else {
      $.setValue = function() {};
      $.deleteValue = function() {};
      $.cantSync = ($.cantSet = true);
    }

    if (typeof GM_addValueChangeListener !== 'undefined' && GM_addValueChangeListener !== null) {
      $.sync = (key, cb) => $.syncing[key] = GM_addValueChangeListener(g.NAMESPACE + key, function(key2, oldValue, newValue, remote) {
        if (remote) {
          if (newValue !== undefined) { newValue = dict.json(newValue as string); }
          return cb?.(newValue, key);
        }
      });
      $.forceSync = function() {};
    } else if ((typeof GM_deleteValue !== 'undefined' && GM_deleteValue !== null) || $.hasStorage) {
      $.sync = function(key, cb) {
        key = g.NAMESPACE + key;
        $.syncing[key] = cb;
        return $.oldValue[key] = $.getValue(key);
      };

      (function() {
        const onChange = function({key, newValue}: { key: string; newValue: any }) {
          let cb;
          if (!(cb = $.syncing[key])) { return; }
          if (newValue != null) {
            if (newValue === $.oldValue[key]) { return; }
            $.oldValue[key] = newValue;
            return cb(dict.json(newValue), key.slice(g.NAMESPACE.length));
          } else {
            if ($.oldValue[key] == null) { return; }
            delete $.oldValue[key];
            return cb(undefined, key.slice(g.NAMESPACE.length));
          }
        };
        $.on(window, 'storage', onChange);

        return $.forceSync = function(key) {
          // Storage events don't work across origins
          // e.g. http://boards.4chan.org and https://boards.4chan.org
          // so force a check for changes to avoid lost data.
          key = g.NAMESPACE + key;
          return onChange({key, newValue: $.getValue(key)});
        };
      })();
    } else {
      $.sync = function() {};
      $.forceSync = function() {};
    }

    $.delete = function(keys) {
      if (!(keys instanceof Array)) {
        keys = [keys];
      }
      for (var key of keys) {
        $.deleteValue(g.NAMESPACE + key);
      }
    };

    $.get = $.oneItemSugar((items, cb) => $.queueTask($.getSync, items, cb));

    $.getSync = function(items, cb) {
      for (var key in items) {
        var val2;
        if (val2 = $.getValue(g.NAMESPACE + key)) {
          try {
            items[key] = dict.json(val2);
          } catch (err) {
            // XXX https://github.com/ccd0/4chan-x/issues/2218
            if (!/^(?:undefined)*$/.test(val2)) {
              throw err;
            }
          }
        }
      }
      return cb(items);
    };

    $.set = $.oneItemSugar(function(items, cb) {
      $.securityCheck(items);
      return $.queueTask(function() {
        for (var key in items) {
          var value = items[key];
          $.setValue(g.NAMESPACE + key, JSON.stringify(value));
        }
        return cb?.();
      });
    });

    $.setLocal = async (key, value) => {
      if ($.cantSet) throw new Error('Storage is unavailable.');
      $.setValue(g.NAMESPACE + key, JSON.stringify(value));
    };

    $.clear = function(cb) {
      // XXX https://github.com/greasemonkey/greasemonkey/issues/2033
      // Also support case where GM_listValues is not defined.
      $.delete(Object.keys(Conf));
      $.delete(['previousversion', 'QR Size', 'QR.persona']);
      try {
        $.delete($.listValues().map(key => key.replace(g.NAMESPACE, '')));
      } catch (error) {}
      return cb?.();
    };
  }
}

export default $;
