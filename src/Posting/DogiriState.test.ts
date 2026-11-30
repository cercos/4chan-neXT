import { describe, expect, it } from 'vitest';
import {
  addCaption, addPiece, applyProject, duplicatePieces, movePieces, piecesBetween, captionAt, captionBlockTop, captionLaneLevels, captionPositionOf,
  captionsAt, commitHistory, createHistory, createState, duplicatePiece, effectivePieces, formatTime,
  freeCaptionY, moveCaption, moveCaptionEdge, movePiece, moveRangeEdge, nearestIndex, outputLength,
  outputToSource, parseTime, pieceOffsets, POSITION_PRESETS, redo, relayoutCaptions, removeCaption,
  removePiece, resetState, serializeProject, setCaptionY, setRange, snapshot, trimPiece, undo,
  UNDO_LIMIT, updateCaption, wrapCaptionLines,
} from './DogiriState';

describe('createState', () => {
  it('starts with the range covering the whole video, no pieces and no captions', () => {
    const state = createState(90);
    expect(state.duration).toBe(90);
    expect(state.range).toEqual({ start: 0, end: 90 });
    expect(state.pieces).toEqual([]);
    expect(state.captions).toEqual([]);
    expect(state.stripAudio).toBe(false);
  });

  it('treats invalid durations as zero', () => {
    expect(createState(NaN).duration).toBe(0);
    expect(createState(-5).duration).toBe(0);
    expect(createState(Infinity).duration).toBe(0);
    expect(createState(NaN).range).toEqual({ start: 0, end: 0 });
  });
});

describe('resetState', () => {
  it('returns an edited state to pristine in place', () => {
    const state = createState(90);
    moveRangeEdge(state, 'end', 20);
    addPiece(state, 2, 4);
    addCaption(state, 1, 1.5, 'hello', 85, 'medium');
    state.stripAudio = true;
    resetState(state);
    expect(state).toEqual(createState(90));
  });

  it('is undoable through the history like any other edit', () => {
    const state = createState(90);
    const history = createHistory();
    addPiece(state, 0, 20);
    const before = snapshot(state);
    resetState(state);
    expect(commitHistory(history, before, state)).toBe(true);
    undo(history, state);
    expect(state.pieces.map(p => [p.start, p.end])).toEqual([[0, 20]]);
  });
});

describe('formatTime', () => {
  it('formats minutes and zero-padded seconds', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(5)).toBe('0:05');
    expect(formatTime(65)).toBe('1:05');
    expect(formatTime(600)).toBe('10:00');
  });

  it('appends tenths when requested', () => {
    expect(formatTime(12.4, true)).toBe('0:12.4');
    expect(formatTime(0, true)).toBe('0:00.0');
    expect(formatTime(2.3, true)).toBe('0:02.3');
    expect(formatTime(65.7, true)).toBe('1:05.7');
    expect(formatTime(59.99, true)).toBe('1:00.0');
  });

  it('treats invalid input as zero', () => {
    expect(formatTime(NaN)).toBe('0:00');
    expect(formatTime(-3)).toBe('0:00');
  });
});

describe('parseTime', () => {
  it('parses minutes:seconds with optional tenths', () => {
    expect(parseTime('1:23')).toBe(83);
    expect(parseTime('1:23.4')).toBeCloseTo(83.4);
    expect(parseTime('0:00.0')).toBe(0);
    expect(parseTime('10:05')).toBe(605);
  });

  it('parses plain seconds', () => {
    expect(parseTime('83')).toBe(83);
    expect(parseTime('83.4')).toBeCloseTo(83.4);
    expect(parseTime('.5')).toBeCloseTo(0.5);
    expect(parseTime('0')).toBe(0);
  });

  it('parses hours:minutes:seconds', () => {
    expect(parseTime('1:02:03')).toBe(3723);
    expect(parseTime('0:00:30.5')).toBeCloseTo(30.5);
  });

  it('ignores surrounding whitespace', () => {
    expect(parseTime(' 1:23 ')).toBe(83);
  });

  it('allows seconds overflowing past 59', () => {
    expect(parseTime('0:90')).toBe(90);
  });

  it('round-trips formatTime output', () => {
    expect(parseTime(formatTime(65.7, true))).toBeCloseTo(65.7);
    expect(parseTime(formatTime(605))).toBe(605);
  });

  it('rejects garbage', () => {
    expect(parseTime('')).toBeNull();
    expect(parseTime('   ')).toBeNull();
    expect(parseTime('abc')).toBeNull();
    expect(parseTime('1:2:3:4')).toBeNull();
    expect(parseTime('-5')).toBeNull();
    expect(parseTime('1:-5')).toBeNull();
    expect(parseTime('1:')).toBeNull();
    expect(parseTime(':30')).toBeNull();
    expect(parseTime('1:23,4')).toBeNull();
  });
});

