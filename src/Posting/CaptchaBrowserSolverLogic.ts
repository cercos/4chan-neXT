export const IMG_SIZE = 96;
export const STRIP_MIN_ASPECT = 2.0;
export const VOCAB = 1024;
export const MAX_TOKENS = 16;
export const MAX_TOKENS_V2 = 48;
export const KNOWN_FAMILIES = [
  'use the scroll bar below to find the image that contains the object on the right then click next',
  'use the scroll bar below to find the image that is not like the others then click next',
];
export const LEARNING_MESSAGE = 'This captcha type is new, and the solver is still learning it. Solving it yourself helps teach it.';
export const MEAN = [0.485, 0.456, 0.406] as const;
export const STD = [0.229, 0.224, 0.225] as const;

export function fnv1a32(s: string): number {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(s)) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function stripTags(html: string | undefined | null): string {
  return (html || '').replace(/<[^>]+>/g, ' ');
}

export function maxTokens(version = 1): number {
  return version >= 2 ? MAX_TOKENS_V2 : MAX_TOKENS;
}

export function tokenize(text: string, version = 1): number[] {
  let words: string[] = text.toLowerCase().match(/[a-z0-9]+/g) || [];
  if (version >= 2) { words = [...words, ...words.slice(1).map((w, i) => `${words[i]} ${w}`)]; }
  const n = maxTokens(version);
  const ids = words.slice(0, n).map(w => (fnv1a32(w) % VOCAB) + 1);
  while (ids.length < n) { ids.push(0); }
  return ids;
}

export function promptFamily(text: string): string {
  return (text.toLowerCase().match(/[a-z0-9]+/g) || []).map(w => (/^[0-9]+$/.test(w) ? '#' : w)).join(' ');
}

export function unknownFamilies(texts: string[], families?: string[]): string[] {
  const known = new Set(families && families.length ? families : KNOWN_FAMILIES);
  const out: string[] = [];
  for (const t of texts) {
    const f = promptFamily(t);
    if (f && !known.has(f) && !out.includes(f)) { out.push(f); }
  }
  return out;
}

export function promptImageB64(task: { img?: unknown; str?: unknown }): string | null {
  if (typeof task.img === 'string' && task.img) { return task.img; }
  const m = typeof task.str === 'string'
    ? task.str.match(/<img[^>]*\bsrc\s*=\s*["']data:image\/[a-z]+;base64,([^"']+)["']/i)
    : null;
  return m ? m[1] : null;
}

export function inputSize(w: number, h: number): [number, number] {
  if (w >= STRIP_MIN_ASPECT * h) { return [Math.round(IMG_SIZE * w / h), IMG_SIZE]; }
  return [IMG_SIZE, IMG_SIZE];
}

export function softmax(logits: ArrayLike<number>): number[] {
  const arr = Array.from(logits);
  const max = Math.max(...arr);
  const exps = arr.map(v => Math.exp(v - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map(v => v / sum);
}

export function rgbaToChw(rgba: ArrayLike<number>, w: number, h: number): Float32Array {
  const out = new Float32Array(3 * w * h);
  const plane = w * h;
  for (let i = 0; i < plane; i++) {
    for (let c = 0; c < 3; c++) {
      out[c * plane + i] = (rgba[i * 4 + c] / 255 - MEAN[c]) / STD[c];
    }
  }
  return out;
}

export interface ModelInfo { version: number; format: number; sizeMB?: number; label?: string; run?: number; runName?: string; families?: string[]; accuracy?: number }

export const MODEL_CHECK_MS = 24 * 60 * 60 * 1000;

export function modelCheckDue(last: string | null, now: number): boolean {
  const t = Number(last);
  return !last || !Number.isFinite(t) || t > now || now - t >= MODEL_CHECK_MS;
}

export function modelUpdatedText(info: ModelInfo): string {
  return `Browser solver model updated to ${modelName(info)}${info.accuracy != null ? `, ${info.accuracy}% accurate in testing` : ''}.`;
}

export function modelUpdateAvailable(latest: ModelInfo, installed: ModelInfo | null): boolean {
  return !installed || latest.version !== installed.version;
}

export function modelLabel(info: ModelInfo): string {
  const base = info.label || String(info.version);
  if (!info.run) { return base; }
  return `${base} (#${info.run}${info.runName ? ` ${info.runName}` : ''})`;
}

export function modelName(info: ModelInfo): string {
  return info.runName || `v${info.label || String(info.version)}`;
}

export function parseModelInfo(value: any): ModelInfo | null { // loose: untrusted JSON
  if (!value || typeof value !== 'object') { return null; }
  const version = +value.version;
  const format = +value.format;
  if (!Number.isFinite(version) || !Number.isFinite(format)) { return null; }
  const sizeMB = +value.sizeMB;
  const label = typeof value.label === 'string' && /^[0-9]+(\.[0-9]+){0,3}$/.test(value.label) ? value.label : null;
  const run = Number.isInteger(value.run) && value.run > 0 && value.run < 1e6 ? value.run : null;
  const runName = run && typeof value.runName === 'string'
    ? value.runName.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, 40)
    : '';
  const accuracy = typeof value.accuracy === 'number' && value.accuracy >= 0 && value.accuracy <= 100 ? value.accuracy : null;
  const families = Array.isArray(value.families)
    ? value.families.filter((f: unknown): f is string => typeof f === 'string' && f.length > 0 && f.length <= 300).slice(0, 50)
    : [];
  return {
    version, format, ...(Number.isFinite(sizeMB) ? { sizeMB } : {}), ...(label ? { label } : {}),
    ...(run ? { run } : {}), ...(runName ? { runName } : {}), ...(families.length ? { families } : {}),
    ...(accuracy != null ? { accuracy } : {}),
  };
}
