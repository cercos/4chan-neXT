import Callbacks from "../classes/Callbacks";
import Config from "../config/Config";
import Get from "../General/Get";
import Header from "../General/Header";
import UI from "../General/UI";
import Filter from "../Filtering/Filter";
import { Conf, d, doc, g } from "../globals/globals";
import Nav from "../Miscellaneous/Nav";
import $ from "../platform/$";
import { SECOND } from "../platform/helpers";
import ImageCommon from "./ImageCommon";
import Volume from "./Volume";
import Audio from "./Audio";
import type { default as Post, PostClone } from "../classes/Post";
import Icon from "../Icons/icon";
import { detectMobileDevice, resolveMobileLayout } from "../Miscellaneous/MobileLayout";

var ImageExpand = {
  // Assigned later; declared so the singleton's type includes them. Loosely typed
  // where a precise type would cascade new errors; tighten during the strict pass.
  enabled: false,
  on: false,
  EAI: null as unknown as HTMLElement,
  videoControls: null as unknown as HTMLElement,
  expandedVideos: new Set<Post | PostClone>(),

  init() {
    if (!(this.enabled = Conf['Image Expansion'] && (g.VIEW === 'index' || g.VIEW === 'thread'))) { return; }

    this.EAI = $.el('a', {
      className: 'expand-all-shortcut',
      title: 'Expand All Images',
      href: 'javascript:;'
    });
    Icon.set(this.EAI, 'expand', 'Expand All Images');

    $.on(this.EAI, 'click', this.cb.toggleAll);
    Header.addShortcut('expand-all', this.EAI, 520);
    $.on(d, 'scroll visibilitychange', this.cb.playVideos);
    this.videoControls = $.el('span', {className: 'video-controls'});
    $.extend(this.videoControls, {innerHTML: " <a href=\"javascript:;\" title=\"You can also contract the video by dragging it to the left.\">contract</a>"});

    if ($.engine === 'gecko') {
      $.addStyle('.video-click-overlay { position: absolute; top: 0; left: 0; right: 0; bottom: 40px; z-index: 2; cursor: pointer; }', 'xt-video-click-overlay');
    }

    return Callbacks.Post.push({
      name: 'Image Expansion',
      cb: this.node
    });
  },

  node(this: Post | PostClone) {
    if (!this.file || (!this.file.isImage && !this.file.isVideo)) { return; }
    this.file.thumbLink.addEventListener('click', ImageExpand.cb.toggle, true);

    if (this.isClone) {
      if (this.file.isExpanding) {
        // If we clone a post where the image is still loading,
        // make it loading in the clone too.
        ImageExpand.contract(this);
        return ImageExpand.expand(this);

      } else if (this.file.isExpanded && this.file.isVideo) {
        ImageExpand.expandedVideos.add(this);
        Volume.setup(this.file.fullImage as HTMLVideoElement);
        ImageExpand.setupVideoCB(this);
        return ImageExpand.setupVideo(this, !(this.origin.file.fullImage as HTMLVideoElement)?.paused || this.origin.file.wasPlaying, (this.file.fullImage as HTMLVideoElement).controls);
      }

    } else if (ImageExpand.on && !this.isHidden && !this.isFetchedQuote &&
      (Conf['Expand spoilers'] || !this.file.isSpoiler) &&
      (Conf['Expand videos'] || !this.file.isVideo)) {
        return ImageExpand.expand(this);
      }
  },

  cb: {
    toggle(this: HTMLElement, e: MouseEvent) {
      const post = Get.postFromNode(this);
      if (!post?.file) { return; }
      if ((e.target as HTMLElement).closest?.('.xt-video-contract')) {
        e.preventDefault();
        e.stopPropagation();
        return ImageExpand.toggle(post);
      }
      if (e.shiftKey && Conf['MD5 Quick Filter in Threads']) {
        Filter.quickFilterMD5.call(post);
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if ($.modifiedClick(e)) { return; }
      const {file} = post;
      if (file.isExpanded && ImageCommon.onControls(e)) { return; }
      e.preventDefault();
      if (file.isExpanded && file.isVideo) {
        e.stopPropagation();
        $.event('CloseMenu');
      }
      if (!Conf['Autoplay'] && (file.fullImage as HTMLVideoElement)?.paused) {
        return (file.fullImage as HTMLVideoElement).play();
      } else {
        return ImageExpand.toggle(post);
      }
    },

    toggleAll() {
      let func: (post: Post, src?: string) => void;
      $.event('CloseMenu');
      const threadRoot = Nav.getThread();
      const toggle = function(post: Post) {
        const {file} = post;
        if (!file || (!file.isImage && !file.isVideo) || !doc.contains(post.nodes.root)) { return; }
        if (ImageExpand.on &&
          ((!Conf['Expand spoilers']  && file.isSpoiler) ||
          (!Conf['Expand videos']     && file.isVideo) ||
          (Conf['Expand from here']   && (Header.getTopOf(file.thumb) < 0)) ||
          (Conf['Expand thread only'] && (g.VIEW === 'index') && !threadRoot?.contains(file.thumb)))) {
            return;
          }
        return $.queueTask(func, post);
      };

      if (ImageExpand.on = $.hasClass(ImageExpand.EAI, 'expand-all-shortcut')) {
        ImageExpand.EAI.className   = 'contract-all-shortcut';
        ImageExpand.EAI.title       = 'Contract All Images';
        Icon.set(ImageExpand.EAI, 'shrink', 'Contract All Images');
        func = ImageExpand.expand;
      } else {
        ImageExpand.EAI.className   = 'expand-all-shortcut';
        ImageExpand.EAI.title       = 'Expand All Images';
        Icon.set(ImageExpand.EAI, 'expand', 'Expand All Images');
        func = ImageExpand.contract;
      }

      return g.posts!.forEach(function(post) {
        for (post of [post, ...post.clones]) { toggle(post); }
      });
    },

    playVideos() {
      for (const post of ImageExpand.expandedVideos) {
        const {file} = post;
        const origin = post.isClone ? (post as PostClone).origin : post;
        if (!file || !file.isVideo || !file.isExpanded || !file.fullImage || g.posts!.get(origin.fullID) !== origin) {
          ImageExpand.expandedVideos.delete(post);
          continue;
        }

        const video = file.fullImage as HTMLVideoElement;
        const mode = Conf['Pause Videos Off-Screen'];
        const keepPlaying = mode === 'never' || (mode !== 'all' && $.hasAudio(video) && !video.muted);
        const visible = keepPlaying || Header.isNodeVisible(video);
        if (visible && file.wasPlaying) {
          delete file.wasPlaying;
          video.play();
        } else if (!visible && !video.paused) {
          file.wasPlaying = true;
          video.pause();
        }
      }
    },

    setFitness(this: HTMLInputElement) {
      return $[this.checked ? 'addClass' : 'rmClass'](doc, this.name.toLowerCase().replace(/\s+/g, '-'));
    }
  },

  toggle(post: Post) {
    if (!post.file.isExpanding && !post.file.isExpanded) {
      (post.file as any).scrollIntoView = Conf['Scroll into view']; // loose: File interface lacks scrollIntoView (shared-decl change deferred)
      ImageExpand.expand(post);
      return;
    }

    ImageExpand.contract(post);

    if (Conf['Advance on contract']) {
      let next = post.nodes.root;
      while ((next = $.x("following::div[contains(@class,'postContainer')][1]", next))) {
        if (!$('.stub', next) && (next.offsetHeight !== 0)) { break; }
      }
      if (next) {
        return Header.scrollTo(next);
      }
    }
  },

  contract(post: Post) {
    let bottom, el, oldHeight, scrollY;
    const {file} = post;

    if (el = file.fullImage) {
      const top = Header.getTopOf(el);
      bottom = top + el.getBoundingClientRect().height;
      oldHeight = d.body.clientHeight;
      ({scrollY} = window);
    }

    $.rmClass(post.nodes.root, 'expanded-image');
    $.rmClass(file.thumb,      'expanding');
    $.rm(file.videoControls);
    if (file.videoOverlay) { $.rm(file.videoOverlay); }
    if ((file as any).contractButton) { $.rm((file as any).contractButton); }
    (file.thumbLink as HTMLAnchorElement).href   = file.url;
    (file.thumbLink as HTMLAnchorElement).target = '_blank';
    for (var x of ['isExpanding', 'isExpanded', 'videoControls', 'videoOverlay', 'wasPlaying', 'scrollIntoView', 'contractButton']) {
      delete (file as any)[x]; // loose: dynamic key delete over File props (shared-decl change deferred)
    }

    if (!el) { return; }

    if (doc.contains(el)) {
      if (bottom! <= 0) {
        // For images entirely above us, scroll to remain in place.
        window.scrollBy(0, ((scrollY! - window.scrollY) + d.body.clientHeight) - oldHeight!);
      } else {
        // For images not above us that would be moved above us, scroll to the thumbnail.
        (Header as any).scrollToIfNeeded(post.nodes.root);
      }
      if (window.scrollX > 0) {
        // If we have scrolled right viewing an expanded image, return to the left.
        window.scrollBy(-window.scrollX, 0);
      }
    }

    $.off(el, 'error', ImageExpand.error);
    ImageCommon.pushCache(el);
    if (file.isVideo) {
      ImageCommon.pause(el as HTMLVideoElement);
      for (var eventName in ImageExpand.videoCB) {
        var cb = ImageExpand.videoCB[eventName as keyof typeof ImageExpand.videoCB];
        $.off(el, eventName, cb);
      }
    }
    if (Conf['Restart when Opened']) { ImageCommon.rewind(file.thumb); }
    delete file.fullImage;
    $.queueTask(function() {
      // XXX Work around Chrome/Chromium not firing mouseover on the thumbnail.
      if (file.isExpanding || file.isExpanded) { return; }
      $.rmClass(el, 'full-image');
      if (el.id) { return; }
      return $.rm(el);
    });

    if (file.audio) {
      file.audio.remove();
      delete file.audio;
      if (file.audioSlider) {
        file.audioSlider.remove();
        delete file.audioSlider;
      }
    }
  },

  expand(post: Post, src?: string) {
    const {file} = post;
    const {thumb, thumbLink, isVideo } = file;
    // Do not expand images of hidden/filtered replies, or already expanded pictures.
    if (post.isHidden || file.isExpanding || file.isExpanded) { return; }

    // If this file is showing in a hover preview, end the hover first so UI.hover's
    // cleanup returns the element to the cache before the lookup below reads it.
    // The capture-phase click listener fires before the hover's bubble-phase end
    // handler, so without this a fresh element is created and playback restarts.
    if (!file.fullImage && $.id('ihover')?.dataset.fileID === `${post.fullID}.${file.index}`) {
      thumb.dispatchEvent(new MouseEvent('mouseout'));
    }

    let el: HTMLImageElement| HTMLVideoElement;

    $.addClass(thumb, 'expanding');
    file.isExpanding = true;

    if (file.fullImage) {
      el = file.fullImage;
    } else if (ImageCommon.cache?.dataset.fileID === `${post.fullID}.${file.index}`) {
      el = (file.fullImage = ImageCommon.popCache());
      $.on(el, 'error', ImageExpand.error);
      if (Conf['Restart when Opened'] && (el.id !== 'ihover')) { ImageCommon.rewind(el); }
      el.removeAttribute('id');
    } else {
      el = (file.fullImage = $.el((isVideo ? 'video' : 'img')));
      el.dataset.fileID = `${post.fullID}.${file.index}`;
      $.on(el, 'error', ImageExpand.error);
      el.src = src || file.url;
    }

    el.className = 'full-image';
    $.after(thumb, el);

    if (isVideo) {
      // add contract link to file info
      if (!file.videoControls) {
        file.videoControls = ImageExpand.videoControls.cloneNode(true);
        $.add(file.text, file.videoControls);
      }

      if (resolveMobileLayout(Conf['Mobile Layout'], detectMobileDevice())) {
        if (!(file as any).contractButton) {
          const btn = $.el('a', { className: 'xt-video-contract', href: 'javascript:;', title: 'Contract' });
          Icon.set(btn, 'xmark');
          (file as any).contractButton = btn;
        }
        $.after(el, (file as any).contractButton);
      }

      // disable link to file so native controls can work
      thumbLink.removeAttribute('href');
      thumbLink.removeAttribute('target');

      (el as HTMLVideoElement).loop = true;
      Volume.setup(el as HTMLVideoElement);
      ImageExpand.setupVideoCB(post);
    }

    if (!isVideo) {
      $.asap((() => (el as HTMLImageElement).naturalHeight), () => ImageExpand.completeExpand(post));
    } else if ((el as HTMLVideoElement).readyState >= (el as HTMLVideoElement).HAVE_METADATA) {
      ImageExpand.completeExpand(post);
    } else {
      $.on(el, 'loadedmetadata', () => ImageExpand.completeExpand(post));
    }

    if (Conf['Enable sound posts'] && Conf['Allow Sound']) {
      const soundUrlMatch = file.name.match(/\[sound=([^\]]+)]/i);
      if (soundUrlMatch) {
        let src = decodeURIComponent(soundUrlMatch[1]);
        if (!src.startsWith('http')) src = `https://${src}`;
        const audioEl = $.el('audio', { src }) as HTMLAudioElement;
        Volume.setup(audioEl);
        if (isVideo) {
          Audio.setupSync(el as HTMLVideoElement, audioEl);
          (el as HTMLVideoElement).controls = false;
        }
        audioEl.loop = true;
        audioEl.controls = Conf['Show Controls'];
        audioEl.autoplay = Conf['Autoplay'];

        $.after(el, audioEl);
        file.audio = audioEl;
      }
    }
  },

  completeExpand(post: Post) {
    const {file} = post;
    if (!file.isExpanding) { return; } // contracted before the image loaded

    const bottom = Header.getTopOf(file.thumb) + file.thumb.getBoundingClientRect().height;
    const oldHeight = d.body.clientHeight;
    const {scrollY} = window;

    $.addClass(post.nodes.root, 'expanded-image');
    $.rmClass(file.thumb,      'expanding');
    file.isExpanded = true;
    if (file.isVideo) { ImageExpand.expandedVideos.add(post); }
    delete (file as any).isExpanding; // loose: File.isExpanding declared non-optional (shared-decl change deferred)

    // Scroll to keep our place in the thread when images are expanded above us.
    if (doc.contains(post.nodes.root) && (bottom <= 0)) {
      window.scrollBy(0, ((scrollY - window.scrollY) + d.body.clientHeight) - oldHeight);
    }

    // Scroll to display full image.
    if ((file as any).scrollIntoView) { // loose: File interface lacks scrollIntoView (shared-decl change deferred)
      delete (file as any).scrollIntoView;
      const imageBottom = Math.min(doc.clientHeight - file.fullImage!.getBoundingClientRect().bottom - 25, Header.getBottomOf(file.fullImage!));
      if (imageBottom < 0) {
        window.scrollBy(0, Math.min(-imageBottom, Header.getTopOf(file.fullImage!)));
      }
    }

    if (file.isVideo) {
      return ImageExpand.setupVideo(post, Conf['Autoplay'], Conf['Show Controls']);
    }
  },

  setupVideo(post: Post, playing: boolean, controls: boolean) {
    const {audio} = post.file;
    const fullImage = post.file.fullImage as HTMLVideoElement
    if (!playing && !audio) {
      fullImage.controls = controls;
      ImageExpand.setupOverlay(post);
      return;
    }
    fullImage.controls = false;
    $.asap((() => doc.contains(fullImage)), function() {
      if (!d.hidden && Header.isNodeVisible(fullImage)) {
        fullImage.play();
      } else {
        post.file.wasPlaying = true;
      }
    });
    fullImage.controls = controls && !audio;
    ImageExpand.setupOverlay(post);
  },

  setupOverlay(post: Post | PostClone) {
    if ($.engine !== 'gecko') { return; }
    const {file} = post;
    const video = file.fullImage as HTMLVideoElement;
    let overlay = file.videoOverlay || (file.thumbLink && $('.video-click-overlay', file.thumbLink));
    if (video?.controls && !Conf['Click Passthrough']) {
      if (!overlay) {
        overlay = $.el('span', {className: 'video-click-overlay'});
        $.after(video, overlay);
      }
      $.on(overlay, 'mousedown', ImageExpand.overlayPassthrough);
      file.videoOverlay = overlay;
    } else if (overlay) {
      $.rm(overlay);
      delete file.videoOverlay;
    }
  },

  overlayPassthrough(this: HTMLElement, e: MouseEvent) {
    if (e.button === 0) { return; }
    this.style.pointerEvents = 'none';
    setTimeout(() => { this.style.pointerEvents = ''; }, 500);
  },

  videoCB: (function() {
    // dragging to the left contracts the video
    let mousedown = false;
    return {
      mouseover() { return mousedown = false; },
      mousedown(e: MouseEvent) { if (e.button === 0) { return mousedown = true; } },
      mouseup(e: MouseEvent) { if (e.button === 0) { return mousedown = false; } },
      mouseout(this: HTMLElement, e: MouseEvent) { if (((e.buttons & 1) || mousedown) && (e.clientX <= this.getBoundingClientRect().left)) { return ImageExpand.toggle(Get.postFromNode(this)!); } }
    };
  })(),

  setupVideoCB(post: Post) {
    for (var eventName in ImageExpand.videoCB) {
      var cb = ImageExpand.videoCB[eventName as keyof typeof ImageExpand.videoCB];
      $.on(post.file.fullImage, eventName, cb);
    }
    if (post.file.videoControls) {
      return $.on(post.file.videoControls.firstElementChild, 'click', () => ImageExpand.toggle(post));
    }
  },

  error(this: HTMLImageElement) {
    const post = Get.postFromNode(this);
    $.rm(this);
    if (!post?.file) { return; }
    delete post.file.fullImage;
    // Images can error:
    //  - before the image started loading.
    //  - after the image started loading.
    // Don't try to re-expand if it was already contracted.
    if (!post.file.isExpanding && !post.file.isExpanded) { return; }
    if (ImageCommon.decodeError(this, post.file)) {
      return ImageExpand.contract(post);
    }
    // Don't autoretry images from the archive.
    if (ImageCommon.isFromArchive(this)) {
      return ImageExpand.contract(post);
    }
    return ImageCommon.error(this, post, post.file, 10 * SECOND, function(URL: string | null | undefined) {
      if (post.file.isExpanding || post.file.isExpanded) {
        ImageExpand.contract(post);
        if (URL) { return ImageExpand.expand(post, URL); }
      }
    });
  },

  menu: {
    init() {
      if (!ImageExpand.enabled) { return; }

      const el = $.el('span', {
        textContent: 'Image Expansion',
        className:   'image-expansion-link'
      }
      );

      const {createSubEntry} = ImageExpand.menu;
      const subEntries: any[] = [];
      for (var name in Config.imageExpansion) {
        var conf = Config.imageExpansion[name as keyof typeof Config.imageExpansion];
        subEntries.push(createSubEntry(name, conf[1] as string));
      }

      return Header.menu.addEntry({
        el,
        order: 105,
        subEntries
      });
    },

    createSubEntry(name: string, desc: string) {
      const label = UI.checkbox(name, name);
      label.title = desc;
      const input = label.firstElementChild as HTMLInputElement;
      if (['Fit width', 'Fit height'].includes(name)) {
        $.on(input, 'change', ImageExpand.cb.setFitness);
      }
      $.event('change', null, input);
      $.on(input, 'change', $.cb.checked);
      return {el: label};
    }
  }
};
export default ImageExpand;