describe('captions', () => {
  it('adds a caption from an explicit range, clamped to the video, with a clamped y', () => {
    const state = createState(60);
    const caption = addCaption(state, 7, 9, 'lol', 82, 'medium')!;
    expect(caption).toMatchObject({ start: 7, end: 9, text: 'lol', y: 82, size: 'medium' });
    const clamped = addCaption(state, -5, 100, 'x', 200, 'small')!;
    expect(clamped.start).toBe(0);
    expect(clamped.end).toBe(60);
    expect(clamped.y).toBe(90);
  });

  it('rejects empty text or zero-length ranges', () => {
    const state = createState(60);
    expect(addCaption(state, 7, 9, '   ', 82, 'medium')).toBeNull();
    expect(addCaption(state, 9, 9, 'x', 82, 'medium')).toBeNull();
    expect(state.captions).toHaveLength(0);
  });

  it('trims caption text', () => {
    const state = createState(60);
    expect(addCaption(state, 7, 9, '  hi  ', 8, 'small')!.text).toBe('hi');
  });

  it('update can re-time a caption with a clamped range and adjust y', () => {
    const state = createState(60);
    const caption = addCaption(state, 7, 9, 'x', 82, 'medium')!;
    updateCaption(state, caption.id, 'x', 'medium', { start: 30, end: 100 }, 10);
    expect(caption.start).toBe(30);
    expect(caption.end).toBe(60);
    expect(caption.y).toBe(10);
    updateCaption(state, caption.id, 'x', 'medium', { start: 20, end: 20 });
    expect(caption.start).toBe(30);
    expect(caption.end).toBe(60);
    expect(caption.y).toBe(10);
  });

  it('update returns null for unknown ids or empty text', () => {
    const state = createState(60);
    const caption = addCaption(state, 7, 9, 'x', 82, 'medium')!;
    expect(updateCaption(state, 999, 'y', 'small')).toBeNull();
    expect(updateCaption(state, caption.id, ' ', 'small')).toBeNull();
    expect(state.captions[0].text).toBe('x');
  });

  it('setCaptionY clamps and ignores unknown ids', () => {
    const state = createState(60);
    const caption = addCaption(state, 7, 9, 'x', 50, 'medium')!;
    setCaptionY(state, caption.id, -10);
    expect(caption.y).toBe(0);
    setCaptionY(state, caption.id, 300);
    expect(caption.y).toBe(90);
    setCaptionY(state, 999, 40);
    expect(caption.y).toBe(90);
  });

  it('caption edges drag with a minimum length and captions may overlap', () => {
    const state = createState(60);
    const a = addCaption(state, 10, 20, 'a', 8, 'medium')!;
    const b = addCaption(state, 15, 25, 'b', 8, 'medium')!;
    moveCaptionEdge(state, a.id, 'end', 24);
    expect(a.end).toBe(24);
    moveCaptionEdge(state, a.id, 'start', 100);
    expect(a.start).toBeLessThan(a.end);
    moveCaptionEdge(state, b.id, 'end', 999);
    expect(b.end).toBe(60);
  });

  it('moving a whole caption preserves length and clamps to the video', () => {
    const state = createState(60);
    const caption = addCaption(state, 10, 20, 'x', 8, 'medium')!;
    moveCaption(state, caption.id, 55);
    expect(caption.start).toBe(50);
    expect(caption.end).toBe(60);
    moveCaption(state, caption.id, -5);
    expect(caption.start).toBe(0);
    expect(caption.end).toBe(10);
  });

  it('removes a caption by id', () => {
    const state = createState(60);
    const caption = addCaption(state, 7, 9, 'x', 82, 'medium')!;
    removeCaption(state, caption.id);
    expect(state.captions).toHaveLength(0);
  });

  it('captionAt returns the covering caption, most recent wins on overlap', () => {
    const state = createState(60);
    addCaption(state, 10, 20, 'first', 82, 'medium');
    addCaption(state, 15, 25, 'second', 82, 'medium');
    expect(captionAt(state, 12)!.text).toBe('first');
    expect(captionAt(state, 17)!.text).toBe('second');
    expect(captionAt(state, 25)).toBeNull();
    expect(captionAt(state, 5)).toBeNull();
  });

  it('captionsAt returns every covering caption in insertion order', () => {
    const state = createState(60);
    addCaption(state, 10, 20, 'first', 8, 'medium');
    addCaption(state, 15, 25, 'second', 82, 'medium');
    expect(captionsAt(state, 17).map(c => c.text)).toEqual(['first', 'second']);
    expect(captionsAt(state, 12).map(c => c.text)).toEqual(['first']);
    expect(captionsAt(state, 30)).toEqual([]);
  });
});

