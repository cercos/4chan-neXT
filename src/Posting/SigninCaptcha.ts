import $ from "../platform/$";
import CaptchaT from "./Captcha.t";
import CaptchaCloudReport from "./CaptchaCloudReport";
import CaptchaTrainingLog from "./CaptchaTrainingLog";
import { readSubmission, reportVerdict, signinVerdict, SUBMISSION_KEY, type SigninSubmission } from "./SigninResultLogic";

const WAIT_MS = 30000;
const BROWSER_NOTE = 'The Browser solver can\'t run on the sign-in page.';
const CLOUD_NOTE = 'Using the Cloud solver here for now, since the Browser solver can\'t run on the sign-in page.';
const CLOUD_KEY = 'fourchanx-signin-use-cloud';
const useCloudHere = () => { try { return sessionStorage.getItem(CLOUD_KEY) === '1'; } catch { return false; } };
const CSS = `
#t-task:has(> .captcha-solving) { position: relative; }
#t-task:has(> .captcha-solving) > :not(.captcha-solving) { opacity: .35; filter: blur(1px); }
.captcha-solving { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 8px; }
.captcha-solving-text { padding: 3px 9px; border-radius: 10px; background: rgba(20, 28, 40, .78); color: #fff; }
.captcha-solving-ring { width: 18px; height: 18px; border-radius: 50%; border: 2.5px solid rgba(79, 126, 170, .3); border-top-color: #4f7eaa; animation: fourchanx-signin-spin .8s linear infinite; }
@keyframes fourchanx-signin-spin { to { transform: rotate(360deg); } }
.fourchanx-captcha-load-hint { display: inline-flex; align-items: center; gap: 4px; margin-left: 6px; font-size: 12px; }
.fourchanx-captcha-load-hint svg { width: 14px; height: 14px; }
.fourchanx-captcha-load-hint.state-complete { color: #2c9c47; }
.fourchanx-captcha-load-hint.state-failed { color: #cf4a4a; }
.fourchanx-signin-note { margin: 8px 0; padding: 7px 10px; border: 1px solid #e3b23c; border-left-width: 4px; border-radius: 4px; background: #fff6d6; color: #5c4400; font-size: 12px; line-height: 1.4; }
.fourchanx-signin-note button { margin-left: 6px; padding: 1px 8px; font-size: 11px; cursor: pointer; }
`;

