import { describe, expect, it } from 'vitest';
import { delayBlocksPost, parseWaitSeconds } from './CaptchaWaitLogic';

describe('parseWaitSeconds', () => {
  it('reads seconds and minutes from a wait message', () => {
    expect(parseWaitSeconds('You have to wait 42 seconds before requesting a new captcha.')).toBe(42);
    expect(parseWaitSeconds('Please wait 2 minutes 5 seconds.')).toBe(125);
    expect(parseWaitSeconds('Wait 1 minute')).toBe(60);
  });

  it('is zero when the message gives no time', () => {
    expect(parseWaitSeconds('You have to wait a while before doing this again.')).toBe(0);
    expect(parseWaitSeconds('')).toBe(0);
  });
});

describe('delayBlocksPost', () => {
  it('blocks only the matching post type and thread for a normal delay', () => {
    expect(delayBlocksPost({ type: 'reply', threadID: 5 }, 'reply', 5)).toBe(true);
    expect(delayBlocksPost({ type: 'reply', threadID: 5 }, 'image', 5)).toBe(false);
    expect(delayBlocksPost({ type: 'reply', threadID: 5 }, 'reply', 6)).toBe(false);
  });

  it('blocks every post for a mute', () => {
    expect(delayBlocksPost({ type: 'mute' }, 'thread', undefined)).toBe(true);
  });

  it('blocks every post while waiting for a captcha', () => {
    expect(delayBlocksPost({ type: 'captcha' }, 'reply', 5)).toBe(true);
    expect(delayBlocksPost({ type: 'captcha' }, 'thread', undefined)).toBe(true);
  });
});
