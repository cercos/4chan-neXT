import Redirect from "../Archive/Redirect";
import Board from "../classes/Board";
import Callbacks from "../classes/Callbacks";
import CatalogThreadNative from "../classes/CatalogThreadNative";
import DataBoard from "../classes/DataBoard";
import Notice from "../classes/Notice";
import Post from "../classes/Post";
import SimpleDict from "../classes/SimpleDict";
import Thread from "../classes/Thread";
import Config from "../config/Config";
import Icon from "../Icons/icon";
import Anonymize from "../Filtering/Anonymize";
import Filter from "../Filtering/Filter";
import FilterLists from "../Filtering/FilterLists";
import PostHiding from "../Filtering/PostHiding";
import Recursive from "../Filtering/Recursive";
import ThreadHiding from "../Filtering/ThreadHiding";
import Index from "../General/Index";
import Settings from "../General/Settings";
import DownloadAll from "../Images/DownloadAll";
import FappeTyme from "../Images/FappeTyme";
import Gallery from "../Images/Gallery";
import ImageExpand from "../Images/ImageExpand";
import ImageHost from "../Images/ImageHost";
import ImageHover from "../Images/ImageHover";
import ImageLoader from "../Images/ImageLoader";
import Metadata from "../Images/Metadata";
import VideoDuration from "../Images/VideoDuration";
import RevealSpoilers from "../Images/RevealSpoilers";
import Sauce from "../Images/Sauce";
import Volume from "../Images/Volume";
import Linkify from "../Linkification/Linkify";
import ArchiveLink from "../Menu/ArchiveLink";
import CopyTextLink from "../Menu/CopyTextLink";
import DeleteLink from "../Menu/DeleteLink";
import DownloadLink from "../Menu/DownloadLink";
import FileNameLink from "../Menu/FileNameLink";
import ReplyLink from "../Menu/ReplyLink";
import ReportLink from "../Menu/ReportLink";
import SelectTextLink from "../Menu/SelectTextLink";
import SoundLink from "../Menu/SoundLink";
import AntiAutoplay from "../Miscellaneous/AntiAutoplay";
import Banner from "../Miscellaneous/Banner";
import CatalogLinks from "../Miscellaneous/CatalogLinks";
import CustomCSS from "../Miscellaneous/CustomCSS";
import ExpandComment from "../Miscellaneous/ExpandComment";
import ExpandThread from "../Miscellaneous/ExpandThread";
import FileInfo from "../Miscellaneous/FileInfo";
import Flash from "../Miscellaneous/Flash";
import Fourchan from "../Miscellaneous/Fourchan";
import IDColor from "../Miscellaneous/IDColor";
import IDHighlight from "../Miscellaneous/IDHighlight";
import IDPostCount from "../Miscellaneous/IDPostCount";
import Keybinds from "../Miscellaneous/Keybinds";
import { applyMobileLayout } from "../Miscellaneous/MobileLayout";
import MobileReplies from "../Miscellaneous/MobileReplies";
import ModContact from "../Miscellaneous/ModContact";
import Nav from "../Miscellaneous/Nav";
import NormalizeURL from "../Miscellaneous/NormalizeURL";
import PostJumper from "../Miscellaneous/PostJumper";
import PSA from "../Miscellaneous/PSA";
import News from "../Miscellaneous/News";
import Sync from "../Miscellaneous/Sync";
import PSAHiding from "../Miscellaneous/PSAHiding";
import RelativeDates from "../Miscellaneous/RelativeDates";
import RemoveSpoilers from "../Miscellaneous/RemoveSpoilers";
import ThreadLinks from "../Miscellaneous/ThreadLinks";
import Time from "../Miscellaneous/Time";
import Tinyboard from "../Miscellaneous/Tinyboard";
import Favicon from "../Monitoring/Favicon";
import MarkNewIPs from "../Monitoring/MarkNewIPs";
import ReplyPruning from "../Monitoring/ReplyPruning";
import ThreadStats from "../Monitoring/ThreadStats";
import ThreadUpdater from "../Monitoring/ThreadUpdater";
import ThreadWatcher from "../Monitoring/ThreadWatcher";
import Unread from "../Monitoring/Unread";
import UnreadIndex from "../Monitoring/UnreadIndex";
import $ from "../platform/$";
import $$ from "../platform/$$";
import PassLink from "../Posting/PassLink";
import PostRedirect from "../Posting/PostRedirect";
import QR from "../Posting/QR";
import QuoteBacklink from "../Quotelinks/QuoteBacklink";
import QuoteCT from "../Quotelinks/QuoteCT";
import QuoteInline from "../Quotelinks/QuoteInline";
import QuoteOP from "../Quotelinks/QuoteOP";
import QuotePreview from "../Quotelinks/QuotePreview";
import QuoteStrikeThrough from "../Quotelinks/QuoteStrikeThrough";
import QuoteThreading from "../Quotelinks/QuoteThreading";
import QuoteYou from "../Quotelinks/QuoteYou";
import Quotify from "../Quotelinks/Quotify";
import Site from "../site/Site";
import SW from "../site/SW";
import CSS, { www } from "../css/CSS";
import meta from '../../package.json';
import Header from "../General/Header";
import { c, Conf, d, doc, docSet, E, g } from "../globals/globals";
import Menu from "../Menu/Menu";
import BoardConfig from "../General/BoardConfig";
import CaptchaReplace from "../Posting/Captcha.replace";
import Get from "../General/Get";
import { dict, platform } from "../platform/helpers";
import RestoreDeletedFromArchive from "../Archive/RestoreDeletedFromArchive";
import GhostPosts from "../Archive/GhostPosts";
import ScrollMarkers from "../Miscellaneous/ScrollMarkers";
// #region tests_enabled
import Test from "../General/Test";
// #endregion