describe('captionLaneLevels', () => {
  it('keeps non-overlapping captions on one row', () => {
    const state = createState(60);
    const a = addCaption(state, 0, 10, 'a', 82, 'medium')!;
    const b = addCaption(state, 10, 20, 'b', 82, 'medium')!;
    const { levels, rows } = captionLaneLevels(state);
    expect(rows).toBe(1);
    expect(levels.get(a.id)).toBe(0);
    expect(levels.get(b.id)).toBe(0);
  });

  it('fans overlapping captions onto separate rows', () => {
    const state = createState(60);
    const a = addCaption(state, 0, 20, 'a', 82, 'medium')!;
    const b = addCaption(state, 5, 25, 'b', 82, 'medium')!;
    const c = addCaption(state, 10, 30, 'c', 82, 'medium')!;
    const { levels, rows } = captionLaneLevels(state);
    expect(rows).toBe(3);
    expect(new Set([levels.get(a.id), levels.get(b.id), levels.get(c.id)]).size).toBe(3);
  });

  it('reuses a freed row after an overlap ends', () => {
    const state = createState(60);
    const a = addCaption(state, 0, 10, 'a', 82, 'medium')!;
    const b = addCaption(state, 5, 15, 'b', 82, 'medium')!;
    const c = addCaption(state, 20, 30, 'c', 82, 'medium')!;
    const { levels, rows } = captionLaneLevels(state);
    expect(rows).toBe(2);
    expect(levels.get(a.id)).toBe(0);
    expect(levels.get(b.id)).toBe(1);
    expect(levels.get(c.id)).toBe(0);
  });

  it('reports one row for an empty lane', () => {
    expect(captionLaneLevels(createState(60)).rows).toBe(1);
  });
});

describe('freeCaptionY', () => {
  it('returns the preset when nothing collides', () => {
    const state = createState(60);
    expect(freeCaptionY(state, 0, 5, 82)).toBe(82);
    addCaption(state, 20, 30, 'x', 82, 'medium');
    expect(freeCaptionY(state, 0, 5, 82)).toBe(82);
  });

  it('stacks bottom captions upward and top captions downward', () => {
    const state = createState(60);
    addCaption(state, 0, 10, 'x', 82, 'medium');
    expect(freeCaptionY(state, 0, 10, 82)).toBe(73);
    addCaption(state, 0, 10, 'y', 8, 'medium');
    expect(freeCaptionY(state, 0, 10, 8)).toBe(17);
  });

  it('skips past multiple stacked captions', () => {
    const state = createState(60);
    addCaption(state, 0, 10, 'x', 82, 'medium');
    addCaption(state, 0, 10, 'y', 73, 'medium');
    expect(freeCaptionY(state, 0, 10, 82)).toBe(64);
  });

  it('gives up and returns the preset when the frame is full', () => {
    const state = createState(60);
    for (let y = 0; y <= 90; y += 5) {
      addCaption(state, 0, 10, 'x', y, 'medium');
    }
    expect(freeCaptionY(state, 0, 10, 82)).toBe(82);
  });
});

