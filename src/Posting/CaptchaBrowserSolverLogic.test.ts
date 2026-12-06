import { describe, expect, it } from 'vitest';
import { MODEL_CHECK_MS, fnv1a32, inputSize, modelCheckDue, modelUpdatedText, parseModelInfo, promptFamily, promptImageB64, rgbaToChw, softmax, stripTags, tokenize, unknownFamilies } from './CaptchaBrowserSolverLogic';

describe('tokenizer (must match tools/captcha-model data.py)', () => {
  it('hashes like the Python fnv1a32', () => {
    expect(fnv1a32('hello')).toBe(1335831723);
    expect(fnv1a32('Next')).toBe(3705854472);
  });

  it('tokenizes the real prompt the same as Python', () => {
    const s = 'Use the scroll bar below to find the image that <b>not like the others</b>, then click Next.';
    expect(tokenize(stripTags(s))).toEqual([245, 541, 557, 283, 243, 37, 347, 541, 507, 813, 139, 823, 541, 499, 375, 112]);
  });

  it('pads to 16 tokens', () => {
    expect(tokenize('')).toEqual(new Array(16).fill(0));
  });
});

describe('promptImageB64', () => {
  it('prefers task.img, else the first data: image in the prompt html', () => {
    expect(promptImageB64({ img: 'AAA', str: '<img src="data:image/png;base64,BBB">' })).toBe('AAA');
    expect(promptImageB64({ str: 'find <img src="data:image/png;base64,BBB"> this' })).toBe('BBB');
    expect(promptImageB64({ str: 'no image' })).toBeNull();
  });
});

describe('inputSize', () => {
  it('keeps wide strips at their aspect ratio, squares everything else', () => {
    expect(inputSize(300, 80)).toEqual([360, 96]);
    expect(inputSize(80, 80)).toEqual([96, 96]);
    expect(inputSize(60, 60)).toEqual([96, 96]);
  });
});

describe('softmax / rgbaToChw', () => {
  it('softmax sums to 1 and keeps order', () => {
    const p = softmax([1, 3, 2]);
    expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(p.indexOf(Math.max(...p))).toBe(1);
  });

  it('normalizes RGBA pixels into ImageNet-normalized CHW', () => {
    const out = rgbaToChw([255, 255, 255, 255, 0, 0, 0, 255], 2, 1);
    expect(out.length).toBe(6);
    expect(out[0]).toBeCloseTo((1 - 0.485) / 0.229);
    expect(out[1]).toBeCloseTo((0 - 0.485) / 0.229);
    expect(out[2]).toBeCloseTo((1 - 0.456) / 0.224);
  });
});

describe('prompt reading v2 and task families', () => {
  const star = (n: number, k: number) => `Use the scroll bar below to find the image that has exactly ${n} stars with ${k} spikes, then click Next.`;

  it('keeps version 1 at 16 slots and version 2 at 48 with word pairs', () => {
    expect(tokenize(star(4, 5))).toHaveLength(16);
    expect(tokenize(star(4, 5), 2)).toHaveLength(48);
    expect([...tokenize(star(4, 5))].sort()).toEqual([...tokenize(star(5, 4))].sort());
    expect([...tokenize(star(4, 5), 2)].sort()).not.toEqual([...tokenize(star(5, 4), 2)].sort());
    expect(tokenize(star(4, 5), 2)).toContain((fnv1a32('5 spikes') % 1024) + 1);
  });

  it('tokenizes version 2 exactly like the Python trainer', () => {
    expect(tokenize(star(4, 5), 2)).toEqual([245, 541, 557, 283, 243, 37, 347, 541, 507, 813, 996, 116, 612, 39, 618, 209, 147, 375, 112, 489, 48, 478, 386, 100, 268, 96, 470, 418, 616, 197, 744, 296, 507, 799, 379, 96, 682, 803, 769, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('spots new families and trusts a model list when given', () => {
    const odd = 'Use the scroll bar below to find the image that is not like the others, then click Next.';
    expect(unknownFamilies([odd])).toEqual([]);
    expect(unknownFamilies([star(2, 5)])).toEqual([promptFamily(star(2, 5))]);
    expect(promptFamily(star(2, 5))).toBe(promptFamily(star(3, 4)));
    expect(unknownFamilies([star(2, 5)], [promptFamily(star(1, 4))])).toEqual([]);
  });

  it('reads the families list from model info', () => {
    expect(parseModelInfo({ version: 1.3, format: 2, families: ['a # b', 5, ''] })?.families).toEqual(['a # b']);
    expect(parseModelInfo({ version: 1.3, format: 1 })?.families).toBeUndefined();
  });
});

describe('modelCheckDue', () => {
  const now = 1_800_000_000_000;
  it('checks when never checked or a day has passed', () => {
    expect(modelCheckDue(null, now)).toBe(true);
    expect(modelCheckDue('junk', now)).toBe(true);
    expect(modelCheckDue(String(now - MODEL_CHECK_MS), now)).toBe(true);
  });
  it('waits within the day', () => {
    expect(modelCheckDue(String(now - MODEL_CHECK_MS + 60000), now)).toBe(false);
  });
  it('checks again if the saved time is in the future', () => {
    expect(modelCheckDue(String(now + 60000), now)).toBe(true);
  });
});

describe('modelUpdatedText', () => {
  it('names the model, or its number when it has no name', () => {
    expect(modelUpdatedText({ version: 7, format: 2, runName: 'Swift #48' })).toBe('Browser solver model updated to Swift #48.');
    expect(modelUpdatedText({ version: 7, format: 2 })).toBe('Browser solver model updated to v7.');
  });

  it('adds the tested accuracy when the model has one', () => {
    expect(modelUpdatedText({ version: 7, format: 2, runName: 'Swift', accuracy: 99.9 })).toBe('Browser solver model updated to Swift, 99.9% accurate in testing.');
  });
});

describe('parseModelInfo accuracy', () => {
  it('keeps a sane accuracy and drops anything else', () => {
    expect(parseModelInfo({ version: 1, format: 2, accuracy: 97.5 })?.accuracy).toBe(97.5);
    expect(parseModelInfo({ version: 1, format: 2, accuracy: 140 })?.accuracy).toBeUndefined();
    expect(parseModelInfo({ version: 1, format: 2, accuracy: '99' })?.accuracy).toBeUndefined();
  });
});