var Main = {
  init() {
    // __cf is a cloudflare check page.
    if (location.search.includes("__cf")) return;
    // Keep the full script disabled on boardless home pages, but still apply
    // home-page styling preferences (site style + optional custom CSS).
    if (Main.isHomePage()) {
      Main.initHomePageStyleBridge();
      return;
    }

    // Apply native-extension disable as early as possible so 4chan's own
    // extension does not initialize alongside XT.
    Main.maybeDisableNativeExtensionEarly();

    // XXX dwb userscripts extension reloads scripts run at document-start when replaceState/pushState is called.
    // XXX Firefox reinjects WebExtension content scripts when extension is updated / reloaded.
    try {
      let w = window;
      if (platform === 'crx') { w = ((w as any).wrappedJSObject || w); }
      if (`${meta.name} antidup` in w) { return; }
      (w as any)[`${meta.name} antidup`] = true;
    } catch (error) {}

    // Don't run inside ad iframes.
    try {
      if (window.frameElement && ['', 'about:blank'].includes((window.frameElement as any).src)) { return; }
    } catch (error1) {}

    // Detect multiple copies of 4chan X
    if (doc && $.hasClass(doc, 'fourchan-x')) { return; }
    $.asap(docSet, function() {
      $.addClass(doc, 'fourchan-next', 'fourchan-xt', 'fourchan-x', 'seaweedchan');
      if ($.engine) $.addClass(doc, `ua-${$.engine}`);
      BoardConfig.ready(() => {
        if (g.BOARD?.config.ws_board != null) $.addClass(doc, g.BOARD.config.ws_board ? 'ws' : 'nws');
      });
    });
    try {
      $.global(
        'exposeVersion',
        { version: g.VERSION, buildDate: g.VERSION_DATE.getTime().toString() },
      );
    } catch (e) {
      console.error(e);
    }
    $.on(d, '4chanXInitFinished', function() {
      if (Main.expectInitFinished) {
        return delete (Main as any).expectInitFinished;
      } else {
        new Notice('error', `Error: Multiple copies of ${meta.name} or 4chan X are enabled.`);
        return $.addClass(doc, 'tainted');
      }
    });

    // Detect "mounted" event from Kissu
    var mountedCB = function() {
      d.removeEventListener('mounted', mountedCB, true);
      Main.isMounted = true;
      return Main.mountedCBs.map((cb) =>
        (() => { try {
          return cb();
        } catch (error2) {} })());
    };
    d.addEventListener('mounted', mountedCB, true);

    // Flatten default values from Config into Conf
    var flatten = function(parent: string | null, obj: any) { // loose: Config is a deeply-nested heterogeneous defaults tree; obj walks arbitrary value types.
      if (obj instanceof Array) {
        Conf[parent as string] = dict.clone(obj[0]);
      } else if (typeof obj === 'object') {
        for (var key in obj) {
          flatten(key, obj[key]);
        }
      } else { // string or number
        Conf[parent as string] = obj;
      }
    };

    // XXX Remove document-breaking ad
    if (location.hostname === 'boards.4chan.org') {
      $.asap(docSet, () => $.onExists(doc, 'iframe[srcdoc]', $.rm));
    }

    flatten(null, Config);
    const legacyReplaceThumbnailKeys = ['Replace GIF', 'Replace JPG', 'Replace PNG', 'Replace WEBM'];
    const legacyQRRemoveFileFirstKeys = ['QR Remove Button Clears File First', 'QR Thumbnail Remove File First'];

    for (var db of DataBoard.keys) {
      Conf[db] = dict();
    }
    Conf['customTitles'] = dict.clone({'4chan.org': {boards: {'qa': {'boardTitle': {orig: '/qa/ - Question & Answer', title: '/qa/ - 2D/Random'}}}}});
    Conf['boardConfig'] = {boards: dict()};
    Conf['archives'] = Redirect.archives;
    Conf['selectedArchives'] = dict();
    Conf['cooldowns'] = dict();
    Conf['Index Sort'] = dict();
    for (let i = 0; i < 2; i++) { Conf[`Last Long Reply Thresholds ${i}`] = dict(); }
    Conf['siteProperties'] = dict();
    // Object-valued Conf keys must be initialized here, not via the Config defaults map:
    // flatten() recurses INTO an object default instead of storing it, so an entry like
    // 'Comment Preview Float Position': {} never lands in Conf and is therefore never
    // requested from storage on load (the saved value would be silently dropped).
    Conf['Comment Preview Float Position'] = dict();
    // XXX old key names
    Conf['Except Archives from Encryption'] = false;
    Conf['JSON Navigation'] = true;
    Conf['Oekaki Links'] = true;
    Conf['Show Name and Subject'] = false;
    Conf['QR Shortcut'] = true;
    Conf['Bottom QR Link'] = true;
    Conf['Toggleable Thread Watcher'] = true;
    Conf['siteSoftware'] = '';
    Conf['Use Faster Image Host'] = 'true';
    Conf['Captcha Fixes'] = true;
    Conf['captchaServiceDomain'] = '';
    Conf['captchaServiceKey'] = dict();

    // Enforce JS whitelist
    if (
      /\.4chan(?:nel)?\.org$/.test(location.hostname) &&
      !SW.yotsuba.regexp.pass.test(location.href) &&
      !SW.yotsuba.regexp.captcha.test(location.href) &&
      !$$('script:not([src])', d as any).filter(s => /this\[/.test(s.textContent)).length
    ) {
      ($.getSync || $.get)({'jsWhitelist': Conf['jsWhitelist'], 'Captcha Solver': Conf['Captcha Solver']}, ({jsWhitelist, 'Captcha Solver': solver}) => {
        const sources = jsWhitelist.replace(/^#.*$/mg, '').split(/[\s;]+/).filter(Boolean);
        const mathBoard = $$('script:not([src])', d as any).some(s => /\bmath_tags\s*=\s*true\b/.test(s.textContent || ''));
        if (mathBoard) {
          sources.push('https://cdnjs.cloudflare.com', 'https://cdn.mathjax.org');
        }
        // Permit the extension's own injected scripts ($.global) via a nonce, so the
        // whitelist still blocks the page's inline scripts but not our page-context code.
        // MathJax v2 evaluates strings internally, so math boards also need 'unsafe-eval'.
        const extras = sources.includes(`'unsafe-inline'`) ? [] : [`'nonce-${$.getCSPNonce()}'`];
        const solverOn = !!solver && solver !== 'off';
        if (mathBoard || solverOn) extras.push(`'unsafe-eval'`);
        if (solverOn) extras.push(`'wasm-unsafe-eval'`);
        const parsedList = [...new Set(sources)].join(' ');
        if (parsedList) $.addCSP(`script-src ${parsedList} ${extras.join(' ')}`);
      });
    }

    // Get saved values as items
    const items = dict();
    for (const key in Conf) items[key] = undefined;
    for (const key of legacyReplaceThumbnailKeys) items[key] = undefined;
    for (const key of legacyQRRemoveFileFirstKeys) items[key] = undefined;
    items['Stacked TCaptcha'] = undefined;
    items['Captcha Grid'] = undefined;
    items['previousversion'] = undefined;
    ($.getSync || $.get)(items, function(items) {
      $.asap(docSet, function() {

        // Don't hide the local storage warning behind a settings panel.
        if ($.cantSet) {
          // pass

        // Fresh install
        } else if ((items.previousversion == null)) {
          Main.isFirstRun = true;
          // New-install-only defaults. Existing users keep their current value on update,
          // since this branch never runs for them. Apply in-memory for this session and
          // persist so it survives once `previousversion` is set below.
          items['Enhanced Captcha'] = true;
          items['Scrollbar Markers'] = false;
          Main.ready(function() {
            $.set('previousversion', g.VERSION);
            $.set('Enhanced Captcha', true);
            $.set('Scrollbar Markers', false);
            return Settings.open();
          });

        // Migrate old settings
        } else if (items.previousversion !== g.VERSION) {
          Main.upgrade(items);
        }

        // Combine default values with saved values
        for (const key in Conf) {
          Conf[key] = items[key] ?? Conf[key];
        }
        // Select the icon set before any feature renders an icon.
        Icon.setIconSet(Conf['Icon Set']);
        if (!Conf['Replace Thumbnails'] && legacyReplaceThumbnailKeys.some((key) => items[key] === true)) {
          Conf['Replace Thumbnails'] = true;
          $.set('Replace Thumbnails', true);
        }
        if (items['Enhanced Captcha'] === undefined) {
          const legacyGrid = items['Captcha Grid'] ?? items['Stacked TCaptcha'];
          if (legacyGrid !== undefined) {
            Conf['Enhanced Captcha'] = !!legacyGrid;
            $.set('Enhanced Captcha', Conf['Enhanced Captcha']);
          }
        }
        const legacyQRRemoveFileFirst = legacyQRRemoveFileFirstKeys
          .map(key => items[key])
          .find(value => value !== undefined);
        if (
          legacyQRRemoveFileFirst !== undefined &&
          items['Dump List Remove File First'] === undefined
        ) {
          Conf['Dump List Remove File First'] = legacyQRRemoveFileFirst;
          $.set('Dump List Remove File First', legacyQRRemoveFileFirst);
        }

        const initSite = () => Site.init(Main.initFeatures);
        if (Conf.filterListSubscriptions?.length) {
          void FilterLists.load().catch(console.error).then(initSite);
        } else {
          initSite();
        }
      });
    });
  },

  maybeDisableNativeExtensionEarly() {
    if (!/\.4chan(?:nel)?\.org$/.test(location.hostname)) { return; }
    const apply = function(disableNativeExtension: boolean) {
      if (!disableNativeExtension) { return; }
      if ($.hasStorage) {
        $.global('disableNativeExtension');
      } else {
        $.global('disableNativeExtensionNoStorage');
      }
    };

    // Prefer sync reads where available so this runs before native scripts init.
    if (($ as any).getSync) {
      try {
        const raw = $.getValue?.(g.NAMESPACE + 'Disable Native Extension');
        if (raw != null) {
          apply(dict.json(raw));
          return;
        }
      } catch (err) {}
    }

    // Fallback for async-only storage APIs.
    ($.getSync || $.get)({'Disable Native Extension': true}, items => {
      apply(items['Disable Native Extension']);
    });
  },

  isHomePage() {
    if (!['www.4chan.org', 'www.4channel.org', '4chan.org', '4channel.org'].includes(location.hostname)) {
      return false;
    }
    return /^\/(?:index\.php)?\/?$/.test(location.pathname);
  },

  normalizeSiteStyle(style: unknown) {
    if (!style) return '';
    const normalized = String(style)
      .trim()
      .toLowerCase()
      .replace(/\bnew\b/g, '')
      .trim()
      .replace(/[_\s]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    return normalized;
  },

  initHomePageStyleBridge() {
    const defaults = {
      siteStyleHome: false,
      sfwNsfwMode: 'auto',
      'siteStyle SFW': '',
      'siteStyle NSFW': '',
      customCSSHome: false,
      'Custom CSS': true,
      'usercss SFW': '',
      'usercss NSFW': '',
      stylingSectionSiteStyle: true,
      stylingSectionCustomCSS: true,
    };
    ($.getSync || $.get)(defaults, (items) => {
      // The home page has no board context, so 'auto' falls back to SFW.
      const variant = items.sfwNsfwMode === 'nsfw' ? 'NSFW' : 'SFW';
      let siteStyle = items[`siteStyle ${variant}`] || '';
      const usercss = items[`usercss ${variant}`] || '';
      // Custom themes don't apply to the home page via 4chan's style cookie.
      if (typeof siteStyle === 'string' && siteStyle.startsWith('custom:')) {
        siteStyle = '';
      }
      const normalizedStyle = Main.normalizeSiteStyle(siteStyle);
      const siteStyleSectionOn = items.stylingSectionSiteStyle !== false;
      const customCSSSectionOn = items.stylingSectionCustomCSS !== false;
      if (items.siteStyleHome && siteStyleSectionOn && normalizedStyle) {
        // Persist 4chan's own theme cookie so future homepage requests render
        // server-side with the right stylesheet.
        Main.setSiteStyleHomeCookie(siteStyle);
        // Tag <html> so 4chan-X / custom CSS rules targeting :root.<theme> match.
        $.addClass(doc, normalizedStyle);
        // Switch the active <link rel="stylesheet"> to the alternate matching
        // the chosen theme, so the homepage repaints immediately.
        Main.applyHomePageSiteStyle(siteStyle);
      }
      if (items.customCSSHome && customCSSSectionOn && items['Custom CSS'] && usercss) {
        Main.installHomePageCustomCSS(usercss);
      }
    });
  },

  applyHomePageSiteStyle(preferred: string) {
    const want = Main.normalizeSiteStyle(preferred);
    if (!want) return;

    $.onExists(doc, 'head', () => {
      $.rm($.id('fourchanx-homepage-theme-css'));
      // www.css has :root.<theme> rules that target 4chan's homepage chrome
      // (body, #bd, #ft, #header, etc.). The theme class is added on <html>
      // by initHomePageStyleBridge, which activates the matching rules.
      $.addStyle(www, 'fourchanx-homepage-theme-css');
      Main.ensureHomePageCustomCSSLast();
    });
  },

  ensureHomePageCustomCSSLast() {
    const style = $.id('custom-css-home');
    if (style && d.head && d.head.lastElementChild !== style) {
      $.add(d.head, style);
    }
  },

  installHomePageCustomCSS(usercss: string) {
    let style: HTMLStyleElement | null = null;
    const ensure = () => {
      if (!d.head) return;
      if (!style || !style.isConnected) {
        style = $.el('style', { id: 'custom-css-home', textContent: usercss });
        $.add(d.head, style);
        return;
      }
      if (style.textContent !== usercss) style.textContent = usercss;
      // Keep our <style> as the last child of <head> so it wins specificity ties.
      if (d.head.lastElementChild !== style) $.add(d.head, style);
    };
    $.onExists(doc, 'head', () => {
      ensure();
      new MutationObserver(ensure).observe(d.head, { childList: true });
      d.head.addEventListener('load', ensure, true);
    });
    $.on(window, 'pageshow', ensure);
    $.on(window, 'load', ensure);
  },

  upgrade(items: any) { // loose: items is the heterogeneous saved-settings storage dict.
    const {previousversion} = items;
    const changes = Settings.upgrade(items, previousversion);
    items.previousversion = (changes.previousversion = g.VERSION);
    return $.set(changes, function() {
      if (items['Show Updated Notifications'] ?? true) {
        const el = $.el('span',
          { innerHTML: `${meta.name} has been updated to <a href="${meta.changelog}" target="_blank">version ${g.VERSION}</a>.` });
        return new Notice('info', el, 15);
      }
    });
  },

  parseURL(site=g.SITE, url=location) {
    const r: any = {};

    if (!site) { return r; }
    r.siteID = site.ID;

    if (site.isBoardlessPage?.(url)) { return r; }
    const pathname = url.pathname.split(/\/+/);
    r.boardID = pathname[1];

    if (site.isFileURL(url)) {
      r.VIEW = 'file';
    } else if (site.isAuxiliaryPage?.(url)) {
      // pass
    } else if (['thread', 'res'].includes(pathname[2])) {
      r.VIEW = 'thread';
      r.threadID = (r.THREADID = +pathname[3].replace(/\.\w+$/, ''));
    } else if ((pathname[2] === 'archive') && (pathname[3] === 'res')) {
      r.VIEW = 'thread';
      r.threadID = (r.THREADID = +pathname[4].replace(/\.\w+$/, ''));
      r.threadArchived = true;
    } else if (/^(?:catalog|archive)(?:\.\w+)?$/.test(pathname[2])) {
      r.VIEW = pathname[2].replace(/\.\w+$/, '');
    } else if (/^(?:index|\d*)(?:\.\w+)?$/.test(pathname[2])) {
      r.VIEW = 'index';
    }
    return r;
  },

  initFeatures() {
    $.global('initMain');
    Main.jsEnabled = $.hasClass(doc, 'js-enabled');

    $.extend(g, Main.parseURL());
    if (g.boardID) { g.BOARD = new Board(g.boardID); }

    if (!g.VIEW) {
      g.SITE!.initAuxiliary?.();
      return;
    }

    if (g.VIEW === 'file') {
      $.asap((() => d.readyState !== 'loading'), function() {
        let video;
        if ((g.SITE!.software === 'yotsuba') && Conf['404 Redirect'] && g.SITE!.is404?.()) {
          const pathname = location.pathname.split(/\/+/);
          return (Redirect as any).navigate('file', {
            boardID:  g.BOARD!.ID,
            filename: pathname[pathname.length - 1]
          });
        } else if (video = $('video')) {
          if (Conf['Volume in New Tab']) {
            Volume.setup(video);
          }
          if (Conf['Loop in New Tab']) {
            video.loop = true;
            video.controls = true;
            video.play();
          }
        }
      });
      return;
    }

    g.threads = new SimpleDict();
    g.posts   = new SimpleDict();

    // set up CSS when <head> is completely loaded
    $.onExists(doc, 'body', Main.initStyle);

    // c.time 'All initializations'
    for (var [name, feature] of Main.features) {
      if (g.SITE!.disabledFeatures && g.SITE!.disabledFeatures.includes(name)) { continue; }
      // c.time "#{name} initialization"
      try {
        feature.init();
      } catch (err) {
        Main.handleErrors({
          message: `\"${name}\" initialization crashed.`,
          error: err
        });
      }
    }
      // finally
      //   c.timeEnd "#{name} initialization"

    // c.timeEnd 'All initializations'

    return $.ready(Main.initReady);
  },

  initStyle() {
    if (!Main.isThisPageLegit()) { return; }
    const homeSiteStyle = Settings.styleConf('siteStyle');
    Settings.onExternalStylerReady((present: boolean) => {
      (present ? $.addClass : $.rmClass)(doc, 'xt-external-style');
      Settings.initStylingSectionDefaults(present);
    });
    if (Conf['siteStyleHome'] && Settings.stylingSectionEnabled('siteStyle') && homeSiteStyle) {
      Main.setSiteStyleHomeCookie(homeSiteStyle);
    }

    // disable the mobile layout
    const mobileLink = $('link[href*=mobile]', d.head);
    if (mobileLink) mobileLink.disabled = true;
    doc.dataset.host = location.host;
    $.addClass(doc, `sw-${g.SITE!.software}`);
    $.addClass(doc, g.VIEW === 'thread' ? 'thread-view' : g.VIEW!);
    applyMobileLayout(Conf['Mobile Layout'], doc);
    $.onExists(doc, '.ad-cnt, .adg-rects > .desktop', ad => $.onExists(ad, 'img, iframe', () => $.addClass(doc, 'ads-loaded')));
    if (Conf['Autohiding Scrollbar']) { $.addClass(doc, 'autohiding-scrollbar'); }
    $.ready(() => requestAnimationFrame(() => setTimeout(function() {
      const autohiding = ScrollMarkers.measureScrollbarWidth() === 0;
      if (autohiding !== Conf['Autohiding Scrollbar']) {
        Conf['Autohiding Scrollbar'] = autohiding;
        $.set('Autohiding Scrollbar', autohiding);
        (autohiding ? $.addClass : $.rmClass)(doc, 'autohiding-scrollbar');
      }
    }, 0)));
    $.addStyle(CSS.sub(CSS.boards), 'fourchanx-css');
    Main.bgColorStyle = $.el('style', {id: 'fourchanx-bgcolor-css'});

    return Main.setClass();
  },

  setClass() {
    let mainStyleSheet: any, style: any, styleSheets: any; // loose: mainStyleSheet is a <link>/<base> element, style is a theme-name string, styleSheets is a link[] — all reassigned to null mid-function.
    const knownStyles = ['yotsuba', 'yotsuba-b', 'futaba', 'burichan', 'photon', 'tomorrow', 'spooky'];
    const customPrefix = 'custom:';
    const isCustomSiteStyle = (v: unknown) => typeof v === 'string' && v.startsWith(customPrefix);
    const findCustomTheme = (value: any) => { // loose: value is a siteStyle Conf value (string-ish); only used after isCustomSiteStyle string-guard.
      if (!isCustomSiteStyle(value)) return null;
      const name = value.slice(customPrefix.length);
      const list = Array.isArray(Conf['customSiteThemes']) ? Conf['customSiteThemes'] : [];
      return list.find(t => t && t.name === name) || null;
    };
    const applyCustomTheme = (theme: any) => { // loose: theme is a user-defined custom-site-theme record from Conf['customSiteThemes'].
      if (!theme) {
        if (Main.customSiteThemeStyle) {
          $.rm(Main.customSiteThemeStyle);
          delete Main.customSiteThemeStyle;
        }
        if (mainStyleSheet && mainStyleSheet.disabled) {
          mainStyleSheet.disabled = false;
        }
        $.rmClass(doc, 'xt-custom-site-theme');
        return false;
      }
      // Strip any built-in theme class so the custom CSS owns the look.
      for (const cls of knownStyles) $.rmClass(doc, cls);
      style = null;
      if (mainStyleSheet) mainStyleSheet.disabled = true;
      if (!Main.customSiteThemeStyle) {
        Main.customSiteThemeStyle = $.el('style', { id: 'xt-custom-site-theme-css' });
      }
      Main.customSiteThemeStyle.textContent = String(theme.css || '');
      // Insert before fourchanx-css so 4chan-X rules (highlights, etc.) win,
      // mirroring how native themes (<link> in head) sit before fourchanx-css.
      const anchor = $.id('fourchanx-css');
      if (anchor && anchor.parentNode) {
        anchor.parentNode.insertBefore(Main.customSiteThemeStyle, anchor);
      } else if (d.head) {
        $.add(d.head, Main.customSiteThemeStyle);
      }
      $.addClass(doc, 'xt-custom-site-theme');
      Settings.applyStylingVarsDeferred();
      return true;
    };
    let preferredStyleApplied = false;
    const applyPreferredStyle = function() {
      const activeSiteStyle = Settings.styleConf('siteStyle');
      if (!Settings.stylingSectionEnabled('siteStyle')) { return; }
      if (preferredStyleApplied || g.SITE!.software !== 'yotsuba' || !activeSiteStyle) { return; }
      const preferred = activeSiteStyle;

      if (isCustomSiteStyle(preferred)) {
        const theme = findCustomTheme(preferred);
        if (theme) {
          applyCustomTheme(theme);
          preferredStyleApplied = true;
        }
        return;
      }

      const styleSelector = $.id('styleSelector') as any;
      if (styleSelector?.options?.length) {
        const hasPreferred = Array.from(styleSelector.options).some((option: any) => option.value === preferred);
        if (hasPreferred) {
          if (styleSelector.value !== preferred) {
            styleSelector.value = preferred;
            styleSelector.dispatchEvent(new Event('change', { bubbles: true }));
          }
          preferredStyleApplied = true;
          return;
        }
      }

      if (!styleSheets || !mainStyleSheet) { return; }
      for (var styleSheet of styleSheets) {
        if (styleSheet.title?.trim() === preferred) {
          if (mainStyleSheet.href !== styleSheet.href) {
            mainStyleSheet.href = styleSheet.href;
          }
          preferredStyleApplied = true;
          break;
        }
      }
    };

    if ((g.SITE!.software === 'yotsuba') && (g.VIEW === 'catalog')) {
      if (mainStyleSheet = $.id('base-css')) {
        style = mainStyleSheet.href.match(/catalog_(\w+)/)?.[1].replace('_new', '').replace(/_+/g, '-');
        if (knownStyles.includes(style)) {
          for (const cls of knownStyles) $.rmClass(doc, cls);
          $.addClass(doc, style);
          Settings.applyStylingVars();
          return;
        }
      }
    }

    style = (mainStyleSheet = (styleSheets = null));

    const setStyle = function() {
      let activeStyleTitle = null;
      let customThemeApplied = false;
      const currentSiteStyle = Settings.styleConf('siteStyle');
      // Custom themes win: disable the native sheet and inject the user CSS.
      if (g.SITE!.software === 'yotsuba' && isCustomSiteStyle(currentSiteStyle)) {
        const theme = findCustomTheme(currentSiteStyle);
        if (theme) {
          $.rmClass(doc, style);
          if (applyCustomTheme(theme)) {
            preferredStyleApplied = true;
            customThemeApplied = true;
          }
        }
      } else {
        // Re-enable native sheet and tear down any leftover custom theme.
        applyCustomTheme(null);
      }
      // Use preconfigured CSS for 4chan's default themes. Sweep every known
      // theme class, not just the one this closure last applied: a class left
      // behind by anything else (earlier session state, another writer) would
      // otherwise coexist with the new one, and whichever theme's variable
      // block comes later in the stylesheet would win with the wrong palette.
      if (g.SITE!.software === 'yotsuba' && !customThemeApplied) {
        for (const cls of knownStyles) $.rmClass(doc, cls);
        style = null;
        for (var styleSheet of styleSheets) {
          if (styleSheet.href === mainStyleSheet?.href) {
            activeStyleTitle = styleSheet.title?.trim() || null;
            style = styleSheet.title.toLowerCase().replace('new', '').trim().replace(/\s+/g, '-');
            if (style === '_special') { style = styleSheet.href.match(/[a-z]*(?=[^/]*$)/)[0]; }
            if (!knownStyles.includes(style)) { style = null; }
            break;
          }
        }
        // Only auto-capture the currently-rendered native theme into the
        // active variant slot if that slot is empty. Without this guard,
        // events like a SFW/NSFW mode change (which re-runs setStyle for
        // the new variant) would clobber the user's stored preference for
        // the new variant with whatever theme happens to be on screen.
        if (activeStyleTitle && !isCustomSiteStyle(currentSiteStyle) && !currentSiteStyle) {
          const siteStyleKey = Settings.variantKey('siteStyle');
          Conf[siteStyleKey] = activeStyleTitle;
          $.set(siteStyleKey, activeStyleTitle);
          if (Conf['siteStyleHome'] && Settings.stylingSectionEnabled('siteStyle')) {
            Main.setSiteStyleHomeCookie(activeStyleTitle);
          }
        }
        if (style) {
          $.addClass(doc, style);
          $.rm(Main.bgColorStyle);
          Settings.applyStylingVarsDeferred();
          return;
        }
      }

      // Determine proper dialog background color for other themes.
      const div = g.SITE!.bgColoredEl();
      div.style.position = 'absolute';
      div.style.visibility = 'hidden';
      $.add(d.body, div);
      const divStyle = window.getComputedStyle(div);
      let bgColor = divStyle.backgroundColor;
      let solidBg = divStyle.backgroundColor;
      $.rm(div);
      const rgb = bgColor.match(/[\d.]+/g) as any;
      // Use body background if reply background is transparent
      if (!/^rgb\(/.test(bgColor)) {
        const s = window.getComputedStyle(d.body);
        bgColor = `${s.backgroundColor} ${s.backgroundImage} ${s.backgroundRepeat} ${s.backgroundPosition}`;
        solidBg = s.backgroundColor;
      }
      let css = `\
:root {
  --xt-background: ${solidBg};
}
.dialog, .suboption-list > div:last-of-type, #xt-settings-overlay .xt-detach-panel, :root.catalog-hover-expand .catalog-container:hover > .post {
  background: ${bgColor};
}
.unread-mark-read {
  background-color: rgba(${rgb.slice(0, 3).join(', ')}, ${0.5*(rgb[3] || 1)});
}\
`;
      if ($.luma(rgb) < 100) {
        css += '.watch-thread-link { --xt-watcher: #c8c8c8 }';
      }
      Main.bgColorStyle.textContent = css;
      $.after($.id('fourchanx-css'), Main.bgColorStyle);
      Settings.applyStylingVarsDeferred();
      return;
    };

    $.onExists(d.head, g.SITE!.selectors.styleSheet, function(el) {
      mainStyleSheet = el;
      if (g.SITE!.software === 'yotsuba') {
        styleSheets = $$('link[rel="alternate stylesheet"]', d.head);
      }
      applyPreferredStyle();
      $.onExists(doc, '#styleSelector', function(styleSelector) {
        const syncSiteStyle = function() {
          const selected = styleSelector.value;
          if (!selected) { return; }
          const activeSiteStyle = Settings.styleConf('siteStyle');
          // Don't clobber a custom theme selection with the native dropdown's value.
          if (isCustomSiteStyle(activeSiteStyle)) { return; }
          if (activeSiteStyle !== selected && Settings.stylingSectionEnabled('siteStyle')) {
            const siteStyleKey = Settings.variantKey('siteStyle');
            Conf[siteStyleKey] = selected;
            $.set(siteStyleKey, selected);
          }
          if (Conf['siteStyleHome'] && Settings.stylingSectionEnabled('siteStyle')) {
            Main.setSiteStyleHomeCookie(selected);
          }
        };
        $.on(styleSelector, 'change', syncSiteStyle);
        syncSiteStyle();
        applyPreferredStyle();
      });
      new MutationObserver(setStyle).observe(mainStyleSheet, {
        attributes: true,
        attributeFilter: ['href']
      });
      $.on(mainStyleSheet, 'load', setStyle);
      // Re-run setStyle when the user adds, removes, or switches a custom
      // theme, or flips SFW/NSFW mode. applyPreferredStyle is needed to
      // actively swap to the new variant's chosen native theme (setStyle
      // alone only reads the currently-rendered sheet).
      $.on(d, 'CustomSiteThemeChanged', () => {
        preferredStyleApplied = false;
        applyPreferredStyle();
        setStyle();
      });
      return setStyle();
    });
    if (!mainStyleSheet) {
      for (var styleSheet of $$('link[rel="stylesheet"]', d.head)) {
        $.on(styleSheet, 'load', setStyle);
      }
      return setStyle();
    }
  },

  setSiteStyleHomeCookie(style: string) {
    const domain = location.hostname.includes('4channel.org') ? '4channel.org' : '4chan.org';
    const expires = 60 * 60 * 24 * 365; // 1 year
    const cleanupDomains = [location.hostname, domain, `.${domain}`];
    const past = 'Thu, 01 Jan 1970 00:00:00 GMT';
    for (const key of ['ws_style', 'nws_style']) {
      // Remove stale duplicates (host-only and dotted-domain variants) that
      // can shadow each other in undefined order.
      d.cookie = `${key}=; Expires=${past}; Path=/`;
      for (const cookieDomain of cleanupDomains) {
        d.cookie = `${key}=; Expires=${past}; Path=/; Domain=${cookieDomain}`;
      }
      d.cookie = `${key}=${style}; Max-Age=${expires}; Path=/; Domain=${domain}`;
    }
  },

  initReady() {
    if (g.SITE!.is404?.()) {
      if (g.VIEW === 'thread') {
        ThreadWatcher.set404(g.BOARD!.ID, g.THREADID, function() {
          if (Conf['404 Redirect']) {
            return Redirect.navigate('thread', {
              boardID:  g.BOARD!.ID,
              threadID: g.THREADID,
              postID:   +(location.hash.match(/\d+/)?.[0] || 0)
            } // post number or 0
            , `/${g.BOARD}/`);
          }
        });
      }

      return;
    }

    if (g.SITE!.isIncomplete?.()) {
      const msg = $.el('div',
        {innerHTML: 'The page didn&#039;t load completely.<br>Some features may not work unless you <a href="javascript:;">reload</a>.'});
      $.on($('a', msg), 'click', () => location.reload());
      new Notice('warning', msg);
    }

    // Parse HTML or skip it and start building from JSON.
    if (g.VIEW === 'catalog') {
      Main.initCatalog();
    } else if (!(Index as any).enabled) {
      if (g.SITE!.awaitBoard) {
        g.SITE!.awaitBoard(Main.initThread);
      } else {
        Main.initThread();
      }
    } else {
      Main.expectInitFinished = true;
      $.event('4chanXInitFinished');
    }
  },

  initThread() {
    let board;
    const s = g.SITE!.selectors;
    if (board = $(((s as any).boardFor?.[g.VIEW!] || s.board))) {
      const threads: Thread[] = [];
      const posts: Post[] = [];
      const errors: any[] = [];

      try {
        g.SITE!.preParsingFixes?.(board);
      } catch (error) {}

      Main.addThreadsObserver = new MutationObserver(Main.addThreads);
      Main.addPostsObserver   = new MutationObserver(Main.addPosts);
      Main.addThreadsObserver.observe(board, {childList: true});

      Main.parseThreads($$(s.thread, board), threads, posts, errors);
      if (errors.length) { Main.handleErrors(errors); }

      if (g.VIEW === 'thread') {
        if (g.threadArchived) {
          threads[0].isArchived = true;
          threads[0].kill();
        }
        g.SITE!.parseThreadMetadata?.(threads[0]);
      }

      setTimeout(() => {
        Main.callbackNodes('Thread', threads);
        Main.callbackNodesDB('Post', posts, function() {
          for (var post of posts) QuoteThreading.insert(post);
          Main.expectInitFinished = true;
          $.event('4chanXInitFinished');
        });
      }, 0);

    } else {
      Main.expectInitFinished = true;
      $.event('4chanXInitFinished');
    }
  },

  parseThreads(threadRoots: HTMLElement[], threads: Thread[], posts: Post[], errors: any[]) {
    for (var threadRoot of threadRoots) {
      var boardObj = (() => {
        let boardID;
        if (boardID = threadRoot.dataset.board) {
        boardID = encodeURIComponent(boardID);
        return (g.boards as any)[boardID] || new Board(boardID);
      } else {
        return g.BOARD!;
      }
      })();
      var threadID = +threadRoot.id.match(/\d*$/)![0];
      if (!threadID || boardObj.threads.get(threadID)?.nodes.root) { continue; }
      var thread = new Thread(threadID as any, boardObj as any);
      thread.nodes.root = threadRoot;
      threads.push(thread);
      var postRoots = $$(g.SITE!.selectors.postContainer, threadRoot);
      if (g.SITE!.isOPContainerThread) { postRoots.unshift(threadRoot); }
      Main.parsePosts(postRoots, thread, posts, errors);
      Main.addPostsObserver.observe(threadRoot, {childList: true});
    }
  },

  parsePosts(postRoots: HTMLElement[], thread: Thread, posts: Post[], errors: any[]) {
    for (var postRoot of postRoots) {
      // The QR comment preview is a fake post stitched into the thread (no real ID, no
      // quote link). It carries .postContainer for styling, so the observer hands it here —
      // never build a real Post from it (Post.node() would crash on its null quote anchor).
      if (postRoot.classList?.contains('qr-preview-post')) { continue; }
      if (!(postRoot.dataset.fullID && g.posts!.get(postRoot.dataset.fullID)) && $(g.SITE!.selectors.comment, postRoot)) {
        try {
          posts.push(new Post(postRoot, thread, thread.board));
        } catch (err) {
          // Skip posts that we failed to parse.
          errors.push({
            message: `Parsing of Post No.${postRoot.id.match(/\d+/)} failed. Post will be skipped.`,
            error: err,
            html: postRoot.outerHTML
          });
        }
      }
    }
  },

  addThreads(records: MutationRecord[]) {
    const threadRoots: HTMLElement[] = [];
    for (var record of records) {
      for (var node of record.addedNodes) {
        const el = node as HTMLElement;
        if ((node.nodeType === Node.ELEMENT_NODE) && el.matches(g.SITE!.selectors.thread)) {
          threadRoots.push(el);
        }
      }
    }
    if (!threadRoots.length) { return; }
    const threads: Thread[] = [];
    const posts: Post[] = [];
    const errors: any[] = [];
    Main.parseThreads(threadRoots, threads, posts, errors);
    if (errors.length) { Main.handleErrors(errors); }
    Main.callbackNodes('Thread', threads);
    Main.callbackNodesDB('Post', posts, () => $.event('PostsInserted', null, records[0].target));
  },

  addPosts(records: MutationRecord[]) {
    let thread: Thread | null;
    const threads: Thread[]   = [];
    const threadsRM: Thread[] = [];
    const posts: Post[]       = [];
    const errors: any[]       = [];
    for (var record of records) {
      thread = Get.threadFromRoot(record.target);
      if (!thread) { continue; }
      var postRoots: HTMLElement[] = [];
      for (var node of record.addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE) {
          let el = node as HTMLElement;
          const postContainer = g.SITE!.selectors.postContainer;
          if (el.matches(postContainer) || (el = $(postContainer, el) as HTMLElement)) {
            postRoots.push(el);
          }
        }
      }
      var n = posts.length;
      Main.parsePosts(postRoots, thread, posts, errors);
      if ((posts.length > n) && !threads.includes(thread)) {
        threads.push(thread);
      }
      var anyRemoved = false;
      for (var el of record.removedNodes) {
        if ((Get.postFromRoot(el)?.nodes.root === el) && !doc.contains(el)) {
          anyRemoved = true;
          break;
        }
      }
      if (anyRemoved && !threadsRM.includes(thread)) {
        threadsRM.push(thread);
      }
    }
    if (errors.length) { Main.handleErrors(errors); }
    Main.callbackNodesDB('Post', posts, function() {
      for (thread of threads) {
        $.event('PostsInserted', null, thread.nodes.root);
      }
      for (thread of threadsRM) {
        $.event('PostsRemoved', null, thread.nodes.root);
      }
    });
  },

  initCatalog() {
    let board;
    const s = g.SITE!.selectors.catalog;
    if (s && (board = $(s.board))) {
      const threads: CatalogThreadNative[] = [];
      const errors: any[] = [];

      Main.addCatalogThreadsObserver = new MutationObserver(Main.addCatalogThreads);
      Main.addCatalogThreadsObserver.observe(board, {childList: true});

      Main.parseCatalogThreads($$(s.thread, board), threads, errors);
      if (errors.length) { Main.handleErrors(errors); }

      Main.callbackNodes('CatalogThreadNative', threads);
    }

    Main.expectInitFinished = true;
    return $.event('4chanXInitFinished');
  },

  parseCatalogThreads(threadRoots: HTMLElement[], threads: CatalogThreadNative[], errors: any[]) {
    for (var threadRoot of threadRoots) {
      try {
        var thread = new CatalogThreadNative(threadRoot);
        if (thread.thread.catalogViewNative?.nodes.root !== threadRoot) {
          thread.thread.catalogViewNative = thread;
          threads.push(thread);
        }
      } catch (err) {
        // Skip threads that we failed to parse.
        errors.push({
          message: `Parsing of Catalog Thread No.${(threadRoot.dataset.id || threadRoot.id).match(/\d+/)} failed. Thread will be skipped.`,
          error: err,
          html: threadRoot.outerHTML
        });
      }
    }
  },

  addCatalogThreads(records: MutationRecord[]) {
    const threadRoots: HTMLElement[] = [];
    for (var record of records) {
      for (var node of record.addedNodes) {
        const el = node as HTMLElement;
        if ((node.nodeType === Node.ELEMENT_NODE) && el.matches(g.SITE!.selectors.catalog.thread)) {
          threadRoots.push(el);
        }
      }
    }
    if (!threadRoots.length) { return; }
    const threads: CatalogThreadNative[] = [];
    const errors: any[] = [];
    Main.parseCatalogThreads(threadRoots, threads, errors);
    if (errors.length) { Main.handleErrors(errors); }
    return Main.callbackNodes('CatalogThreadNative', threads);
  },

  callbackNodes(klass: 'Post' | 'Thread' | 'CatalogThread' | 'CatalogThreadNative', nodes: any[]) {
    let node;
    let i = 0;
    const cb = Callbacks[klass];
    while ((node = nodes[i++])) {
      cb.execute(node);
    }
  },

  callbackNodesDB(klass: 'Post' | 'Thread' | 'CatalogThread' | 'CatalogThreadNative', nodes: any[], cb?: () => void) {
    let i   = 0;
    const cbs = Callbacks[klass];
    const fn  = function() {
      let node;
      if (!(node = nodes[i])) { return false; }
      cbs.execute(node);
      return ++i % 250;
    };

    var softTask = function() {
      while (fn()) {
        continue;
      }
      if (!nodes[i]) {
        if (cb) { cb(); }
        return;
      }
      setTimeout(softTask, 0);
    };

    softTask();
  },

  handleErrors(errors: any) { // loose: errors may be a single error record or an array of them (branch on `instanceof Array`).
    // Detect conflicts with 4chan X v2
    let error;
    if (d.body && $.hasClass(d.body, 'fourchan_x') && !$.hasClass(doc, 'tainted')) {
      new Notice('error', `Error: Multiple copies of ${meta.name} or 4chan X are enabled.`);
      $.addClass(doc, 'tainted');
    }

    // Detect conflicts with native extension
    if ((g.SITE! as any).testNativeExtension && !$.hasClass(doc, 'tainted')) {
      (g.SITE! as any).testNativeExtension().then(({enabled}: {enabled: boolean}) => {
        if (enabled) {
          $.addClass(doc, 'tainted');
          if (Conf['Disable Native Extension'] && !Main.isFirstRun) {
            const msg = $.el('div',
              { innerHTML: 'Failed to disable the native extension. You may need to <a href="' + E(meta.upstreamFaq) +
                '#blocking-native-extension" target="_blank">block it</a>.' });
            new Notice('error', msg);
          }
        }
      });
    }

    if (!(errors instanceof Array)) {
      error = errors;
    } else if (errors.length === 1) {
      error = errors[0];
    }
    if (error) {
      new Notice('error', Main.parseError(error, Main.reportLink([error])), 15);
      return;
    }

    const div = $.el('div', {
      innerHTML:
        `${errors.length} errors occurred.${Main.reportLink(errors).innerHTML} [<a href="javascript:;">show</a>]`
    });
    $.on(div.lastElementChild, 'click', function (this: HTMLElement) {
      return [this.textContent, logs.hidden] = this.textContent === 'show' ? ['hide', false] : ['show', true];
    });

    var logs = $.el('div',
      {hidden: true});
    for (error of errors) {
      $.add(logs, Main.parseError(error));
    }

    return new Notice('error', [div, logs], 30);
  },

  parseError(data: any, reportLink?: { innerHTML: string }) { // loose: data is an error record (message/error/html) of varying shape.
    c.error(data.message, data.error.stack);
    const message = $.el('div',
      { innerHTML: E(data.message) + ((reportLink) ? (reportLink).innerHTML : "") });
    const error = $.el('div',
      {textContent: `${data.error.name || 'Error'}: ${data.error.message || 'see console for details'}`});
    const lines = data.error.stack?.match(/\d+(?=:\d+\)?$)/mg)?.join().replace(/^/, ' at ') || '';
    const context = $.el('div',
      { textContent: `(${meta.name} ${meta.fork} v${g.VERSION} ${platform} on ${$.engine}${lines})` });
    return [message, error, context];
  },

  reportLink(errors: any[]) { // loose: errors is an array of error records of varying shape.
    let info;
    const data = errors[0];
    let title  = data.message;
    if (errors.length > 1) { title += ` (+${errors.length - 1} other errors)`; }
    let details = '';
    const addDetails = function(text: string) {
      if (encodeURIComponent(title + details + text + '\n').length <= meta.newIssueMaxLength - meta.newIssue.replace(/%(title|details)/, '').length) {
        return details += text + '\n';
      }
    };
    addDetails(`\
[Please describe the steps needed to reproduce this error.]

Script: ${meta.name} ${meta.fork} v${g.VERSION} ${platform}
URL: ${location.href}
User agent: ${navigator.userAgent}\
`
    );
    if ((platform === 'userscript') && (info = (() => {
      if (typeof GM !== 'undefined' && GM !== null) { return GM.info; } else { if (typeof GM_info !== 'undefined' && GM_info !== null) { return GM_info; }
  }
    })())) {
      addDetails(`Userscript manager: ${info.scriptHandler} ${info.version}`);
    }
    addDetails('\n' + data.error);
    if (data.error.stack) { addDetails(data.error.stack.replace(data.error.toString(), '').trim()); }
    if (data.html) { addDetails('\n`' + data.html + '`'); }
    details = details.replace(/file:\/{3}.+\//g, ''); // Remove local file paths
    const url = meta.newIssue.replace('%title', encodeURIComponent(title)).replace('%details', encodeURIComponent(details));
    return { innerHTML: `<span class="report-error"> [<a href="${url}" target="_blank">report</a>]</span>` };
  },

  isThisPageLegit() {
    // not 404 error page or similar.
    if (!('thisPageIsLegit' in Main)) {
      (Main as any).thisPageIsLegit = (g.SITE! as any).isThisPageLegit ?
        (g.SITE! as any).isThisPageLegit()
      :
        !/^[45]\d\d\b/.test(document.title) && !/\.(?:json|rss)$/.test(location.pathname);
    }
    return (Main as any).thisPageIsLegit;
  },

  ready(cb: () => void) {
    return $.ready(function() {
      if (Main.isThisPageLegit()) { return cb(); }
    });
  },

  mounted(cb: () => void) {
    if (Main.isMounted) {
      return cb();
    } else {
      return Main.mountedCBs.push(cb);
    }
  },

  mountedCBs: [] as Array<() => void>,

  // loose: late-assigned properties on the Main singleton.
  // NOTE: `thisPageIsLegit` is deliberately NOT declared here — isThisPageLegit()
  // memoizes via `'thisPageIsLegit' in Main`, so the key must be absent until first
  // computed. It's accessed through `(Main as any)` casts instead.
  expectInitFinished: false,
  isMounted: false,
  isFirstRun: false,
  jsEnabled: false,
  bgColorStyle: null as any,
  customSiteThemeStyle: null as any,
  addThreadsObserver: null as any,
  addPostsObserver: null as any,
  addCatalogThreadsObserver: null as any,

  features: [
    ['Board Configuration',       BoardConfig],
    ['Normalize URL',             NormalizeURL],
    ['Delay Redirect on Post',    PostRedirect],
    ['Captcha Configuration',     CaptchaReplace],
    ['Image Host Rewriting',      ImageHost],
    ['Redirect',                  Redirect],
    ['Header',                    Header],
    ['Catalog Links',             CatalogLinks],
    ['Settings',                  Settings],
    ['Index Generator',           Index],
    ['Disable Autoplay',          AntiAutoplay],
    ['Announcement Hiding',       PSAHiding],
    ['Fourchan thingies',         Fourchan],
    ['Tinyboard Glue',            Tinyboard],
    ['Color User IDs',            IDColor],
    ['Highlight by User ID',      IDHighlight],
    ['Count Posts by ID',         IDPostCount],
    ['Custom CSS',                CustomCSS],
    ['Thread Links',              ThreadLinks],
    ['Linkify',                   Linkify],
    ['Reveal Spoilers',           RemoveSpoilers],
    ['Resurrect Quotes',          Quotify],
    ['Fetch Ghost Posts',         GhostPosts],
    ['Subscribed Filters',        FilterLists],
    ['Filter',                    Filter],
    ['Thread Hiding Buttons',     ThreadHiding],
    ['Reply Hiding Buttons',      PostHiding],
    ['Recursive',                 Recursive],
    ['Strike-through Quotes',     QuoteStrikeThrough],
    ['Quick Reply Personas',      QR.persona],
    ['Quick Reply',               QR],
    ['Cooldown',                  QR.cooldown],
    ['Post Jumper',               PostJumper],
    ['Pass Link',                 PassLink],
    ['Menu',                      Menu],
    ['Index Generator (Menu)',    Index.menu],
    ['Reply Link',                ReplyLink],
    ['Report Link',               ReportLink],
    ['Copy Text Link',            CopyTextLink],
    ['Select Text Link',          SelectTextLink],
    ['Thread Hiding (Menu)',      ThreadHiding.menu],
    ['Reply Hiding (Menu)',       PostHiding.menu],
    ['Delete Link',               DeleteLink],
    ['Filter (Menu)',             Filter.menu],
    ['Edit Link',                 QR.oekaki.menu],
    ['Download Link',             DownloadLink],
    ['File Name Link',            FileNameLink],
    ['Archive Link',              ArchiveLink],
    ['Sound Link',                SoundLink],
    ['Quote Inlining',            QuoteInline],
    ['Quote Previewing',          QuotePreview],
    ['Quote Backlinks',           QuoteBacklink],
    ['Mobile Replies',            MobileReplies],
    ['Mark Quotes of You',        QuoteYou],
    ['Mark OP Quotes',            QuoteOP],
    ['Mark Cross-thread Quotes',  QuoteCT],
    ['Anonymize',                 Anonymize],
    ['Time Formatting',           Time],
    ['Relative Post Dates',       RelativeDates],
    ['File Info Formatting',      FileInfo],
    ['Fappe Tyme',                FappeTyme],
    ['Gallery',                   Gallery],
    ['Gallery (menu)',            Gallery.menu],
    ['Download All Media',        DownloadAll],
    ['Download All Media (menu)', DownloadAll.menu],
    ['Sauce',                     Sauce],
    ['Image Expansion',           ImageExpand],
    ['Image Expansion (Menu)',    ImageExpand.menu],
    ['Reveal Spoiler Thumbnails', RevealSpoilers],
    ['Image Loading',             ImageLoader],
    ['Image Hover',               ImageHover],
    ['Volume Control',            Volume],
    ['WEBM Metadata',             Metadata],
    ['Video Duration Badge',      VideoDuration],
    ['Comment Expansion',         ExpandComment],
    ['Thread Expansion',          ExpandThread],
    ['Favicon',                   Favicon],
    ['Unread',                    Unread],
    ['Unread Line in Index',      UnreadIndex],
    ['Quote Threading',           QuoteThreading],
    ['Thread Stats',              ThreadStats],
    ['Thread Updater',            ThreadUpdater],
    ['Thread Watcher',            ThreadWatcher],
    ['Thread Watcher (Menu)',     ThreadWatcher.menu],
    ['Mark New IPs',              MarkNewIPs],
    ['Index Navigation',          Nav],
    ['Keybinds',                  Keybinds],
    ['Banner',                    Banner],
    ['Announcements',             PSA],
    ['neXT News',                 News],
    ['neXT Sync',                 Sync],
    ['Flash Features',            Flash],
    ['Reply Pruning',             ReplyPruning],
    ['Mod Contact Links',         ModContact],
    ['Restore deleted posts from archive', RestoreDeletedFromArchive],
    ['Mark posts on scroll bar',  ScrollMarkers],
  ]
};
export default Main;
$.ready(() => Main.init());

// #region tests_enabled
Main.features.push(['Build Test', Test]);
// #endregion