describe('wrapCaptionLines', () => {
  const measure = (text: string) => text.length * 10;

  it('keeps short text on one line', () => {
    expect(wrapCaptionLines(measure, 'hello world', 200)).toEqual(['hello world']);
  });

  it('wraps at the widest line that fits', () => {
    expect(wrapCaptionLines(measure, 'aaa bbb ccc ddd', 79)).toEqual(['aaa bbb', 'ccc ddd']);
  });

  it('puts a single oversized word on its own line', () => {
    expect(wrapCaptionLines(measure, 'tiny incomprehensibilities tiny', 100)).toEqual([
      'tiny', 'incomprehensibilities', 'tiny',
    ]);
  });

  it('collapses runs of whitespace and returns no lines for blank text', () => {
    expect(wrapCaptionLines(measure, '  a   b  ', 300)).toEqual(['a b']);
    expect(wrapCaptionLines(measure, '   ', 300)).toEqual([]);
  });
});

describe('nearestIndex', () => {
  it('finds the index of the closest value', () => {
    expect(nearestIndex([1, 5, 9], 6)).toBe(1);
    expect(nearestIndex([1, 5, 9], 100)).toBe(2);
  });

  it('returns -1 for an empty list or all-Infinity values', () => {
    expect(nearestIndex([], 5)).toBe(-1);
    expect(nearestIndex([Infinity, Infinity], 5)).toBe(-1);
  });
});

describe('captionBlockTop', () => {
  it('leaves blocks that fit where they are', () => {
    expect(captionBlockTop(10, 20)).toBe(10);
  });

  it('shifts a block up so it stays inside the frame', () => {
    expect(captionBlockTop(90, 30)).toBe(68);
  });

  it('never goes above the top of the frame', () => {
    expect(captionBlockTop(10, 200)).toBe(0);
  });
});

describe('undo history', () => {
  it('commits a change and undoes it, redo restores it', () => {
    const state = createState(60);
    const history = createHistory();
    const before = snapshot(state);
    moveRangeEdge(state, 'end', 20);
    expect(commitHistory(history, before, state)).toBe(true);
    expect(undo(history, state)).toBe(true);
    expect(state.range.end).toBe(60);
    expect(redo(history, state)).toBe(true);
    expect(state.range.end).toBe(20);
  });

  it('skips no-op commits', () => {
    const state = createState(60);
    const history = createHistory();
    expect(commitHistory(history, snapshot(state), state)).toBe(false);
    expect(history.undo).toHaveLength(0);
    expect(undo(history, state)).toBe(false);
  });

  it('a new commit clears the redo stack', () => {
    const state = createState(60);
    const history = createHistory();
    let before = snapshot(state);
    moveRangeEdge(state, 'end', 20);
    commitHistory(history, before, state);
    undo(history, state);
    expect(history.redo).toHaveLength(1);
    before = snapshot(state);
    moveRangeEdge(state, 'end', 30);
    commitHistory(history, before, state);
    expect(history.redo).toHaveLength(0);
    expect(redo(history, state)).toBe(false);
  });

  it('restores captions and stripAudio, and snapshots are isolated from later edits', () => {
    const state = createState(60);
    const history = createHistory();
    const caption = addCaption(state, 10, 20, 'x', 82, 'medium')!;
    let before = snapshot(state);
    state.stripAudio = true;
    setCaptionY(state, caption.id, 10);
    commitHistory(history, before, state);
    undo(history, state);
    expect(state.stripAudio).toBe(false);
    expect(state.captions[0].y).toBe(82);
    setCaptionY(state, state.captions[0].id, 40);
    expect(history.redo[0].captions[0].y).toBe(10);
  });

  it('caps the undo stack at UNDO_LIMIT entries', () => {
    const state = createState(600);
    const history = createHistory();
    for (let i = 0; i < UNDO_LIMIT + 20; i++) {
      const before = snapshot(state);
      moveRangeEdge(state, 'end', 600 - i - 1);
      commitHistory(history, before, state);
    }
    expect(history.undo).toHaveLength(UNDO_LIMIT);
  });

  it('undoing keeps ids unique for later additions', () => {
    const state = createState(60);
    const history = createHistory();
    const before = snapshot(state);
    const added = addCaption(state, 10, 20, 'x', 82, 'medium')!;
    commitHistory(history, before, state);
    undo(history, state);
    const readded = addCaption(state, 30, 40, 'y', 82, 'medium')!;
    expect(readded.id).not.toBe(added.id);
  });
});

