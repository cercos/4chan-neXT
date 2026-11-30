import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  canReuseRender, estimateRenderBytes, exportSignature, fitAdvice, fitSettings, normalizeOutputQuality, resolveFitTargetMB,
  resultStatus, shouldRetryFit, nextVideoFrame, pushSizeRatio, renderSettings,
  sizeCorrection, sourceVideoBps,
} from './DogiriExport';
import { type CaptionSize } from './DogiriState';

const caption = (start: number, end: number, text: string, y = 85, size: CaptionSize = 'medium') =>
  ({ start, end, text, y, size });

const base = () => ({
  regions: [{ start: 1, end: 3 }, { start: 5, end: 8 }],
  captions: [caption(1, 2, 'hello')],
  keepAudio: true,
  quality: 'medium' as const,
});

describe('exportSignature', () => {
  it('changes when pieces are reordered', () => {
    const a = exportSignature({ ...base(), regions: [{ start: 1, end: 2 }, { start: 5, end: 6 }] });
    const b = exportSignature({ ...base(), regions: [{ start: 5, end: 6 }, { start: 1, end: 2 }] });
    expect(a).not.toBe(b);
  });

  it('is stable for identical inputs', () => {
    expect(exportSignature(base())).toBe(exportSignature(base()));
  });

  it('ignores empty pieces', () => {
    const withEmpty = {
      ...base(),
      regions: [{ start: 1, end: 3 }, { start: 4, end: 4 }, { start: 5, end: 8 }],
    };
    expect(exportSignature(withEmpty)).toBe(exportSignature(base()));
  });

  it('changes when regions change', () => {
    const moved = { ...base(), regions: [{ start: 1, end: 3.5 }, { start: 5, end: 8 }] };
    expect(exportSignature(moved)).not.toBe(exportSignature(base()));
  });

  it('changes when captions change', () => {
    expect(exportSignature({ ...base(), captions: [caption(1, 2, 'bye')] }))
      .not.toBe(exportSignature(base()));
    expect(exportSignature({ ...base(), captions: [caption(1, 2, 'hello', 10)] }))
      .not.toBe(exportSignature(base()));
    expect(exportSignature({ ...base(), captions: [caption(1, 2, 'hello', 85, 'large')] }))
      .not.toBe(exportSignature(base()));
    expect(exportSignature({ ...base(), captions: [] }))
      .not.toBe(exportSignature(base()));
  });

  it('changes when audio or quality change', () => {
    expect(exportSignature({ ...base(), keepAudio: false })).not.toBe(exportSignature(base()));
    expect(exportSignature({ ...base(), quality: 'high' })).not.toBe(exportSignature(base()));
  });

  it('includes the target size in fit mode', () => {
    const fit = { ...base(), quality: 'fit' as const };
    expect(exportSignature({ ...fit, fitTargetBytes: 3_000_000 }))
      .not.toBe(exportSignature({ ...fit, fitTargetBytes: 4_000_000 }));
  });

  it('ignores the target size outside fit mode', () => {
    expect(exportSignature({ ...base(), fitTargetBytes: 3_000_000 }))
      .toBe(exportSignature(base()));
  });
});

