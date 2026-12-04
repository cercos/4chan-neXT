import { Conf, d, g } from "../globals/globals";
import $ from "../platform/$";
import QR from "./QR";
import Notice from "../classes/Notice";
import { stepHorizontal, stepVertical } from "./CaptchaKeyNav";
import { applyCaptchaStyleClass, captchaNarration, crumbPlan, effectiveCaptchaStyle, invisibleReveal, normalizeCaptchaStyle, showsCrumbs, type CaptchaStyle, isStripTask } from "./CaptchaStyles";
import { browserSolveTasks, solverReady, warmBrowserSolver, type SolveResult } from "./CaptchaBrowserSolver";
import { extraSolver } from "./CaptchaExtraSolver";
import { cloudSolveTasks } from "./CaptchaCloudSolver";
import { advanceSure } from "./CaptchaSolverLogic";
import CaptchaTrainingLog from "./CaptchaTrainingLog";
import CaptchaCloudReport from "./CaptchaCloudReport";
import { parseWaitSeconds } from "./CaptchaWaitLogic";

type AutoSolver = string;

const LOCAL_AUTO_POST_CONFIDENCE = 0.9;
const DEFAULT_CHALLENGE_TTL_S = 120;
const EXPIRY_MARGIN_MS = 8000;
import { svgPathData as circleSvg, width as circleW, height as circleH } from "@fas/faCircle";
import { svgPathData as circleCheckSvg, width as circleCheckW, height as circleCheckH } from "@fas/faCircleCheck";
import { svgPathData as circleExclamationSvg, width as circleExclamationW, height as circleExclamationH } from "@fas/faCircleExclamation";
import { svgPathData as circleNotchSvg, width as circleNotchW, height as circleNotchH } from "@fas/faCircleNotch";
import { svgPathData as circleXmarkSvg, width as circleXmarkW, height as circleXmarkH } from "@fas/faCircleXmark";

type CaptchaState = 'idle' | 'loading' | 'ready' | 'complete' | 'failed' | 'expired';

const FRAME_CHECK_MS = 3000;
const CHECK_MESSAGE = 'Cloudflare is checking the connection. Tick the box if it asks.';

const getTCaptcha = () => window.TCaptcha || (window as any).wrappedJSObject?.TCaptcha || (typeof unsafeWindow !== 'undefined' ? unsafeWindow.TCaptcha : undefined); // loose: vendor global wrappedJSObject

const captchaStatusIcon = (svgPathData: string, width: string | number, height: string | number) => (
  `<svg xmlns="http://www.w3.org/2000/svg" class="fourchanx-captcha-status-svg" viewBox="0 0 ${width} ${height}" aria-hidden="true">` +
    `<path d="${svgPathData}" fill="currentColor" />` +
  `</svg>`
);

const captchaStatusIcons = {
  idle: captchaStatusIcon(circleSvg, circleW, circleH),
  loading: captchaStatusIcon(circleNotchSvg, circleNotchW, circleNotchH),
  complete: captchaStatusIcon(circleCheckSvg, circleCheckW, circleCheckH),
  failed: captchaStatusIcon(circleXmarkSvg, circleXmarkW, circleXmarkH),
  expired: captchaStatusIcon(circleExclamationSvg, circleExclamationW, circleExclamationH),
};

