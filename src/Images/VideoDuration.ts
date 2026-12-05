import Callbacks from "../classes/Callbacks";
import Post from "../classes/Post";
import { g, Conf, doc } from "../globals/globals";
import $ from "../platform/$";
import CrossOrigin from "../platform/CrossOrigin";

/*
 * Overlays a YouTube-style duration badge on webm/mp4 thumbnails. 4chan doesn't
 * expose video length in its post data, so the length is read from each file's
 * metadata. Probes are lazy (IntersectionObserver, only as a thumb nears the
 * viewport) and cached by MD5 so a video in multiple posts is fetched once.
 *
 * For webm we range-fetch just the header and parse the duration out of the EBML
 * (a few KB), which is far cheaper than decoding the file with a media element.
 * mp4 (and any webm the parse misses) falls back to a throwaway <video>.
 */
const VideoDuration = {
  cache: new Map<string, string>(),
  observer: undefined as IntersectionObserver | undefined,
  timers: new Map<HTMLElement, number>(),
  queue: [] as HTMLElement[],
  active: 0,
  pausedUntil: 0,
  resumeTimer: 0,
  refusals: new WeakMap<HTMLElement, number>(),
  MAX_ACTIVE: 2,
  DWELL: 300,
  GAP: 150,
  PAUSE: 60000,

  init() {
    if ((g.VIEW !== 'index' && g.VIEW !== 'thread' && g.VIEW !== 'archive') || !Conf['Video Duration Badge']) {
      return;
    }

    if (window.IntersectionObserver) {
      VideoDuration.observer = new IntersectionObserver(VideoDuration.onIntersect, { rootMargin: '200px' });
    }

    return Callbacks.Post.push({
      name: 'Video Duration Badge',
      cb:   VideoDuration.node,
    });
  },

  node(this: Post) {
    const { file } = this;
    if (!file || !file.isVideo || !file.thumbLink) { return; }
    const thumbLink = file.thumbLink as HTMLElement;

    const cached = file.MD5 ? VideoDuration.cache.get(file.MD5) : undefined;
    if (cached !== undefined) {
      if (cached) { VideoDuration.addBadge(thumbLink, cached); }
      return;
    }

    (thumbLink as any)._vdFile = file;
    if (VideoDuration.observer) {
      VideoDuration.observer.observe(thumbLink);
    } else {
      VideoDuration.enqueue(thumbLink);
    }
  },

  onIntersect(entries: IntersectionObserverEntry[], observer: IntersectionObserver) {
    for (const entry of entries) {
      const thumbLink = entry.target as HTMLElement;
      const timer = VideoDuration.timers.get(thumbLink);
      if (entry.isIntersecting) {
        if (timer != null) { continue; }
        VideoDuration.timers.set(thumbLink, window.setTimeout(() => {
          VideoDuration.timers.delete(thumbLink);
          observer.unobserve(thumbLink);
          VideoDuration.enqueue(thumbLink);
        }, VideoDuration.DWELL));
      } else if (timer != null) {
        clearTimeout(timer);
        VideoDuration.timers.delete(thumbLink);
      }
    }
  },

  enqueue(thumbLink: HTMLElement) {
    VideoDuration.queue.push(thumbLink);
    VideoDuration.pump();
  },

  pump() {
    if (Date.now() < VideoDuration.pausedUntil) { return; }
    while ((VideoDuration.active < VideoDuration.MAX_ACTIVE) && VideoDuration.queue.length) {
      const thumbLink = VideoDuration.queue.shift()!;
      const file = (thumbLink as any)._vdFile;
      if (!file || !doc.contains(thumbLink)) { continue; }
      delete (thumbLink as any)._vdFile;
      const md5 = file.MD5;
      if (md5 && VideoDuration.cache.has(md5)) {
        const text = VideoDuration.cache.get(md5)!;
        if (text) { VideoDuration.addBadge(thumbLink, text); }
        continue;
      }
      VideoDuration.active++;
      VideoDuration.probe(thumbLink, file, () => {
        VideoDuration.active--;
        setTimeout(VideoDuration.pump, VideoDuration.GAP);
      });
    }
  },

  pause() {
    VideoDuration.pausedUntil = Date.now() + VideoDuration.PAUSE;
    const pending = VideoDuration.queue.splice(0);
    for (const thumbLink of pending) {
      if (VideoDuration.observer) {
        VideoDuration.observer.observe(thumbLink);
      } else {
        VideoDuration.queue.push(thumbLink);
      }
    }
    clearTimeout(VideoDuration.resumeTimer);
    VideoDuration.resumeTimer = window.setTimeout(VideoDuration.pump, VideoDuration.PAUSE + 50);
  },

  isEBML(data: Uint8Array) {
    return (data.length >= 4) && (data[0] === 0x1A) && (data[1] === 0x45) && (data[2] === 0xDF) && (data[3] === 0xA3);
  },

  probe(thumbLink: HTMLElement, file: Post['file'], done: () => void) {
    const md5 = file.MD5;
    let finished = false;
    const finish = (seconds: number | null) => {
      if (finished) { return; }
      finished = true;
      if ((seconds != null) && isFinite(seconds) && (seconds > 0)) {
        const text = VideoDuration.format(seconds);
        if (md5) { VideoDuration.cache.set(md5, text); }
        VideoDuration.addBadge(thumbLink, text);
      } else if (md5) {
        VideoDuration.cache.set(md5, '');
      }
      done();
    };

    if (/\.webm$/i.test(file.url)) {
      CrossOrigin.binary(file.url, (data: Uint8Array | null) => {
        if (!data || !VideoDuration.isEBML(data)) {
          const refusals = (VideoDuration.refusals.get(thumbLink) || 0) + 1;
          VideoDuration.refusals.set(thumbLink, refusals);
          VideoDuration.pause();
          if (refusals >= 2) {
            VideoDuration.refusals.delete(thumbLink);
            finish(null);
            return;
          }
          finished = true;
          (thumbLink as any)._vdFile = file;
          if (VideoDuration.observer) {
            VideoDuration.observer.observe(thumbLink);
          } else {
            VideoDuration.queue.push(thumbLink);
          }
          done();
          return;
        }
        let seconds: number | null = null;
        try { seconds = VideoDuration.parseWebmDuration(data); } catch {}
        if ((seconds != null) && isFinite(seconds) && (seconds > 0)) {
          finish(seconds);
        } else {
          VideoDuration.probeElement(file, finish);
        }
      }, { Range: 'bytes=0-16383' });
      return;
    }

    VideoDuration.probeElement(file, finish);
  },

  probeElement(file: Post['file'], finish: (seconds: number | null) => void) {
    const video = $.el('video', { preload: 'metadata' }) as HTMLVideoElement;
    let timer = 0;
    const cleanup = () => {
      clearTimeout(timer);
      video.removeAttribute('src');
      video.load();
    };
    $.on(video, 'loadedmetadata', () => {
      const seconds = video.duration;
      cleanup();
      finish(seconds);
    });
    $.on(video, 'error', () => {
      cleanup();
      finish(null);
    });
    timer = window.setTimeout(() => {
      cleanup();
      finish(null);
    }, 15000);
    video.src = file.url;
  },

  // Walks the EBML header far enough to read Segment > Info > Duration (a float in
  // TimecodeScale units). Returns seconds, or null if not found in the given bytes.
  // IDs are the marker-stripped values produced by the vint reader (e.g. Duration
  // 0x4489 -> 0x489), matching the convention in Metadata.ts.
  parseWebmDuration(data: Uint8Array): number | null {
    let i = 0;
    const readVint = () => {
      let n = data[i++];
      let len = 0;
      while (n < (0x80 >> len)) { len++; }
      n ^= (0x80 >> len);
      while (len-- && (i < data.length)) { n = (n << 8) ^ data[i++]; }
      return n;
    };

    let timecodeScale = 1000000; // EBML default: nanoseconds per tick
    let durationTicks: number | null = null;

    while (i < data.length) {
      const element = readVint();
      const size = readVint();
      if (element === 0x8538067 || element === 0x549A966) { // Segment / Info: descend
        continue;
      } else if (element === 0xAD7B1) { // TimecodeScale (uint)
        let v = 0;
        for (let k = 0; (k < size) && (i < data.length); k++) { v = (v * 256) + data[i++]; }
        timecodeScale = v;
      } else if (element === 0x489) { // Duration (float)
        if (((size === 4) || (size === 8)) && ((i + size) <= data.length)) {
          const dv = new DataView(data.buffer, data.byteOffset + i, size);
          durationTicks = (size === 4) ? dv.getFloat32(0, false) : dv.getFloat64(0, false);
        }
        i += size;
      } else {
        i += size;
      }
    }

    if (durationTicks == null) { return null; }
    return (durationTicks * timecodeScale) / 1e9;
  },

  addBadge(thumbLink: HTMLElement, text: string) {
    if ($('.video-duration-badge', thumbLink)) { return; }
    $.addClass(thumbLink, 'has-video-duration');
    $.add(thumbLink, $.el('span', { className: 'video-duration-badge', textContent: text }));
  },

  format(seconds: number) {
    seconds = Math.round(seconds);
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    const ss = String(s).padStart(2, '0');
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
  },
};

export default VideoDuration;