describe('fitSettings', () => {
  it('keeps full size and spends the budget minus audio when compression stays acceptable', () => {
    const settings = fitSettings(1920, 1080, 10, 4_000_000, true, 1);
    expect(settings).toMatchObject({ width: 1920, height: 1080, videoBps: 2_752_000, reachable: true, quality: 'full' });
  });

  it('keeps source resolution and caps the bitrate when the target is ample', () => {
    const settings = fitSettings(640, 360, 5, 50_000_000, false, 1);
    expect(settings).toMatchObject({ width: 640, height: 360, videoBps: 1_382_400, quality: 'full' });
  });

  it('shrinks the frame only once compression alone would go too far', () => {
    const settings = fitSettings(1920, 1080, 30, 4 * 1048576, true, 1);
    expect(settings.quality).toBe('reduced');
    expect(settings.height).toBeLessThan(1080);
    expect(settings.height).toBeGreaterThan(480);
    expect(settings.width / settings.height).toBeCloseTo(16 / 9, 1);
  });

  it('keeps a simple source at full size where a busy one would shrink', () => {
    const busy = fitSettings(1920, 1080, 30, 4 * 1048576, true, 1, 8_000_000);
    const simple = fitSettings(1920, 1080, 30, 4 * 1048576, true, 1, 300_000);
    expect(busy.height).toBeLessThan(1080);
    expect(simple).toMatchObject({ width: 1920, height: 1080, quality: 'full' });
  });

  it('floors at 360p and minimum bitrate and flags an unreachable, poor target', () => {
    const settings = fitSettings(1920, 1080, 60, 500_000, false, 1);
    expect(settings).toMatchObject({ width: 640, height: 360, videoBps: 300_000, reachable: false, quality: 'poor' });
  });

  it('rates a floor-size render that is only somewhat starved as soft', () => {
    const settings = fitSettings(1920, 1080, 150, 4 * 1048576, false, 1);
    expect(settings).toMatchObject({ height: 360, quality: 'soft' });
  });

  it('suggests the clip length that keeps 720p', () => {
    const settings = fitSettings(1920, 1080, 180, 4_000_000, true, 1);
    expect(settings.suggestHeight).toBe(720);
    expect(settings.suggestSeconds).toBeCloseTo(28_800_000 / (1280 * 720 * 1.5 + 128_000), 3);
  });

  it('suggests full size for sources under 720p', () => {
    expect(fitSettings(854, 480, 180, 4_000_000, false, 1).suggestHeight).toBe(480);
  });

  it('reserves less video bitrate when audio is kept', () => {
    const withAudio = fitSettings(1280, 720, 10, 3_000_000, true, 1);
    const without = fitSettings(1280, 720, 10, 3_000_000, false, 1);
    expect(withAudio.width).toBe(without.width);
    expect(without.videoBps - withAudio.videoBps).toBe(128_000);
  });

  it('shrinks the budget when calibration says renders overshoot', () => {
    const trusted = fitSettings(1920, 1080, 10, 4_000_000, false, 1);
    const corrected = fitSettings(1920, 1080, 10, 4_000_000, false, 2);
    expect(trusted).toMatchObject({ height: 1080, videoBps: 2_880_000 });
    expect(corrected.videoBps).toBe(1_440_000);
    expect(corrected.height).toBeLessThan(1080);
  });

  it('is unreachable with no clipped duration', () => {
    const settings = fitSettings(1920, 1080, 0, 4_000_000, false, 1);
    expect(settings.reachable).toBe(false);
    expect(settings.videoBps).toBe(300_000);
  });
});

describe('sourceVideoBps', () => {
  it('subtracts the audio budget from the average bitrate', () => {
    expect(sourceVideoBps(1_000_000, 4, false)).toBe(2_000_000);
    expect(sourceVideoBps(1_000_000, 4, true)).toBe(1_872_000);
  });

  it('is zero for unknown duration or size', () => {
    expect(sourceVideoBps(1_000_000, Infinity, false)).toBe(0);
    expect(sourceVideoBps(1_000_000, 0, false)).toBe(0);
    expect(sourceVideoBps(0, 4, false)).toBe(0);
  });
});

describe('renderSettings', () => {
  const opts = { clippedSeconds: 10, keepAudio: false };

  it('uses the quality tier when the source is rich enough', () => {
    expect(renderSettings(1280, 720, 'medium', { ...opts, sourceBps: 20_000_000 }))
      .toMatchObject({ width: 1280, height: 720, videoBps: 3_686_400 });
  });

  it('caps the bitrate near what the source carries', () => {
    expect(renderSettings(1280, 720, 'high', { ...opts, sourceBps: 1_000_000 }).videoBps).toBe(1_350_000);
  });

  it('scales the source cap with the output resolution', () => {
    expect(renderSettings(1920, 1080, 'min', { ...opts, sourceBps: 1_000_000 }))
      .toMatchObject({ width: 854, height: 480, videoBps: 300_000 });
  });

  it('applies the cap in fit mode too', () => {
    const settings = renderSettings(1280, 720, 'fit', { ...opts, fitTargetBytes: 4_000_000, sourceBps: 500_000 });
    expect(settings.videoBps).toBe(675_000);
    expect(settings.reachable).toBe(true);
  });

  it('ignores a missing source bitrate', () => {
    expect(renderSettings(1280, 720, 'medium', opts).videoBps).toBe(3_686_400);
  });
});

describe('estimateRenderBytes', () => {
  it('is the combined bitrate over the clipped duration', () => {
    expect(estimateRenderBytes(1_000_000, 128_000, 8)).toBe(1_128_000);
  });
});

describe('size history', () => {
  it('keeps the last five clamped ratios', () => {
    let history: number[] = [];
    for (const ratio of [1, 1.1, 0.9, 10, 0.01, 1.2]) { history = pushSizeRatio(history, ratio); }
    expect(history).toEqual([1.1, 0.9, 4, 0.25, 1.2]);
  });

  it('corrects by the median so one odd render does not swing it', () => {
    expect(sizeCorrection([1, 1.05, 3])).toBe(1.05);
    expect(sizeCorrection([1, 2])).toBe(1.5);
    expect(sizeCorrection([])).toBe(1);
    expect(sizeCorrection(undefined)).toBe(1);
  });
});