describe('projects', () => {
  const video = { name: 'clip.mp4', size: 1234, fingerprint: '1234-abc' };

  it('round-trips pieces, captions, and settings through serialize/apply', () => {
    const state = createState(60);
    addPiece(state, 0, 20);
    addPiece(state, 30, 50);
    addCaption(state, 5, 9, 'top text', 8, 'large');
    state.stripAudio = true;
    const project = serializeProject(state, 'my edit', 111, video, 'low');
    expect(project).toMatchObject({ name: 'my edit', savedAt: 111, video, quality: 'low', duration: 60, version: 2 });

    const fresh = createState(60);
    applyProject(fresh, project);
    expect(fresh.pieces.map(p => [p.start, p.end])).toEqual([[0, 20], [30, 50]]);
    expect(fresh.captions).toHaveLength(1);
    expect(fresh.captions[0]).toMatchObject({ start: 5, end: 9, text: 'top text', y: 8, size: 'large' });
    expect(fresh.stripAudio).toBe(true);
  });

  it('clamps project data into a shorter video and drops what no longer fits', () => {
    const state = createState(100);
    addPiece(state, 0, 30);
    addPiece(state, 80, 95);
    addCaption(state, 10, 20, 'keep', 82, 'medium');
    addCaption(state, 35, 40, 'gone', 82, 'medium');
    const project = serializeProject(state, 'p', 1, video, 'medium');

    const shorter = createState(50);
    applyProject(shorter, project);
    expect(shorter.pieces.map(p => [p.start, p.end])).toEqual([[0, 30]]);
    expect(shorter.captions.map(c => c.text)).toEqual(['keep', 'gone']);
    expect(Math.max(...shorter.captions.map(c => c.end))).toBeLessThanOrEqual(30);
  });

  it('clamps old overlapping clips into pieces and keeps ids unique', () => {
    const project = {
      name: 'p', savedAt: 1, video, duration: 100, quality: 'medium', stripAudio: false,
      regions: [{ start: 10, end: 45 }, { start: 44, end: 90 }],
      captions: [{ start: 11, end: 15, text: 'a', y: 82, size: 'medium' as const }],
    };
    const state = createState(50);
    applyProject(state, project);
    expect(state.pieces.map(p => [p.start, p.end])).toEqual([[10, 45], [44, 50]]);
    const ids = [...state.pieces.map(p => p.id), ...state.captions.map(c => c.id)];
    expect(new Set(ids).size).toBe(ids.length);
    expect(state.nextId).toBeGreaterThan(Math.max(...ids));
  });

  it('tolerates junk fields in a stored project', () => {
    const state = createState(60);
    applyProject(state, {
      name: 'junk', savedAt: 1, video, duration: 60, quality: 'nope', stripAudio: 1 as any,
      regions: [{ start: NaN, end: 20 }, { start: 30, end: 30.01 }],
      captions: [
        { start: 5, end: 10, text: '  ', y: 82, size: 'medium' },
        { start: 5, end: 10, text: 'ok', y: 400, size: 'huge' as any },
      ],
    });
    expect(state.pieces).toEqual([{ id: 1, start: 0, end: 20 }]);
    expect(state.captions).toHaveLength(1);
    expect(state.captions[0]).toMatchObject({ text: 'ok', y: 90, size: 'medium' });
    expect(state.stripAudio).toBe(true);
  });
});

