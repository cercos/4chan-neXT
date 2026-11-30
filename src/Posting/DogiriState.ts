export type CaptionPosition = 'top' | 'middle' | 'bottom';
export type CaptionSize = 'small' | 'medium' | 'large';

export const MIN_REGION_LENGTH = 0.1;

export const CAPTION_Y_MAX = 90;
export const POSITION_PRESETS: Record<CaptionPosition, number> = { top: 8, middle: 45, bottom: 82 };

export function captionPositionOf(y: number): CaptionPosition | null {
  for (const position of ['top', 'middle', 'bottom'] as const) {
    if (Math.abs(POSITION_PRESETS[position] - y) <= 0.5) { return position; }
  }
  return null;
}
export const SIZE_FRACTIONS: Record<CaptionSize, number> = { small: 0.045, medium: 0.065, large: 0.09 };
export const CAPTION_LINE_HEIGHT = 1.2;
export const CAPTION_MAX_WIDTH_FRACTION = 0.94;

export interface DogiriPiece {
  id: number;
  start: number;
  end: number;
}

export interface DogiriCaption {
  id: number;
  start: number;
  end: number;
  pieceId: number;
  offset: number;
  text: string;
  y: number;
  size: CaptionSize;
}

export interface DogiriState {
  duration: number;
  range: { start: number, end: number };
  pieces: DogiriPiece[];
  captions: DogiriCaption[];
  stripAudio: boolean;
  nextId: number;
}

export function createState(duration: number): DogiriState {
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  return {
    duration: safeDuration,
    range: { start: 0, end: safeDuration },
    pieces: [],
    captions: [],
    stripAudio: false,
    nextId: 2,
  };
}

export function resetState(state: DogiriState): void {
  Object.assign(state, createState(state.duration));
}