const CaptchaT = {
  lastSolverNotice: '' as string,
  init() {
    if (d.cookie.indexOf('pass_enabled=1') >= 0) { return; }
    if (!(this.isEnabled = !!$('#t-root') || !$.id('postForm'))) { return; }

    const root = $.el('div', {className: 'captcha-root'});
    root.tabIndex = -1;
    this.nodes = {root};

    $.addClass(QR.nodes.el, 'has-captcha', 'captcha-t');
    $.after(QR.nodes.com.parentNode, root);

    CaptchaTrainingLog.skipUpload = (id) => CaptchaCloudReport.cloudSolved(id);
    $.on(d, 'QRPostSuccessful', () => { CaptchaTrainingLog.notePostSuccessful(); CaptchaCloudReport.postAccepted(); });
    CaptchaTrainingLog.sendPending();
    if (Conf['Captcha Solver'] === 'browser') {
      solverReady().then(ok => ok && warmBrowserSolver()).catch(err => console.warn('[Captcha Solver: browser]', err));
    }
  },

  moreNeeded() {},

  getThread() {
    return {
      boardID: g.BOARD!.ID,
      threadID: QR.posts[0].thread === 'new' ? '0' : ('' + QR.posts[0].thread),
    };
  },

  setup(focus?: boolean, force?: boolean) { // loose: force unused here, kept for union-compat with Captcha.v2.setup
    if (!this.isEnabled) { return; }
    const TCaptcha = getTCaptcha();
    if (!TCaptcha?.init) {
      QR.error('Captcha unavailable. Reload the page and try again.');
      return;
    }
    this.patchFormatter(TCaptcha);
    this.setStacked(!!Conf['Enhanced Captcha'], TCaptcha);

    if (!this.nodes.container) {
      this.nodes.container = $.el('div', {className: 'captcha-container'});
      $.prepend(this.nodes.root, this.nodes.container);
      this.currentThread = this.getThread();
      TCaptcha.init(this.nodes.container, this.currentThread.boardID, +this.currentThread.threadID);
      this.setStacked(!!Conf['Enhanced Captcha'], TCaptcha);
      TCaptcha.setErrorCb?.((message: string) => this.onServiceError(message));
      if (Conf['Auto-load captcha'] || this.pendingSubmitIntent) {
        TCaptcha.load(this.currentThread.boardID, this.currentThread.threadID);
        this.setState('loading');
      }
    } else if (Conf['Auto-load captcha'] && Conf['Enhanced Captcha']) {
      $('#t-load', this.nodes.container)?.click();
      this.setState('loading');
    }

    this.ensureLoadButtonHook();
    this.ensureQrFocusHook();
    this.ensureStatusNode();
    this.ensureProgressNode();
    this.ensureCrumbsNode();
    this.ensureStyleChangeHook();
    this.loadTipDismissed();
    if (!this.cachedButtons?.length) {
      this.setState('idle');
      this.updateProgress();
    }
    this.startThemeObservers();
    this.applyAdaptiveTextColors();

    if (focus) { $('#t-resp')?.focus(); }
  },

  destroy() {
    if (!this.isEnabled || !this.nodes.container) { return; }
    getTCaptcha()?.destroy?.();
    $.rm(this.nodes.container);
    delete this.nodes.container;
    this.cachedButtons = [];
    this.currentHighlightIndex = -1;
    this.crumbHighlightIndex = -1;
    this.answerHistory = [];
    this.editingIndex = null;
    this.pendingSubmitIntent = false;
    this.challengeExpiresAt = 0;
    clearTimeout(this.expiryTimer);
    this.stopThemeObservers();
    this.setState('idle');
  },

  updateThread() {
    if (!this.isEnabled) { return; }
    const {boardID, threadID} = (this.currentThread || {});
    const next = this.getThread();
    if ((next.boardID !== boardID) || (next.threadID !== threadID)) {
      this.destroy();
      this.setup();
    }
  },

  parseCssColor(value: string | null | undefined) {
    const match = /rgba?\(([^)]+)\)/i.exec(value || '');
    if (!match) { return null; }
    const parts = match[1].split(',').map(part => part.trim());
    if (parts.length < 3) { return null; }
    const r = Number(parts[0]);
    const g = Number(parts[1]);
    const b = Number(parts[2]);
    const a = parts[3] == null ? 1 : Number(parts[3]);
    if ([r, g, b, a].some(Number.isNaN)) { return null; }
    return { r, g, b, a };
  },

  getBackgroundColor(node: Element | null) {
    for (let el: Element | null = node; el; el = el.parentElement) {
      const color = this.parseCssColor(getComputedStyle(el).backgroundColor);
      if (color && color.a > 0) { return color; }
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  },

  luminance({ r, g, b }: { r: number; g: number; b: number }) {
    const toLinear = (channel: number) => {
      const c = channel / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  },

  contrast(a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }) {
    const la = this.luminance(a);
    const lb = this.luminance(b);
    const [max, min] = la > lb ? [la, lb] : [lb, la];
    return (max + 0.05) / (min + 0.05);
  },

  pickReadableTextColor(node: Element | null) {
    const bg = this.getBackgroundColor(node);
    const light = { r: 245, g: 245, b: 245 };
    const dark = { r: 17, g: 17, b: 17 };
    return this.contrast(light, bg) >= this.contrast(dark, bg) ? 'rgb(245, 245, 245)' : 'rgb(17, 17, 17)';
  },

  applyAdaptiveTextColors() {
    const container = this.nodes?.container;
    if (!container) { return; }
    const onDark = this.pickReadableTextColor(container) === 'rgb(245, 245, 245)';
    container.style.setProperty('--fourchanx-captcha-warn-text', onDark ? '#e2b54f' : '#8a5a00');

    for (const el of container.querySelectorAll('#t-load, #t-next')) {
      const color = this.pickReadableTextColor(el);
      el.style.setProperty('color', color, 'important');
      el.style.setProperty('-webkit-text-fill-color', color, 'important');
    }

    for (const el of container.querySelectorAll('#t-msg, #t-desc, #t-task, .fourchanx-captcha-load-hint, .fourchanx-captcha-status-text, .fourchanx-captcha-progress, .fourchanx-captcha-crumb, .fourchanx-captcha-answer')) {
      const color = this.pickReadableTextColor(el);
      el.style.setProperty('color', color, 'important');
      el.style.setProperty('-webkit-text-fill-color', color, 'important');
    }
  },

  scheduleAdaptiveTextColors() {
    if (this.adaptiveColorRaf) { return; }
    this.adaptiveColorRaf = requestAnimationFrame(() => {
      this.adaptiveColorRaf = 0;
      this.applyAdaptiveTextColors();
    });
    // Theme scripts often update classes first, then apply final CSS a tick later.
    // Run a short settle burst so contrast is correct on the first click.
    this.themeSettleTimers ||= [];
    for (const delay of [0, 40, 120]) {
      this.themeSettleTimers.push(setTimeout(() => this.applyAdaptiveTextColors(), delay));
    }
  },

  startThemeObservers() {
    if (this.themeObserver) { return; }
    const onChange = () => this.scheduleAdaptiveTextColors();

    this.themeObserver = new MutationObserver(onChange);
    this.themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'style']
    });
    if (document.body) {
      this.themeObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ['class', 'style']
      });
    }

    this.headObserver = new MutationObserver(onChange);
    this.headObserver.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true
    });

    this.prefersDarkQuery = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (this.prefersDarkQuery?.addEventListener) {
      this.prefersDarkListener = onChange;
      this.prefersDarkQuery.addEventListener('change', this.prefersDarkListener);
    }
  },

  stopThemeObservers() {
    this.themeObserver?.disconnect();
    this.themeObserver = null;
    this.headObserver?.disconnect();
    this.headObserver = null;
    if (this.prefersDarkQuery?.removeEventListener && this.prefersDarkListener) {
      this.prefersDarkQuery.removeEventListener('change', this.prefersDarkListener);
    }
    this.prefersDarkListener = null;
    this.prefersDarkQuery = null;
    if (this.adaptiveColorRaf) {
      cancelAnimationFrame(this.adaptiveColorRaf);
      this.adaptiveColorRaf = 0;
    }
    if (this.themeSettleTimers?.length) {
      for (const timer of this.themeSettleTimers) {
        clearTimeout(timer);
      }
      this.themeSettleTimers = [];
    }
  },

  getOne() {
    if (!this.nodes.container) { return null; }
    if (this.isChallengeExpired()) {
      this.expireChallenge();
      return null;
    }

    const response = $(`[name='t-response']`, this.nodes.container)?.value?.trim();
    const challenge = $(`[name='t-challenge']`, this.nodes.container)?.value?.trim();

    if (response) {
      if (!challenge) { return null; }
      CaptchaTrainingLog.noteSubmitted(challenge, response);
      CaptchaCloudReport.noteSubmitted(challenge, response);
      return {
        't-response': response,
        't-challenge': challenge,
      };
    }

    let isVerificationNotRequired = false;
    for (const el of this.nodes.container.querySelectorAll('#t-msg, #t-task, #t-desc, .fourchanx-captcha-load-hint, .fourchanx-captcha-status-text')) {
      if (/Verification not required/i.test(el.textContent || '')) {
        isVerificationNotRequired = true;
        break;
      }
    }
    if (!isVerificationNotRequired || !challenge) { return null; }

    // Keep the challenge token for "verification not required" submissions.
    return {
      't-response': '',
      't-challenge': challenge,
    };

  },

  setUsed() {
    this.challengeExpiresAt = 0;
    clearTimeout(this.expiryTimer);
    this.renderAnswerStack(null, false);
    if (this.isEnabled && this.nodes.container) {
      getTCaptcha()?.clearChallenge?.();
      this.setState('idle');
      this.updateProgress();
    }
  },

  isChallengeExpired() {
    return this.challengeExpiresAt > 0 && Date.now() >= this.challengeExpiresAt - EXPIRY_MARGIN_MS;
  },

  noteChallengeLoaded(challenge: any) { // loose: raw TCaptcha challenge JSON
    const ttl = Number(challenge?.ttl);
    const ms = ttl > 0 ? (ttl < 10000 ? ttl * 1000 : ttl) : DEFAULT_CHALLENGE_TTL_S * 1000;
    this.challengeExpiresAt = Date.now() + ms;
    clearTimeout(this.expiryTimer);
    const token = challenge?.challenge;
    this.expiryTimer = setTimeout(() => {
      const TCaptcha = getTCaptcha();
      if (TCaptcha?.challengeIdNode?.value === token && this.nodes?.container) {
        if (this.currentStyle() === 'invisible') {
          this.expireChallenge();
        } else {
          this.setStatusMessage('Captcha expired \u2014 a new one loads when you post', 'expired');
        }
      }
    }, Math.max(0, ms - EXPIRY_MARGIN_MS));
  },

  expireChallenge() {
    const TCaptcha = getTCaptcha();
    if (TCaptcha?.respNode) { TCaptcha.respNode.value = ''; }
    if (TCaptcha?.challengeIdNode) { TCaptcha.challengeIdNode.value = ''; }
    this.challengeExpiresAt = 0;
    clearTimeout(this.expiryTimer);
    this.answerHistory = [];
    this.editingIndex = null;
    this.cachedButtons = [];
    this.renderAnswerStack(null, false);
    this.setState('expired');
  },

  requestForSubmit(focus?: boolean) {
    this.pendingSubmitIntent = true;
    if (!this.nodes.container) {
      this.setup(focus);
      return;
    }
    this.setup(focus);
    const TCaptcha = getTCaptcha();
    const loading = $('#qr')?.classList.contains('captcha-t-state-loading');
    const unsolvedOnScreen = !!TCaptcha?.challengeIdNode?.value && !!TCaptcha?.tasks?.length && !this.isChallengeExpired();
    if (!loading && !unsolvedOnScreen) { this.forceLoad(); }
  },

  forceLoad() {
    if (!this.isEnabled || !this.nodes.container) { return; }
    const TCaptcha = getTCaptcha();
    if (!TCaptcha?.load) { return; }
    this.currentThread = this.getThread();
    TCaptcha.saveTicket?.(false);
    TCaptcha.clearChallenge?.();
    this.challengeExpiresAt = 0;
    TCaptcha.load(this.currentThread.boardID, this.currentThread.threadID);
    this.setState('loading');
  },

  occupied() {
    return !!this.nodes.container;
  },

  setState(state: CaptchaState) {
    const root = $('#qr');
    if (!root) { return; }
    for (const name of ['idle', 'loading', 'ready', 'complete', 'failed', 'expired']) {
      root.classList.remove(`captcha-t-state-${name}`);
    }
    root.classList.add(`captcha-t-state-${state}`);
    const container = this.nodes?.container;
    if (!container) { return; }
    const loadButton = $('#t-load', container);
    container.style.border = '2px solid transparent';
    container.style.borderRadius = '4px';
    if (loadButton) {
      loadButton.style.border = '';
      loadButton.style.borderRadius = '4px';
      loadButton.style.transition = 'border-color .2s ease';
      loadButton.style.opacity = '';
    }
    const invisible = this.currentStyle() === 'invisible';
    this.showSubmitBadge(null);
    if (invisible && state === 'loading') {
      this.setSolverBadge('solving', 0, 0, 0, this.pendingSubmitIntent ? 'Getting a captcha, will post once it\u2019s solved' : 'Getting a captcha\u2026');
      this.applyAdaptiveTextColors();
      this.syncReveal();
      return;
    }
    if (invisible && state === 'idle') {
      this.setStatusMessage(this.invisibleTipDismissed ? '' : 'Captcha loads and solves when you post', 'idle');
      if (!this.invisibleTipDismissed) { this.addTipDismiss(); }
      this.applyAdaptiveTextColors();
      this.syncReveal();
      return;
    }
    this.setStatusMessage({
      idle: '',
      loading: this.pendingSubmitIntent ? 'Getting a captcha, will post once it\u2019s solved' : '',
      ready: '',
      complete: captchaNarration(this.currentStyle(), 'complete'),
      failed: 'Failed.',
      expired: invisible ? '' : 'Expired.',
    }[state] || '', state);
    this.applyAdaptiveTextColors();
    this.syncReveal();
  },

  invisibleTipDismissed: false,
  invisibleTipLoaded: false,

  loadTipDismissed() {
    if (this.invisibleTipLoaded) { return; }
    this.invisibleTipLoaded = true;
    $.get({ 'Invisible Captcha Tip Dismissed': false }, (items: Record<string, any>) => {
      if (!items['Invisible Captcha Tip Dismissed']) { return; }
      this.invisibleTipDismissed = true;
      const hint = this.nodes?.container ? $('.fourchanx-captcha-load-hint', this.nodes.container) : null;
      if (hint?.querySelector('.fourchanx-captcha-tip-x')) { this.setStatusMessage('', 'idle'); }
      this.syncReveal();
    });
  },

  addTipDismiss() {
    const hint = this.nodes?.container ? $('.fourchanx-captcha-load-hint', this.nodes.container) : null;
    if (!hint) { return; }
    const x = $.el('button', { type: 'button', className: 'fourchanx-captcha-tip-x', textContent: '\u00d7', title: 'Got it, don\u2019t show this again' });
    x.addEventListener('click', (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      this.invisibleTipDismissed = true;
      $.set('Invisible Captcha Tip Dismissed', true);
      this.setStatusMessage('', 'idle');
      this.syncReveal();
    });
    $.add(hint, x);
  },

  syncReveal() {
    const root = $('#qr');
    if (!root) { return; }
    const reveal = invisibleReveal(this.currentStyle(), this.solving, !!this.cachedButtons?.length);
    root.classList.toggle('fourchanx-captcha-reveal', reveal);
    const tipShowing = !this.invisibleTipDismissed && root.classList.contains('captcha-t-state-idle');
    root.classList.toggle('fourchanx-captcha-collapsed', this.currentStyle() === 'invisible' && !reveal && !tipShowing && !this.attention);
    if (this.currentStyle() !== 'invisible') { this.showSubmitBadge(null); }
  },

  ensureLoadButtonHook() {
    const container = this.nodes?.container;
    if (!container) { return; }
    const loadButton = $('#t-load', container);
    if (!loadButton || loadButton.dataset.fourchanxHooked) { return; }
    loadButton.addEventListener('click', () => this.setState('loading'));
    loadButton.dataset.fourchanxHooked = '1';
  },

  ensureQrFocusHook() {
    const qr = $('#qr');
    if (!qr || qr.dataset.fourchanxCaptchaFocusHook) { return; }
    qr.dataset.fourchanxCaptchaFocusHook = '1';
    qr.addEventListener('click', (e: MouseEvent) => {
      if (!(e.target instanceof Element)) { return; }
      if (!this.nodes?.root || !this.nodes.container) { return; }
      if (this.nodes.root.contains(e.target)) {
        if (e.target.closest('input, textarea, select, [contenteditable]')) { return; }
        this.nodes.root.focus({preventScroll: true});
        return;
      }
      if (e.target.closest('input, textarea, select, button, a, label, [contenteditable]')) { return; }
      if (!this.cachedButtons?.length && !this.reviewCrumbs().length) { return; }
      this.nodes.root.focus({preventScroll: true});
    });
  },

  ensureStyleChangeHook() {
    if (this.styleChangeHooked) { return; }
    this.styleChangeHooked = true;
    $.on(d, 'StackedCaptchaStyleChanged', () => {
      const TCaptcha = getTCaptcha();
      if (!this.isEnabled || !TCaptcha || !this.nodes?.container) { return; }
      this.setStacked(!!Conf['Enhanced Captcha'], TCaptcha);
      if (!Conf['Enhanced Captcha']) { return; }
      if (TCaptcha.tasks?.length && TCaptcha.taskId >= TCaptcha.tasks.length) {
        this.showReview(TCaptcha);
      } else {
        this.renderCrumbs(TCaptcha);
      }
    });
  },

  qrHasFocus() {
    const qr = $('#qr');
    const ae = document.activeElement;
    return !!(qr && ae && ae !== document.body && qr.contains(ae));
  },

  restoreFocus() {
    if (this.qrHasFocus()) { return; }
    this.nodes?.root?.focus?.({preventScroll: true});
  },

  ensureStatusNode() {
    const container = this.nodes?.container;
    if (!container) { return; }
    const ctrl = $('#t-ctrl', container);
    const loadButton = $('#t-load', container);
    if (!ctrl || !loadButton || $('.fourchanx-captcha-load-hint', ctrl)) { return; }
    const hint = $.el('span', {
      className: 'fourchanx-captcha-load-hint'
    });
    loadButton.after(hint);
  },

  setStatusMessage(text: string, state: CaptchaState = 'idle') {
    const container = this.nodes?.container;
    if (!container) { return; }
    const statusNode = $('.fourchanx-captcha-load-hint', container);
    if (!statusNode) { return; }
    for (const name of ['idle', 'loading', 'ready', 'complete', 'failed', 'expired']) {
      statusNode.classList.remove(`state-${name}`);
    }

    if (!text) {
      statusNode.replaceChildren();
      return;
    }

    statusNode.classList.add(`state-${state}`);
    statusNode.replaceChildren();

    const icon = captchaStatusIcons[state as keyof typeof captchaStatusIcons];
    if (icon) {
      const iconNode = $.el('span', {
        className: `fourchanx-captcha-status-icon state-${state}`,
        title: this.plainStatusMessage(text)
      });
      iconNode.innerHTML = icon;
      statusNode.appendChild(iconNode);
    }

    const message = $.el('span', {
      className: 'fourchanx-captcha-status-text'
    });
    this.appendStatusMessage(message, text);
    statusNode.appendChild(message);
    this.applyAdaptiveTextColors();
  },

  decodeStatusMessage(text: string) {
    const decoder = document.createElement('textarea');
    decoder.innerHTML = `${text || ''}`;
    return decoder.value;
  },

  setSolverBadge(kind: 'solving' | 'solved' | 'partial', pct: number, filled: number, total: number, title: string) {
    const container = this.nodes?.container;
    const statusNode = container ? $('.fourchanx-captcha-load-hint', container) : null;
    if (!statusNode) { return; }
    for (const name of ['idle', 'loading', 'ready', 'complete', 'failed', 'expired']) {
      statusNode.classList.remove(`state-${name}`);
    }
    statusNode.classList.add(`state-${kind === 'solving' ? 'loading' : kind === 'solved' ? 'complete' : 'ready'}`);
    const r = 7, c = 2 * Math.PI * r;
    const frac = kind === 'partial' && total ? filled / total : 1;
    const badge = $.el('span', { className: `fourchanx-captcha-badge ${kind}`, title });
    badge.innerHTML =
      `<svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true">` +
      `<circle class="track" cx="9" cy="9" r="${r}"/>` +
      `<circle class="ring" cx="9" cy="9" r="${r}" style="stroke-dasharray:${(c * frac).toFixed(2)} ${c.toFixed(2)};--c:${c.toFixed(2)}"/>` +
      (kind === 'solved' ? `<path class="tick" d="M5.6 9.3l2.2 2.2 4.6-4.8"/>` : kind === 'partial' ? `<text class="q" x="9" y="12.2" text-anchor="middle">?</text>` : '') +
      `</svg>`;
    const label = kind === 'solved' ? (pct >= 0 ? `${pct}%` : '') : kind === 'partial' ? `${total - filled} to pick` : '';
    if (label) { $.add(badge, $.el('span', { className: 'fourchanx-captcha-badge-text', textContent: label })); }
    statusNode.replaceChildren(badge);
    this.applyAdaptiveTextColors();
    if (this.currentStyle() === 'invisible') { this.showSubmitBadge(badge.cloneNode(true) as HTMLElement); }
  },

  // 4chan's captcha frame (#t-frame) only lives until the captcha arrives, normally a second or two.
  // Still there after FRAME_CHECK_MS means Cloudflare is checking inside it, which may need a tap.
  watchFrame() {
    clearInterval(this.frameWatch);
    const started = Date.now();
    this.frameWatch = setInterval(() => {
      const frame = getTCaptcha()?.frameNode as HTMLElement | null | undefined;
      if (!frame?.isConnected) {
        clearInterval(this.frameWatch);
        if (this.attention === 'check') { this.setAttention(''); }
        return;
      }
      if (this.attention !== 'check' && Date.now() - started >= FRAME_CHECK_MS) { this.setAttention('check'); }
    }, 500);
  },

  showWait(seconds: number, message: string) {
    clearInterval(this.waitTicker);
    if (!(seconds > 0) || this.currentStyle() !== 'invisible') { return; }
    const until = Date.now() + seconds * 1000;
    const text = (message || 'Please wait a while.').replace(/\s*\d+\s*(?:seconds?|s)\b.*$/i, '').trim() || 'Please wait a while.';
    const tick = () => {
      const left = Math.ceil((until - Date.now()) / 1000);
      if (left <= 0) {
        clearInterval(this.waitTicker);
        if (this.attention === 'wait') { this.setAttention(''); }
        return;
      }
      this.setAttention('wait', `${text} (${left}s)`);
    };
    tick();
    this.waitTicker = setInterval(tick, 1000);
  },

  setAttention(kind: '' | 'check' | 'wait', text = '') {
    const was = this.attention;
    this.attention = kind;
    $('#qr')?.classList.toggle('fourchanx-captcha-check', kind === 'check');
    const hint = this.nodes?.container ? $('.fourchanx-captcha-load-hint', this.nodes.container) : null;
    if (kind === 'check') {
      this.setStatusMessage(CHECK_MESSAGE, 'loading');
    } else if (kind === 'wait') {
      this.setStatusMessage(text, 'expired');
    } else if (was && hint && (hint.textContent?.includes(CHECK_MESSAGE) || /\(\d+s\)\s*$/.test(hint.textContent || ''))) {
      this.setStatusMessage('', 'idle');
    }
    this.syncReveal();
  },

  onCaptchaWait(seconds: number, message = '') {
    this.showWait(seconds, message);
    this.showSubmitBadge(null);
    if (!(seconds > 0) || !this.pendingSubmitIntent) { return; }
    QR.cooldown.addCaptchaWait(seconds);
    QR.cooldown.auto = true;
    QR.status();
  },

  onServiceError(message: string) {
    if (!message) { return; }
    this.setState('failed');
    this.setStatusMessage(message, 'failed');
    this.showSubmitBadge(null);
    const seconds = parseWaitSeconds(message);
    if (seconds > 0) {
      this.onCaptchaWait(seconds, message);
      return;
    }
    this.pendingSubmitIntent = false;
    QR.cooldown.auto = false;
    QR.status();
    QR.error(message);
  },

  showSubmitBadge(badge: HTMLElement | null) {
    const button = QR.nodes?.status as HTMLInputElement | undefined;
    let overlay = $('.fourchanx-qr-submit-badge', $('#qr') || d.body) as HTMLElement | null;
    if (!badge || !button || !button.isConnected || QR.cooldown.seconds > 0) {
      clearTimeout(this.submitBadgeTimer);
      overlay?.remove();
      return;
    }
    const parent = button.parentElement;
    if (!parent) { return; }
    if (!overlay) {
      overlay = $.el('span', { className: 'fourchanx-qr-submit-badge' });
      $.after(button, overlay);
    }
    if (getComputedStyle(parent).position === 'static') { parent.style.position = 'relative'; }
    const cs = getComputedStyle(button);
    overlay.style.left = `${button.offsetLeft}px`;
    overlay.style.top = `${button.offsetTop}px`;
    overlay.style.width = `${button.offsetWidth}px`;
    overlay.style.height = `${button.offsetHeight}px`;
    overlay.style.background = cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' ? cs.backgroundColor : cs.backgroundImage !== 'none' ? '' : getComputedStyle(parent).backgroundColor;
    overlay.style.backgroundImage = cs.backgroundImage;
    overlay.style.borderRadius = cs.borderRadius;
    overlay.style.color = cs.color;
    overlay.title = badge.title;
    overlay.classList.remove('leaving');
    overlay.replaceChildren(badge);
    clearTimeout(this.submitBadgeTimer);
    if (badge.classList.contains('solved')) {
      const shown = overlay;
      this.submitBadgeTimer = setTimeout(() => {
        shown.classList.add('leaving');
        this.submitBadgeTimer = setTimeout(() => { if (shown.classList.contains('leaving')) { shown.remove(); } }, 300);
      }, 2200);
    }
  },

  submitBadgeTimer: 0 as any,

  plainStatusMessage(text: string) {
    const html = document.createElement('div');
    html.innerHTML = this.decodeStatusMessage(text);
    return html.textContent || '';
  },

  appendStatusMessage(parent: Node, text: string) {
    const html = document.createElement('div');
    html.innerHTML = this.decodeStatusMessage(text);

    const appendSafe = (node: ChildNode) => {
      if (node.nodeType === Node.TEXT_NODE) {
        parent.appendChild(document.createTextNode(node.textContent || ''));
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) { return; }
      const elNode = node as Element;

      if (elNode.localName === 'a') {
        const href = elNode.getAttribute('href') || '';
        if (/^https?:\/\//i.test(href)) {
          const link = document.createElement('a');
          link.href = href;
          link.target = '_blank';
          link.rel = 'noopener';
          link.textContent = node.textContent || href;
          parent.appendChild(link);
          return;
        }
      }

      parent.appendChild(document.createTextNode(node.textContent || ''));
    };

    for (const node of Array.from(html.childNodes)) {
      appendSafe(node);
    }
  },

  messageStateFromText(text: string): CaptchaState {
    const plain = this.plainStatusMessage(text).toLowerCase();
    if (/expired/.test(plain)) { return 'expired'; }
    if (/done|verification not required/.test(plain)) { return 'complete'; }
    if (/error|failed|couldn\'t|mistyped|malfunctioned/.test(plain)) { return 'failed'; }
    if (/loading/.test(plain)) { return 'loading'; }
    return 'idle';
  },

  formatTaskMessage(text: string, state: CaptchaState) {
    const icon = captchaStatusIcons[state as keyof typeof captchaStatusIcons] || captchaStatusIcons.idle;
    return `<div id="t-desc" class="tcaptcha-message state-${state}">` +
      `<span class="tcaptcha-message-icon" aria-hidden="true">${icon}</span>` +
      `<span class="tcaptcha-message-text">${text || ''}</span>` +
    `</div>`;
  },

  ensureProgressNode() {
    const container = this.nodes?.container;
    if (!container) { return; }
    const ctrl = $('#t-ctrl', container);
    if (!ctrl || $('.fourchanx-captcha-progress', ctrl)) { return; }
    const progress = $.el('span', {
      className: 'fourchanx-captcha-progress'
    });
    $.add(ctrl, progress);
  },

  updateProgress(TCaptcha?: any) { // loose: vendor TCaptcha global is typed any
    const container = this.nodes?.container;
    if (!container) { return; }
    const progress = $('.fourchanx-captcha-progress', container);
    if (!progress) { return; }
    const tasks = TCaptcha?.tasks;
    if (!tasks?.length || !isFinite(TCaptcha?.taskId)) {
      progress.textContent = '';
      return;
    }
    const current = Math.min(TCaptcha.taskId + 1, tasks.length);
    progress.textContent = `${current}/${tasks.length}`;
  },

  formatDescription(str: string) {
    if (!str) { return ''; }
    return str
      .replace(/Use the scroll bar below to\s*|,\s*then click next\.?/gi, '')
      .replace(/(?:^|>)\s*([a-z])/i, (m: string) => m.toUpperCase()) + '.';
  },

  updateHighlight() {
    this.cachedButtons ||= [];
    this.cachedButtons.forEach((btn: HTMLElement, index: number) => {
      const isActive = index === this.currentHighlightIndex;
      btn.classList.toggle('active', isActive);
      if (isActive) {
        btn.scrollIntoView({block: 'nearest'});
      }
    });
  },

  reviewCrumbs(): HTMLElement[] {
    const container = this.nodes?.container;
    if (!container) { return []; }
    return Array.from(container.querySelectorAll('.fourchanx-captcha-crumb, .fourchanx-captcha-answer'));
  },

  renderAnswerStack(TCaptcha: any, show: boolean) { // loose: vendor TCaptcha global is typed any
    const container = this.nodes?.container;
    const taskNode: HTMLElement | null = container ? $('#t-task', container) : null;
    let stack: HTMLElement | null = container ? $('.fourchanx-captcha-answers', container) : null;
    if (stack && taskNode && taskNode.parentNode === stack) { $.after(stack, taskNode); }
    taskNode?.classList.remove('fourchanx-captcha-editing', 'fourchanx-captcha-current');
    delete taskNode?.dataset.step;
    if (!show || !taskNode) {
      stack?.remove();
      return;
    }
    if (!stack) { stack = $.el('div', {className: 'fourchanx-captcha-answers'}) as HTMLElement; }
    if (stack.nextElementSibling !== taskNode) { $.before(taskNode, stack); }
    stack.replaceChildren();
    const history = this.answerHistory || [];
    const total = TCaptcha?.tasks?.length || 0;
    const solving = this.editingIndex == null && TCaptcha?.taskId < total && history[TCaptcha.taskId] == null &&
      !!this.cachedButtons?.length;
    const anyAnswered = history.some((a: number | null) => a != null);

    for (let i = 0; i < total; i++) {
      if (i === this.editingIndex) {
        taskNode.classList.add('fourchanx-captcha-editing');
        taskNode.dataset.step = String(i + 1);
        $.add(stack, taskNode);
        continue;
      }
      if (solving && i === TCaptcha.taskId) {
        taskNode.classList.add('fourchanx-captcha-current');
        taskNode.dataset.step = String(i + 1);
        $.add(stack, taskNode);
        continue;
      }
      if (history[i] == null) {
        if (!anyAnswered) { continue; }
        const gap = $.el('button', {type: 'button', className: 'fourchanx-captcha-answer missing', title: `Answer ${i + 1} still needs picking -- click to do it now`});
        $.add(gap, $.el('span', {className: 'fourchanx-captcha-answer-num', textContent: String(i + 1)}));
        $.add(gap, $.el('span', {className: 'fourchanx-captcha-answer-missing', textContent: 'Not answered yet'}));
        gap.addEventListener('click', () => this.editAnswer(i, TCaptcha));
        $.add(stack, gap);
        continue;
      }
      const task = TCaptcha?.tasks?.[i];
      const items: string[] = Array.isArray(task?.items) ? task.items : [];
      const pick = history[i];
      const row = $.el('button', {type: 'button', className: 'fourchanx-captcha-answer'});
      $.add(row, $.el('span', {className: 'fourchanx-captcha-answer-num', textContent: String(i + 1)}));
      if (isStripTask(items)) {
        row.classList.add('strip');
        const target = this.taskChipImage(task, null);
        if (target) { $.add(row, $.el('img', {src: target, alt: '', className: 'fourchanx-captcha-answer-target', title: 'The object to find'})); }
        if (items[pick]) { $.add(row, $.el('img', {src: `data:image/png;base64,${items[pick]}`, alt: ''})); }
      } else {
        items.forEach((bitmap, j) => {
          const img = $.el('img', {src: `data:image/png;base64,${bitmap}`, alt: ''});
          if (j === pick) { img.classList.add('picked'); }
          $.add(row, img);
        });
      }
      row.title = `Click to change answer ${i + 1}`;
      if (i === this.crumbHighlightIndex) { row.classList.add('active'); }
      row.addEventListener('click', () => this.editAnswer(i, TCaptcha));
      $.add(stack, row);
    }
  },

  updateCrumbHighlight() {
    this.reviewCrumbs().forEach((chip: HTMLElement, index: number) => {
      const isActive = index === this.crumbHighlightIndex;
      chip.classList.toggle('active', isActive);
      if (isActive) {
        chip.scrollIntoView({block: 'nearest'});
      }
    });
  },

  initializeEventHandler(container: HTMLElement | null, TCaptcha: any) { // loose: vendor TCaptcha global is typed any
    if (!container || container.dataset.hasFourChanXStackedClick) { return; }
    container.addEventListener('click', (e: MouseEvent) => {
      if (!(e.target instanceof Element)) { return; }
      const button = e.target.closest('.tcaptcha-image');
      if (!button || !this.cachedButtons?.length) { return; }
      const index = this.cachedButtons.indexOf(button);
      if (index !== -1) {
        this.submitCaptchaAnswer(index, TCaptcha);
      }
    });
    container.dataset.hasFourChanXStackedClick = '1';
  },

  createImageGrid(TCaptcha: any) { // loose: vendor TCaptcha global is typed any
    const container = $('#t-task', this.nodes.container);
    const task = TCaptcha.getCurrentTask?.();
    if (!TCaptcha.node || !container || !task) { return; }
    const hadFocus = this.qrHasFocus();
    this.setState('ready');
    this.updateProgress(TCaptcha);

    TCaptcha.node.style.height = 'auto';
    TCaptcha.node.style.overflow = 'visible';

    let descriptionHTML = '';
    if (task.img) {
      descriptionHTML = `<div id="t-desc"><img src="data:image/png;base64,${task.img}" alt=""></div>`;
    } else if (task.str) {
      descriptionHTML = `<div id="t-desc">${this.formatDescription(task.str)}</div>`;
    } else {
      descriptionHTML = '<div id="t-desc"></div>';
    }

    const imageHTMLs = (task.items || []).map((bitmap: string, i: number) =>
      `<button type="button" class="tcaptcha-image"${i < 9 ? ` data-key="${i + 1}"` : ''}>
        <img src="data:image/png;base64,${bitmap}" alt="">
      </button>`
    ).join('');

    container.innerHTML = descriptionHTML + imageHTMLs;

    this.cachedButtons = Array.from(container.querySelectorAll('.tcaptcha-image'));
    this.currentHighlightIndex = -1;
    this.crumbHighlightIndex = -1;
    this.initializeEventHandler(container, TCaptcha);
    TCaptcha.taskNode = container;
    this.ensureCrumbsNode();
    this.renderCrumbs(TCaptcha);
    this.applyAdaptiveTextColors();
    if (hadFocus) { this.restoreFocus(); }
  },

  // True once we've fired an auto-submit for the current captcha state, so the
  // solved-challenge path and the "verification not required" path can't both
  // submit the same post. Cleared whenever the captcha leaves the complete state.
  _autoSubmitted: false,
  pendingSubmitIntent: false,
  // Invisible mode stays out of the way until you have to act: '' none, 'check' a Cloudflare check
  // in 4chan's captcha frame, 'wait' 4chan's "Please wait a while" before the next captcha.
  attention: '' as '' | 'check' | 'wait',
  frameWatch: 0 as any,
  waitTicker: 0 as any,
  challengeExpiresAt: 0,
  expiryTimer: 0 as any,
  // loose: late-assigned singleton state
  isEnabled: false,
  nodes: null as any,
  answerHistory: null as any,
  editingIndex: null as any,
  cachedButtons: null as any,
  currentHighlightIndex: -1 as number,
  crumbHighlightIndex: -1 as number,
  currentThread: null as any,
  adaptiveColorRaf: 0 as any,
  themeSettleTimers: null as any,
  themeObserver: null as any,
  headObserver: null as any,
  prefersDarkQuery: null as any,
  prefersDarkListener: null as any,
  keyHandlerInstalled: false,
  formatterPatched: false,
  styleChangeHooked: false,
  solving: false,

  // Auto-submit the post when "Post on Captcha Completion" is on and the captcha
  // is satisfied -- whether that's a solved challenge or 4chan reporting that no
  // verification is required. Only fires when the QR actually has something to
  // post (a real comment or a file), so an auto-loaded "not required" on an
  // empty QR -- or one holding only an inserted quote -- doesn't submit.
  maybeAutoSubmit() {
    if (this._autoSubmitted) { return false; }
    if (QR.cooldown.auto) { return false; }
    if (!this.pendingSubmitIntent) {
      if (!Conf['Post on Captcha Completion']) { return false; }
      // Only auto-submit a "no captcha required" when the user loaded the captcha
      // themselves. With Auto-load on, the captcha loads on QR open, so a "not
      // required" there would fire a restored draft nobody asked to send -- skip it.
      // (Auto-load off => the captcha only loads on a manual "get captcha" click,
      // which is the user signalling intent to post.) Solving an actual challenge
      // submits via submitCaptchaAnswer regardless of this. A pending submit intent
      // (Submit pressed with no captcha loaded) bypasses both checks -- the user
      // already asked to post.
      if (Conf['Auto-load captcha']) { return false; }
    }
    const post = QR.posts?.[0];
    const com = (QR.nodes?.com?.value || '').trim();
    const quoted = (post?.quotedText || '').trim();
    // Don't fire on an empty/quote-only QR (e.g. an accidental get-captcha click).
    const hasContent = (com.length > 0 && com !== quoted) || !!post?.file;
    if (!hasContent) { return false; }
    this._autoSubmitted = true;
    this.pendingSubmitIntent = false;
    QR.submit();
    return true;
  },

  submitCaptchaAnswer(imageNumber: number, TCaptcha: any) { // loose: vendor TCaptcha global is typed any
    if (!TCaptcha?.respNode || !TCaptcha.tasks || imageNumber < 0) { return; }
    const lastIndex = TCaptcha.tasks.length - 1;
    if (lastIndex < 0) { return; }

    // Store the pick per-task (not by blind concatenation) so any one answer
    // can be re-edited later, then rebuild the response string from truth.
    (this.answerHistory ||= [])[TCaptcha.taskId] = imageNumber;
    this.syncResponse(TCaptcha);

    // Re-editing a single step: apply it, then go to review only if every task
    // is now answered, otherwise resume at the next unanswered task.
    if (this.editingIndex != null) {
      this.closeEdit(TCaptcha);
      return;
    }

    const nextId = this.firstMissing(TCaptcha, TCaptcha.taskId + 1);
    if (nextId !== -1) {
      TCaptcha.setTaskId(nextId);
      this.createImageGrid(TCaptcha);
    } else if ((Conf['Post on Captcha Completion'] || this.pendingSubmitIntent) && !QR.cooldown.auto) {
      this.submitNow(TCaptcha);
    } else {
      // Land on an editable review screen instead of a dead-end "Done."
      this.showReview(TCaptcha);
    }
  },

  submitNow(TCaptcha: any) { // loose: vendor TCaptcha global is typed any
    this._autoSubmitted = true;
    this.pendingSubmitIntent = false;
    TCaptcha.taskId = TCaptcha.tasks.length;
    this.cachedButtons = [];
    this.renderCrumbs(TCaptcha);
    TCaptcha.setTaskNodeContent('Done.');
    this.setState('complete');
    this.updateProgress(TCaptcha);
    this.cachedButtons = [];
    this.currentHighlightIndex = -1;
    QR.submit();
  },

  solverChoice(): AutoSolver | null {
    const v = Conf['Captcha Solver'];
    if (extraSolver && v === extraSolver.id) { return v; }
    return v === 'browser' || v === 'cloud' ? v : null;
  },

  solvingTimer: 0 as any,

  showSolving(label: string) {
    this.hideSolving();
    const container = $('#t-task', this.nodes?.container);
    if (!container) { return; }
    const text = $.el('span', { className: 'captcha-solving-text', textContent: label });
    const overlay = $.el('div', { className: 'captcha-solving' });
    $.add(overlay, [$.el('span', { className: 'captcha-solving-ring' }), text]);
    $.add(container, overlay);
    const started = Date.now();
    this.solvingTimer = setInterval(() => {
      if (!overlay.isConnected) { this.hideSolving(); return; }
      const secs = Math.floor((Date.now() - started) / 1000);
      if (secs >= 3) { text.textContent = `${label} ${secs}s`; }
    }, 1000);
  },

  hideSolving() {
    clearInterval(this.solvingTimer);
    this.solvingTimer = 0;
    this.nodes?.container?.querySelectorAll('.captcha-solving').forEach((el: Element) => el.remove());
  },

  async runSolver(solver: AutoSolver, challenge: any): Promise<{result: SolveResult, used: AutoSolver}> { // loose: vendor TCaptcha challenge
    if (extraSolver && solver === extraSolver.id) { return { result: await extraSolver.solve(challenge), used: solver }; }
    if (solver !== 'cloud') { return { result: await browserSolveTasks(challenge), used: 'browser' }; }
    try {
      return { result: await cloudSolveTasks(challenge), used: 'cloud' };
    } catch (err) {
      if (!await solverReady().catch(() => false)) { throw err; }
      console.warn('[Captcha Solver: cloud] falling back to the Browser solver', err);
      this.showSolving('Cloud unavailable, solving in your browser\u2026');
      return { result: await browserSolveTasks(challenge), used: 'browser' };
    }
  },

  async solveWithStatus(challenge: any, solver: AutoSolver, isStale: () => boolean): Promise<SolveResult | null> { // loose: vendor TCaptcha challenge
    const token = challenge?.challenge;
    this.setSolverBadge('solving', 0, 0, 0, 'Auto-solving\u2026');
    this.showSolving('Solving\u2026');
    this.solving = true;
    this.syncReveal();
    let result: SolveResult, used: AutoSolver;
    try {
      ({ result, used } = await this.runSolver(solver, challenge));
    } catch (err: any) { // loose: any thrown value
      console.warn(`[Captcha Solver: ${solver}]`, err);
      const blocked = /Content Security Policy|unsafe-eval/i.test(err?.message || '');
      const message = blocked ? 'Reload the page to start the Browser solver' : (err?.message || 'Captcha solver failed');
      if (!isStale()) {
        this.setStatusMessage('Auto-solve failed', 'failed');
        if (message !== this.lastSolverNotice) {
          this.lastSolverNotice = message;
          new Notice('warning', message, 15);
        }
      }
      return null;
    } finally {
      this.hideSolving();
      this.solving = false;
      this.syncReveal();
    }
    const logAs = extraSolver && used === extraSolver.id ? (extraSolver.logAs || used) : used;
    console.log(`[Captcha Solver: ${used}]`, result.answer, 'confidence', result.confidence);
    CaptchaTrainingLog.noteSolverAnswer(token, result.answer, result.confidence, used === 'cloud' ? 'browser' : logAs);
    if (used === 'cloud' && token) { CaptchaCloudReport.noteCloudAnswer(token, result.answer); }
    const root: HTMLElement | undefined = this.nodes?.root;
    if (root) {
      root.dataset.solverChallenge = token;
      root.dataset.solver = used === 'cloud' ? 'server' : logAs;
      root.dataset.solverAnswer = result.answer;
      root.dataset.solverConfidence = String(result.confidence);
      root.dataset.solverTaskConfidence = JSON.stringify(result.taskConfidence || []);
    }
    return isStale() ? null : result;
  },

  nativePlan: null as null | {token: string, tasks: any[], picks: (number | null)[]}, // loose: vendor TCaptcha task objects

  async autoSolveNative(TCaptcha: any, challenge: any, solver: AutoSolver) { // loose: vendor TCaptcha global/challenge are typed any
    const token = challenge?.challenge;
    const isStale = () =>
      TCaptcha.challengeIdNode?.value !== token ||
      TCaptcha.tasks !== challenge.tasks ||
      TCaptcha.taskId !== 0 ||
      !!TCaptcha.respNode?.value;
    const result = await this.solveWithStatus(challenge, solver, isStale);
    if (!result) { return; }
    const picks = result.choices.map((c, i) =>
      c != null && (result.taskConfidence?.[i] ?? 1) >= LOCAL_AUTO_POST_CONFIDENCE ? c : null);
    if (!picks.some(c => c != null)) {
      this.setStatusMessage('Solver unsure, solve this one manually', 'ready');
      return;
    }
    this.nativePlan = { token, tasks: challenge.tasks, picks };
    this.continueNative(TCaptcha);
  },

  continueNative(TCaptcha: any) { // loose: vendor TCaptcha global is typed any
    const plan = this.nativePlan;
    if (!plan || TCaptcha.challengeIdNode?.value !== plan.token || TCaptcha.tasks !== plan.tasks) { return; }
    const total = plan.picks.length;
    const step = advanceSure(plan.picks, TCaptcha.taskId, TCaptcha.respNode?.value ?? '');
    if (!step) { this.nativePlan = null; return; }
    const i = step.taskId;
    TCaptcha.respNode.value = step.response;
    if (i >= total) {
      this.nativePlan = null;
      if (TCaptcha.nextNode) { TCaptcha.nextNode.disabled = true; }
      TCaptcha.taskId = total;
      TCaptcha.toggleSlider?.(false);
      TCaptcha.__fourchanXOriginal.setTaskNodeContent.call(TCaptcha, 'Done.');
      this.setStatusMessage('Solved, ready to post', 'complete');
      return;
    }
    if (i !== TCaptcha.taskId) { TCaptcha.__fourchanXOriginal.setTaskId.call(TCaptcha, i); }
    this.setStatusMessage(`Step ${i + 1} of ${total}: solver unsure, solve it manually`, 'ready');
  },

  async autoSolve(TCaptcha: any, challenge: any, solver: AutoSolver) { // loose: vendor TCaptcha global/challenge are typed any
    const isStale = () =>
      TCaptcha.challengeIdNode?.value !== challenge?.challenge ||
      TCaptcha.tasks !== challenge.tasks ||
      this.answeredCount() > 0 ||
      this.editingIndex != null;
    const result = await this.solveWithStatus(challenge, solver, isStale);
    if (!result) { return; }

    const picks = result.choices.map((c, i) =>
      c != null && (result.taskConfidence?.[i] ?? 1) >= LOCAL_AUTO_POST_CONFIDENCE ? c : null);
    const filled = picks.filter(c => c != null).length;
    const total = result.choices.length;
    const conf = `${Math.round(result.confidence * 100)}%`;
    const note = `Solved ${filled}/${total} (confidence ${conf})`;
    if (!filled) {
      this.setStatusMessage(note, 'ready');
      return;
    }
    this.answerHistory = picks;
    this.syncResponse(TCaptcha);
    const next = this.firstMissing(TCaptcha);
    if (next === -1) {
      const sure = result.confidence >= LOCAL_AUTO_POST_CONFIDENCE;
      if (this.pendingSubmitIntent && sure && !this._autoSubmitted && !QR.cooldown.auto) {
        console.log(`[Captcha Solver: ${solver}] confident, auto-posting`);
        this.submitNow(TCaptcha);
        return;
      }
      this.showReview(TCaptcha);
      this.setSolverBadge('solved', Math.round(result.confidence * 100), filled, total,
        `Solved ${filled}/${total} \u00b7 confidence ${conf} \u00b7 ${sure ? 'ready to post' : 'check the answers, then post'}`);
    } else {
      TCaptcha.setTaskId(next);
      this.createImageGrid(TCaptcha);
      const left = picks.map((p, i) => (p == null ? i + 1 : null)).filter((n) => n != null);
      this.setSolverBadge('partial', Math.round(result.confidence * 100), filled, total,
        `Solved ${filled}/${total} \u00b7 the solver wasn\u2019t sure about step${left.length === 1 ? '' : 's'} ${left.join(', ')}, pick ${left.length === 1 ? 'it' : 'them'} yourself`);
    }
  },

  answeredCount() {
    return (this.answerHistory || []).filter((a: number | null) => a != null).length;
  },

  firstMissing(TCaptcha: any, from = 0) { // loose: vendor TCaptcha global is typed any
    const total = TCaptcha?.tasks?.length || 0;
    const h = this.answerHistory || [];
    for (let k = 0; k < total; k++) {
      const i = (from + k) % total;
      if (h[i] == null) { return i; }
    }
    return -1;
  },

  syncResponse(TCaptcha: any) { // loose: vendor TCaptcha global is typed any
    const total = TCaptcha?.tasks?.length || 0;
    const h = this.answerHistory || [];
    const gapped = Array.from({length: total}, (_, i) => h[i] == null ? '?' : String(h[i]));
    const firstGap = gapped.indexOf('?');
    if (TCaptcha?.respNode) { TCaptcha.respNode.value = (firstGap === -1 ? gapped : gapped.slice(0, firstGap)).join(''); }
    const root: HTMLElement | undefined = this.nodes?.root;
    if (root) {
      root.dataset.answers = gapped.join('');
      root.dataset.answersChallenge = TCaptcha?.challengeIdNode?.value || '';
    }
  },

  // Pick the best image to represent a task as a chip: the challenge image,
  // else the reference image embedded in the prompt, else the picked tile.
  taskChipImage(task: any, selectedIndex: number | null) { // loose: vendor TCaptcha task object is typed any
    if (!task) { return null; }
    if (task.img) { return `data:image/png;base64,${task.img}`; }
    if (typeof task.str === 'string' && /<img/i.test(task.str)) {
      const re = /<img[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi;
      let match, last = null;
      while ((match = re.exec(task.str))) { last = match[1]; }
      if (last) { return last; }
    }
    const bitmap = selectedIndex != null ? task.items?.[selectedIndex] : null;
    return bitmap ? `data:image/png;base64,${bitmap}` : null;
  },

  editAnswer(index: number, TCaptcha: any) { // loose: vendor TCaptcha global is typed any
    if (!TCaptcha?.tasks || index < 0 || index >= TCaptcha.tasks.length) { return; }
    // Toggle: clicking the chip you're already editing closes it again.
    if (this.editingIndex === index) {
      this.closeEdit(TCaptcha);
      return;
    }
    this.editingIndex = index;
    TCaptcha.setTaskId(index);
    this.createImageGrid(TCaptcha);
    // Highlight the tile previously chosen for this task.
    this.currentHighlightIndex = this.answerHistory?.[index] ?? 0;
    this.updateHighlight();
    this.renderCrumbs(TCaptcha);
  },

  // Leave edit mode: show review if every task is answered, else resume solving.
  closeEdit(TCaptcha: any) { // loose: vendor TCaptcha global is typed any
    const edited = this.editingIndex;
    this.editingIndex = null;
    const missing = this.firstMissing(TCaptcha, edited != null ? edited + 1 : 0);
    if (missing === -1) {
      this.showReview(TCaptcha);
      if (edited != null) {
        this.crumbHighlightIndex = edited;
        this.updateCrumbHighlight();
      }
    } else {
      TCaptcha.setTaskId(missing);
      this.createImageGrid(TCaptcha);
    }
  },

  showReview(TCaptcha: any) { // loose: vendor TCaptcha global is typed any
    if (!TCaptcha?.tasks?.length) { return; }
    const hadFocus = this.qrHasFocus();
    TCaptcha.taskId = TCaptcha.tasks.length;
    this.editingIndex = null;
    this.cachedButtons = [];
    this.currentHighlightIndex = -1;
    this.crumbHighlightIndex = -1;
    this.setState('complete');
    const taskNode = $('#t-task', this.nodes.container);
    if (taskNode) { taskNode.replaceChildren(); }
    this.setStatusMessage(captchaNarration(this.currentStyle(), 'review'), 'complete');
    if (this.currentStyle() === 'invisible') {
      const total = TCaptcha.tasks.length;
      this.setSolverBadge('solved', -1, total, total, 'Solved, ready to post');
    }
    this.updateProgress(TCaptcha);
    this.ensureCrumbsNode();
    this.renderCrumbs(TCaptcha);
    this.applyAdaptiveTextColors();
    if (hadFocus) { this.restoreFocus(); }
  },

  currentStyle(): CaptchaStyle {
    const style = effectiveCaptchaStyle(normalizeCaptchaStyle(Conf['Stacked TCaptcha Style']), !!this.solverChoice());
    return style === 'invisible' && $('#qr')?.hasAttribute('data-captcha-keep-visible') ? 'stack' : style;
  },

  ensureCrumbsNode() {
    const container = this.nodes?.container;
    if (!container) { return; }
    const ctrl = $('#t-ctrl', container);
    if (!ctrl || $('.fourchanx-captcha-crumbs', ctrl)) { return; }
    $.add(ctrl, $.el('span', {className: 'fourchanx-captcha-crumbs'}));
  },

  renderCrumbs(TCaptcha: any) { // loose: vendor TCaptcha global is typed any
    const container = this.nodes?.container;
    if (!container) { return; }
    const hadFocus = this.qrHasFocus();
    const style = this.currentStyle();
    this.renderAnswerStack(TCaptcha, style === 'stack');
    const crumbs = $('.fourchanx-captcha-crumbs', container);
    crumbs?.replaceChildren();
    this.syncReveal();
    if (!showsCrumbs(style) || !crumbs) {
      if (hadFocus) { this.restoreFocus(); }
      return;
    }
    const history = this.answerHistory || [];
    const plan = crumbPlan(history, TCaptcha?.tasks?.length || 0, TCaptcha?.taskId ?? 0, this.editingIndex);
    for (const { index: i, state } of plan) {
      const chip = $.el('button', { type: 'button', className: 'fourchanx-captcha-crumb' });
      const answered = state === 'answered' || (state === 'editing' && history[i] != null);
      const src = state === 'missing' ? null : this.taskChipImage(TCaptcha.tasks?.[i], answered ? history[i] : null);
      if (style === 'dots') {
        chip.classList.add('fourchanx-captcha-crumb--dot');
        if (answered) { chip.classList.add('answered'); }
        if (src) {
          const pop = $.el('span', {className: 'fourchanx-captcha-dot-pop'});
          pop.appendChild($.el('img', {src, alt: ''}));
          chip.appendChild(pop);
        }
      } else if (src) {
        chip.appendChild($.el('img', {src, alt: ''}));
      } else {
        chip.textContent = state === 'missing' ? '?' : `${i + 1}`;
        chip.classList.add('numbered');
      }
      if (state === 'editing') {
        chip.classList.add('editing');
        chip.title = `Click to stop editing answer ${i + 1}`;
        chip.addEventListener('click', () => this.editAnswer(i, TCaptcha));
      } else if (state === 'current') {
        chip.classList.add('current');
        chip.title = `Solving step ${i + 1}`;
      } else if (state === 'missing') {
        chip.classList.add('missing');
        chip.title = `Answer ${i + 1} still needs picking -- click to do it now`;
        chip.addEventListener('click', () => this.editAnswer(i, TCaptcha));
      } else {
        chip.title = `Click to change answer ${i + 1}`;
        chip.addEventListener('click', () => this.editAnswer(i, TCaptcha));
      }
      if (i === this.crumbHighlightIndex) { chip.classList.add('active'); }
      crumbs.appendChild(chip);
    }
    if (hadFocus) { this.restoreFocus(); }
  },

  openStepByKey(index: number, TCaptcha: any): boolean { // loose: vendor TCaptcha global is typed any
    const total = TCaptcha?.tasks?.length || 0;
    if (!total || index >= total || !this.answerHistory?.some((a: number | null) => a != null)) { return false; }
    this.editAnswer(index, TCaptcha);
    return true;
  },

  installStackedKeyHandler(TCaptcha: any) { // loose: vendor TCaptcha global is typed any
    if (this.keyHandlerInstalled) { return; }
    this.keyHandlerInstalled = true;
    document.addEventListener('click', e => {
      if (!TCaptcha.__fourchanXStackedEnabled || !this.nodes?.container) { return; }
      const target = e.target as Element | null;
      if (target?.closest?.('#t-task, .fourchanx-captcha-answer, .fourchanx-captcha-crumb')) { return; }
      if (this.editingIndex != null) {
        this.closeEdit(TCaptcha);
        this.crumbHighlightIndex = -1;
        this.updateCrumbHighlight();
      } else if (this.crumbHighlightIndex >= 0) {
        this.crumbHighlightIndex = -1;
        this.updateCrumbHighlight();
      }
    });
    window.addEventListener('keydown', e => {
      if (!TCaptcha.__fourchanXStackedEnabled || !/^[1-9]$/.test(e.key) || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) { return; }
      const ae = document.activeElement;
      if (ae && ae !== document.body && ae !== document.documentElement) { return; }
      const qr = $('#qr');
      const tiles: HTMLElement[] = this.cachedButtons || [];
      const index = +e.key - 1;
      if (!qr || qr.hidden || !qr.getClientRects().length) { return; }
      if (!tiles.length && this.openStepByKey(index, TCaptcha)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (index >= tiles.length || !tiles[index]?.isConnected) { return; }
      e.preventDefault();
      e.stopImmediatePropagation();
      this.submitCaptchaAnswer(index, TCaptcha);
    }, true);
    window.addEventListener('keydown', e => {
      if (!TCaptcha.__fourchanXStackedEnabled) { return; }
      if (!this.nodes?.container || !document.body.contains(this.nodes.container)) { return; }

      const qr = $('#qr');
      const ae = document.activeElement as HTMLElement | null;
      const typing = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable);
      if (typing || !qr || !ae || !qr.contains(ae)) { return; }

      const swallow = () => {
        e.preventDefault();
        e.stopImmediatePropagation();
      };

      const tiles: HTMLElement[] = this.cachedButtons || [];
      if (tiles.length) {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          swallow();
          this.currentHighlightIndex = stepHorizontal(this.currentHighlightIndex, e.key === 'ArrowRight' ? 1 : -1, tiles.length);
          this.updateHighlight();
          return;
        }
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          swallow();
          const positions = tiles.map(btn => ({top: btn.offsetTop, left: btn.offsetLeft}));
          this.currentHighlightIndex = stepVertical(positions, this.currentHighlightIndex, e.key === 'ArrowDown' ? 1 : -1);
          this.updateHighlight();
          return;
        }
        if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey) {
          const index = +e.key - 1;
          if (index < tiles.length) {
            swallow();
            this.submitCaptchaAnswer(index, TCaptcha);
          }
          return;
        }
        if (e.key === 'Enter' && this.currentHighlightIndex >= 0) {
          swallow();
          this.submitCaptchaAnswer(this.currentHighlightIndex, TCaptcha);
          return;
        }
        if (e.key === 'Escape' && this.editingIndex != null) {
          swallow();
          this.closeEdit(TCaptcha);
          return;
        }
      } else {
        const crumbs = this.reviewCrumbs();
        if (crumbs.length) {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            swallow();
            this.crumbHighlightIndex = stepHorizontal(this.crumbHighlightIndex, e.key === 'ArrowRight' ? 1 : -1, crumbs.length);
            this.updateCrumbHighlight();
            return;
          }
          if (e.key === 'Enter' && this.crumbHighlightIndex >= 0) {
            swallow();
            this.editAnswer(this.crumbHighlightIndex, TCaptcha);
            return;
          }
        }
        if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey && this.openStepByKey(+e.key - 1, TCaptcha)) {
          swallow();
          return;
        }
      }

      if (e.key === 'Backspace' && this.answerHistory?.length) {
        const ref = this.editingIndex != null ? this.editingIndex : TCaptcha.taskId;
        const target = ref - 1;
        if (target >= 0 && this.answerHistory[target] != null) {
          swallow();
          this.editAnswer(target, TCaptcha);
        }
      }
    }, true);
  },

  patchFormatter(TCaptcha: any) { // loose: vendor TCaptcha global is typed any
    if (this.formatterPatched) { return; }
    this.formatterPatched = true;

    const styleID = 'fourchanx-tcaptcha-formatter-style';
    if (!document.getElementById(styleID)) {
      const style = document.createElement('style');
      style.id = styleID;
      style.textContent = `
        #qr.fourchanx-stacked-captcha .captcha-container { width: 100% !important; height: auto !important; min-height: 145px; overflow: visible !important; }
        #qr.fourchanx-stacked-captcha #t-ctrl { flex-wrap: wrap; gap: 4px; align-items: center; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-load-hint.state-complete { flex: 0 0 auto; white-space: nowrap; overflow-wrap: normal; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-load-hint.state-complete .fourchanx-captcha-status-text { white-space: nowrap; overflow-wrap: normal; }
        #qr.fourchanx-stacked-captcha .tcaptcha-image { padding: 0; margin: 3px; border: none; background: none; cursor: pointer !important; }
        #qr.fourchanx-stacked-captcha .tcaptcha-image img { height: 100%; width: 100%; display: block; }
        #qr.fourchanx-stacked-captcha .tcaptcha-image.active { outline: 4px solid var(--xt-variant-accent, #00c06f); outline-offset: -3px; box-shadow: 0 0 10px 2px color-mix(in srgb, var(--xt-variant-accent, #00c06f) 70%, transparent); border-radius: 2px; }
        #qr.fourchanx-stacked-captcha #t-desc { white-space: pre-line; text-align: center; font-size: 14px; user-select: none; width: 100%; }
        #qr.fourchanx-stacked-captcha #t-desc.tcaptcha-message { padding-bottom: 15px; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
        #qr.fourchanx-stacked-captcha #t-desc.tcaptcha-message .tcaptcha-message-icon { display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; width: 1.15em; height: 1.15em; line-height: 0; transform: translateY(-.5px); box-sizing: border-box; }
        #qr.fourchanx-stacked-captcha #t-desc.tcaptcha-message .tcaptcha-message-icon > .fourchanx-captcha-status-svg { display: block; width: 100%; height: 100%; }
        #qr.fourchanx-stacked-captcha #t-desc.tcaptcha-message.state-complete .tcaptcha-message-icon { color: #2c9c47; }
        #qr.fourchanx-stacked-captcha #t-desc.tcaptcha-message.state-failed .tcaptcha-message-icon { color: #cf4a4a; }
        #qr.fourchanx-stacked-captcha #t-desc.tcaptcha-message.state-expired .tcaptcha-message-icon { color: #c38c2f; }
        #qr.fourchanx-stacked-captcha #t-desc.tcaptcha-message.state-loading .tcaptcha-message-icon { color: #4f7eaa; }
        #qr.fourchanx-stacked-captcha #t-desc.tcaptcha-message.state-idle .tcaptcha-message-icon { color: #6f7c8f; }
        #qr.fourchanx-stacked-captcha #t-desc img { margin: 3px !important; max-width: 100%; height: auto; }
        #qr.fourchanx-stacked-captcha #t-task { display: flex; flex-wrap: wrap; gap: 3px; width: 100%; justify-content: center; margin: 0 auto; overflow: auto; max-height: 70vh; padding: 0 !important; height: auto !important; white-space: normal !important; align-items: normal !important; scrollbar-gutter: stable; overflow-x: hidden; box-sizing: border-box; }
        #qr.fourchanx-stacked-captcha #t-load { cursor: pointer !important; min-height: 24px; padding: 0 8px; }
        #qr.fourchanx-stacked-captcha #t-next { display: none !important; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-progress { margin-left: auto; font-weight: bold; min-width: 3em; text-align: right; }
        #qr.fourchanx-stacked-captcha #t-slider { display: none !important; }
        #qr.fourchanx-stacked-captcha .captcha-root:focus, #qr.fourchanx-stacked-captcha .captcha-root:focus-visible { outline: none; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-answers { display: flex; flex-direction: column; align-items: center; gap: 4px; width: 100%; margin: 4px 0 6px; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-answers:empty { display: none; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-answer { display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px 3px 4px; color: inherit; background: none; border: 1px solid color-mix(in srgb, currentColor 30%, transparent); border-radius: 4px; cursor: pointer; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-answer:hover { border-color: var(--xt-variant-accent, #00c06f); }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-answer.active { border-color: var(--xt-variant-accent, #00c06f); box-shadow: 0 0 0 1px var(--xt-variant-accent, #00c06f); }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-answers > #t-task { position: relative; border: 1px solid color-mix(in srgb, currentColor 30%, transparent); border-radius: 4px; padding: 4px 22px !important; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-answers > #t-task.fourchanx-captcha-editing { border-color: var(--xt-variant-accent, #00c06f); }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-answers > #t-task[data-step]::before { content: attr(data-step); position: absolute; top: 4px; left: 6px; font-size: 11px; font-weight: bold; opacity: .6; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-answer-num { min-width: 1.4em; font-size: 11px; font-weight: bold; opacity: .6; text-align: center; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-answer img { display: block; width: 36px; height: 36px; border-radius: 2px; opacity: .35; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-answer img.picked { opacity: 1; outline: 3px solid var(--xt-variant-accent, #00c06f); outline-offset: -1px; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-answer.strip img { width: auto; height: 44px; opacity: 1; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-answer.missing { border-style: dashed; border-color: #d0a64d; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-answer-missing { padding: 0 4px; font-size: 12px; color: var(--fourchanx-captcha-warn-text, #d0a64d) !important; -webkit-text-fill-color: var(--fourchanx-captcha-warn-text, #d0a64d) !important; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-answer.strip img.fourchanx-captcha-answer-target { width: 44px; height: 44px; outline: none !important; margin-right: 2px; }
        #qr.fourchanx-stacked-captcha #t-desc img { zoom: 1.5; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-crumbs { display: flex; flex-wrap: wrap; gap: 5px; justify-content: center; align-items: center; flex: 1 0 100%; margin: 5px 0 0; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-crumbs:empty { display: none; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-crumb { width: 40px; height: 40px; padding: 0; border: 1px solid currentColor; border-radius: 3px; background: none; cursor: pointer; font-size: 13px; line-height: 1; font-weight: bold; opacity: .7; box-sizing: border-box; overflow: hidden; display: inline-flex; align-items: center; justify-content: center; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-crumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-crumb:hover { opacity: 1; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-crumb.current { opacity: 1; outline: 2px solid var(--xt-variant-accent, #00c06f); cursor: default; }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-crumb.editing { opacity: 1; outline: 3px solid var(--xt-variant-accent, #00c06f); outline-offset: -1px; box-shadow: 0 0 6px color-mix(in srgb, var(--xt-variant-accent, #00c06f) 70%, transparent); }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-crumb.active { opacity: 1; outline: 3px solid var(--xt-variant-accent, #00c06f); outline-offset: -1px; box-shadow: 0 0 6px color-mix(in srgb, var(--xt-variant-accent, #00c06f) 70%, transparent); }
        #qr.fourchanx-stacked-captcha .fourchanx-captcha-crumb.missing { opacity: 1; border: 1.5px dashed #d0a64d; color: var(--fourchanx-captcha-warn-text, #d0a64d) !important; -webkit-text-fill-color: var(--fourchanx-captcha-warn-text, #d0a64d) !important; }
        #qr.fourchanx-captcha-style-stack .fourchanx-captcha-crumbs { display: none !important; }
        #qr.fourchanx-captcha-style-inline #t-ctrl > *, #qr.fourchanx-captcha-style-dots #t-ctrl > * { order: 4; }
        #qr.fourchanx-captcha-style-inline #t-ctrl > #t-load, #qr.fourchanx-captcha-style-dots #t-ctrl > #t-load { order: 0; }
        #qr.fourchanx-captcha-style-inline #t-ctrl > .fourchanx-captcha-load-hint, #qr.fourchanx-captcha-style-dots #t-ctrl > .fourchanx-captcha-load-hint { order: 1; }
        #qr.fourchanx-captcha-style-inline #t-ctrl > .fourchanx-captcha-crumbs, #qr.fourchanx-captcha-style-dots #t-ctrl > .fourchanx-captcha-crumbs { order: 2; }
        #qr.fourchanx-captcha-style-inline #t-ctrl > .fourchanx-captcha-progress, #qr.fourchanx-captcha-style-dots #t-ctrl > .fourchanx-captcha-progress { order: 3; }
        #qr.fourchanx-captcha-style-inline .fourchanx-captcha-load-hint:empty, #qr.fourchanx-captcha-style-dots .fourchanx-captcha-load-hint:empty { flex: 0 0 auto; margin-left: 0; min-height: 0; }
        #qr.fourchanx-captcha-style-inline .fourchanx-captcha-crumbs { flex: 0 1 auto; margin: 0 0 0 4px; justify-content: flex-start; }
        #qr.fourchanx-captcha-style-inline #t-ctrl > .fourchanx-captcha-crumbs { order: 1; }
        #qr.fourchanx-captcha-style-inline #t-ctrl > .fourchanx-captcha-load-hint { order: 2; margin-left: 8px; }
        #qr.fourchanx-captcha-style-inline .fourchanx-captcha-crumb { width: 24px; height: 24px; font-size: 11px; }
        #qr.fourchanx-captcha-style-dots .fourchanx-captcha-crumbs { flex: 0 1 auto; margin: 0 4px 0 auto; gap: 6px; }
        #qr.fourchanx-captcha-style-dots .fourchanx-captcha-progress { margin-left: 0; }
        #qr.fourchanx-captcha-style-dots .fourchanx-captcha-crumb--dot { width: 12px; height: 12px; border-radius: 50%; border: 1.5px solid currentColor; overflow: visible; position: relative; }
        #qr.fourchanx-captcha-style-dots .fourchanx-captcha-crumb--dot.answered { background: var(--xt-variant-accent, #00c06f) !important; border-color: var(--xt-variant-accent, #00c06f); }
        #qr.fourchanx-captcha-style-dots .fourchanx-captcha-crumb--dot.editing, #qr.fourchanx-captcha-style-dots .fourchanx-captcha-crumb--dot.active { outline: none; box-shadow: 0 0 0 2px color-mix(in srgb, var(--xt-variant-accent, #00c06f) 55%, transparent); }
        #qr.fourchanx-captcha-style-dots .fourchanx-captcha-crumb--dot.current { outline: none; border-color: var(--xt-variant-accent, #00c06f); box-shadow: 0 0 0 2px color-mix(in srgb, var(--xt-variant-accent, #00c06f) 40%, transparent); }
        #qr.fourchanx-captcha-style-dots .fourchanx-captcha-crumb--dot.missing { border: 1.5px dashed #d0a64d; background: none !important; font-size: 0; }
        #qr.fourchanx-captcha-style-dots .fourchanx-captcha-dot-pop { display: none; position: absolute; bottom: 16px; left: 50%; transform: translateX(-50%); width: 48px; height: 48px; border: 1px solid currentColor; border-radius: 3px; overflow: hidden; background: #fff; z-index: 5; }
        #qr.fourchanx-captcha-style-dots .fourchanx-captcha-dot-pop img { width: 100%; height: 100%; display: block; }
        #qr.fourchanx-captcha-style-dots .fourchanx-captcha-crumb--dot:hover .fourchanx-captcha-dot-pop { display: block; }
        #qr.fourchanx-captcha-style-invisible #t-load, #qr.fourchanx-captcha-style-invisible #t-next, #qr.fourchanx-captcha-style-invisible #t-msg, #qr.fourchanx-captcha-style-invisible .fourchanx-captcha-crumbs, #qr.fourchanx-captcha-style-invisible .fourchanx-captcha-answers, #qr.fourchanx-captcha-style-invisible .captcha-solving { display: none !important; }
        #qr.fourchanx-captcha-style-invisible:not(.fourchanx-captcha-reveal) #t-task, #qr.fourchanx-captcha-style-invisible:not(.fourchanx-captcha-reveal) #t-desc, #qr.fourchanx-captcha-style-invisible:not(.fourchanx-captcha-reveal) .fourchanx-captcha-progress { display: none !important; }
        #qr.fourchanx-captcha-style-invisible .fourchanx-captcha-load-hint { margin-left: 0; flex: 1 1 auto; justify-content: center; }
        #qr.fourchanx-captcha-style-invisible.fourchanx-captcha-reveal #t-task { animation: fourchanx-captcha-reveal .2s ease-out; }
        @keyframes fourchanx-captcha-reveal { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
        #qr.fourchanx-captcha-style-invisible.fourchanx-captcha-collapsed .captcha-root { display: none !important; }
        #qr.fourchanx-captcha-check #t-frame { height: 260px !important; }
        #qr .fourchanx-qr-submit-badge { position: absolute; display: flex; align-items: center; justify-content: center; pointer-events: none; box-sizing: border-box; z-index: 1; }
        #qr .fourchanx-qr-submit-badge .fourchanx-captcha-badge { font-size: 12px; }
        #qr .fourchanx-qr-submit-badge { transition: opacity .3s ease; }
        #qr .fourchanx-qr-submit-badge.leaving { opacity: 0; }
        #qr .fourchanx-captcha-tip-x { margin-left: 6px; padding: 0 5px; border: 0; background: none; color: inherit; opacity: .55; cursor: pointer; font-size: 14px; line-height: 1; }
        #qr .fourchanx-captcha-tip-x:hover { opacity: 1; }
        #qr .fourchanx-captcha-badge { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: bold; line-height: 1; white-space: nowrap; font-variant-numeric: tabular-nums; cursor: default; vertical-align: middle; }
        #qr .fourchanx-captcha-badge svg { flex: none; overflow: visible; }
        #qr .fourchanx-captcha-badge circle { fill: none; stroke-width: 2; }
        #qr .fourchanx-captcha-badge .track { stroke: color-mix(in srgb, currentColor 20%, transparent); }
        #qr .fourchanx-captcha-badge .ring { stroke: var(--xt-variant-accent, #2c9c47); stroke-linecap: round; transform: rotate(-90deg); transform-origin: 9px 9px; }
        #qr .fourchanx-captcha-badge.solving .ring { stroke-dasharray: 11 44 !important; animation: fourchanx-badge-spin .8s linear infinite; }
        #qr .fourchanx-captcha-badge.solved .ring { stroke-dashoffset: var(--c); animation: fourchanx-badge-draw .45s ease-out forwards; }
        #qr .fourchanx-captcha-badge.partial .ring { stroke: #d0a64d; }
        #qr .fourchanx-captcha-badge .tick { fill: none; stroke: var(--xt-variant-accent, #2c9c47); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 12; stroke-dashoffset: 12; animation: fourchanx-badge-draw-tick .25s ease-out .4s forwards; }
        #qr .fourchanx-captcha-badge .q { font-size: 10px; font-weight: bold; fill: #d0a64d; }
        #qr .fourchanx-captcha-badge.partial .fourchanx-captcha-badge-text { color: var(--fourchanx-captcha-warn-text, #d0a64d) !important; -webkit-text-fill-color: var(--fourchanx-captcha-warn-text, #d0a64d) !important; }
        @keyframes fourchanx-badge-spin { to { transform: rotate(270deg); } }
        @keyframes fourchanx-badge-draw { to { stroke-dashoffset: 0; } }
        @keyframes fourchanx-badge-draw-tick { to { stroke-dashoffset: 0; } }
        @media (prefers-reduced-motion: reduce) { #qr .fourchanx-captcha-badge * { animation: none !important; stroke-dashoffset: 0 !important; } }
      `;
      document.head.appendChild(style);
    }

    if (!TCaptcha.__fourchanXOriginal) {
      TCaptcha.__fourchanXOriginal = {
        setChallenge: TCaptcha.setChallenge,
        setTaskId: TCaptcha.setTaskId,
        setTaskNodeContent: TCaptcha.setTaskNodeContent,
        buildSliderNode: TCaptcha.buildSliderNode,
        buildNextNode: TCaptcha.buildNextNode,
        onSliderKeyUp: TCaptcha.onSliderKeyUp,
        setTicketTimer: TCaptcha.setTicketTimer,
      };
    }
    if (TCaptcha.__fourchanXOriginal.setTicketTimer && !TCaptcha.__fourchanXWaitHooked) {
      TCaptcha.__fourchanXWaitHooked = true;
      const setTicketTimer = TCaptcha.__fourchanXOriginal.setTicketTimer;
      TCaptcha.setTicketTimer = function(json: any) { // loose: vendor TCaptcha reply JSON
        setTicketTimer.call(this, json);
        CaptchaT.onCaptchaWait(Number(json?.pcd) || parseWaitSeconds(json?.pcd_msg || ''), json?.pcd_msg || '');
      };
    }
    if (typeof TCaptcha.load === 'function' && !TCaptcha.__fourchanXLoadHooked) {
      TCaptcha.__fourchanXLoadHooked = true;
      const load = TCaptcha.load;
      TCaptcha.load = function(...args: any[]) { // loose: vendor TCaptcha.load(board, thread, ticketResp)
        const out = load.apply(this, args);
        CaptchaT.watchFrame();
        return out;
      };
    }

    const o = TCaptcha.__fourchanXOriginal;
    TCaptcha.onSliderKeyUp = function(e: KeyboardEvent) {
      if (e?.shiftKey && ((e.code === 'Space') || (e.keyCode === 32))) { return; }
      return o.onSliderKeyUp.call(this, e);
    };
  },

  setStacked(enabled: boolean, TCaptcha: any) { // loose: vendor TCaptcha global is typed any
    const root = $('#qr');
    if (!root) { return; }
    root.classList.toggle('fourchanx-stacked-captcha', enabled);
    applyCaptchaStyleClass(root, enabled ? this.currentStyle() : null);
    if (enabled) root.dataset.captchaLayout = normalizeCaptchaStyle(Conf['Stacked TCaptcha Style']);
    else delete root.dataset.captchaLayout;
    if (TCaptcha.node) {
      if (enabled) {
        TCaptcha.node.style.height = 'auto';
        TCaptcha.node.style.overflow = 'visible';
      } else {
        TCaptcha.node.style.height = '145px';
        TCaptcha.node.style.overflow = 'hidden';
      }
    }
    if (TCaptcha.taskNode) {
      if (enabled) {
        TCaptcha.taskNode.style.height = 'auto';
        TCaptcha.taskNode.style.alignItems = 'flex-start';
      } else {
        TCaptcha.taskNode.style.height = '80px';
        TCaptcha.taskNode.style.alignItems = 'center';
      }
    }
      if (!enabled) {
      if (TCaptcha.__fourchanXOriginal) {
        const o = TCaptcha.__fourchanXOriginal;
        TCaptcha.setChallenge = function(challenge: any) { // loose: vendor TCaptcha challenge object is typed any
          CaptchaT.nativePlan = null;
          const out = o.setChallenge.call(this, challenge);
          if (challenge?.tasks?.length) { CaptchaTrainingLog.noteChallenge(challenge, g.BOARD!.ID); }
          const solver = CaptchaT.solverChoice();
          if (solver && challenge?.tasks?.length && this.respNode) { CaptchaT.autoSolveNative(this, challenge, solver); }
          return out;
        };
        TCaptcha.setTaskId = function(index: number) {
          o.setTaskId.call(this, index);
          CaptchaT.continueNative(this);
        };
        TCaptcha.setTaskNodeContent = o.setTaskNodeContent;
        TCaptcha.buildSliderNode = o.buildSliderNode;
        TCaptcha.buildNextNode = o.buildNextNode;
        TCaptcha.onSliderKeyUp = function(e: KeyboardEvent) {
          if (e?.shiftKey && ((e.code === 'Space') || (e.keyCode === 32))) { return; }
          return o.onSliderKeyUp.call(this, e);
        };
      }
      TCaptcha.__fourchanXStackedEnabled = false;
      this.cachedButtons = [];
      this.currentHighlightIndex = -1;
      this.crumbHighlightIndex = -1;
      this.updateProgress();
      return;
    }
    if (TCaptcha.__fourchanXStackedEnabled) { return; }
    TCaptcha.__fourchanXStackedEnabled = true;
    this.installStackedKeyHandler(TCaptcha);

    const o = TCaptcha.__fourchanXOriginal;
    TCaptcha.setChallenge = function(challenge: any) { // loose: vendor TCaptcha challenge object is typed any
      // A fresh challenge (or a fresh "not required" reply, handled natively
      // below) is a new completion cycle -- allow auto-submit to fire again.
      CaptchaT._autoSubmitted = false;
      CaptchaT.noteChallengeLoaded(challenge);
      if (!challenge?.tasks) { return o.setChallenge.call(this, challenge); }
      this.challengeIdNode.value = challenge.challenge;
      this.respNode.value = '';
      CaptchaT.answerHistory = [];
      CaptchaT.editingIndex = null;
      this.tasks = challenge.tasks;
      const solver = CaptchaT.solverChoice();
      CaptchaT.solving = !!solver;
      this.setTaskId(0);
      CaptchaT.createImageGrid(this);
      CaptchaTrainingLog.noteChallenge(challenge, g.BOARD!.ID);
      if (solver) { CaptchaT.autoSolve(this, challenge, solver); }
    };
    TCaptcha.setTaskId = function(index: number) {
      this.taskId = index;
      CaptchaT.setState('ready');
      CaptchaT.updateProgress(this);
    };
    TCaptcha.setTaskNodeContent = function(text: string) {
      const container = $('#t-task', CaptchaT.nodes.container);
      const state = CaptchaT.messageStateFromText(text);
      CaptchaT.setState(state);
      if (container) { container.innerHTML = ''; }
      CaptchaT.setStatusMessage(text, state);
      CaptchaT.cachedButtons = [];
      CaptchaT.currentHighlightIndex = -1;
      CaptchaT.crumbHighlightIndex = -1;
      CaptchaT.answerHistory = [];
      CaptchaT.editingIndex = null;
      CaptchaT.renderCrumbs(this);
      CaptchaT.updateProgress();
      // 4chan reporting "verification not required" (or "done") arrives here as a
      // 'complete' state with no challenge to solve -- treat it as a completion
      // event so "Post on Captcha Completion" submits even when no captcha was
      // needed. Any other state means we're not done, so clear the one-shot.
      if (state === 'complete') {
        CaptchaT.maybeAutoSubmit();
      } else {
        CaptchaT._autoSubmitted = false;
      }
    };
    TCaptcha.buildSliderNode = function() {
      const slider = document.createElement('span');
      slider.id = 't-slider';
      slider.hidden = true;
      return slider;
    };
    TCaptcha.buildNextNode = function() {
      const next = document.createElement('span');
      next.id = 't-next';
      return next;
    };

    if (TCaptcha.tasks?.length) {
      this.createImageGrid(TCaptcha);
    } else {
      this.setState('idle');
      this.updateProgress();
      this.applyAdaptiveTextColors();
    }
  },
};
export default CaptchaT;