describe('output helpers', () => {
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  it('maps stored quality values onto the output choices, Fit by default', () => {
    expect(normalizeOutputQuality('high')).toBe('high');
    expect(normalizeOutputQuality('fit')).toBe('fit');
    expect(normalizeOutputQuality('min')).toBe('low');
    expect(normalizeOutputQuality(undefined)).toBe('fit');
  });

  it('retries Fit once when the render came out over the target', () => {
    expect(shouldRetryFit('fit', 4_850_000, 4_194_304, 0)).toBe(true);
    expect(shouldRetryFit('fit', 4_850_000, 4_194_304, 1)).toBe(false);
    expect(shouldRetryFit('fit', 3_600_000, 4_194_304, 0)).toBe(false);
    expect(shouldRetryFit('medium', 9_000_000, 4_194_304, 0)).toBe(false);
  });

  it('describes a processed result against the board limit', () => {
    const mb = (n: number) => `${Math.round((n / 1048576) * 100) / 100} MB`;
    expect(resultStatus(3_870_000, true, 4_194_304, mb)).toEqual({ state: 'fits', text: '3.69 MB, fits' });
    expect(resultStatus(4_850_000, true, 4_194_304, mb)).toEqual({ state: 'over', text: '4.63 MB, over the 4 MB limit' });
    expect(resultStatus(3_870_000, false, 4_194_304, mb)).toEqual({ state: 'stale', text: 'Out of date, process again' });
    expect(resultStatus(9_000_000, true, 0, mb)).toEqual({ state: 'fits', text: '8.58 MB' });
  });

  it('gives no advice when Fit keeps the video sharp', () => {
    expect(fitAdvice({ quality: 'full', suggestSeconds: 20, suggestHeight: 720 }, 1080, true, fmt)).toBeNull();
    expect(fitAdvice({ quality: 'reduced', suggestSeconds: 20, suggestHeight: 720 }, 1080, true, fmt)).toBeNull();
  });

  it('warns softly with a clip length to keep 720p', () => {
    expect(fitAdvice({ quality: 'soft', suggestSeconds: 20.6, suggestHeight: 720 }, 1080, true, fmt))
      .toEqual({ level: 'soft', text: 'Will look soft. Clip under 0:20 to keep 720p.' });
  });

  it('suggests stripping audio only when audio is kept', () => {
    expect(fitAdvice({ quality: 'poor', suggestSeconds: 20, suggestHeight: 720 }, 1080, true, fmt))
      .toEqual({ level: 'poor', text: 'Will look poor. Clip under 0:20 or strip audio to keep 720p.' });
  });

  it('says full size for sources at or under the suggested height', () => {
    expect(fitAdvice({ quality: 'poor', suggestSeconds: 38, suggestHeight: 480 }, 480, false, fmt))
      .toEqual({ level: 'poor', text: 'Will look poor. Clip under 0:38 to keep full size.' });
  });
});

describe('render reuse and fit target', () => {
  const last = (size: number, signature = 'sig') => ({ file: { size }, signature });

  it('reuses a finished render whose edits match', () => {
    expect(canReuseRender(last(3_000_000), 'sig', 'medium', 4_194_304)).toBe(true);
    expect(canReuseRender(last(3_000_000), 'other', 'medium', 4_194_304)).toBe(false);
    expect(canReuseRender(null, 'sig', 'medium', 4_194_304)).toBe(false);
  });

  it('does not reuse a Fit render that came out over the target', () => {
    expect(canReuseRender(last(4_500_000), 'sig', 'fit', 4_194_304)).toBe(false);
    expect(canReuseRender(last(4_000_000), 'sig', 'fit', 4_194_304)).toBe(true);
  });

  it('never lets a stored Fit target exceed the board limit', () => {
    expect(resolveFitTargetMB(6, 4_194_304)).toBe(4);
    expect(resolveFitTargetMB(3, 4_194_304)).toBe(3);
    expect(resolveFitTargetMB(0, 4_194_304)).toBe(4);
    expect(resolveFitTargetMB(6, 0)).toBe(6);
    expect(resolveFitTargetMB(0, 0)).toBe(4);
  });
});

describe('nextVideoFrame', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('resolves when the video presents a new frame', async () => {
    const video = document.createElement('video');
    let frameCallback: (() => void) | undefined;
    (video as any).requestVideoFrameCallback = (callback: () => void) => { frameCallback = callback; };
    const promise = nextVideoFrame(video, 60_000);
    frameCallback!();
    await expect(promise).resolves.toBeUndefined();
  });

  it('resolves on ended when no further frame is ever presented', async () => {
    const video = document.createElement('video');
    (video as any).requestVideoFrameCallback = () => {};
    const promise = nextVideoFrame(video, 60_000);
    video.dispatchEvent(new Event('ended'));
    await expect(promise).resolves.toBeUndefined();
  });

  it('resolves via the timeout when the video stalls silently', async () => {
    vi.useFakeTimers();
    const video = document.createElement('video');
    (video as any).requestVideoFrameCallback = () => {};
    const promise = nextVideoFrame(video, 250);
    vi.advanceTimersByTime(250);
    await expect(promise).resolves.toBeUndefined();
  });
});
