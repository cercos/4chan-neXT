import { beforeEach, describe, expect, it, vi } from 'vitest';

const autoSolveNative = vi.fn();
const continueNative = vi.fn();
let solver: string | null = 'cloud';
vi.mock('./Captcha.t', () => ({
  default: {
    solverChoice: () => solver,
    autoSolveNative: (...a: unknown[]) => autoSolveNative(...a),
    continueNative: (...a: unknown[]) => continueNative(...a),
    ensureStatusNode: () => {},
    nativePlan: null,
    nodes: null,
  },
}));
const addStyle = vi.fn();
const { training, cloud } = vi.hoisted(() => ({
  training: { noteChallenge: vi.fn(), pendingFor: vi.fn(), restorePending: vi.fn(), noteSubmitted: vi.fn(), notePostSuccessful: vi.fn(), sendPending: vi.fn(), enabled: () => true, skipUpload: null as any },
  cloud: { cloudSolved: vi.fn(() => false), noteCloudAnswer: vi.fn(), noteSubmitted: vi.fn(), postAccepted: vi.fn(), captchaRejected: vi.fn() },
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
    autoSolveNative.mockReset(); continueNative.mockReset(); solver = 'cloud';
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

  it('hides 4chan\'s sign-in error line, whenever it appears', () => {
    SigninCaptcha.init();
    expect(addStyle).toHaveBeenCalledWith('#js-err-line, #title, .protip { display: none !important; }', 'fourchanx-signin-errline');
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
