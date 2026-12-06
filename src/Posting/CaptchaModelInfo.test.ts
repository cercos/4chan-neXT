import { describe, expect, it } from 'vitest';
import { modelLabel, modelName, modelUpdateAvailable, parseModelInfo } from './CaptchaBrowserSolverLogic';

describe('model info', () => {
  it('reads a numeric version with a display label', () => {
    const info = parseModelInfo({ version: 1.2001, label: '1.2.1', format: 1, sizeMB: 6.3 })!;
    expect(info.version).toBe(1.2001);
    expect(modelLabel(info)).toBe('1.2.1');
  });
  it('falls back to the number when there is no label', () => {
    expect(modelLabel(parseModelInfo({ version: 1.1, format: 1 })!)).toBe('1.1');
  });
  it('ignores a bad label and rejects a non-numeric version', () => {
    expect(modelLabel(parseModelInfo({ version: 1.2, label: '<b>x</b>', format: 1 })!)).toBe('1.2');
    expect(parseModelInfo({ version: '1.2.1', format: 1 })).toBeNull();
  });
  it('shows the run number and name after the version', () => {
    expect(modelLabel(parseModelInfo({ version: 1.2004, label: '1.2.4', run: 24, runName: 'strong strips', format: 1 })!)).toBe('1.2.4 (#24 strong strips)');
    expect(modelLabel(parseModelInfo({ version: 1.2004, label: '1.2.4', run: 24, format: 1 })!)).toBe('1.2.4 (#24)');
    expect(modelLabel(parseModelInfo({ version: 1.2004, label: '1.2.4', run: -3, runName: 'x', format: 1 })!)).toBe('1.2.4');
    expect(modelLabel(parseModelInfo({ version: 1.2004, label: '1.2.4', run: 2, runName: '<b>' + 'y'.repeat(60) + '</b>', format: 1 })!)).toBe('1.2.4 (#2 ' + 'y'.repeat(40) + ')');
  });
  it('orders third-digit bumps between minor versions', () => {
    expect(1.2001 > 1.1 && 1.2002 > 1.2001 && 1.3 > 1.2002 && 1.2010 > 1.2009).toBe(true);
  });
  it('offers any published version that differs from the installed one', () => {
    const m = (version: number) => ({ version, format: 1 });
    expect(modelUpdateAvailable(m(1.2), null)).toBe(true);
    expect(modelUpdateAvailable(m(1.2), m(1.1))).toBe(true);
    expect(modelUpdateAvailable(m(1.2), m(1.2007))).toBe(true);
    expect(modelUpdateAvailable(m(1.2), m(1.2))).toBe(false);
  });

  it('shows the model name to users, or the version when there is none', () => {
    expect(modelName(parseModelInfo({ version: 1.2004, label: '1.2.4', run: 48, runName: 'Swift', format: 1 })!)).toBe('Swift');
    expect(modelName(parseModelInfo({ version: 1.2, label: '1.2', format: 1 })!)).toBe('v1.2');
  });
});