export function formatTime(seconds: number, tenths = false): string {
  if (!Number.isFinite(seconds) || seconds < 0) { seconds = 0; }
  if (tenths) {
    const total = Math.round(seconds * 10);
    const whole = Math.floor(total / 10);
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}.${total % 10}`;
  }
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export function parseTime(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) { return null; }
  const parts = trimmed.split(':');
  if (parts.length > 3) { return null; }
  let seconds = 0;
  for (let i = 0; i < parts.length; i++) {
    const pattern = i === parts.length - 1 ? /^(\d+(\.\d+)?|\.\d+)$/ : /^\d+$/;
    if (!pattern.test(parts[i])) { return null; }
    seconds = seconds * 60 + parseFloat(parts[i]);
  }
  return seconds;
}

const clampValue = (value: number, lo: number, hi: number) => Math.min(Math.max(value, lo), hi);

export function addCaption(
  state: DogiriState, start: number, end: number, text: string, y: number, size: CaptionSize,
): DogiriCaption | null {
  text = text.trim();
  const total = outputLength(state);
  start = clampValue(start, 0, total);
  end = clampValue(end, 0, total);
  if (start > end) { [start, end] = [end, start]; }
  if (!text || end - start <= 0) { return null; }
  const caption: DogiriCaption = {
    id: state.nextId++, start, end, pieceId: 0, offset: 0, text, y: clampValue(y, 0, CAPTION_Y_MAX), size,
  };
  anchorCaption(state, caption);
  state.captions.push(caption);
  return caption;
}

export function updateCaption(
  state: DogiriState, id: number, text: string, size: CaptionSize,
  range?: { start: number, end: number }, y?: number,
): DogiriCaption | null {
  const caption = state.captions.find(existing => existing.id === id);
  text = text.trim();
  if (!caption || !text) { return null; }
  caption.text = text;
  caption.size = size;
  if (y != null) { caption.y = clampValue(y, 0, CAPTION_Y_MAX); }
  if (range) {
    const total = outputLength(state);
    let start = clampValue(range.start, 0, total);
    let end = clampValue(range.end, 0, total);
    if (start > end) { [start, end] = [end, start]; }
    if (end - start > 0) {
      caption.start = start;
      caption.end = end;
      anchorCaption(state, caption);
    }
  }
  return caption;
}

export function setCaptionY(state: DogiriState, id: number, y: number): void {
  const caption = state.captions.find(existing => existing.id === id);
  if (caption) { caption.y = clampValue(y, 0, CAPTION_Y_MAX); }
}

export function moveCaptionEdge(state: DogiriState, id: number, edge: 'start' | 'end', time: number): void {
  const caption = state.captions.find(existing => existing.id === id);
  if (!caption) { return; }
  const total = outputLength(state);
  if (edge === 'start') {
    caption.start = clampValue(time, 0, Math.max(0, caption.end - MIN_REGION_LENGTH));
  } else {
    caption.end = clampValue(time, Math.min(caption.start + MIN_REGION_LENGTH, total), total);
  }
  anchorCaption(state, caption);
}

export function moveCaption(state: DogiriState, id: number, start: number): void {
  const caption = state.captions.find(existing => existing.id === id);
  if (!caption) { return; }
  const length = caption.end - caption.start;
  caption.start = clampValue(start, 0, Math.max(0, outputLength(state) - length));
  caption.end = caption.start + length;
  anchorCaption(state, caption);
}

export function removeCaption(state: DogiriState, id: number): void {
  state.captions = state.captions.filter(caption => caption.id !== id);
}

export function captionAt(state: DogiriState, time: number): DogiriCaption | null {
  for (let i = state.captions.length - 1; i >= 0; i--) {
    const caption = state.captions[i];
    if (time >= caption.start && time < caption.end) { return caption; }
  }
  return null;
}

export function captionsAt(state: DogiriState, time: number): DogiriCaption[] {
  return state.captions.filter(caption => time >= caption.start && time < caption.end);
}

export function captionLaneLevels(state: DogiriState): { levels: Map<number, number>, rows: number } {
  const levels = new Map<number, number>();
  const rowEnds: number[] = [];
  const sorted = [...state.captions].sort((a, b) => a.start - b.start || a.id - b.id);
  for (const caption of sorted) {
    let row = rowEnds.findIndex(end => caption.start >= end);
    if (row < 0) {
      row = rowEnds.length;
      rowEnds.push(0);
    }
    rowEnds[row] = caption.end;
    levels.set(caption.id, row);
  }
  return { levels, rows: Math.max(1, rowEnds.length) };
}

const CAPTION_Y_CLEARANCE = 9;

export function freeCaptionY(state: DogiriState, start: number, end: number, y: number): number {
  const collides = (candidate: number) => state.captions.some(caption =>
    caption.start < end && caption.end > start && Math.abs(caption.y - candidate) < CAPTION_Y_CLEARANCE);
  if (!collides(y)) { return y; }
  const step = y >= 50 ? -CAPTION_Y_CLEARANCE : CAPTION_Y_CLEARANCE;
  for (let candidate = y + step; candidate >= 0 && candidate <= CAPTION_Y_MAX; candidate += step) {
    if (!collides(candidate)) { return candidate; }
  }
  return y;
}

export function wrapCaptionLines(
  measure: (text: string) => number, text: string, maxWidth: number,
): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && measure(candidate) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) { lines.push(line); }
  return lines;
}

export function captionBlockTop(y: number, blockHeightPct: number): number {
  return Math.max(0, Math.min(y, 98 - blockHeightPct));
}

export function nearestIndex(values: number[], target: number): number {
  let best = -1;
  let bestDistance = Infinity;
  values.forEach((value, index) => {
    const distance = Math.abs(value - target);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  return best;
}

export interface DogiriProjectVideo {
  name: string;
  size: number;
  fingerprint: string;
}

export interface DogiriProject {
  version?: number;
  name: string;
  savedAt: number;
  video: DogiriProjectVideo;
  duration: number;
  regions?: { start: number, end: number }[];
  range?: { start: number, end: number };
  pieces?: { start: number, end: number }[];
  captions: {
    start: number, end: number, text: string, y: number, size: CaptionSize, piece?: number, offset?: number,
  }[];
  stripAudio: boolean;
  quality: string;
  restored?: boolean;
}

export function serializeProject(
  state: DogiriState, name: string, savedAt: number, video: DogiriProjectVideo, quality: string,
): DogiriProject {
  return {
    name,
    savedAt,
    video,
    quality,
    version: 2,
    duration: state.duration,
    range: { start: state.range.start, end: state.range.end },
    pieces: state.pieces.map(piece => ({ start: piece.start, end: piece.end })),
    captions: state.captions.map(caption => ({
      start: caption.start, end: caption.end, text: caption.text, y: caption.y, size: caption.size,
      piece: state.pieces.findIndex(piece => piece.id === caption.pieceId), offset: caption.offset,
    })),
    stripAudio: state.stripAudio,
  };
}

const CAPTION_SIZES: CaptionSize[] = ['small', 'medium', 'large'];

export function applyProject(state: DogiriState, project: DogiriProject): void {
  const { duration } = state;
  state.pieces = [];
  state.captions = [];
  state.nextId = 1;
  const legacy = !project.version && !project.pieces;
  const rawPieces = legacy
    ? [...(project.regions || [])].sort((a, b) => a.start - b.start)
    : project.pieces || [];
  const sourcePieces: ({ start: number, end: number } | null)[] = rawPieces.map(raw => {
    const start = clampValue(+raw.start || 0, 0, duration);
    const end = clampValue(+raw.end || 0, 0, duration);
    if (end - start < MIN_REGION_LENGTH) { return null; }
    state.pieces.push({ id: state.nextId++, start, end });
    return { start, end };
  });
  const pieceFor = (index: number) => {
    let seen = -1;
    for (let i = 0; i < sourcePieces.length; i++) {
      if (sourcePieces[i]) { seen++; }
      if (i === index) { return sourcePieces[i] ? state.pieces[seen] : null; }
    }
    return null;
  };
  const range = project.range || (legacy ? state.pieces[0] : null);
  state.range = range
    ? { start: clampValue(+range.start || 0, 0, duration), end: clampValue(+range.end || 0, 0, duration) }
    : { start: 0, end: duration };
  if (state.range.end - state.range.start < MIN_REGION_LENGTH) { state.range = { start: 0, end: duration }; }
  for (const raw of project.captions || []) {
    const text = String(raw.text || '').trim();
    const length = (+raw.end || 0) - (+raw.start || 0);
    if (!text || length <= 0) { continue; }
    let start = +raw.start || 0;
    if (legacy) {
      const index = sourcePieces.findIndex(region => !!region && raw.start >= region.start && raw.start < region.end);
      const piece = index >= 0 ? pieceFor(index) : null;
      if (!piece) { continue; }
      start = pieceOffsets(state)[state.pieces.indexOf(piece)] + (raw.start - piece.start);
    }
    state.captions.push({
      id: state.nextId++,
      start,
      end: start + length,
      pieceId: 0,
      offset: 0,
      text,
      y: clampValue(+raw.y || 0, 0, CAPTION_Y_MAX),
      size: CAPTION_SIZES.includes(raw.size) ? raw.size : 'medium',
    });
  }
  relayoutCaptions(state);
  state.stripAudio = !!project.stripAudio;
}

export interface DogiriSnapshot {
  range: { start: number, end: number };
  pieces: DogiriPiece[];
  captions: DogiriCaption[];
  stripAudio: boolean;
}

export interface DogiriHistory {
  undo: DogiriSnapshot[];
  redo: DogiriSnapshot[];
}

export const UNDO_LIMIT = 100;

export function createHistory(): DogiriHistory {
  return { undo: [], redo: [] };
}

export function snapshot(state: DogiriState): DogiriSnapshot {
  return {
    range: { ...state.range },
    pieces: state.pieces.map(piece => ({ ...piece })),
    captions: state.captions.map(caption => ({ ...caption })),
    stripAudio: state.stripAudio,
  };
}

function applySnapshot(state: DogiriState, snap: DogiriSnapshot): void {
  state.range = { ...snap.range };
  state.pieces = snap.pieces.map(piece => ({ ...piece }));
  state.captions = snap.captions.map(caption => ({ ...caption }));
  state.stripAudio = snap.stripAudio;
}

function sameSnapshot(a: DogiriSnapshot, b: DogiriSnapshot): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function commitHistory(history: DogiriHistory, before: DogiriSnapshot, state: DogiriState): boolean {
  if (sameSnapshot(before, snapshot(state))) { return false; }
  history.undo.push(before);
  if (history.undo.length > UNDO_LIMIT) { history.undo.shift(); }
  history.redo.length = 0;
  return true;
}

export function undo(history: DogiriHistory, state: DogiriState): boolean {
  const snap = history.undo.pop();
  if (!snap) { return false; }
  history.redo.push(snapshot(state));
  applySnapshot(state, snap);
  return true;
}

export function redo(history: DogiriHistory, state: DogiriState): boolean {
  const snap = history.redo.pop();
  if (!snap) { return false; }
  history.undo.push(snapshot(state));
  applySnapshot(state, snap);
  return true;
}

export function effectivePieces(state: DogiriState): DogiriPiece[] {
  return state.pieces.length ? state.pieces : [{ id: 0, start: 0, end: state.duration }];
}

export function outputLength(state: DogiriState): number {
  return effectivePieces(state).reduce((sum, piece) => sum + (piece.end - piece.start), 0);
}

export function pieceOffsets(state: DogiriState): number[] {
  const offsets: number[] = [];
  let acc = 0;
  for (const piece of effectivePieces(state)) {
    offsets.push(acc);
    acc += piece.end - piece.start;
  }
  return offsets;
}

function pieceIndexAt(state: DogiriState, time: number): number {
  const pieces = effectivePieces(state);
  const offsets = pieceOffsets(state);
  for (let i = pieces.length - 1; i > 0; i--) {
    if (time >= offsets[i]) { return i; }
  }
  return 0;
}

export function outputToSource(state: DogiriState, time: number): { index: number, sourceTime: number } | null {
  const pieces = effectivePieces(state);
  if (!pieces.length || state.duration <= 0) { return null; }
  const t = clampValue(time, 0, outputLength(state));
  const index = pieceIndexAt(state, t);
  const piece = pieces[index];
  return { index, sourceTime: Math.min(piece.end, piece.start + (t - pieceOffsets(state)[index])) };
}

export function setRange(state: DogiriState, start: number, end: number): void {
  start = clampValue(start, 0, state.duration);
  end = clampValue(end, 0, state.duration);
  if (start > end) { [start, end] = [end, start]; }
  if (end - start < MIN_REGION_LENGTH) { return; }
  state.range = { start, end };
}

export function moveRangeEdge(state: DogiriState, edge: 'start' | 'end', time: number): void {
  const { range } = state;
  if (edge === 'start') {
    range.start = clampValue(time, 0, Math.max(0, range.end - MIN_REGION_LENGTH));
  } else {
    range.end = clampValue(time, Math.min(range.start + MIN_REGION_LENGTH, state.duration), state.duration);
  }
}

export function moveRangeFree(state: DogiriState, start: number): void {
  const length = state.range.end - state.range.start;
  state.range.start = clampValue(start, 0, Math.max(0, state.duration - length));
  state.range.end = state.range.start + length;
}

export function addPiece(state: DogiriState, start: number, end: number): DogiriPiece | null {
  start = clampValue(start, 0, state.duration);
  end = clampValue(end, 0, state.duration);
  if (end - start < MIN_REGION_LENGTH) { return null; }
  const piece: DogiriPiece = { id: state.nextId++, start, end };
  state.pieces.push(piece);
  return piece;
}

export function movePiece(state: DogiriState, id: number, toIndex: number): void {
  const from = state.pieces.findIndex(piece => piece.id === id);
  if (from < 0) { return; }
  const [piece] = state.pieces.splice(from, 1);
  state.pieces.splice(clampValue(toIndex, 0, state.pieces.length), 0, piece);
}

export function trimPiece(state: DogiriState, id: number, edge: 'start' | 'end', time: number): void {
  const piece = state.pieces.find(existing => existing.id === id);
  if (!piece) { return; }
  if (edge === 'start') {
    piece.start = clampValue(time, 0, Math.max(0, piece.end - MIN_REGION_LENGTH));
  } else {
    piece.end = clampValue(time, Math.min(piece.start + MIN_REGION_LENGTH, state.duration), state.duration);
  }
}

export function duplicatePiece(state: DogiriState, id: number): DogiriPiece | null {
  const index = state.pieces.findIndex(piece => piece.id === id);
  if (index < 0) { return null; }
  const copy: DogiriPiece = { id: state.nextId++, start: state.pieces[index].start, end: state.pieces[index].end };
  state.pieces.splice(index + 1, 0, copy);
  return copy;
}

export function removePiece(state: DogiriState, id: number): void {
  state.pieces = state.pieces.filter(piece => piece.id !== id);
}

export function anchorCaption(state: DogiriState, caption: DogiriCaption): void {
  const index = pieceIndexAt(state, caption.start);
  caption.pieceId = effectivePieces(state)[index].id;
  caption.offset = caption.start - pieceOffsets(state)[index];
}

export function relayoutCaptions(state: DogiriState): void {
  const total = outputLength(state);
  for (const caption of state.captions) {
    const length = Math.min(caption.end - caption.start, total);
    if (caption.end > total) {
      caption.end = total;
      caption.start = Math.max(0, total - length);
    }
    if (caption.end - caption.start < MIN_REGION_LENGTH) {
      caption.start = Math.max(0, caption.end - MIN_REGION_LENGTH);
    }
  }
}

export function movePieces(state: DogiriState, ids: number[], toIndex: number): void {
  const chosen = new Set(ids);
  const group = state.pieces.filter(piece => chosen.has(piece.id));
  if (!group.length) { return; }
  const rest = state.pieces.filter(piece => !chosen.has(piece.id));
  const insertAt = state.pieces.slice(0, Math.max(0, toIndex)).filter(piece => !chosen.has(piece.id)).length;
  rest.splice(insertAt, 0, ...group);
  state.pieces = rest;
}

export function duplicatePieces(state: DogiriState, ids: number[]): DogiriPiece[] {
  const chosen = new Set(ids);
  const group = state.pieces.filter(piece => chosen.has(piece.id));
  if (!group.length) { return []; }
  const last = state.pieces.indexOf(group[group.length - 1]);
  const copies = group.map(piece => ({ id: state.nextId++, start: piece.start, end: piece.end }));
  state.pieces.splice(last + 1, 0, ...copies);
  return copies;
}

export function piecesBetween(state: DogiriState, a: number, b: number): number[] {
  const i = state.pieces.findIndex(piece => piece.id === a);
  const j = state.pieces.findIndex(piece => piece.id === b);
  if (i < 0 || j < 0) { return j >= 0 ? [b] : []; }
  return state.pieces.slice(Math.min(i, j), Math.max(i, j) + 1).map(piece => piece.id);
}
