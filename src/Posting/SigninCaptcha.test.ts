import { beforeEach, describe, expect, it, vi } from 'vitest';

const autoSolveNative = vi.fn();
const continueNative = vi.fn();
const setStatusMessage = vi.fn();
let solver: string | null = 'cloud';
vi.mock('./Captcha.t', () => ({
  default: {
    solverChoice: () => solver,
    autoSolveNative: (...a: unknown[]) => autoSolveNative(...a),
    continueNative: (...a: unknown[]) => continueNative(...a),
    ensureStatusNode: () => {},
    setStatusMessage: (...a: unknown[]) => setStatusMessage(...a),
    nativePlan: null,
    nodes: null,
  },
}));
const addStyle = vi.fn();
const { training, cloud } = vi.hoisted(() => ({
  training: { noteChallenge: vi.fn(), pendingFor: vi.fn(), restorePending: vi.fn(), noteSubmitted: vi.fn(), notePostSuccessful: vi.fn(), sendPending: vi.fn(), enabled: () => true, skipUpload: null as any },
  cloud: { setPage: vi.fn(), cloudSolved: vi.fn(() => false), noteCloudAnswer: vi.fn(), noteSubmitted: vi.fn(), postAccepted: vi.fn(), captchaRejected: vi.fn() },
}));
vi.mock('./CaptchaTrainingLog', () => ({ default: training }));
vi.mock('./CaptchaCloudReport', () => ({ default: cloud }));
vi.mock('../platform/$', () => ({ default: { ready: () => {}, addStyle: (...a: unknown[]) => addStyle(...a) } }));

import SigninCaptcha from './SigninCaptcha';

const fakeTCaptcha = () => {
  const t: any = {
    respNode: { value: '' },
    challengeIdNode: { value: '' },
    tasks: null,
    setChallenge: vi.fn(function (this: any, c: any) { this.tasks = c.tasks; this.challengeIdNode.value = c.challenge; }),
    setTaskId: vi.fn(),
    setTaskNodeContent: vi.fn(),
  };
  return t;
};

