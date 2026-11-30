export type CaptchaStyle = 'stack' | 'classic' | 'inline' | 'dots' | 'invisible';

export const CAPTCHA_STYLE_VALUES: readonly CaptchaStyle[] = ['stack', 'classic', 'inline', 'dots', 'invisible'];

export const DEFAULT_CAPTCHA_STYLE: CaptchaStyle = 'stack';

export function normalizeCaptchaStyle(value: unknown): CaptchaStyle {
  return CAPTCHA_STYLE_VALUES.includes(value as CaptchaStyle) ? value as CaptchaStyle : DEFAULT_CAPTCHA_STYLE;
}

export function effectiveCaptchaStyle(style: CaptchaStyle, solverOn: boolean): CaptchaStyle {
  return style === 'invisible' && !solverOn ? 'stack' : style;
}

export function applyCaptchaStyleClass(root: Element, style: CaptchaStyle | null): void {
  for (const name of CAPTCHA_STYLE_VALUES) {
    root.classList.toggle(`fourchanx-captcha-style-${name}`, style === name);
  }
}

const NARRATION = {
  complete: 'Done.',
  review: 'Click an image to edit, or post.',
} as const;

export function captchaNarration(style: CaptchaStyle, kind: keyof typeof NARRATION): string {
  if (style === 'classic') { return NARRATION[kind]; }
  if (style === 'stack' && kind === 'review') { return 'Click an answer to change it, or post.'; }
  if (style === 'invisible' && kind === 'review') { return 'Solved, ready to post.'; }
  return '';
}

export function showsCrumbs(style: CaptchaStyle): boolean {
  return style === 'classic' || style === 'inline' || style === 'dots';
}

export function invisibleReveal(style: CaptchaStyle, solving: boolean, tilesShown: boolean): boolean {
  return style === 'invisible' && !solving && tilesShown;
}

export type CrumbState = 'answered' | 'missing' | 'current' | 'editing';

export interface Crumb {
  index: number;
  state: CrumbState;
}

export function crumbPlan(history: readonly (number | null | undefined)[], total: number, taskId: number, editingIndex: number | null): Crumb[] {
  if (!total) { return []; }
  let lastAnswered = -1;
  for (let i = 0; i < total; i++) { if (history[i] != null) { lastAnswered = i; } }
  if (lastAnswered === -1) { return []; }
  const upTo = Math.min(Math.max(lastAnswered, editingIndex == null ? taskId : -1, editingIndex ?? -1), total - 1);
  const out: Crumb[] = [];
  for (let i = 0; i <= upTo; i++) {
    let state: CrumbState;
    if (i === editingIndex) { state = 'editing'; }
    else if (history[i] != null) { state = 'answered'; }
    else if (editingIndex == null && i === taskId) { state = 'current'; }
    else { state = 'missing'; }
    out.push({ index: i, state });
  }
  return out;
}

export function pngSize(b64: string): { w: number; h: number } | null {
  try {
    const head = atob(b64.slice(0, 44));
    if (head.slice(1, 4) !== 'PNG' || head.length < 24) { return null; }
    const u32 = (o: number) => ((head.charCodeAt(o) << 24) | (head.charCodeAt(o + 1) << 16) |
      (head.charCodeAt(o + 2) << 8) | head.charCodeAt(o + 3)) >>> 0;
    return { w: u32(16), h: u32(20) };
  } catch {
    return null;
  }
}

export function isStripTask(items: unknown): boolean {
  const first = Array.isArray(items) ? items[0] : null;
  if (typeof first !== 'string') { return false; }
  const size = pngSize(first);
  return !!size && size.w >= 2 * size.h;
}