const SigninCaptcha = {
  init() {
    $.addStyle('#js-err-line { display: none !important; }', 'fourchanx-signin-errline');
    $.ready(SigninCaptcha.keepSendEnabled);
    SigninCaptcha.start('signin');
  },

  initReport() {
    SigninCaptcha.start('report');
  },

  start(page: 'signin' | 'report') {
    CaptchaCloudReport.setPage(page);
    CaptchaTrainingLog.skipUpload = (id) => CaptchaCloudReport.cloudSolved(id);
    $.ready(() => SigninCaptcha.fileResult(page));
    CaptchaTrainingLog.sendPending();
    if (!CaptchaT.solverChoice() && !CaptchaTrainingLog.enabled()) { return; }
    SigninCaptcha.watch(page);
  },

  watch(page: 'signin' | 'report') {
    const started = Date.now();
    const tick = () => {
      const TCaptcha = (window as any).TCaptcha || (typeof unsafeWindow !== 'undefined' ? (unsafeWindow as any).TCaptcha : undefined); // loose: vendor global
      if (TCaptcha?.setChallenge && TCaptcha.setTaskId) {
        SigninCaptcha.hook(TCaptcha, page);
        return;
      }
      if (Date.now() - started < WAIT_MS) { setTimeout(tick, 250); }
    };
    $.ready(tick);
  },

  keepSendEnabled() {
    const enable = () => {
      const btn = document.getElementById('js-send-btn') as HTMLButtonElement | null;
      if (btn?.disabled) { btn.disabled = false; }
    };
    enable();
    const observer = new MutationObserver(enable);
    observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled'] });
    return observer;
  },

  fileResult(page: 'signin' | 'report' = 'signin') {
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem(SUBMISSION_KEY);
      sessionStorage.removeItem(SUBMISSION_KEY);
    } catch {}
    if (page === 'signin' && document.getElementById('t-root')) { return; }
    const sub = readSubmission(raw, Date.now());
    if (!sub || sub.page !== page) { return; }
    const text = document.body?.innerText || document.body?.textContent || '';
    const verdict = page === 'report' ? reportVerdict(text) : signinVerdict(text);
    if (verdict === 'unjudged') { return; }
    if (sub.cloud) {
      CaptchaCloudReport.noteCloudAnswer(sub.id, sub.response);
      CaptchaCloudReport.noteSubmitted(sub.id, sub.response);
    }
    if (verdict === 'rejected') {
      CaptchaCloudReport.captchaRejected();
      return;
    }
    if (sub.pending) {
      CaptchaTrainingLog.restorePending(sub.pending);
      CaptchaTrainingLog.noteSubmitted(sub.id, sub.response);
      CaptchaTrainingLog.notePostSuccessful();
    }
    CaptchaCloudReport.postAccepted();
  },

  rememberSubmission(TCaptcha: any, page: 'signin' | 'report' = 'signin') { // loose: vendor TCaptcha global is typed any
    const id = String(TCaptcha?.challengeIdNode?.value || '');
    const response = String(TCaptcha?.respNode?.value || '').trim();
    const steps = Array.isArray(TCaptcha?.tasks) ? TCaptcha.tasks.length : 0;
    if (!id || !steps || response.length !== steps || !/^[0-9]+$/.test(response)) { return; }
    const sub: SigninSubmission = {
      id, response, at: Date.now(),
      pending: CaptchaTrainingLog.pendingFor(id) || null,
      cloud: CaptchaCloudReport.cloudSolved(id),
      page,
    };
    try { sessionStorage.setItem(SUBMISSION_KEY, JSON.stringify(sub)); } catch {}
  },

  hook(TCaptcha: any, page: 'signin' | 'report' = 'signin') { // loose: vendor TCaptcha global is typed any
    if (TCaptcha.__fourchanXSigninHooked) { return; }
    TCaptcha.__fourchanXSigninHooked = true;
    $.addStyle(CSS, 'fourchanx-signin-captcha');
    const o = TCaptcha.__fourchanXOriginal || (TCaptcha.__fourchanXOriginal = {
      setChallenge: TCaptcha.setChallenge,
      setTaskId: TCaptcha.setTaskId,
      setTaskNodeContent: TCaptcha.setTaskNodeContent,
    });
    const nodes = () => {
      const root = document.getElementById('t-root');
      CaptchaT.nodes = { root, container: root?.parentElement || null };
      CaptchaT.ensureStatusNode();
    };
    const pickSolver = () => {
      const chosen = CaptchaT.solverChoice();
      return chosen === 'browser' && page === 'signin' && useCloudHere() ? 'cloud' : chosen;
    };
    const browserNote = () => {
      const root = document.getElementById('t-root');
      if (page !== 'signin' || !root) { return; }
      let note = document.querySelector('.fourchanx-signin-note');
      if (!note) {
        note = document.createElement('div');
        note.className = 'fourchanx-signin-note';
        root.after(note);
      }
      const label = document.createElement('b');
      label.textContent = 'neXT solver: ';
      if (useCloudHere()) {
        note.replaceChildren(label, CLOUD_NOTE);
        return;
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Use Cloud here';
      button.addEventListener('click', () => {
        try { sessionStorage.setItem(CLOUD_KEY, '1'); } catch {}
        browserNote();
        if (Array.isArray(TCaptcha.tasks) && TCaptcha.tasks.length && TCaptcha.challengeIdNode?.value) {
          solve(TCaptcha, { challenge: TCaptcha.challengeIdNode.value, tasks: TCaptcha.tasks });
        }
      });
      note.replaceChildren(label, BROWSER_NOTE, button);
    };
    const solve = (self: any, challenge: any) => { // loose: vendor TCaptcha challenge
      if (challenge?.tasks?.length) { CaptchaTrainingLog.noteChallenge(challenge, page); }
      if (CaptchaT.solverChoice() === 'browser') { browserNote(); }
      const solver = pickSolver();
      if (solver === 'browser') { return; }
      if (!solver || !challenge?.tasks?.length || !self.respNode) { return; }
      nodes();
      CaptchaT.autoSolveNative(self, challenge, solver);
    };
    TCaptcha.setChallenge = function(challenge: any) { // loose: vendor TCaptcha challenge
      CaptchaT.nativePlan = null;
      const out = o.setChallenge.call(this, challenge);
      solve(this, challenge);
      return out;
    };
    TCaptcha.setTaskId = function(index: number) {
      o.setTaskId.call(this, index);
      CaptchaT.continueNative(this);
    };
    document.addEventListener('submit', () => SigninCaptcha.rememberSubmission(TCaptcha, page), true);
    if (CaptchaT.solverChoice() === 'browser') { browserNote(); }
    if (Array.isArray(TCaptcha.tasks) && TCaptcha.tasks.length && TCaptcha.challengeIdNode?.value) {
      solve(TCaptcha, { challenge: TCaptcha.challengeIdNode.value, tasks: TCaptcha.tasks });
    }
  },
};

export default SigninCaptcha;
