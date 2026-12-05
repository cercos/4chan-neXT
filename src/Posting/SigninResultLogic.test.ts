import { describe, expect, it } from 'vitest';
import { readSubmission, reportVerdict, signinVerdict, SUBMISSION_TTL_MS } from './SigninResultLogic';

describe('signinVerdict', () => {
  it('counts only a wrong-answer reply as rejected', () => {
    expect(signinVerdict('Invalid captcha. Click here to try again.')).toBe('rejected');
    expect(signinVerdict('You seem to have mistyped the CAPTCHA.')).toBe('rejected');
  });

  it('counts any other reply as accepted, since 4chan checks the captcha first', () => {
    expect(signinVerdict('An email containing the verification link will be sent out shortly.')).toBe('accepted');
    expect(signinVerdict('This ISP has been blocked due to abuse.')).toBe('accepted');
  });

  it('leaves slow-down, expired and empty replies unjudged', () => {
    expect(signinVerdict('Please wait 3 more minutes before trying again.')).toBe('unjudged');
    expect(signinVerdict('This captcha has expired.')).toBe('unjudged');
    expect(signinVerdict('   ')).toBe('unjudged');
  });
});

describe('reportVerdict', () => {
  it('counts only "Report submitted!" as accepted', () => {
    expect(reportVerdict('Report submitted! This window will close in 5 seconds.')).toBe('accepted');
  });

  it('counts a wrong-captcha reply as rejected', () => {
    expect(reportVerdict('Error: You seem to have mistyped the CAPTCHA.')).toBe('rejected');
    expect(reportVerdict('Invalid captcha.')).toBe('rejected');
  });

  it('leaves anything else unjudged, including the report form shown again', () => {
    expect(reportVerdict('Report type This post violates a rule. Submit')).toBe('unjudged');
    expect(reportVerdict('This captcha has expired.')).toBe('unjudged');
    expect(reportVerdict('')).toBe('unjudged');
  });
});

describe('readSubmission', () => {
  const now = 1_000_000;
  const raw = (o: object) => JSON.stringify({ id: 'abc', response: '1203', pending: null, cloud: true, at: now - 1000, ...o });

  it('reads a fresh submission', () => {
    expect(readSubmission(raw({}), now)).toEqual({ id: 'abc', response: '1203', pending: null, cloud: true, at: now - 1000, page: 'signin' });
  });

  it('keeps which page it came from', () => {
    expect(readSubmission(raw({ page: 'report' }), now)?.page).toBe('report');
    expect(readSubmission(raw({ page: 'bogus' }), now)?.page).toBe('signin');
  });

  it('drops stale, partial or broken ones', () => {
    expect(readSubmission(raw({ at: now - SUBMISSION_TTL_MS - 1 }), now)).toBeNull();
    expect(readSubmission(raw({ response: '12?3' }), now)).toBeNull();
    expect(readSubmission('{nope', now)).toBeNull();
    expect(readSubmission(null, now)).toBeNull();
  });
});
