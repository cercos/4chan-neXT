import { describe, expect, it } from 'vitest';
import { chooseBackgroundImage, cssURL, parseBackgroundImageURLs, pickRandom } from './BackgroundImageLogic';

describe('parseBackgroundImageURLs', () => {
  it('reads one URL per line, skipping blanks and # comments', () => {
    const text = '  https://example.com/a.png \n\n# a comment\r\nhttps://example.org/b.jpg\n';
    expect(parseBackgroundImageURLs(text)).toEqual([
      'https://example.com/a.png',
      'https://example.org/b.jpg',
    ]);
  });

  it('drops relative paths and junk instead of resolving them against the page', () => {
    expect(parseBackgroundImageURLs('/img/bg.png\nnot a url\nbg.png')).toEqual([]);
  });

  it('keeps https and inline images, drops every other protocol', () => {
    const text = [
      'javascript:alert(1)',
      'http://example.com/insecure.png',
      'blob:https://boards.4chan.org/0b5e0c6e-0000-4000-8000-000000000000',
      'data:text/html,<b>hi</b>',
      'https://example.com/ok.png',
      'data:image/png;base64,AAAA',
    ].join('\n');
    expect(parseBackgroundImageURLs(text)).toEqual([
      'https://example.com/ok.png',
      'data:image/png;base64,AAAA',
    ]);
  });

  it('handles an empty or missing value', () => {
    expect(parseBackgroundImageURLs('')).toEqual([]);
    expect(parseBackgroundImageURLs(undefined as unknown as string)).toEqual([]);
  });
});

describe('pickRandom', () => {
  it('returns undefined for an empty list', () => {
    expect(pickRandom([])).toBeUndefined();
  });

  it('picks by the random value', () => {
    expect(pickRandom(['a', 'b', 'c'], () => 0)).toBe('a');
    expect(pickRandom(['a', 'b', 'c'], () => 0.99)).toBe('c');
  });

  it('stays in range even if random returns 1', () => {
    expect(pickRandom(['a', 'b', 'c'], () => 1)).toBe('c');
  });
});

describe('chooseBackgroundImage', () => {
  it('keeps the current image while it is still listed', () => {
    expect(chooseBackgroundImage(['a', 'b', 'c'], 'b', () => 0)).toBe('b');
  });

  it('picks a new one when the current image is gone or unset', () => {
    expect(chooseBackgroundImage(['a', 'b'], 'x', () => 0.99)).toBe('b');
    expect(chooseBackgroundImage(['a', 'b'], null, () => 0)).toBe('a');
  });

  it('returns undefined when nothing is listed', () => {
    expect(chooseBackgroundImage([], 'a')).toBeUndefined();
  });
});

describe('cssURL', () => {
  it('quotes the URL and escapes quotes and backslashes', () => {
    expect(cssURL('https://example.com/a.png')).toBe('url("https://example.com/a.png")');
    expect(cssURL('https://example.com/a"b\\c.png')).toBe('url("https://example.com/a\\"b\\\\c.png")');
  });
});