describe('captionPositionOf', () => {
  it('names the preset a caption sits at', () => {
    expect(captionPositionOf(8)).toBe('top');
    expect(captionPositionOf(45)).toBe('middle');
    expect(captionPositionOf(82.3)).toBe('bottom');
  });

  it('is null for a hand-placed height', () => {
    expect(captionPositionOf(60)).toBeNull();
  });

  it('has a middle preset', () => {
    expect(POSITION_PRESETS.middle).toBe(45);
  });
});

describe('output pieces', () => {
  const withPieces = (...ranges: [number, number][]) => {
    const state = createState(20);
    for (const [start, end] of ranges) { addPiece(state, start, end); }
    return state;
  };

  it('uses the whole video when the output is empty', () => {
    const state = createState(20);
    expect(state.range).toEqual({ start: 0, end: 20 });
    expect(effectivePieces(state)).toEqual([{ id: 0, start: 0, end: 20 }]);
    expect(outputLength(state)).toBe(20);
  });

  it('lays pieces back to back in output order', () => {
    const state = withPieces([2, 4], [8, 11], [2, 4]);
    expect(outputLength(state)).toBe(7);
    expect(pieceOffsets(state)).toEqual([0, 2, 5]);
    expect(outputToSource(state, 3)).toEqual({ index: 1, sourceTime: 9 });
    expect(outputToSource(state, 6)).toEqual({ index: 2, sourceTime: 3 });
  });

  it('rejects too-short pieces and clamps to the video', () => {
    const state = createState(20);
    expect(addPiece(state, 5, 5.05)).toBeNull();
    expect(addPiece(state, 18, 25)).toMatchObject({ start: 18, end: 20 });
  });

  it('moves, trims, duplicates and removes pieces', () => {
    const state = withPieces([2, 4], [8, 11], [12, 13]);
    const [a, b, c] = state.pieces;
    movePiece(state, c.id, 0);
    expect(state.pieces.map(p => p.id)).toEqual([c.id, a.id, b.id]);
    trimPiece(state, a.id, 'end', 2.02);
    expect(a.end).toBeCloseTo(2.1);
    trimPiece(state, a.id, 'start', -3);
    expect(a.start).toBe(0);
    const copy = duplicatePiece(state, b.id)!;
    expect(state.pieces.map(p => p.id)).toEqual([c.id, a.id, b.id, copy.id]);
    expect(copy).toMatchObject({ start: 8, end: 11 });
    removePiece(state, a.id);
    expect(state.pieces.map(p => p.id)).toEqual([c.id, b.id, copy.id]);
  });

  it('keeps a caption at its time when pieces move', () => {
    const state = withPieces([2, 4], [8, 11]);
    const caption = addCaption(state, 2.5, 3.5, 'SPLAT', 82, 'medium')!;
    movePiece(state, state.pieces[1].id, 0);
    relayoutCaptions(state);
    expect(caption.start).toBeCloseTo(2.5);
    expect(caption.end).toBeCloseTo(3.5);
  });

  it('keeps captions when their piece is duplicated or deleted', () => {
    const state = withPieces([2, 4], [8, 11]);
    addCaption(state, 2.5, 3.5, 'SPLAT', 82, 'medium');
    duplicatePiece(state, state.pieces[1].id);
    relayoutCaptions(state);
    expect(state.captions).toHaveLength(1);
    removePiece(state, state.pieces[1].id);
    relayoutCaptions(state);
    expect(state.captions).toHaveLength(1);
  });

  it('pulls captions back inside a shorter output', () => {
    const state = withPieces([0, 5], [10, 12]);
    const caption = addCaption(state, 6, 6.5, 'late', 82, 'medium')!;
    removePiece(state, state.pieces[1].id);
    relayoutCaptions(state);
    expect(caption.end).toBeLessThanOrEqual(5);
    expect(caption.end - caption.start).toBeGreaterThan(0);
  });
});