describe('SigninCaptcha', () => {
  beforeEach(() => {
    autoSolveNative.mockReset(); continueNative.mockReset(); setStatusMessage.mockReset(); solver = 'cloud';
    Object.values(training).forEach((f: any) => f?.mockReset?.());
    Object.values(cloud).forEach((f: any) => f?.mockReset?.());
    sessionStorage.clear();
    document.body.innerHTML = '';
  });

  it('solves each challenge the sign-in page loads, after 4chan sets it up', () => {
    const t = fakeTCaptcha();
    const orig = t.setChallenge;
    SigninCaptcha.hook(t);
    const challenge = { challenge: 'abc', tasks: [{ items: [] }] };
    t.setChallenge(challenge);
    expect(orig).toHaveBeenCalled();
    expect(autoSolveNative).toHaveBeenCalledWith(t, challenge, 'cloud');
  });

  it('keeps filling steps as 4chan moves to the next one', () => {
    const t = fakeTCaptcha();
    const orig = t.setTaskId;
    SigninCaptcha.hook(t);
    t.setTaskId(2);
    expect(orig).toHaveBeenCalledWith(2);
    expect(continueNative).toHaveBeenCalledWith(t);
  });

  it('solves a challenge that was already showing when it hooked in', () => {
    const t = fakeTCaptcha();
    t.tasks = [{ items: [] }];
    t.challengeIdNode.value = 'xyz';
    SigninCaptcha.hook(t);
    expect(autoSolveNative).toHaveBeenCalledTimes(1);
  });

  it('does nothing when the solver is off', () => {
    solver = null;
    const t = fakeTCaptcha();
    SigninCaptcha.hook(t);
    t.setChallenge({ challenge: 'abc', tasks: [{ items: [] }] });
    expect(autoSolveNative).not.toHaveBeenCalled();
  });

  it('with the Browser solver, shows one note under the captcha to use Cloud and does not try to solve', () => {
    solver = 'browser';
    document.body.innerHTML = '<form id="auth-form"><div><div id="t-root"></div></div><button id="js-send-btn">Send</button></form>';
    const t = fakeTCaptcha();
    SigninCaptcha.hook(t);
    t.setChallenge({ challenge: 'abc', tasks: [{ items: [] }] });
    const notes = document.querySelectorAll('.fourchanx-signin-note');
    expect(notes).toHaveLength(1);
    expect(notes[0].textContent).toMatch(/Cloud/);
    expect(document.getElementById('t-root')!.nextElementSibling).toBe(notes[0]);
    expect(autoSolveNative).not.toHaveBeenCalled();
    expect(training.noteChallenge).toHaveBeenCalled();
    expect(setStatusMessage).not.toHaveBeenCalled();
  });

  it('with the Browser solver, the note button switches this tab to Cloud and solves the current captcha', () => {
    solver = 'browser';
    document.body.innerHTML = '<div id="t-root"></div>';
    const t = fakeTCaptcha();
    SigninCaptcha.hook(t);
    const challenge = { challenge: 'abc', tasks: [{ items: [] }] };
    t.setChallenge(challenge);
    expect(autoSolveNative).not.toHaveBeenCalled();
    (document.querySelector('.fourchanx-signin-note button') as HTMLButtonElement).click();
    expect(autoSolveNative).toHaveBeenCalledWith(t, expect.objectContaining({ challenge: 'abc' }), 'cloud');
    expect(document.querySelector('.fourchanx-signin-note')!.textContent).toMatch(/Using the Cloud solver here/);
    expect(document.querySelector('.fourchanx-signin-note button')).toBeNull();
    t.setChallenge({ challenge: 'def', tasks: [{ items: [] }] });
    expect(autoSolveNative).toHaveBeenLastCalledWith(t, expect.objectContaining({ challenge: 'def' }), 'cloud');
  });

  it('remembers the Cloud choice for the tab after the sign-in page reloads', () => {
    solver = 'browser';
    sessionStorage.setItem('fourchanx-signin-use-cloud', '1');
    document.body.innerHTML = '<div id="t-root"></div>';
    const t = fakeTCaptcha();
    SigninCaptcha.hook(t);
    t.setChallenge({ challenge: 'abc', tasks: [{ items: [] }] });
    expect(autoSolveNative).toHaveBeenCalledWith(t, expect.anything(), 'cloud');
    expect(document.querySelector('.fourchanx-signin-note')!.textContent).toMatch(/Using the Cloud solver here/);
  });

  it('shows no Browser note with the Cloud solver', () => {
    document.body.innerHTML = '<div id="t-root"></div>';
    SigninCaptcha.hook(fakeTCaptcha());
    expect(document.querySelector('.fourchanx-signin-note')).toBeNull();
  });

  it('on a report page, auto-solves and notes the captcha as board report', () => {
    const t = fakeTCaptcha();
    SigninCaptcha.hook(t, 'report');
    const challenge = { challenge: 'rep', tasks: [{ items: [] }] };
    t.setChallenge(challenge);
    expect(autoSolveNative).toHaveBeenCalledWith(t, challenge, 'cloud');
    expect(training.noteChallenge).toHaveBeenCalledWith(challenge, 'report');
    t.respNode.value = '1';
    document.dispatchEvent(new Event('submit'));
    expect(JSON.parse(sessionStorage.getItem('fourchanxSigninSubmitted')!).page).toBe('report');
  });

  it('files an accepted report captcha only when 4chan says Report submitted!', () => {
    const sub = { id: 'rep', response: '1', at: Date.now(), pending: { challenge: { challenge: 'rep' } }, cloud: false, page: 'report' };
    sessionStorage.setItem('fourchanxSigninSubmitted', JSON.stringify(sub));
    document.body.innerHTML = '<h3>Report submitted!</h3>';
    SigninCaptcha.fileResult('report');
    expect(training.notePostSuccessful).toHaveBeenCalled();
    expect(cloud.postAccepted).toHaveBeenCalled();
    training.notePostSuccessful.mockReset();
    sessionStorage.setItem('fourchanxSigninSubmitted', JSON.stringify(sub));
    document.body.innerHTML = '<form><div id="t-root"></div>Report type</form>';
    SigninCaptcha.fileResult('report');
    expect(training.notePostSuccessful).not.toHaveBeenCalled();
  });

  it('counts a wrong report captcha as a Cloud miss, even with the form shown again', () => {
    sessionStorage.setItem('fourchanxSigninSubmitted', JSON.stringify({ id: 'rep', response: '1', at: Date.now(), pending: null, cloud: true, page: 'report' }));
    document.body.innerHTML = '<form><div id="t-root"></div>Error: You seem to have mistyped the CAPTCHA.</form>';
    SigninCaptcha.fileResult('report');
    expect(cloud.captchaRejected).toHaveBeenCalled();
  });

  it('does not judge a sign-in submission on a report page or the other way round', () => {
    sessionStorage.setItem('fourchanxSigninSubmitted', JSON.stringify({ id: 'x', response: '1', at: Date.now(), pending: null, cloud: true, page: 'signin' }));
    document.body.innerHTML = '<h3>Report submitted!</h3>';
    SigninCaptcha.fileResult('report');
    expect(cloud.postAccepted).not.toHaveBeenCalled();
  });

  it('on a report page with the Browser solver, stays quiet and does not solve', () => {
    solver = 'browser';
    document.body.innerHTML = '<div id="pass"><div id="t-root"></div></div>';
    const t = fakeTCaptcha();
    SigninCaptcha.hook(t, 'report');
    t.setChallenge({ challenge: 'rep', tasks: [{ items: [] }] });
    expect(document.querySelector('.fourchanx-signin-note')).toBeNull();
    expect(autoSolveNative).not.toHaveBeenCalled();
  });

  it('hooks only once', () => {
    const t = fakeTCaptcha();
    SigninCaptcha.hook(t);
    const first = t.setChallenge;
    SigninCaptcha.hook(t);
    expect(t.setChallenge).toBe(first);
  });

  it('keeps the sign-in Send button usable when 4chan disables it', async () => {
    document.body.innerHTML = '<button id="js-send-btn" disabled>Send</button><button id="t-next" disabled>Next</button>';
    const observer = SigninCaptcha.keepSendEnabled();
    const btn = document.getElementById('js-send-btn') as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
    btn.disabled = true;
    await new Promise(r => setTimeout(r, 0));
    expect(btn.disabled).toBe(false);
    expect((document.getElementById('t-next') as HTMLButtonElement).disabled).toBe(true);
    observer.disconnect();
  });

  it('hides only 4chan\'s sign-in error line', () => {
    SigninCaptcha.init();
    expect(addStyle).toHaveBeenCalledWith('#js-err-line { display: none !important; }', 'fourchanx-signin-errline');
    for (const [css] of addStyle.mock.calls) expect(String(css)).not.toMatch(/#title|\.protip/);
  });

  it('notes each sign-in captcha for training, as board signin', () => {
    const t = fakeTCaptcha();
    SigninCaptcha.hook(t);
    const challenge = { challenge: 'abc', tasks: [{ items: [] }] };
    t.setChallenge(challenge);
    expect(training.noteChallenge).toHaveBeenCalledWith(challenge, 'signin');
  });

  it('remembers a fully answered captcha when the form is sent', () => {
    const pending = { challenge: { challenge: 'abc', tasks: [] }, board: 'signin', loadedAt: 1 };
    training.pendingFor.mockReturnValue(pending);
    cloud.cloudSolved.mockReturnValue(true);
    SigninCaptcha.rememberSubmission({ challengeIdNode: { value: 'abc' }, respNode: { value: '120' }, tasks: [{}, {}, {}] });
    const saved = JSON.parse(sessionStorage.getItem('fourchanxSigninSubmitted')!);
    expect(saved).toMatchObject({ id: 'abc', response: '120', pending, cloud: true });
  });

  it('does not remember a half answered captcha', () => {
    SigninCaptcha.rememberSubmission({ challengeIdNode: { value: 'abc' }, respNode: { value: '1' }, tasks: [{}, {}, {}] });
    SigninCaptcha.rememberSubmission({ challengeIdNode: { value: 'abc' }, respNode: { value: '' }, tasks: [{}, {}, {}] });
    expect(sessionStorage.getItem('fourchanxSigninSubmitted')).toBe(null);
  });

  const submitted = (o: object = {}) => sessionStorage.setItem('fourchanxSigninSubmitted', JSON.stringify({
    id: 'abc', response: '120', pending: { challenge: { challenge: 'abc', tasks: [] }, board: 'signin', loadedAt: 1 }, cloud: false, at: Date.now(), ...o,
  }));

  it('files an accepted sign-in captcha for training on the result page', () => {
    submitted();
    document.body.innerHTML = '<div>An email containing the verification link will be sent out shortly.</div>';
    SigninCaptcha.fileResult();
    expect(training.restorePending).toHaveBeenCalled();
    expect(training.noteSubmitted).toHaveBeenCalledWith('abc', '120');
    expect(training.notePostSuccessful).toHaveBeenCalled();
    expect(sessionStorage.getItem('fourchanxSigninSubmitted')).toBe(null);
  });

  it('reports a Cloud answer as accepted or rejected', () => {
    submitted({ cloud: true });
    document.body.innerHTML = '<div>This ISP has been blocked due to abuse.</div>';
    SigninCaptcha.fileResult();
    expect(cloud.noteCloudAnswer).toHaveBeenCalledWith('abc', '120');
    expect(cloud.postAccepted).toHaveBeenCalled();
    submitted({ cloud: true });
    document.body.innerHTML = '<div>Invalid captcha. Click here to try again.</div>';
    SigninCaptcha.fileResult();
    expect(cloud.captchaRejected).toHaveBeenCalled();
  });

  it('does not train on a rejected or unjudged reply, or on a page that still has the form', () => {
    submitted();
    document.body.innerHTML = '<div>Invalid captcha. Click here to try again.</div>';
    SigninCaptcha.fileResult();
    submitted();
    document.body.innerHTML = '<div>Please wait 3 more minutes.</div>';
    SigninCaptcha.fileResult();
    submitted();
    document.body.innerHTML = '<div id="t-root"></div>';
    SigninCaptcha.fileResult();
    expect(training.notePostSuccessful).not.toHaveBeenCalled();
  });
});
