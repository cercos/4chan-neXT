import type { PendingChallenge } from "./CaptchaTrainingLogLogic";

export type SigninVerdict = 'accepted' | 'rejected' | 'unjudged';

export interface SigninSubmission {
  id: string;
  response: string;
  pending: PendingChallenge | null;
  cloud: boolean;
  at: number;
}

export const SUBMISSION_KEY = 'fourchanxSigninSubmitted';
export const SUBMISSION_TTL_MS = 120000;

export function signinVerdict(text: string): SigninVerdict {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (!t) { return 'unjudged'; }
  if (/wait\s+\d+\s*(?:more\s+)?(?:minute|min|second|sec)|expired/i.test(t)) { return 'unjudged'; }
  if (/invalid captcha|mistyped|incorrect|wrong answer/i.test(t)) { return 'rejected'; }
  return 'accepted';
}

export function readSubmission(raw: string | null, now: number): SigninSubmission | null {
  if (!raw) { return null; }
  try {
    const s = JSON.parse(raw);
    if (!s || typeof s.id !== 'string' || typeof s.response !== 'string' || !/^[0-9]+$/.test(s.response)) { return null; }
    if (!(now - Number(s.at) < SUBMISSION_TTL_MS)) { return null; }
    return { id: s.id, response: s.response, pending: s.pending || null, cloud: !!s.cloud, at: Number(s.at) };
  } catch {
    return null;
  }
}