describe('projects with pieces', () => {
  const video = { name: 'v.webm', size: 1, fingerprint: 'f' };

  it('round-trips pieces, duplicates and attached captions', () => {
    const state = createState(20);
    addPiece(state, 2, 4);
    addPiece(state, 8, 11);
    addPiece(state, 2, 4);
    setRange(state, 8, 11);
    addCaption(state, 5.5, 6.5, 'SPLAT', 82, 'large');
    const project = serializeProject(state, 'p', 1, video, 'fit');
    const loaded = createState(20);
    applyProject(loaded, project);
    expect(loaded.pieces.map(p => [p.start, p.end])).toEqual([[2, 4], [8, 11], [2, 4]]);
    expect(loaded.range).toEqual({ start: 8, end: 11 });
    expect(loaded.captions).toHaveLength(1);
    expect(loaded.captions[0]).toMatchObject({ text: 'SPLAT', size: 'large' });
    expect(loaded.captions[0].start).toBeCloseTo(5.5);
  });

  it('migrates an old clip project into pieces with captions on the same moments', () => {
    const loaded = createState(20);
    applyProject(loaded, {
      name: 'old', savedAt: 1, video, duration: 20, quality: 'medium', stripAudio: false,
      regions: [{ start: 5, end: 7 }, { start: 1, end: 3 }],
      captions: [
        { start: 6.2, end: 6.8, text: 'kept', y: 82, size: 'medium' },
        { start: 4, end: 4.5, text: 'outside', y: 82, size: 'medium' },
      ],
    } as any);
    expect(loaded.pieces.map(p => [p.start, p.end])).toEqual([[1, 3], [5, 7]]);
    expect(loaded.range).toEqual({ start: 1, end: 3 });
    expect(loaded.captions.map(c => c.text)).toEqual(['kept']);
    expect(loaded.captions[0].start).toBeCloseTo(3.2);
  });

  it('undoes piece edits', () => {
    const state = createState(20);
    addPiece(state, 2, 4);
    addPiece(state, 8, 11);
    const history = createHistory();
    const before = snapshot(state);
    movePiece(state, state.pieces[1].id, 0);
    commitHistory(history, before, state);
    undo(history, state);
    expect(state.pieces.map(p => p.start)).toEqual([2, 8]);
  });
});

describe('multi-piece edits', () => {
  const withPieces = (...ranges: [number, number][]) => {
    const state = createState(20);
    for (const [start, end] of ranges) { addPiece(state, start, end); }
    return state;
  };
  const starts = (state: ReturnType<typeof createState>) => state.pieces.map(p => p.start);

  it('moves a group of pieces together, keeping their order', () => {
    const state = withPieces([0, 1], [1, 2], [2, 3], [3, 4], [4, 5]);
    const ids = state.pieces.map(p => p.id);
    movePieces(state, [ids[1], ids[3]], 5);
    expect(starts(state)).toEqual([0, 2, 4, 1, 3]);
    movePieces(state, [ids[1], ids[3]], 0);
    expect(starts(state)).toEqual([1, 3, 0, 2, 4]);
  });

  it('drops a group in the middle relative to the pieces around it', () => {
    const state = withPieces([0, 1], [1, 2], [2, 3], [3, 4]);
    const ids = state.pieces.map(p => p.id);
    movePieces(state, [ids[0]], 3);
    expect(starts(state)).toEqual([1, 2, 0, 3]);
  });

  it('duplicates a group after its last piece and returns the copies', () => {
    const state = withPieces([0, 1], [1, 2], [2, 3]);
    const ids = state.pieces.map(p => p.id);
    const copies = duplicatePieces(state, [ids[2], ids[0]]);
    expect(starts(state)).toEqual([0, 1, 2, 0, 2]);
    expect(copies.map(p => p.start)).toEqual([0, 2]);
  });

  it('lists the pieces between two picks in output order', () => {
    const state = withPieces([0, 1], [1, 2], [2, 3], [3, 4]);
    const ids = state.pieces.map(p => p.id);
    expect(piecesBetween(state, ids[3], ids[1])).toEqual([ids[1], ids[2], ids[3]]);
  });
});
