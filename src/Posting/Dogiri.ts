import DogiriPage from './QR/Dogiri.html';
import $ from '../platform/$';
import Notice from '../classes/Notice';
import { VideoStripper } from './VideoStripper';
import { Conf, d, doc } from '../globals/globals';
import { AUDIO_BPS, canReuseRender, estimateRenderBytes, EXPORT_CANCELLED, exportClips, exportSignature, fitAdvice, normalizeOutputQuality, resultStatus, shouldRetryFit, pushSizeRatio, renderSettings, resolveFitTargetMB, sizeCorrection, sourceVideoBps, type DogiriExportJob, type OutputQuality, type RenderQuality } from './DogiriExport';
import {
  addCaption, addPiece, applyProject, CAPTION_LINE_HEIGHT, CAPTION_MAX_WIDTH_FRACTION,
  captionBlockTop, captionLaneLevels, captionPositionOf, captionsAt, commitHistory, createHistory, createState,
  duplicatePieces, effectivePieces, formatTime, freeCaptionY, moveCaption, moveCaptionEdge, movePieces,
  moveRangeEdge, moveRangeFree, nearestIndex, outputLength, outputToSource, parseTime, pieceOffsets,
  piecesBetween, POSITION_PRESETS, redo as redoHistory, relayoutCaptions, removeCaption, removePiece, resetState,
  serializeProject, setCaptionY, SIZE_FRACTIONS, snapshot, trimPiece, undo as undoHistory, updateCaption,
  wrapCaptionLines,
  type CaptionPosition, type CaptionSize, type DogiriCaption, type DogiriHistory, type DogiriProject,
  type DogiriSnapshot, type DogiriState,
} from './DogiriState';


const TIMELINE_HEIGHTS: Record<string, number> = { small: 62, medium: 86, large: 110 };

type TimelineDrag =
  | { kind: 'seek' }
  | { kind: 'edge', edge: 'start' | 'end' }
  | { kind: 'move', offset: number };

type PieceDrag =
  | { kind: 'move', id: number, downX: number, moved: boolean, insertIndex: number, shift: boolean, toggle: boolean }
  | { kind: 'trim', id: number, edge: 'start' | 'end', orig: number, downOut: number, total: number };

type DogiriTab = 'output' | 'pieces' | 'captions';

type LaneDrag =
  | { kind: 'range', anchor: number }
  | { kind: 'cap-move', id: number, offset: number, downX: number, moved: boolean }
  | { kind: 'cap-edge', id: number, edge: 'start' | 'end' };

const Dogiri = {
  nodes: null as {
    el: HTMLDivElement,
    filename: HTMLSpanElement,
    duration: HTMLSpanElement,
    reset: HTMLAnchorElement,
    save: HTMLAnchorElement,
    projects: HTMLAnchorElement,
    savePanel: HTMLDivElement,
    saveName: HTMLInputElement,
    saveOk: HTMLAnchorElement,
    saveCancel: HTMLAnchorElement,
    projectsMenu: HTMLDivElement,
    relink: HTMLInputElement,
    close: HTMLAnchorElement,
    resize: HTMLDivElement,
    video: HTMLVideoElement,
    previewBox: HTMLDivElement,
    captionOverlay: HTMLDivElement,
    toasts: HTMLDivElement,
    play: HTMLAnchorElement,
    stop: HTMLAnchorElement,
    time: HTMLSpanElement,
    captionText: HTMLInputElement,
    addCaption: HTMLAnchorElement,
    timeline: HTMLDivElement,
    strip: HTMLCanvasElement,
    regions: HTMLDivElement,
    playhead: HTMLDivElement,
    scrubHandle: HTMLDivElement,
    captionLane: HTMLDivElement,
    rangeTimes: HTMLSpanElement,
    rangePlay: HTMLAnchorElement,
    addPiece: HTMLAnchorElement,
    outputTrack: HTMLDivElement,
    outputPieces: HTMLDivElement,
    outputStrip: HTMLCanvasElement,
    insertMarker: HTMLDivElement,
    outputPlayhead: HTMLDivElement,
    outputScrub: HTMLDivElement,
    outputHint: HTMLDivElement,
    panePieces: HTMLDivElement,
    pieceRows: HTMLDivElement,
    pieceEmpty: HTMLDivElement,
    pieceFields: HTMLDivElement,
    pieceStart: HTMLInputElement,
    pieceEnd: HTMLInputElement,
    pieceDuplicate: HTMLAnchorElement,
    pieceDelete: HTMLAnchorElement,
    fitTarget: HTMLInputElement,
    timelineSize: HTMLSelectElement,
    filmstrip: HTMLInputElement,
    settings: HTMLAnchorElement,
    settingsMenu: HTMLDivElement,
    outputPanel: HTMLDivElement,
    fitAdvice: HTMLDivElement,
    fitRow: HTMLLabelElement,
    estimate: HTMLSpanElement,
    process: HTMLAnchorElement,
    result: HTMLSpanElement,
    preview: HTMLAnchorElement,
    resultPlayer: HTMLDivElement,
    resultVideo: HTMLVideoElement,
    previewClose: HTMLAnchorElement,
    qualitySeg: HTMLSpanElement,
    audioSeg: HTMLSpanElement,
    sendQr: HTMLAnchorElement,
    saveFile: HTMLAnchorElement,
    progress: HTMLDivElement,
    progressBar: HTMLDivElement,
    progressText: HTMLSpanElement,
    progressCancel: HTMLAnchorElement,
    addCaptionTab: HTMLAnchorElement,
    tabs: HTMLDivElement,
    paneOutput: HTMLDivElement,
    paneCaptions: HTMLDivElement,
    captionRows: HTMLDivElement,
    captionEmpty: HTMLDivElement,
    captionFields: HTMLDivElement,
    captionStart: HTMLInputElement,
    captionEnd: HTMLInputElement,
    captionPosSeg: HTMLSpanElement,
    captionSizeSeg: HTMLSpanElement,
    captionDelete: HTMLAnchorElement,
    restore: HTMLDivElement,
    restoreText: HTMLSpanElement,
    restoreOk: HTMLAnchorElement,
    restoreDismiss: HTMLAnchorElement,
    confirm: HTMLDivElement,
    confirmText: HTMLDivElement,
    confirmRememberRow: HTMLLabelElement,
    confirmRemember: HTMLInputElement,
    confirmOk: HTMLAnchorElement,
    confirmAlt: HTMLAnchorElement,
    confirmCancel: HTMLAnchorElement,
  } | null,
  state: null as DogiriState | null,
  history: createHistory() as DogiriHistory,
  gestureSnapshot: null as DogiriSnapshot | null,
  measureCtx: null as CanvasRenderingContext2D | null,
  stripToken: 0,
  stripCache: [] as { time: number, height: number, canvas: HTMLCanvasElement }[],
  stripSource: null as { video: HTMLVideoElement, url: string, ready: Promise<boolean> } | null,
  stripFillTimer: 0,
  resizeDrag: null as { startX: number, startWidth: number } | null,
  fingerprintPromise: null as Promise<string> | null,
  fingerprint: '',
  pendingProject: null as DogiriProject | null,
  relinkProject: null as DogiriProject | null,
  autosaveTimer: 0,
  lastAutosaveSignature: '',
  currentProjectName: '',
  sessionAcknowledged: false,
  objectURL: '',
  fileSize: 0,
  rafId: 0,
  selectedCaptionId: 0,
  activeTab: 'output' as DogiriTab,
  textSnapshot: null as DogiriSnapshot | null,
  selectedPieceId: 0,
  selectedPieceIds: new Set<number>(),
  dragTarget: null as TimelineDrag | null,
  pieceDrag: null as PieceDrag | null,
  outputScrubbing: false,
  laneDrag: null as LaneDrag | null,
  overlayDrag: null as { id: number, grabOffset: number } | null,
  // Range swept out on the caption lane, not yet turned into a caption.
  pendingRange: null as { start: number, end: number } | null,
  outputTime: 0,
  playIndex: -1,
  playingOutput: false,
  playingRange: false,
  outputDone: false,
  audioStripped: false,
  hasAudio: true,
  maxSize: 0,
  file: null as File | null,
  exportJob: null as DogiriExportJob | null,
  // Finished render plus the edit-state signature it was made from, to detect staleness.
  lastExport: null as { file: File, signature: string } | null,
  onExportDone: null as ((exported: File, keepOriginal: boolean) => void) | null,
  confirmResolve: null as ((choice: 'ok' | 'alt' | false) => void) | null,
  fileSwapped: false,
  // Per-video actual/estimated size ratios from recent renders, keyed by file fingerprint.
  sizeHistory: {} as Record<string, { ratios: number[], at: number }>,
  outputQuality: 'fit' as OutputQuality,
  previewURL: '',
  restoreOffer: null as DogiriProject | null,
  renderBusy: false,

  open(file: File, opts?: {
    audioStripped?: boolean,
    originalFile?: File,
    maxSize?: number,
    onExportDone?: (exported: File, keepOriginal: boolean) => void,
  }) {
    if (Dogiri.nodes) { Dogiri.close(); }
    Dogiri.audioStripped = !!opts?.audioStripped;
    // Edit the pre-strip original when we have it, so keeping audio is still possible.
    Dogiri.file = (opts?.audioStripped && opts?.originalFile) || file;
    Dogiri.maxSize = opts?.maxSize || 0;
    Dogiri.onExportDone = opts?.onExportDone || null;
    Dogiri.sizeHistory = {};
    $.get('Dogiri Size History', {}, (item: any) => {
      Dogiri.sizeHistory = item['Dogiri Size History'] || {};
      Dogiri.renderOutput();
    });
    $.delete('Dogiri Calibration');
    $.get('Dogiri Size', {}, (item: any) => {
      const width = +item['Dogiri Size']?.width;
      if (width) { Dogiri.applyDialogWidth(width); }
    });
    const el = $.el('div', { id: 'dogiri', innerHTML: DogiriPage }) as HTMLDivElement;
    const node = (query: string) => $(query, el) as any;
    Dogiri.nodes = {
      el,
      filename: node('#dogiri-filename'),
      duration: node('#dogiri-duration'),
      reset: node('#dogiri-reset'),
      save: node('#dogiri-save'),
      projects: node('#dogiri-projects'),
      savePanel: node('#dogiri-save-panel'),
      saveName: node('#dogiri-save-name'),
      saveOk: node('#dogiri-save-ok'),
      saveCancel: node('#dogiri-save-cancel'),
      projectsMenu: node('#dogiri-projects-menu'),
      relink: node('#dogiri-relink'),
      close: node('#dogiri-close'),
      resize: node('#dogiri-resize'),
      video: node('#dogiri-video'),
      previewBox: node('#dogiri-preview-box'),
      captionOverlay: node('#dogiri-caption-overlay'),
      toasts: node('#dogiri-toasts'),
      play: node('#dogiri-play'),
      stop: node('#dogiri-stop'),
      time: node('#dogiri-time'),
      captionText: node('#dogiri-caption-text'),
      addCaption: node('#dogiri-add-caption'),
      timeline: node('#dogiri-timeline'),
      strip: node('#dogiri-strip-canvas'),
      regions: node('#dogiri-regions'),
      playhead: node('#dogiri-playhead'),
      scrubHandle: node('#dogiri-scrub-handle'),
      captionLane: node('#dogiri-caption-lane'),
      rangeTimes: node('#dogiri-range-times'),
      rangePlay: node('#dogiri-range-play'),
      addPiece: node('#dogiri-add-piece'),
      outputTrack: node('#dogiri-output-track'),
      outputPieces: node('#dogiri-output-pieces'),
      outputStrip: node('#dogiri-output-strip'),
      insertMarker: node('#dogiri-insert-marker'),
      outputPlayhead: node('#dogiri-output-playhead'),
      outputScrub: node('#dogiri-output-scrub'),
      outputHint: node('#dogiri-output-hint'),
      panePieces: node('#dogiri-pane-pieces'),
      pieceRows: node('#dogiri-piece-rows'),
      pieceEmpty: node('#dogiri-piece-empty'),
      pieceFields: node('#dogiri-piece-fields'),
      pieceStart: node('#dogiri-piece-start'),
      pieceEnd: node('#dogiri-piece-end'),
      pieceDuplicate: node('#dogiri-piece-duplicate'),
      pieceDelete: node('#dogiri-piece-delete'),
      fitTarget: node('#dogiri-fit-target'),
      timelineSize: node('#dogiri-timeline-size'),
      filmstrip: node('#dogiri-filmstrip'),
      settings: node('#dogiri-settings'),
      settingsMenu: node('#dogiri-settings-menu'),
      outputPanel: node('#dogiri-output-panel'),
      fitAdvice: node('#dogiri-fit-advice'),
      fitRow: node('#dogiri-fit-row'),
      estimate: node('#dogiri-estimate'),
      process: node('#dogiri-process'),
      result: node('#dogiri-result'),
      preview: node('#dogiri-preview'),
      resultPlayer: node('#dogiri-result-player'),
      resultVideo: node('#dogiri-result-video'),
      previewClose: node('#dogiri-preview-close'),
      qualitySeg: node('#dogiri-quality-seg'),
      audioSeg: node('#dogiri-audio-seg'),
      sendQr: node('#dogiri-send-qr'),
      saveFile: node('#dogiri-save-file'),
      progress: node('#dogiri-progress'),
      progressBar: node('#dogiri-progress-bar'),
      progressText: node('#dogiri-progress-text'),
      progressCancel: node('#dogiri-progress-cancel'),
      addCaptionTab: node('#dogiri-add-caption-tab'),
      tabs: node('#dogiri-tabs'),
      paneOutput: node('#dogiri-pane-output'),
      paneCaptions: node('#dogiri-pane-captions'),
      captionRows: node('#dogiri-caption-rows'),
      captionEmpty: node('#dogiri-caption-empty'),
      captionFields: node('#dogiri-caption-fields'),
      captionStart: node('#dogiri-caption-start'),
      captionEnd: node('#dogiri-caption-end'),
      captionPosSeg: node('#dogiri-caption-pos-seg'),
      captionSizeSeg: node('#dogiri-caption-size-seg'),
      captionDelete: node('#dogiri-caption-delete'),
      restore: node('#dogiri-restore'),
      restoreText: node('#dogiri-restore-text'),
      restoreOk: node('#dogiri-restore-ok'),
      restoreDismiss: node('#dogiri-restore-dismiss'),
      confirm: node('#dogiri-confirm'),
      confirmText: node('#dogiri-confirm-text'),
      confirmRememberRow: node('#dogiri-confirm-remember-row'),
      confirmRemember: node('#dogiri-confirm-remember'),
      confirmOk: node('#dogiri-confirm-ok'),
      confirmAlt: node('#dogiri-confirm-alt'),
      confirmCancel: node('#dogiri-confirm-cancel'),
    };
    const { nodes } = Dogiri;

    Dogiri.fileSize = Dogiri.file.size;
    nodes.filename.textContent = `${file.name} (${$.bytesToString(Dogiri.fileSize)})`;

    Dogiri.setFingerprintSource(Dogiri.file);
    $.on(nodes.close,          'click', Dogiri.close);
    $.on(nodes.reset,          'click', Dogiri.onReset);
    $.on(nodes.save,           'click', Dogiri.onSaveClick);
    $.on(nodes.saveOk,         'click', Dogiri.onSaveConfirm);
    $.on(nodes.saveCancel,     'click', () => { if (Dogiri.nodes) { Dogiri.nodes.savePanel.hidden = true; } });
    $.on(nodes.saveName,       'keydown', (e: KeyboardEvent) => {
      if (e.key !== 'Enter') { return; }
      e.preventDefault();
      e.stopPropagation();
      Dogiri.onSaveConfirm();
    });
    $.on(nodes.projects,       'click', Dogiri.onProjectsClick);
    $.on(nodes.relink,         'change', Dogiri.onRelinkPicked);
    $.on(nodes.play,           'click', Dogiri.togglePlay);
    $.on(nodes.stop,           'click', Dogiri.stopPlayback);
    $.on(nodes.video,          'click', Dogiri.togglePlay);
    $.on(nodes.rangePlay,      'click', Dogiri.playRange);
    $.on(nodes.addPiece,       'click', Dogiri.onAddPiece);
    $.on(nodes.pieceDuplicate, 'click', Dogiri.onDuplicatePiece);
    $.on(nodes.pieceDelete,    'click', Dogiri.onDeletePiece);
    $.on(nodes.outputTrack,    'pointerdown', Dogiri.onOutputPointerDown);
    $.on(nodes.outputTrack,    'pointermove', Dogiri.onOutputPointerMove);
    $.on(nodes.outputTrack,    'pointerup',   Dogiri.onOutputPointerUp);
    $.on(nodes.outputTrack,    'pointercancel', Dogiri.onOutputPointerUp);
    for (const edge of ['start', 'end'] as const) {
      const input = edge === 'start' ? nodes.pieceStart : nodes.pieceEnd;
      $.on(input, 'blur', () => Dogiri.onPieceTimeCommit(edge));
      $.on(input, 'keydown', (e: KeyboardEvent) => {
        if (e.key !== 'Enter') { return; }
        e.preventDefault();
        e.stopPropagation();
        Dogiri.onPieceTimeCommit(edge);
        input.select();
      });
    }
    $.on(nodes.addCaption,     'click', Dogiri.addCaptionAtPlayhead);
    $.on(nodes.addCaptionTab,  'click', Dogiri.addCaptionAtPlayhead);
    for (const tab of Array.from(nodes.tabs.children) as HTMLElement[]) {
      $.on(tab, 'click', () => Dogiri.showTab(tab.dataset.tab as DogiriTab));
    }
    $.on(nodes.captionText,    'input', Dogiri.onCaptionTextInput);
    $.on(nodes.captionText,    'change', Dogiri.commitCaptionText);
    $.on(nodes.captionText,    'blur', Dogiri.commitCaptionText);
    for (const edge of ['start', 'end'] as const) {
      const input = edge === 'start' ? nodes.captionStart : nodes.captionEnd;
      $.on(input, 'blur', () => Dogiri.onCaptionTimeCommit(edge));
      $.on(input, 'keydown', (e: KeyboardEvent) => {
        if (e.key !== 'Enter') { return; }
        e.preventDefault();
        e.stopPropagation();
        Dogiri.onCaptionTimeCommit(edge);
        input.select();
      });
    }
    $.on(nodes.captionText,    'keydown', (e: KeyboardEvent) => {
      if (e.key !== 'Enter') { return; }
      e.preventDefault();
      e.stopPropagation();
      nodes.captionText.blur();
    });
    for (const button of Array.from(nodes.captionPosSeg.children) as HTMLElement[]) {
      $.on(button, 'click', () => Dogiri.setSelectedCaptionPosition(button.dataset.pos as CaptionPosition));
    }
    for (const button of Array.from(nodes.captionSizeSeg.children) as HTMLElement[]) {
      $.on(button, 'click', () => Dogiri.setSelectedCaptionSize(button.dataset.size as CaptionSize));
    }
    $.on(nodes.captionDelete,  'click', Dogiri.deleteSelectedCaption);
    $.on(nodes.settings,       'click', () => {
      const n = Dogiri.nodes;
      if (!n) { return; }
      n.settingsMenu.hidden = !n.settingsMenu.hidden;
      n.settings.classList.toggle('dogiri-pressed', !n.settingsMenu.hidden);
    });
    for (const button of Array.from(nodes.qualitySeg.children) as HTMLElement[]) {
      $.on(button, 'click', () => {
        Dogiri.outputQuality = normalizeOutputQuality(button.dataset.quality);
        Dogiri.renderOutput();
      });
    }
    for (const button of Array.from(nodes.audioSeg.children) as HTMLElement[]) {
      $.on(button, 'click', () => {
        const state = Dogiri.state;
        if (!state || button.classList.contains('disabled')) { return; }
        if ((button.dataset.audio === 'strip') !== state.stripAudio) { Dogiri.toggleStripAudio(); }
      });
    }
    $.on(nodes.process,        'click', () => { Dogiri.process(); });
    $.on(nodes.sendQr,         'click', () => { Dogiri.sendProcessed('qr'); });
    $.on(nodes.saveFile,       'click', () => { Dogiri.sendProcessed('file'); });
    $.on(nodes.preview,        'click', Dogiri.openPreview);
    $.on(nodes.previewClose,   'click', Dogiri.closePreview);
    $.on(nodes.progressCancel, 'click', () => { Dogiri.exportJob?.cancel(); });
    $.on(nodes.restoreOk,      'click', Dogiri.acceptRestore);
    $.on(nodes.restoreDismiss, 'click', Dogiri.hideRestore);
    $.on(nodes.confirmOk,      'click', () => Dogiri.resolveConfirm('ok'));
    $.on(nodes.confirmAlt,     'click', () => Dogiri.resolveConfirm('alt'));
    $.on(nodes.confirmCancel,  'click', () => Dogiri.resolveConfirm(false));
    nodes.fitTarget.value = String(resolveFitTargetMB(0, Dogiri.maxSize));
    $.get('Dogiri Fit Target', 0, (item: any) => {
      const stored = +item['Dogiri Fit Target'];
      if (stored > 0 && Dogiri.nodes) {
        Dogiri.nodes.fitTarget.value = String(resolveFitTargetMB(stored, Dogiri.maxSize));
        Dogiri.renderOutput();
      }
    });
    $.on(nodes.fitTarget,      'input', () => {
      const n = Dogiri.nodes;
      if (!n) { return; }
      const value = parseFloat(n.fitTarget.value);
      if (value > 0) { $.set('Dogiri Fit Target', value); }
      Dogiri.renderOutput();
    });
    nodes.timelineSize.value = TIMELINE_HEIGHTS[Conf['Dogiri Timeline Size'] as string] ? Conf['Dogiri Timeline Size'] as string : 'small';
    nodes.filmstrip.checked = !!Conf['Dogiri Filmstrip'];
    Dogiri.applyTimelineSize();
    $.on(nodes.timelineSize,   'change', () => {
      const n = Dogiri.nodes;
      if (!n) { return; }
      Conf['Dogiri Timeline Size'] = n.timelineSize.value;
      $.set('Dogiri Timeline Size', n.timelineSize.value);
      Dogiri.applyTimelineSize();
      Dogiri.buildFilmstrip();
    });
    $.on(nodes.filmstrip,      'change', () => {
      const n = Dogiri.nodes;
      if (!n) { return; }
      Conf['Dogiri Filmstrip'] = n.filmstrip.checked;
      $.set('Dogiri Filmstrip', n.filmstrip.checked);
      Dogiri.buildFilmstrip();
    });
    $.on(nodes.video,          'loadedmetadata', Dogiri.onMetadata);
    $.on(nodes.resize,         'pointerdown', Dogiri.onResizePointerDown);
    $.on(nodes.resize,         'pointermove', Dogiri.onResizePointerMove);
    $.on(nodes.resize,         'pointerup',   Dogiri.onResizePointerUp);
    $.on(nodes.resize,         'pointercancel', Dogiri.onResizePointerUp);
    window.addEventListener('resize', Dogiri.onWindowResize);
    $.on(nodes.el,             'pointerdown', Dogiri.onDialogPointerDown);
    $.on(nodes.timeline,       'pointerdown', Dogiri.onTimelinePointerDown);
    $.on(nodes.timeline,       'pointermove', Dogiri.onTimelinePointerMove);
    $.on(nodes.timeline,       'pointerup',   Dogiri.onTimelinePointerUp);
    $.on(nodes.timeline,       'pointercancel', Dogiri.onTimelinePointerUp);
    $.on(nodes.captionLane,    'pointerdown', Dogiri.onLanePointerDown);
    $.on(nodes.captionLane,    'pointermove', Dogiri.onLanePointerMove);
    $.on(nodes.captionLane,    'pointerup',   Dogiri.onLanePointerUp);
    $.on(nodes.captionLane,    'pointercancel', Dogiri.onLanePointerUp);
    $.on(nodes.captionOverlay, 'pointerdown', Dogiri.onOverlayPointerDown);
    $.on(nodes.captionOverlay, 'pointermove', Dogiri.onOverlayPointerMove);
    $.on(nodes.captionOverlay, 'pointerup',   Dogiri.onOverlayPointerUp);
    $.on(nodes.captionOverlay, 'pointercancel', Dogiri.onOverlayPointerUp);
    // Capture phase so Esc reaches Dogiri before the page's own handlers.
    d.addEventListener('keydown', Dogiri.onKeydown, true);
    // Toolbar buttons are javascript: anchors; keep them from navigating.
    $.on(el, 'click', (e: Event) => {
      const anchor = (e.target as HTMLElement)?.closest?.('a[href^="javascript:"]');
      if (anchor) { e.preventDefault(); }
    });

    Dogiri.objectURL = URL.createObjectURL(Dogiri.file);
    nodes.video.src = Dogiri.objectURL;

    $.add(d.body, el);
    $.addClass(doc, 'dogiri-open');
    Dogiri.showTab('output');
    Dogiri.updateNarrow();
    Dogiri.refreshStripAudioButton();
    Dogiri.renderOutput();
    Dogiri.startLoop();
  },

  close() {
    if (!Dogiri.nodes) { return; }
    Dogiri.autosaveTick();
    clearInterval(Dogiri.autosaveTimer);
    Dogiri.autosaveTimer = 0;
    Dogiri.exportJob?.cancel();
    Dogiri.resolveConfirm(false);
    Dogiri.closePreview();
    cancelAnimationFrame(Dogiri.rafId);
    d.removeEventListener('keydown', Dogiri.onKeydown, true);
    Dogiri.nodes.video.pause();
    $.rm(Dogiri.nodes.el);
    $.rmClass(doc, 'dogiri-open');
    URL.revokeObjectURL(Dogiri.objectURL);
    window.removeEventListener('resize', Dogiri.onWindowResize);
    clearTimeout(Dogiri.stripFillTimer);
    Dogiri.stripFillTimer = 0;
    Dogiri.stripToken++;
    if (Dogiri.stripSource) {
      Dogiri.stripSource.video.removeAttribute('src');
      Dogiri.stripSource.video.load();
      URL.revokeObjectURL(Dogiri.stripSource.url);
      Dogiri.stripSource = null;
    }
    Dogiri.stripCache = [];
    Dogiri.resizeDrag = null;
    Dogiri.fingerprintPromise = null;
    Dogiri.fingerprint = '';
    Dogiri.pendingProject = null;
    Dogiri.relinkProject = null;
    Dogiri.lastAutosaveSignature = '';
    Dogiri.currentProjectName = '';
    Dogiri.sessionAcknowledged = false;
    Dogiri.fileSwapped = false;
    Dogiri.nodes = null;
    Dogiri.state = null;
    Dogiri.history = createHistory();
    Dogiri.gestureSnapshot = null;
    Dogiri.objectURL = '';
    Dogiri.fileSize = 0;
    Dogiri.selectedCaptionId = 0;
    Dogiri.activeTab = 'output';
    Dogiri.textSnapshot = null;
    Dogiri.selectedPieceId = 0;
    Dogiri.selectedPieceIds = new Set();
    Dogiri.dragTarget = null;
    Dogiri.pieceDrag = null;
    Dogiri.outputTime = 0;
    Dogiri.playIndex = -1;
    Dogiri.outputDone = false;
    Dogiri.laneDrag = null;
    Dogiri.overlayDrag = null;
    Dogiri.pendingRange = null;
    Dogiri.playingOutput = false;
    Dogiri.playingRange = false;
    Dogiri.audioStripped = false;
    Dogiri.hasAudio = true;
    Dogiri.maxSize = 0;
    Dogiri.file = null;
    Dogiri.lastExport = null;
    Dogiri.onExportDone = null;
    Dogiri.sizeHistory = {};
    Dogiri.outputQuality = 'fit';
    Dogiri.restoreOffer = null;
    Dogiri.renderBusy = false;
  },

  onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopImmediatePropagation();
      if (Dogiri.confirmResolve) {
        Dogiri.resolveConfirm(false);
        return;
      }
      const { nodes } = Dogiri;
      if (nodes && [nodes.captionText, nodes.captionStart, nodes.captionEnd, nodes.pieceStart, nodes.pieceEnd].includes(e.target as HTMLInputElement)) {
        (e.target as HTMLInputElement).blur();
        return;
      }
      if (nodes && (!nodes.savePanel.hidden || !nodes.projectsMenu.hidden)) {
        nodes.savePanel.hidden = true;
        nodes.projectsMenu.hidden = true;
        return;
      }
      Dogiri.close();
      return;
    }
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || target?.isContentEditable) { return; }
    if (Dogiri.confirmResolve) { return; }
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    const handled = () => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const key = e.key.toLowerCase();
      if (key === 'z') {
        handled();
        if (e.shiftKey) { Dogiri.onRedo(); } else { Dogiri.onUndo(); }
      } else if (key === 'y' && !e.shiftKey) {
        handled();
        Dogiri.onRedo();
      }
      return;
    }
    if (e.altKey) { return; }
    switch (e.key) {
      case ' ':          handled(); Dogiri.togglePlay(); break;
      case 'ArrowLeft':  handled(); Dogiri.seekBy(e.shiftKey ? -5 : -1); break;
      case 'ArrowRight': handled(); Dogiri.seekBy(e.shiftKey ? 5 : 1); break;
      case ',':          handled(); nodes.video.pause(); Dogiri.seekBy(-1 / 30); break;
      case '.':          handled(); nodes.video.pause(); Dogiri.seekBy(1 / 30); break;
      case 'Home':       handled(); Dogiri.placePlayhead(0); break;
      case 'End':        handled(); Dogiri.placePlayhead(outputLength(state)); break;
    }
  },

  seekBy(delta: number) {
    Dogiri.placePlayhead(Dogiri.outputTime + delta);
  },

  placePlayhead(time: number) {
    const was = Dogiri.nodes?.video.paused;
    Dogiri.seekOutput(time);
    if (was === false) { Dogiri.playingOutput = true; }
  },

  stopPlayback() {
    const { nodes } = Dogiri;
    if (!nodes) { return; }
    nodes.video.pause();
    Dogiri.playingOutput = false;
    Dogiri.playingRange = false;
    Dogiri.seekOutput(0);
  },

  onUndo() {
    const { state } = Dogiri;
    if (!state || !undoHistory(Dogiri.history, state)) { return; }
    Dogiri.afterHistoryRestore();
  },

  onRedo() {
    const { state } = Dogiri;
    if (!state || !redoHistory(Dogiri.history, state)) { return; }
    Dogiri.afterHistoryRestore();
  },

  afterHistoryRestore() {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    nodes.video.muted = state.stripAudio;
    Dogiri.refreshStripAudioButton();
    Dogiri.renderRegions();
    Dogiri.renderCaptions();
  },

  askChoice(
    message: string, okLabel: string,
    opts?: { altLabel?: string, remember?: boolean, anchor?: 'top' | 'bottom' },
  ): Promise<'ok' | 'alt' | false> {
    const { nodes } = Dogiri;
    if (!nodes) { return Promise.resolve(false); }
    Dogiri.resolveConfirm(false);
    nodes.confirm.classList.toggle('dogiri-confirm-top', opts?.anchor === 'top');
    nodes.confirmText.textContent = message;
    nodes.confirmOk.textContent = okLabel;
    nodes.confirmAlt.hidden = !opts?.altLabel;
    nodes.confirmAlt.textContent = opts?.altLabel || '';
    nodes.confirmRememberRow.hidden = !opts?.remember;
    nodes.confirmRemember.checked = false;
    nodes.confirm.hidden = false;
    return new Promise(resolve => { Dogiri.confirmResolve = resolve; });
  },

  askConfirm(
    message: string, okLabel: string,
    opts?: { remember?: boolean, anchor?: 'top' | 'bottom' },
  ): Promise<boolean> {
    return Dogiri.askChoice(message, okLabel, opts).then(choice => choice === 'ok');
  },

  resolveConfirm(choice: 'ok' | 'alt' | false) {
    const resolve = Dogiri.confirmResolve;
    Dogiri.confirmResolve = null;
    if (Dogiri.nodes) { Dogiri.nodes.confirm.hidden = true; }
    resolve?.(choice);
  },

  notify(type: 'info' | 'warning' | 'error' | 'success', text: string, seconds: number) {
    const { nodes } = Dogiri;
    if (!nodes) {
      new Notice(type, text, seconds);
      return;
    }
    const toast = $.el('div', { className: `dogiri-toast ${type}`, textContent: text });
    $.on(toast, 'click', () => $.rm(toast));
    $.add(nodes.toasts, toast);
    setTimeout(() => $.rm(toast), seconds * 1000);
  },

  onMetadata() {
    const { nodes } = Dogiri;
    if (!nodes) { return; }
    Dogiri.state = createState(nodes.video.duration);
    Dogiri.history = createHistory();
    nodes.duration.textContent = formatTime(Dogiri.state.duration);
    const media = nodes.video as any;
    if (typeof media.mozHasAudio === 'boolean') {
      Dogiri.hasAudio = media.mozHasAudio;
    } else if (media.audioTracks && typeof media.audioTracks.length === 'number') {
      Dogiri.hasAudio = media.audioTracks.length > 0;
    } else if (Dogiri.file) {
      const file = Dogiri.file;
      VideoStripper.hasAudioTrack(file).then(hasAudio => {
        if (hasAudio == null || hasAudio === Dogiri.hasAudio || Dogiri.file !== file) { return; }
        Dogiri.hasAudio = hasAudio;
        Dogiri.refreshStripAudioButton();
        Dogiri.renderOutput();
      });
    }
    const pending = Dogiri.pendingProject;
    if (pending) {
      Dogiri.pendingProject = null;
      Dogiri.applyLoadedProject(pending);
    }
    Dogiri.refreshStripAudioButton();
    Dogiri.renderRegions();
    Dogiri.buildFilmstrip();
    clearInterval(Dogiri.autosaveTimer);
    Dogiri.autosaveTimer = window.setInterval(() => Dogiri.autosaveTick(), 5000);
    if (!pending) { Dogiri.maybeOfferAutosaveRestore(); }
  },

  stateIsPristine(): boolean {
    const { state } = Dogiri;
    return !state || (
      !state.captions.length && !state.stripAudio && !state.pieces.length &&
      state.range.start === 0 && state.range.end === state.duration
    );
  },

  autosaveTick() {
    const { nodes, state, file, fingerprint } = Dogiri;
    if (!nodes || !state || !file || !fingerprint || !Conf['Dogiri Autosave']) { return; }
    if (Dogiri.stateIsPristine()) { return; }
    const project = serializeProject(
      state, 'Autosave', Date.now(),
      { name: file.name, size: file.size, fingerprint },
      Dogiri.outputQuality,
    );
    project.restored = Dogiri.sessionAcknowledged;
    const signature = JSON.stringify(
      [project.range, project.pieces, project.captions, project.stripAudio, project.quality, project.restored]);
    if (signature === Dogiri.lastAutosaveSignature) { return; }
    Dogiri.lastAutosaveSignature = signature;
    $.get('Dogiri Autosaves', {}, (item: any) => {
      const all = item['Dogiri Autosaves'] || {};
      all[fingerprint] = project;
      const keys = Object.keys(all).sort((a, b) => (all[b].savedAt || 0) - (all[a].savedAt || 0));
      for (const key of keys.slice(10)) { delete all[key]; }
      $.set('Dogiri Autosaves', all);
    });
  },

  maybeOfferAutosaveRestore() {
    if (!Conf['Dogiri Autosave']) { return; }
    const file = Dogiri.file;
    if (!file) { return; }
    Dogiri.fingerprintPromise?.then(fingerprint => {
      if (!fingerprint || Dogiri.file !== file) { return; }
      $.get('Dogiri Autosaves', {}, async (item: any) => {
        const saved = item['Dogiri Autosaves']?.[fingerprint];
        if (!saved || Dogiri.file !== file || !Dogiri.nodes || Dogiri.pendingProject) { return; }
        if (saved.restored) {
          Dogiri.applyLoadedProject(saved);
          return;
        }
        if (!Dogiri.stateIsPristine()) { return; }
        Dogiri.restoreOffer = saved;
        Dogiri.nodes.restoreText.textContent = `↺ Unsaved edits from ${new Date(saved.savedAt).toLocaleString()}`;
        Dogiri.nodes.restore.hidden = false;
      });
    });
  },

  acceptRestore() {
    const saved = Dogiri.restoreOffer;
    Dogiri.hideRestore();
    if (saved && Dogiri.nodes) { Dogiri.applyLoadedProject(saved); }
  },

  hideRestore() {
    Dogiri.restoreOffer = null;
    if (Dogiri.nodes) { Dogiri.nodes.restore.hidden = true; }
  },

  setFingerprintSource(file: File) {
    Dogiri.fingerprint = '';
    const promise = Dogiri.fingerprintFile(file);
    Dogiri.fingerprintPromise = promise;
    promise.then(fingerprint => {
      if (Dogiri.fingerprintPromise !== promise) { return; }
      Dogiri.fingerprint = fingerprint;
      Dogiri.renderOutput();
    });
  },

  async fingerprintFile(file: File): Promise<string> {
    try {
      const head = await file.slice(0, 1 << 20).arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', head);
      const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
      return `${file.size}-${hex}`;
    } catch {
      return '';
    }
  },

  projectBaseName(): string {
    return Dogiri.file?.name.replace(/\.[^.]*$/, '') || 'Untitled';
  },

  onReset() {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    const before = snapshot(state);
    resetState(state);
    commitHistory(Dogiri.history, before, state);
    Dogiri.currentProjectName = '';
    Dogiri.lastExport = null;
    Dogiri.lastAutosaveSignature = '';
    Dogiri.fingerprintPromise?.then(fingerprint => {
      if (!fingerprint) { return; }
      $.get('Dogiri Autosaves', {}, (item: any) => {
        const all = item['Dogiri Autosaves'] || {};
        if (!all[fingerprint]) { return; }
        delete all[fingerprint];
        $.set('Dogiri Autosaves', all);
      });
    });
    Dogiri.selectedCaptionId = 0;
    nodes.video.muted = false;
    Dogiri.refreshStripAudioButton();
    Dogiri.renderRegions();
    Dogiri.renderCaptions();
  },

  onSaveClick() {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    nodes.projectsMenu.hidden = true;
    Dogiri.hideSettingsMenu();
    nodes.savePanel.hidden = !nodes.savePanel.hidden;
    if (nodes.savePanel.hidden) { return; }
    if (!nodes.saveName.value.trim()) {
      nodes.saveName.value = Dogiri.currentProjectName || Dogiri.projectBaseName();
    }
    nodes.saveName.focus();
    nodes.saveName.select();
  },

  async onSaveConfirm() {
    const { nodes } = Dogiri;
    if (!nodes) { return; }
    const name = nodes.saveName.value.trim() || Dogiri.projectBaseName();
    await Dogiri.saveProjectAs(name);
    if (Dogiri.nodes) { Dogiri.nodes.savePanel.hidden = true; }
  },

  saveProjectAs(name: string): Promise<void> {
    const { nodes, state, file } = Dogiri;
    if (!nodes || !state || !file) { return Promise.resolve(); }
    return Dogiri.fingerprintPromise!.then(fingerprint => new Promise(resolve => {
      const project = serializeProject(
        state, name, Date.now(),
        { name: file.name, size: file.size, fingerprint: fingerprint || '' },
        Dogiri.outputQuality,
      );
      $.get('Dogiri Projects', {}, (item: any) => {
        const all = item['Dogiri Projects'] || {};
        all[name] = project;
        $.set('Dogiri Projects', all);
        Dogiri.currentProjectName = name;
        Dogiri.sessionAcknowledged = true;
        Dogiri.notify('success', `Dōgiri project "${name}" saved.`, 3);
        resolve();
      });
    }));
  },

  onProjectsClick() {
    const { nodes } = Dogiri;
    if (!nodes) { return; }
    nodes.savePanel.hidden = true;
    Dogiri.hideSettingsMenu();
    if (!nodes.projectsMenu.hidden) {
      nodes.projectsMenu.hidden = true;
      return;
    }
    $.get('Dogiri Projects', {}, (item: any) => {
      Dogiri.renderProjectsMenu(item['Dogiri Projects'] || {});
      if (Dogiri.nodes) { Dogiri.nodes.projectsMenu.hidden = false; }
    });
  },

  renderProjectsMenu(all: Record<string, DogiriProject>) {
    const menu = Dogiri.nodes?.projectsMenu;
    if (!menu) { return; }
    menu.textContent = '';
    const head = $.el('div', { className: 'dogiri-projects-head' });
    $.add(head, $.el('span', { textContent: 'Saved projects' }));
    const close = $.el('a', { className: 'dogiri-projects-close', href: 'javascript:;', textContent: '✕', title: 'Close' }) as HTMLAnchorElement;
    $.on(close, 'click', () => { if (Dogiri.nodes) { Dogiri.nodes.projectsMenu.hidden = true; } });
    $.add(head, close);
    $.add(menu, head);
    const projects = Object.values(all).sort((a, b) => b.savedAt - a.savedAt);
    if (!projects.length) {
      $.add(menu, $.el('span', { className: 'dogiri-projects-empty', textContent: 'No saved projects yet. Save keeps the current clips and captions as a project.' }));
      return;
    }
    const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
    for (const project of projects) {
      const row = $.el('div', { className: 'dogiri-project-row' });
      const info = $.el('div', { className: 'dogiri-project-info' });
      $.add(info, $.el('span', { className: 'dogiri-project-name', textContent: project.name, title: project.name }));
      $.add(info, $.el('span', {
        className: 'dogiri-project-meta',
        textContent: `${formatTime(project.duration)}, ${plural(project.pieces?.length ?? project.regions?.length ?? 0, 'clip')}, ${plural(project.captions?.length || 0, 'caption')}`,
      }));
      $.add(info, $.el('span', {
        className: 'dogiri-project-meta',
        textContent: `${project.video?.name || 'unknown video'}, saved ${new Date(project.savedAt).toLocaleString()}`,
        title: project.video?.name || '',
      }));
      const actions = $.el('div', { className: 'dogiri-project-actions' });
      const open = $.el('a', { className: 'dogiri-button dogiri-primary', href: 'javascript:;', textContent: 'Open' }) as HTMLAnchorElement;
      $.on(open, 'click', () => {
        if (Dogiri.nodes) { Dogiri.nodes.projectsMenu.hidden = true; }
        Dogiri.loadProject(project);
      });
      const del = $.el('a', { className: 'dogiri-button dogiri-project-delete', href: 'javascript:;', textContent: 'Delete', title: 'Delete this project' }) as HTMLAnchorElement;
      $.on(del, 'click', () => {
        if (!del.classList.contains('dogiri-armed')) {
          del.classList.add('dogiri-armed');
          del.textContent = 'Sure?';
          setTimeout(() => {
            del.classList.remove('dogiri-armed');
            del.textContent = 'Delete';
          }, 3000);
          return;
        }
        $.get('Dogiri Projects', {}, (item: any) => {
          const current = item['Dogiri Projects'] || {};
          delete current[project.name];
          $.set('Dogiri Projects', current);
          Dogiri.renderProjectsMenu(current);
        });
      });
      $.add(actions, open);
      $.add(actions, del);
      $.add(row, info);
      $.add(row, actions);
      $.add(menu, row);
    }
  },

  async loadProject(project: DogiriProject) {
    const { file, state } = Dogiri;
    if (!file || !state) { return; }
    if (!Dogiri.stateIsPristine()) {
      const saveName = Dogiri.currentProjectName || Dogiri.projectBaseName();
      const choice = await Dogiri.askChoice(
        `Open "${project.name}" now? "Save & open" stores your current edits as the project "${saveName}" first.`,
        'Save & open',
        { altLabel: 'Open without saving', anchor: 'top' },
      );
      if (!choice || Dogiri.file !== file) { return; }
      if (choice === 'ok') { await Dogiri.saveProjectAs(saveName); }
    }
    const fingerprint = await Dogiri.fingerprintPromise;
    const { nodes } = Dogiri;
    if (!nodes || Dogiri.file !== file) { return; }
    if (fingerprint && project.video?.fingerprint === fingerprint) {
      Dogiri.applyLoadedProject(project);
      return;
    }
    Dogiri.notify('info', `Locate the video file "${project.video?.name || 'unknown'}" for the project "${project.name}".`, 8);
    Dogiri.relinkProject = project;
    nodes.relink.value = '';
    nodes.relink.click();
  },

  async onRelinkPicked() {
    const { nodes } = Dogiri;
    const project = Dogiri.relinkProject;
    Dogiri.relinkProject = null;
    const picked = nodes?.relink.files?.[0];
    if (!nodes || !project || !picked) { return; }
    const fingerprint = await Dogiri.fingerprintFile(picked);
    if (!fingerprint || fingerprint !== project.video?.fingerprint) {
      const ok = await Dogiri.askConfirm(
        `"${picked.name}" does not look like the video this project was saved for (${project.video?.name || 'unknown'}). Load the project onto it anyway?`,
        'Load anyway',
        { anchor: 'top' },
      );
      if (!ok) { return; }
    }
    Dogiri.swapFile(picked, project);
  },

  swapFile(file: File, project: DogiriProject) {
    const { nodes } = Dogiri;
    if (!nodes) { return; }
    Dogiri.exportJob?.cancel();
    Dogiri.pendingProject = project;
    Dogiri.file = file;
    Dogiri.fileSize = file.size;
    Dogiri.audioStripped = false;
    Dogiri.hasAudio = true;
    Dogiri.lastExport = null;
    Dogiri.fileSwapped = true;
    Dogiri.setFingerprintSource(file);
    Dogiri.lastAutosaveSignature = '';
    Dogiri.stripToken++;
    Dogiri.stripCache = [];
    if (Dogiri.stripSource) {
      Dogiri.stripSource.video.removeAttribute('src');
      Dogiri.stripSource.video.load();
      URL.revokeObjectURL(Dogiri.stripSource.url);
      Dogiri.stripSource = null;
    }
    URL.revokeObjectURL(Dogiri.objectURL);
    Dogiri.objectURL = URL.createObjectURL(file);
    nodes.filename.textContent = `${file.name} (${$.bytesToString(file.size)})`;
    nodes.video.src = Dogiri.objectURL;
  },

  applyLoadedProject(project: DogiriProject) {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    applyProject(state, project);
    if (!Dogiri.hasAudio) { state.stripAudio = false; }
    Dogiri.outputQuality = normalizeOutputQuality(project.quality);
    Dogiri.history = createHistory();
    Dogiri.gestureSnapshot = null;
    Dogiri.pendingRange = null;
    Dogiri.lastExport = null;
    Dogiri.selectedCaptionId = 0;
    nodes.video.muted = state.stripAudio;
    if (project.name && project.name !== 'Autosave') { Dogiri.currentProjectName = project.name; }
    Dogiri.sessionAcknowledged = true;
    Dogiri.refreshStripAudioButton();
    Dogiri.renderRegions();
    Dogiri.renderCaptions();
    Dogiri.notify('success', project.name === 'Autosave'
      ? 'Dōgiri restored your unsaved edits for this video.'
      : `Dōgiri project "${project.name}" loaded.`, 3);
  },

  applyTimelineSize() {
    const { nodes } = Dogiri;
    if (!nodes) { return; }
    const height = TIMELINE_HEIGHTS[nodes.timelineSize.value] || TIMELINE_HEIGHTS.small;
    nodes.el.style.setProperty('--dogiri-timeline-height', `${height}px`);
    Dogiri.paintOutputStrip();
  },

  buildFilmstrip() {
    Dogiri.paintFilmstrip();
    Dogiri.fillFilmstrip();
  },

  stripLayout(): {
    count: number, thumbWidth: number, slotDuration: number, width: number, height: number,
  } | null {
    const { nodes, state } = Dogiri;
    if (!nodes || !state?.duration) { return null; }
    if (!(nodes.video.videoWidth && nodes.video.videoHeight)) { return null; }
    const rect = nodes.strip.getBoundingClientRect();
    if (!(rect.width && rect.height)) { return null; }
    const dpr = window.devicePixelRatio || 1;
    const width = Math.round(rect.width * dpr);
    const height = Math.round(rect.height * dpr);
    const thumbWidth = Math.max(8, Math.round(height * (nodes.video.videoWidth / nodes.video.videoHeight)));
    const count = Math.max(1, Math.ceil(width / thumbWidth));
    return { count, thumbWidth, slotDuration: state.duration / count, width, height };
  },

  paintFilmstrip() {
    const { nodes } = Dogiri;
    if (!nodes) { return; }
    const layout = Dogiri.stripLayout();
    if (!layout) { return; }
    Dogiri.stripToken++;
    const strip = nodes.strip;
    if (strip.width !== layout.width || strip.height !== layout.height) {
      strip.width = layout.width;
      strip.height = layout.height;
    } else {
      strip.getContext('2d')?.clearRect(0, 0, strip.width, strip.height);
    }
    if (!Conf['Dogiri Filmstrip']) { return; }
    const ctx = strip.getContext('2d');
    if (!ctx) { return; }
    const times = Dogiri.stripCache.map(entry => (entry.height === layout.height ? entry.time : Infinity));
    for (let i = 0; i < layout.count; i++) {
      const target = (i + 0.5) * layout.slotDuration;
      const index = nearestIndex(times, target);
      if (index < 0 || Math.abs(Dogiri.stripCache[index].time - target) > layout.slotDuration) { continue; }
      ctx.drawImage(Dogiri.stripCache[index].canvas, i * layout.thumbWidth, 0, layout.thumbWidth, layout.height);
    }
    Dogiri.paintOutputStrip();
  },

  async ensureStripVideo(): Promise<HTMLVideoElement | null> {
    if (!Dogiri.stripSource) {
      const file = Dogiri.file;
      if (!file) { return null; }
      const video = $.el('video');
      video.muted = true;
      video.preload = 'auto';
      (video as any).playsInline = true;
      const url = URL.createObjectURL(file);
      const ready = new Promise<boolean>(resolve => {
        video.addEventListener('loadedmetadata', () => resolve(true), { once: true });
        video.addEventListener('error', () => resolve(false), { once: true });
      });
      video.src = url;
      Dogiri.stripSource = { video, url, ready };
    }
    const source = Dogiri.stripSource;
    return (await source.ready) ? source.video : null;
  },

  async fillFilmstrip() {
    clearTimeout(Dogiri.stripFillTimer);
    const token = ++Dogiri.stripToken;
    const { nodes, state } = Dogiri;
    if (!nodes || !state?.duration || !Conf['Dogiri Filmstrip']) { return; }
    const layout = Dogiri.stripLayout();
    if (!layout) { return; }
    const ctx = nodes.strip.getContext('2d');
    if (!ctx) { return; }
    const video = await Dogiri.ensureStripVideo();
    if (!video || token !== Dogiri.stripToken) { return; }
    for (let i = 0; i < layout.count; i++) {
      const target = (i + 0.5) * layout.slotDuration;
      const cached = Dogiri.stripCache.some(entry =>
        entry.height === layout.height && Math.abs(entry.time - target) <= layout.slotDuration / 2);
      if (cached) { continue; }
      await new Promise<void>(resolve => {
        if (Math.abs(video.currentTime - target) < 0.001) { resolve(); return; }
        video.addEventListener('seeked', () => resolve(), { once: true });
        video.currentTime = target;
      });
      if (token !== Dogiri.stripToken) { return; }
      const thumb = $.el('canvas');
      thumb.width = layout.thumbWidth;
      thumb.height = layout.height;
      thumb.getContext('2d')?.drawImage(video, 0, 0, thumb.width, thumb.height);
      if (Dogiri.stripCache.length < 600) {
        Dogiri.stripCache.push({ time: target, height: layout.height, canvas: thumb });
      }
      ctx.drawImage(thumb, i * layout.thumbWidth, 0, layout.thumbWidth, layout.height);
    }
    Dogiri.paintOutputStrip();
  },

  scheduleStripFill() {
    clearTimeout(Dogiri.stripFillTimer);
    Dogiri.stripFillTimer = window.setTimeout(() => { Dogiri.fillFilmstrip(); }, 250);
  },

  dialogWidth(): number {
    const body = Dogiri.nodes?.resize.parentElement;
    return body ? body.getBoundingClientRect().width : 0;
  },

  applyDialogWidth(width: number) {
    const el = Dogiri.nodes?.el;
    if (!el) { return; }
    const clamped = Math.min(Math.max(width, 520), Math.round(window.innerWidth * 0.96));
    el.style.setProperty('--dogiri-width', `${clamped}px`);
    Dogiri.updateNarrow();
    Dogiri.paintFilmstrip();
    Dogiri.scheduleStripFill();
  },

  onResizePointerDown(e: PointerEvent) {
    const { nodes } = Dogiri;
    if (!nodes) { return; }
    e.preventDefault();
    Dogiri.resizeDrag = { startX: e.clientX, startWidth: Dogiri.dialogWidth() };
    nodes.resize.setPointerCapture(e.pointerId);
  },

  onResizePointerMove(e: PointerEvent) {
    const { resizeDrag } = Dogiri;
    if (!resizeDrag) { return; }
    Dogiri.applyDialogWidth(resizeDrag.startWidth + (e.clientX - resizeDrag.startX) * 2);
  },

  onResizePointerUp() {
    if (!Dogiri.resizeDrag) { return; }
    Dogiri.resizeDrag = null;
    const width = Math.round(Dogiri.dialogWidth());
    if (width) { $.set('Dogiri Size', { width }); }
    Dogiri.fillFilmstrip();
  },

  updateNarrow() {
    const n = Dogiri.nodes;
    if (!n) { return; }
    n.el.classList.toggle('dogiri-narrow', Dogiri.dialogWidth() < 760);
  },

  onWindowResize() {
    Dogiri.updateNarrow();
    Dogiri.paintFilmstrip();
    Dogiri.scheduleStripFill();
  },

  refreshStripAudioButton() {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    if (Dogiri.audioStripped) {
      state.stripAudio = true;
      nodes.video.muted = true;
    } else if (!Dogiri.hasAudio) {
      state.stripAudio = false;
    }
    Dogiri.renderAudioSeg();
  },

  renderAudioSeg() {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    const disabled = !Dogiri.hasAudio;
    nodes.audioSeg.title = Dogiri.audioStripped && Dogiri.hasAudio
      ? 'Audio was removed automatically for this board; choose Keep to restore it'
      : Dogiri.audioStripped
        ? 'Audio was removed and no original is available to restore'
        : !Dogiri.hasAudio ? 'Video has no audio track' : '';
    for (const button of Array.from(nodes.audioSeg.children) as HTMLElement[]) {
      const strip = button.dataset.audio === 'strip';
      button.classList.toggle('dogiri-pressed', !disabled && strip === state.stripAudio);
      button.classList.toggle('disabled', disabled);
    }
  },

  togglePlay() {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    const { video } = nodes;
    if (!video.paused) {
      video.pause();
      return;
    }
    const total = outputLength(state);
    if (Dogiri.outputDone || Dogiri.outputTime >= total - 0.01) { Dogiri.outputTime = 0; }
    const mapped = outputToSource(state, Dogiri.outputTime);
    if (mapped) {
      const pieces = effectivePieces(state);
      if (mapped.sourceTime >= pieces[mapped.index].end - 0.05) {
        Dogiri.outputTime = mapped.index + 1 < pieces.length ? pieceOffsets(state)[mapped.index + 1] : 0;
      }
    }
    Dogiri.seekOutput(Dogiri.outputTime);
    Dogiri.playingRange = false;
    Dogiri.playingOutput = true;
    video.play().catch(() => {});
  },

  seekOutput(time: number) {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    const total = outputLength(state);
    Dogiri.outputTime = Math.min(Math.max(time, 0), total);
    Dogiri.outputDone = false;
    const mapped = outputToSource(state, Dogiri.outputTime);
    if (!mapped) { return; }
    Dogiri.playIndex = mapped.index;
    nodes.video.currentTime = mapped.sourceTime;
  },

  playRange() {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    Dogiri.playingOutput = false;
    Dogiri.playingRange = true;
    nodes.video.currentTime = state.range.start;
    nodes.video.play().catch(() => {});
  },

  startLoop() {
    const step = () => {
      Dogiri.renderFrame();
      Dogiri.rafId = requestAnimationFrame(step);
    };
    Dogiri.rafId = requestAnimationFrame(step);
  },

  outputScale(): number {
    const { state } = Dogiri;
    return state ? Math.max(state.duration, outputLength(state)) : 0;
  },

  outputFraction(time: number): number {
    const scale = Dogiri.outputScale();
    return scale ? Math.min(Math.max(time / scale, 0), 1) : 0;
  },

  fraction(time: number): number {
    const duration = Dogiri.state?.duration;
    return duration ? Math.min(Math.max(time / duration, 0), 1) : 0;
  },

  renderFrame() {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    const { video } = nodes;
    const endedInOutput = video.ended && Dogiri.playingOutput;
    if (video.paused && !endedInOutput) {
      Dogiri.playingOutput = false;
      Dogiri.playingRange = false;
    }
    if (Dogiri.playingRange && !video.seeking && video.currentTime >= state.range.end) {
      video.pause();
      Dogiri.playingRange = false;
    }
    if (Dogiri.playingOutput && !video.seeking) {
      const pieces = effectivePieces(state);
      const offsets = pieceOffsets(state);
      const index = Math.min(Math.max(Dogiri.playIndex, 0), pieces.length - 1);
      const piece = pieces[index];
      if (video.currentTime >= piece.end - 0.02 || video.ended) {
        if (index + 1 < pieces.length) {
          Dogiri.playIndex = index + 1;
          Dogiri.outputTime = offsets[index + 1];
          video.currentTime = pieces[index + 1].start;
          if (video.paused) { video.play().catch(() => {}); }
        } else {
          video.pause();
          Dogiri.playingOutput = false;
          Dogiri.outputDone = true;
          Dogiri.outputTime = outputLength(state);
        }
      } else if (video.currentTime >= piece.start) {
        Dogiri.outputTime = offsets[index] + (video.currentTime - piece.start);
      }
    }
    const total = outputLength(state);
    nodes.time.textContent = `${formatTime(Dogiri.outputTime, true)} / ${formatTime(total, true)}`;
    nodes.play.textContent = video.paused ? '▶' : '⏸';
    const playheadPct = `${Dogiri.fraction(video.currentTime) * 100}%`;
    nodes.playhead.style.left = playheadPct;
    nodes.scrubHandle.style.left = playheadPct;
    nodes.outputPlayhead.style.left = `${Dogiri.outputFraction(Dogiri.outputTime) * 100}%`;
    nodes.outputScrub.style.left = nodes.outputPlayhead.style.left;
    Dogiri.renderCaptionOverlay();
  },

  measureText(font: string, text: string): number {
    if (!Dogiri.measureCtx) {
      Dogiri.measureCtx = $.el('canvas').getContext('2d');
      if (!Dogiri.measureCtx) { return 0; }
    }
    Dogiri.measureCtx.font = font;
    return Dogiri.measureCtx.measureText(text).width;
  },

  renderCaptionOverlay() {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    const container = nodes.captionOverlay;
    const mapped = outputToSource(state, Dogiri.outputTime);
    const synced = !!mapped && Math.abs(mapped.sourceTime - nodes.video.currentTime) < 0.15;
    const active = synced ? captionsAt(state, Dogiri.outputTime) : [];
    const activeIds = new Set(active.map(caption => caption.id));
    const children = new Map<number, HTMLDivElement>();
    for (const child of Array.from(container.children) as HTMLDivElement[]) {
      const id = +child.dataset.id!;
      if (activeIds.has(id)) { children.set(id, child); } else { $.rm(child); }
    }
    container.hidden = !active.length;
    if (!active.length) { return; }
    const boxRect = nodes.previewBox.getBoundingClientRect();
    const videoRect = nodes.video.getBoundingClientRect();
    if (!(videoRect.width && videoRect.height)) { return; }
    for (const caption of active) {
      let child = children.get(caption.id);
      if (!child) {
        child = $.el('div', { className: 'dogiri-preview-caption' });
        child.dataset.id = String(caption.id);
        $.add(container, child);
      }
      const px = videoRect.height * SIZE_FRACTIONS[caption.size];
      const font = `bold ${px}px sans-serif`;
      const maxWidth = videoRect.width * CAPTION_MAX_WIDTH_FRACTION;
      const key = JSON.stringify([
        caption.text, caption.y, caption.size,
        Math.round(videoRect.width), Math.round(videoRect.height),
        Math.round(videoRect.left - boxRect.left), Math.round(videoRect.top - boxRect.top),
      ]);
      if (child.dataset.key === key) { continue; }
      child.dataset.key = key;
      const lines = wrapCaptionLines(text => Dogiri.measureText(font, text), caption.text, maxWidth);
      child.textContent = '';
      lines.forEach((line, index) => {
        if (index) { $.add(child!, $.el('br')); }
        $.add(child!, $.tn(line));
      });
      const lineHeight = px * CAPTION_LINE_HEIGHT;
      const blockHeightPct = ((lines.length * lineHeight) / videoRect.height) * 100;
      const topPct = captionBlockTop(caption.y, blockHeightPct);
      child.style.fontSize = `${px}px`;
      child.style.lineHeight = `${lineHeight}px`;
      child.style.left = `${videoRect.left - boxRect.left + videoRect.width * ((1 - CAPTION_MAX_WIDTH_FRACTION) / 2)}px`;
      child.style.width = `${maxWidth}px`;
      child.style.top = `${videoRect.top - boxRect.top + (topPct / 100) * videoRect.height}px`;
    }
  },

  renderRegions() {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    nodes.regions.textContent = '';
    const { range } = state;
    const el = $.el('span', { className: 'dogiri-region dogiri-range selected' });
    el.title = `${formatTime(range.start)}-${formatTime(range.end)}`;
    const startPct = Dogiri.fraction(range.start) * 100;
    const endPct = Dogiri.fraction(range.end) * 100;
    el.style.left = `${startPct}%`;
    el.style.width = `${endPct - startPct}%`;
    for (const edge of ['start', 'end']) {
      const handle = $.el('span', { className: 'dogiri-region-handle' });
      handle.dataset.edge = edge;
      $.add(el, handle);
    }
    $.add(nodes.regions, el);
    nodes.rangeTimes.textContent =
      `Range ${formatTime(range.start, true)} - ${formatTime(range.end, true)} (${formatTime(range.end - range.start, true)})`;
    Dogiri.renderOutputTrack();
    Dogiri.renderPiecePane();
    Dogiri.renderOutput();
  },

  renderOutputTrack() {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    nodes.outputPieces.textContent = '';
    nodes.outputHint.hidden = state.pieces.length > 0;
    const offsets = pieceOffsets(state);
    Dogiri.paintOutputStrip();
    if (!state.pieces.length || !Dogiri.outputScale()) { return; }
    state.pieces.forEach((piece, index) => {
      const length = piece.end - piece.start;
      const el = $.el('span', {
        className: `dogiri-piece${index % 2 ? ' alt' : ''}${Dogiri.selectedPieceIds.has(piece.id) ? ' selected' : ''}`,
        title: `Clip ${index + 1}: ${formatTime(piece.start, true)} - ${formatTime(piece.end, true)} of the source. Ctrl+click or Shift+click to select several.`,
      });
      $.add(el, $.el('span', { className: 'dogiri-piece-num', textContent: String(index + 1) }));
      el.dataset.id = String(piece.id);
      el.style.left = `${Dogiri.outputFraction(offsets[index]) * 100}%`;
      el.style.width = `${(length / Dogiri.outputScale()) * 100}%`;
      for (const edge of ['start', 'end']) {
        const handle = $.el('span', { className: 'dogiri-piece-handle' });
        handle.dataset.edge = edge;
        $.add(el, handle);
      }
      $.add(nodes.outputPieces, el);
    });
  },

  selectedPiece() {
    return Dogiri.state?.pieces.find(piece => piece.id === Dogiri.selectedPieceId) || null;
  },

  selectPiece(id: number, mods: { shift?: boolean, toggle?: boolean } = {}) {
    const { state } = Dogiri;
    if (!state) { return; }
    const ids = Dogiri.selectedPieceIds;
    if (mods.toggle) {
      if (ids.has(id)) {
        ids.delete(id);
        Dogiri.selectedPieceId = [...ids].pop() || 0;
      } else {
        ids.add(id);
        Dogiri.selectedPieceId = id;
      }
    } else if (mods.shift && Dogiri.selectedPieceId && ids.size) {
      Dogiri.selectedPieceIds = new Set(piecesBetween(state, Dogiri.selectedPieceId, id));
    } else {
      Dogiri.selectedPieceIds = new Set([id]);
      Dogiri.selectedPieceId = id;
      const index = state.pieces.findIndex(piece => piece.id === id);
      if (index >= 0) {
        Dogiri.nodes?.video.pause();
        Dogiri.seekOutput(pieceOffsets(state)[index]);
      }
    }
    Dogiri.showTab('pieces');
    Dogiri.renderRegions();
  },

  setSoleSelection(id: number) {
    Dogiri.selectedPieceId = id;
    Dogiri.selectedPieceIds = new Set(id ? [id] : []);
  },

  afterPieceEdit(before: DogiriSnapshot) {
    const { state } = Dogiri;
    if (!state) { return; }
    relayoutCaptions(state);
    commitHistory(Dogiri.history, before, state);
    Dogiri.seekOutput(Math.min(Dogiri.outputTime, outputLength(state)));
    Dogiri.renderRegions();
    Dogiri.renderCaptions();
  },

  onAddPiece() {
    const { state } = Dogiri;
    if (!state) { return; }
    const before = snapshot(state);
    const piece = addPiece(state, state.range.start, state.range.end);
    if (!piece) {
      Dogiri.notify('info', 'The marked range is too short.', 3);
      return;
    }
    Dogiri.setSoleSelection(piece.id);
    Dogiri.afterPieceEdit(before);
    Dogiri.showTab('pieces');
  },

  onDuplicatePiece() {
    const { state } = Dogiri;
    if (!state || !Dogiri.selectedPieceIds.size) { return; }
    const before = snapshot(state);
    const copies = duplicatePieces(state, [...Dogiri.selectedPieceIds]);
    Dogiri.selectedPieceIds = new Set(copies.map(copy => copy.id));
    Dogiri.selectedPieceId = copies.length ? copies[copies.length - 1].id : 0;
    Dogiri.afterPieceEdit(before);
  },

  onDeletePiece() {
    const { state } = Dogiri;
    if (!state || !Dogiri.selectedPieceIds.size) { return; }
    const before = snapshot(state);
    for (const id of Dogiri.selectedPieceIds) { removePiece(state, id); }
    Dogiri.setSoleSelection(0);
    Dogiri.afterPieceEdit(before);
  },

  onPieceTimeCommit(edge: 'start' | 'end') {
    const { nodes, state } = Dogiri;
    const piece = Dogiri.selectedPiece();
    if (!nodes || !state || !piece) { return; }
    const input = edge === 'start' ? nodes.pieceStart : nodes.pieceEnd;
    const time = parseTime(input.value);
    if (time == null || time === piece[edge]) {
      input.value = formatTime(piece[edge], true);
      return;
    }
    const before = snapshot(state);
    trimPiece(state, piece.id, edge, time);
    Dogiri.afterPieceEdit(before);
  },

  renderPiecePane() {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    const live = new Set(state.pieces.map(piece => piece.id));
    Dogiri.selectedPieceIds = new Set([...Dogiri.selectedPieceIds].filter(id => live.has(id)));
    if (!live.has(Dogiri.selectedPieceId)) { Dogiri.selectedPieceId = [...Dogiri.selectedPieceIds].pop() || 0; }
    const count = Dogiri.selectedPieceIds.size;
    nodes.pieceEmpty.hidden = state.pieces.length > 0;
    nodes.pieceRows.textContent = '';
    state.pieces.forEach((piece, index) => {
      const row = $.el('div', { className: `dogiri-clip-row${Dogiri.selectedPieceIds.has(piece.id) ? ' selected' : ''}` });
      $.add(row, $.el('span', { className: 'dogiri-clip-label', textContent: `${index + 1}.` }));
      $.add(row, $.el('span', {
        className: 'dogiri-clip-meta',
        textContent: `${formatTime(piece.start, true)} - ${formatTime(piece.end, true)} (${formatTime(piece.end - piece.start, true)})`,
      }));
      $.on(row, 'click', (e: MouseEvent) => Dogiri.selectPiece(piece.id, { shift: e.shiftKey, toggle: e.ctrlKey || e.metaKey }));
      $.add(nodes.pieceRows, row);
    });
    nodes.pieceFields.hidden = !count;
    nodes.pieceDuplicate.textContent = count > 1 ? `Duplicate ${count}` : 'Duplicate';
    nodes.pieceDelete.textContent = count > 1 ? `Delete ${count}` : 'Delete';
    (nodes.pieceStart.parentElement as HTMLElement).hidden = count !== 1;
    const piece = count === 1 ? Dogiri.selectedPiece() : null;
    if (!piece) { return; }
    if (d.activeElement !== nodes.pieceStart) { nodes.pieceStart.value = formatTime(piece.start, true); }
    if (d.activeElement !== nodes.pieceEnd) { nodes.pieceEnd.value = formatTime(piece.end, true); }
  },

  outputTimeAtPointer(e: PointerEvent): number {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return 0; }
    return Dogiri.timeAtPointer(e, nodes.outputTrack, Dogiri.outputScale());
  },

  paintOutputStrip() {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    const canvas = nodes.outputStrip;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.round(rect.width * dpr);
    const height = Math.round(rect.height * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) { return; }
    ctx.clearRect(0, 0, width, height);
    const scale = Dogiri.outputScale();
    if (!Conf['Dogiri Filmstrip'] || !state.pieces.length || !scale || !width || !height || !Dogiri.stripCache.length) { return; }
    if (!(nodes.video.videoWidth && nodes.video.videoHeight)) { return; }
    const thumbWidth = Math.max(8, Math.round(height * (nodes.video.videoWidth / nodes.video.videoHeight)));
    const times = Dogiri.stripCache.map(entry => entry.time);
    const offsets = pieceOffsets(state);
    state.pieces.forEach((piece, index) => {
      const x0 = (offsets[index] / scale) * width;
      const w = ((piece.end - piece.start) / scale) * width;
      if (w < 1) { return; }
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, 0, w, height);
      ctx.clip();
      for (let x = x0; x < x0 + w; x += thumbWidth) {
        const sourceTime = piece.start + (((x + thumbWidth / 2) - x0) / width) * scale;
        const cached = Dogiri.stripCache[nearestIndex(times, Math.min(sourceTime, piece.end))];
        if (cached) { ctx.drawImage(cached.canvas, x, 0, thumbWidth, height); }
      }
      ctx.restore();
    });
  },

  insertIndexAt(e: PointerEvent): number {
    const { state } = Dogiri;
    if (!state) { return 0; }
    const time = Dogiri.outputTimeAtPointer(e);
    const offsets = pieceOffsets(state);
    let index = 0;
    state.pieces.forEach((piece, i) => {
      if (time > offsets[i] + (piece.end - piece.start) / 2) { index = i + 1; }
    });
    return index;
  },

  onOutputPointerDown(e: PointerEvent) {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    const target = e.target as HTMLElement;
    const block = target.closest?.('.dogiri-piece') as HTMLElement | null;
    const handle = target.closest?.('.dogiri-piece-handle') as HTMLElement | null;
    if (!block) {
      nodes.video.pause();
      Dogiri.outputScrubbing = true;
      try { nodes.outputTrack.setPointerCapture(e.pointerId); } catch {}
      Dogiri.seekOutput(Dogiri.outputTimeAtPointer(e));
      return;
    }
    const id = +block.dataset.id!;
    const piece = state.pieces.find(existing => existing.id === id);
    if (!piece) { return; }
    Dogiri.gestureSnapshot = snapshot(state);
    if (handle) {
      const edge = handle.dataset.edge as 'start' | 'end';
      const total = Dogiri.outputScale();
      Dogiri.pieceDrag = {
        kind: 'trim', id, edge, orig: piece[edge], total,
        downOut: Dogiri.timeAtPointer(e, nodes.outputTrack, total),
      };
    } else {
      Dogiri.pieceDrag = {
        kind: 'move', id, downX: e.clientX, moved: false, insertIndex: -1, shift: e.shiftKey, toggle: e.ctrlKey || e.metaKey,
      };
    }
    try { nodes.outputTrack.setPointerCapture(e.pointerId); } catch {}
  },

  onOutputPointerMove(e: PointerEvent) {
    const { nodes, state, pieceDrag } = Dogiri;
    if (Dogiri.outputScrubbing) {
      Dogiri.seekOutput(Dogiri.outputTimeAtPointer(e));
      return;
    }
    if (!nodes || !state || !pieceDrag) { return; }
    if (pieceDrag.kind === 'trim') {
      const moved = Dogiri.timeAtPointer(e, nodes.outputTrack, pieceDrag.total) - pieceDrag.downOut;
      trimPiece(state, pieceDrag.id, pieceDrag.edge, pieceDrag.orig + moved);
      if (Dogiri.gestureSnapshot) {
        state.captions = Dogiri.gestureSnapshot.captions.map(caption => ({ ...caption }));
      }
      relayoutCaptions(state);
      Dogiri.renderRegions();
      Dogiri.renderCaptions();
      return;
    }
    if (!pieceDrag.moved && Math.abs(e.clientX - pieceDrag.downX) <= 3) { return; }
    pieceDrag.moved = true;
    pieceDrag.insertIndex = Dogiri.insertIndexAt(e);
    const offsets = pieceOffsets(state);
    const total = outputLength(state);
    const at = pieceDrag.insertIndex >= state.pieces.length ? total : offsets[pieceDrag.insertIndex];
    nodes.insertMarker.hidden = false;
    nodes.insertMarker.style.left = `${Dogiri.outputFraction(at) * 100}%`;
    for (const id of Dogiri.dragGroup(pieceDrag.id)) {
      nodes.outputPieces.querySelector(`.dogiri-piece[data-id="${id}"]`)?.classList.add('dragging');
    }
  },

  onOutputPointerUp() {
    const { nodes, state, pieceDrag } = Dogiri;
    Dogiri.outputScrubbing = false;
    Dogiri.pieceDrag = null;
    if (!nodes || !state || !pieceDrag) { return; }
    nodes.insertMarker.hidden = true;
    const before = Dogiri.gestureSnapshot;
    Dogiri.gestureSnapshot = null;
    if (pieceDrag.kind === 'move' && !pieceDrag.moved) {
      Dogiri.selectPiece(pieceDrag.id, { shift: pieceDrag.shift, toggle: pieceDrag.toggle });
      return;
    }
    if (pieceDrag.kind === 'move') {
      const group = Dogiri.dragGroup(pieceDrag.id);
      movePieces(state, group, pieceDrag.insertIndex);
      Dogiri.selectedPieceIds = new Set(group);
      Dogiri.selectedPieceId = pieceDrag.id;
    } else {
      Dogiri.setSoleSelection(pieceDrag.id);
    }
    if (before) { Dogiri.afterPieceEdit(before); } else { Dogiri.renderRegions(); }
  },

  dragGroup(id: number): number[] {
    return Dogiri.selectedPieceIds.has(id) && Dogiri.selectedPieceIds.size > 1 ? [...Dogiri.selectedPieceIds] : [id];
  },

  showTab(tab: DogiriTab) {
    const n = Dogiri.nodes;
    if (!n) { return; }
    Dogiri.activeTab = tab;
    for (const el of Array.from(n.tabs.children) as HTMLElement[]) {
      el.classList.toggle('active', el.dataset.tab === tab);
    }
    n.paneOutput.hidden = tab !== 'output';
    n.panePieces.hidden = tab !== 'pieces';
    n.paneCaptions.hidden = tab !== 'captions';
  },

  fitTargetBytes(): number {
    const value = parseFloat(Dogiri.nodes?.fitTarget.value || '');
    const limit = Dogiri.maxSize || 4 * 1048576;
    if (value > 0) { return Dogiri.maxSize ? Math.min(Math.round(value * 1048576), Dogiri.maxSize) : Math.round(value * 1048576); }
    return limit;
  },

  calibrationFactor(): number {
    return Dogiri.fingerprint ? sizeCorrection(Dogiri.sizeHistory[Dogiri.fingerprint]?.ratios) : 1;
  },

  recordSizeRatio(fingerprint: string, ratio: number) {
    const all = Dogiri.sizeHistory;
    all[fingerprint] = { ratios: pushSizeRatio(all[fingerprint]?.ratios, ratio), at: Date.now() };
    const keys = Object.keys(all).sort((a, b) => (all[b].at || 0) - (all[a].at || 0));
    for (const key of keys.slice(20)) { delete all[key]; }
    $.set('Dogiri Size History', all);
  },

  sourceBps(): number {
    return sourceVideoBps(Dogiri.fileSize, Dogiri.state?.duration || 0, Dogiri.hasAudio);
  },

  keepAudio(): boolean {
    return !!Dogiri.state && !Dogiri.state.stripAudio && Dogiri.hasAudio;
  },

  settingsFor(quality: RenderQuality) {
    const { nodes, state } = Dogiri;
    if (!nodes || !state || !nodes.video.videoWidth || !nodes.video.videoHeight) { return null; }
    return renderSettings(nodes.video.videoWidth, nodes.video.videoHeight, quality, {
      clippedSeconds: outputLength(state),
      fitTargetBytes: Dogiri.fitTargetBytes(),
      keepAudio: Dogiri.keepAudio(),
      calibration: Dogiri.calibrationFactor(),
      sourceBps: Dogiri.sourceBps(),
    });
  },

  rawEstimateFor(quality: RenderQuality): number {
    const { state } = Dogiri;
    if (!state) { return 0; }
    const total = outputLength(state);
    const settings = Dogiri.settingsFor(quality);
    if (!settings) {
      return state.duration > 0 ? Math.round(Dogiri.fileSize * (total / state.duration)) : 0;
    }
    return estimateRenderBytes(settings.videoBps, Dogiri.keepAudio() ? AUDIO_BPS : 0, total);
  },

  estimateFor(quality: RenderQuality): number {
    return Math.round(Dogiri.rawEstimateFor(quality) * Dogiri.calibrationFactor());
  },

  signatureFor(quality: RenderQuality): string {
    const { state } = Dogiri;
    if (!state) { return ''; }
    return exportSignature({
      regions: effectivePieces(state),
      captions: state.captions,
      keepAudio: Dogiri.keepAudio(),
      quality,
      fitTargetBytes: Dogiri.fitTargetBytes(),
    });
  },

  renderedFor(quality: RenderQuality): File | null {
    const last = Dogiri.lastExport;
    return last && canReuseRender(last, Dogiri.signatureFor(quality), quality, Dogiri.fitTargetBytes()) ? last.file : null;
  },

  setBusy(fraction: number | null) {
    const n = Dogiri.nodes;
    if (!n) { return; }
    n.outputPanel.classList.toggle('dogiri-busy', fraction != null);
    n.progress.hidden = fraction == null;
    const pct = `${Math.round((fraction || 0) * 100)}%`;
    n.progressBar.style.width = pct;
    n.progressText.textContent = pct;
  },

  currentResult(): File | null {
    const last = Dogiri.lastExport;
    return last && last.signature === Dogiri.signatureFor(Dogiri.outputQuality) ? last.file : null;
  },

  renderOutput() {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    if (Dogiri.restoreOffer && !Dogiri.stateIsPristine()) { Dogiri.hideRestore(); }
    const quality = Dogiri.outputQuality;
    for (const button of Array.from(nodes.qualitySeg.children) as HTMLElement[]) {
      button.classList.toggle('dogiri-pressed', button.dataset.quality === quality);
    }
    const fitButton = nodes.qualitySeg.querySelector('[data-quality="fit"]') as HTMLElement | null;
    if (fitButton) { fitButton.textContent = `Fit ${$.bytesToString(Dogiri.fitTargetBytes())}`; }
    nodes.fitRow.hidden = quality !== 'fit';
    const settings = state.duration > 0 ? Dogiri.settingsFor(quality) : null;
    if (!(state.duration > 0)) {
      nodes.estimate.textContent = 'No clips';
    } else {
      const output = [settings ? `${settings.width}x${settings.height}` : '', `~${$.bytesToString(Dogiri.estimateFor(quality))}`];
      nodes.estimate.textContent = `${formatTime(outputLength(state))} → ${output.filter(Boolean).join(', ')}`;
    }
    const advice = quality === 'fit' && settings
      ? fitAdvice(settings, nodes.video.videoHeight, Dogiri.keepAudio(), seconds => formatTime(seconds))
      : null;
    nodes.fitAdvice.hidden = !advice;
    nodes.fitAdvice.textContent = advice?.text || '';
    nodes.fitAdvice.classList.toggle('dogiri-advice-soft', advice?.level === 'soft');
    nodes.fitAdvice.classList.toggle('dogiri-advice-poor', advice?.level === 'poor');
    const last = Dogiri.lastExport;
    const current = Dogiri.currentResult();
    nodes.result.className = '';
    if (!last) {
      nodes.result.textContent = 'Not processed yet';
    } else {
      const status = resultStatus(last.file.size, !!current, Dogiri.maxSize, $.bytesToString);
      nodes.result.textContent = status.text;
      nodes.result.classList.add(`dogiri-result-${status.state}`);
    }
    nodes.preview.hidden = !current;
    nodes.sendQr.classList.toggle('disabled', !current);
    nodes.saveFile.classList.toggle('disabled', !current);
  },

  timeAtPointer(e: PointerEvent, el: HTMLElement, length?: number): number {
    const { state } = Dogiri;
    if (!state) { return 0; }
    const rect = el.getBoundingClientRect();
    const fraction = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
    return fraction * (length ?? state.duration);
  },

  hideSettingsMenu() {
    const n = Dogiri.nodes;
    if (!n) { return; }
    n.settingsMenu.hidden = true;
    n.settings.classList.remove('dogiri-pressed');
  },

  onDialogPointerDown(e: PointerEvent) {
    const target = e.target as HTMLElement;
    if (!target.closest?.('#dogiri-settings-menu, #dogiri-settings')) { Dogiri.hideSettingsMenu(); }
  },

  onTimelinePointerDown(e: PointerEvent) {
    const { nodes, state } = Dogiri;
    if (!nodes || !state?.duration) { return; }
    const target = e.target as HTMLElement;
    const handle = target.closest?.('.dogiri-region-handle') as HTMLElement | null;
    const rangeEl = target.closest?.('.dogiri-range') as HTMLElement | null;
    nodes.video.pause();
    if (target.closest?.('#dogiri-scrub-handle')) {
      Dogiri.dragTarget = { kind: 'seek' };
    } else if (handle && rangeEl) {
      Dogiri.dragTarget = { kind: 'edge', edge: handle.dataset.edge as 'start' | 'end' };
    } else if (rangeEl) {
      Dogiri.dragTarget = { kind: 'move', offset: Dogiri.timeAtPointer(e, nodes.timeline) - state.range.start };
    } else {
      Dogiri.dragTarget = { kind: 'seek' };
    }
    if (Dogiri.dragTarget.kind !== 'seek') { Dogiri.gestureSnapshot = snapshot(state); }
    try { nodes.timeline.setPointerCapture(e.pointerId); } catch {}
    Dogiri.onTimelinePointerMove(e);
  },

  onTimelinePointerMove(e: PointerEvent) {
    const { nodes, state, dragTarget } = Dogiri;
    if (!nodes || !state || !dragTarget) { return; }
    const time = Dogiri.timeAtPointer(e, nodes.timeline);
    if (dragTarget.kind === 'edge') {
      moveRangeEdge(state, dragTarget.edge, time);
      nodes.video.currentTime = state.range[dragTarget.edge];
      Dogiri.renderRegions();
    } else if (dragTarget.kind === 'move') {
      moveRangeFree(state, time - dragTarget.offset);
      nodes.video.currentTime = state.range.start;
      Dogiri.renderRegions();
    } else {
      nodes.video.currentTime = time;
    }
  },

  onTimelinePointerUp() {
    Dogiri.dragTarget = null;
    Dogiri.commitGesture();
  },

  onLanePointerDown(e: PointerEvent) {
    const { nodes, state } = Dogiri;
    if (!nodes || !state?.duration) { return; }
    const target = e.target as HTMLElement;
    if (target.closest?.('.dogiri-caption-rm')) { return; }
    const time = Dogiri.timeAtPointer(e, nodes.captionLane, Dogiri.outputScale());
    const handle = target.closest?.('.dogiri-caption-handle') as HTMLElement | null;
    const block = target.closest?.('.dogiri-caption-block') as HTMLElement | null;
    if (handle && block) {
      Dogiri.gestureSnapshot = snapshot(state);
      Dogiri.laneDrag = { kind: 'cap-edge', id: +block.dataset.id!, edge: handle.dataset.edge as 'start' | 'end' };
    } else if (block) {
      const id = +block.dataset.id!;
      const caption = state.captions.find(c => c.id === id);
      if (!caption) { return; }
      Dogiri.gestureSnapshot = snapshot(state);
      Dogiri.laneDrag = { kind: 'cap-move', id, offset: time - caption.start, downX: e.clientX, moved: false };
    } else {
      Dogiri.laneDrag = { kind: 'range', anchor: time };
      Dogiri.pendingRange = null;
      Dogiri.renderCaptions();
    }
    nodes.captionLane.setPointerCapture(e.pointerId);
  },

  onLanePointerMove(e: PointerEvent) {
    const { nodes, state, laneDrag } = Dogiri;
    if (!nodes || !state || !laneDrag) { return; }
    const time = Dogiri.timeAtPointer(e, nodes.captionLane, Dogiri.outputScale());
    if (laneDrag.kind === 'range') {
      Dogiri.pendingRange = {
        start: Math.min(laneDrag.anchor, time),
        end: Math.max(laneDrag.anchor, time),
      };
      Dogiri.renderCaptions();
    } else if (laneDrag.kind === 'cap-edge') {
      moveCaptionEdge(state, laneDrag.id, laneDrag.edge, time);
      Dogiri.renderCaptions();
    } else {
      // Under 3px of travel is still a click (opens the editor), not a move.
      if (!laneDrag.moved && Math.abs(e.clientX - laneDrag.downX) <= 3) { return; }
      laneDrag.moved = true;
      moveCaption(state, laneDrag.id, time - laneDrag.offset);
      Dogiri.renderCaptions();
    }
  },

  onLanePointerUp() {
    const { state, laneDrag, pendingRange } = Dogiri;
    Dogiri.laneDrag = null;
    Dogiri.commitGesture();
    if ((laneDrag?.kind === 'cap-move' || laneDrag?.kind === 'cap-edge') && state) {
      Dogiri.selectCaption(laneDrag.id);
      return;
    }
    if (laneDrag?.kind !== 'range') { return; }
    Dogiri.pendingRange = null;
    if (!pendingRange || pendingRange.end - pendingRange.start < 0.15) {
      Dogiri.renderCaptions();
      return;
    }
    Dogiri.addCaptionOver(pendingRange);
  },

  yAtPointer(e: PointerEvent): number {
    const video = Dogiri.nodes?.video;
    if (!video) { return 0; }
    const rect = video.getBoundingClientRect();
    return rect.height ? ((e.clientY - rect.top) / rect.height) * 100 : 0;
  },

  onOverlayPointerDown(e: PointerEvent) {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    const child = (e.target as HTMLElement)?.closest?.('.dogiri-preview-caption') as HTMLElement | null;
    if (!child) { return; }
    const caption = state.captions.find(existing => existing.id === +child.dataset.id!);
    if (!caption) { return; }
    e.stopPropagation();
    Dogiri.selectCaption(caption.id);
    Dogiri.gestureSnapshot = snapshot(state);
    Dogiri.overlayDrag = { id: caption.id, grabOffset: Dogiri.yAtPointer(e) - caption.y };
    nodes.captionOverlay.setPointerCapture(e.pointerId);
  },

  onOverlayPointerMove(e: PointerEvent) {
    const { state, overlayDrag } = Dogiri;
    if (!state || !overlayDrag) { return; }
    setCaptionY(state, overlayDrag.id, Dogiri.yAtPointer(e) - overlayDrag.grabOffset);
  },

  onOverlayPointerUp() {
    Dogiri.overlayDrag = null;
    Dogiri.commitGesture();
    Dogiri.renderCaptionPane();
    Dogiri.renderOutput();
  },

  commitGesture() {
    const { state, gestureSnapshot } = Dogiri;
    Dogiri.gestureSnapshot = null;
    if (!state || !gestureSnapshot) { return; }
    commitHistory(Dogiri.history, gestureSnapshot, state);
  },

  autoCaptionRange(): { start: number, end: number } {
    const { nodes, state } = Dogiri;
    if (!nodes || !state?.duration) { return { start: 0, end: 0 }; }
    const total = outputLength(state);
    const length = Math.min(3, total);
    const start = Math.min(Dogiri.outputTime, Math.max(0, total - length));
    return { start, end: Math.min(total, start + length) };
  },

  selectedCaption(): DogiriCaption | null {
    return Dogiri.state?.captions.find(caption => caption.id === Dogiri.selectedCaptionId) || null;
  },

  selectCaption(id: number, focusText = false) {
    Dogiri.selectedCaptionId = id;
    Dogiri.renderCaptions();
    if (!id) { return; }
    Dogiri.showTab('captions');
    if (focusText && Dogiri.nodes) {
      Dogiri.nodes.captionText.focus();
      Dogiri.nodes.captionText.select();
    }
  },

  addCaptionAtPlayhead() {
    Dogiri.addCaptionOver(Dogiri.autoCaptionRange());
  },

  addCaptionOver(range: { start: number, end: number }) {
    const { state } = Dogiri;
    if (!state) { return; }
    const before = snapshot(state);
    const y = freeCaptionY(state, range.start, range.end, POSITION_PRESETS.bottom);
    const caption = addCaption(state, range.start, range.end, 'New caption', y, 'medium');
    if (!caption) {
      Dogiri.notify('info', 'No room for a caption here.', 3);
      return;
    }
    commitHistory(Dogiri.history, before, state);
    Dogiri.selectCaption(caption.id, true);
  },

  onCaptionTextInput() {
    const { nodes, state } = Dogiri;
    const caption = Dogiri.selectedCaption();
    if (!nodes || !state || !caption) { return; }
    if (!Dogiri.textSnapshot) { Dogiri.textSnapshot = snapshot(state); }
    if (updateCaption(state, caption.id, nodes.captionText.value, caption.size)) { Dogiri.renderCaptions(); }
  },

  commitCaptionText() {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    const caption = Dogiri.selectedCaption();
    const before = Dogiri.textSnapshot;
    Dogiri.textSnapshot = null;
    if (before) { commitHistory(Dogiri.history, before, state); }
    if (caption && !nodes.captionText.value.trim()) {
      nodes.captionText.value = caption.text;
      Dogiri.renderCaptions();
    }
  },

  onCaptionTimeCommit(edge: 'start' | 'end') {
    const { nodes, state } = Dogiri;
    const caption = Dogiri.selectedCaption();
    if (!nodes || !state || !caption) { return; }
    const input = edge === 'start' ? nodes.captionStart : nodes.captionEnd;
    const time = parseTime(input.value);
    const range = { start: caption.start, end: caption.end };
    if (time != null) { range[edge] = time; }
    if (time == null || range.end - range.start <= 0) {
      input.value = formatTime(caption[edge], true);
      return;
    }
    if (range.start === caption.start && range.end === caption.end) { return; }
    const before = snapshot(state);
    if (updateCaption(state, caption.id, caption.text, caption.size, range)) {
      commitHistory(Dogiri.history, before, state);
    }
    Dogiri.renderCaptions();
  },

  setSelectedCaptionPosition(position: CaptionPosition) {
    const { state } = Dogiri;
    const caption = Dogiri.selectedCaption();
    if (!state || !caption) { return; }
    const before = snapshot(state);
    setCaptionY(state, caption.id, POSITION_PRESETS[position]);
    commitHistory(Dogiri.history, before, state);
    Dogiri.renderCaptions();
  },

  setSelectedCaptionSize(size: CaptionSize) {
    const { state } = Dogiri;
    const caption = Dogiri.selectedCaption();
    if (!state || !caption || caption.size === size) { return; }
    const before = snapshot(state);
    updateCaption(state, caption.id, caption.text, size);
    commitHistory(Dogiri.history, before, state);
    Dogiri.renderCaptions();
  },

  deleteSelectedCaption() {
    const { state } = Dogiri;
    const caption = Dogiri.selectedCaption();
    if (!state || !caption) { return; }
    const before = snapshot(state);
    removeCaption(state, caption.id);
    commitHistory(Dogiri.history, before, state);
    Dogiri.selectCaption(0);
  },

  renderCaptionPane() {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    const captions = [...state.captions].sort((a, b) => a.start - b.start);
    nodes.captionEmpty.hidden = captions.length > 0;
    nodes.captionRows.textContent = '';
    for (const caption of captions) {
      const row = $.el('div', { className: `dogiri-clip-row${caption.id === Dogiri.selectedCaptionId ? ' selected' : ''}` });
      $.add(row, $.el('span', { className: 'dogiri-caption-row-text', textContent: caption.text }));
      $.add(row, $.el('span', { className: 'dogiri-clip-meta', textContent: formatTime(caption.start, true) }));
      $.on(row, 'click', () => {
        Dogiri.placePlayhead(caption.start);
        Dogiri.selectCaption(caption.id);
      });
      $.add(nodes.captionRows, row);
    }
    const caption = Dogiri.selectedCaption();
    if (!caption) { Dogiri.selectedCaptionId = 0; }
    nodes.captionFields.hidden = !caption;
    if (!caption) { return; }
    if (d.activeElement !== nodes.captionText) { nodes.captionText.value = caption.text; }
    if (d.activeElement !== nodes.captionStart) { nodes.captionStart.value = formatTime(caption.start, true); }
    if (d.activeElement !== nodes.captionEnd) { nodes.captionEnd.value = formatTime(caption.end, true); }
    const position = captionPositionOf(caption.y);
    for (const button of Array.from(nodes.captionPosSeg.children) as HTMLElement[]) {
      button.classList.toggle('dogiri-pressed', button.dataset.pos === position);
    }
    for (const button of Array.from(nodes.captionSizeSeg.children) as HTMLElement[]) {
      button.classList.toggle('dogiri-pressed', button.dataset.size === caption.size);
    }
  },

  renderCaptions() {
    const { nodes, state } = Dogiri;
    if (!nodes || !state) { return; }
    nodes.captionLane.textContent = '';
    const { levels, rows } = captionLaneLevels(state);
    nodes.captionLane.style.height = `${rows * 20 + 2}px`;
    for (const caption of state.captions) {
      const block = $.el('span', {
        className: `dogiri-caption-block${caption.id === Dogiri.selectedCaptionId ? ' selected' : ''}`,
        title: `${formatTime(caption.start)}-${formatTime(caption.end)} ${caption.text}`,
      });
      block.dataset.id = String(caption.id);
      block.dataset.hue = String(caption.id % 5);
      block.style.top = `${2 + (levels.get(caption.id) || 0) * 20}px`;
      block.textContent = caption.text;
      const startPct = Dogiri.outputFraction(caption.start) * 100;
      const endPct = Dogiri.outputFraction(caption.end) * 100;
      block.style.left = `${startPct}%`;
      block.style.width = `${Math.max(endPct - startPct, 1)}%`;
      const startHandle = $.el('span', { className: 'dogiri-caption-handle' });
      startHandle.dataset.edge = 'start';
      const endHandle = $.el('span', { className: 'dogiri-caption-handle' });
      endHandle.dataset.edge = 'end';
      const rm = $.el('a', { className: 'dogiri-caption-rm', textContent: '✕', title: 'Remove caption' }) as HTMLAnchorElement;
      rm.href = 'javascript:;';
      $.on(rm, 'pointerdown', (e: Event) => e.stopPropagation());
      $.on(rm, 'click', (e: Event) => {
        e.stopPropagation();
        const before = snapshot(state);
        removeCaption(state, caption.id);
        commitHistory(Dogiri.history, before, state);
        if (Dogiri.selectedCaptionId === caption.id) { Dogiri.selectedCaptionId = 0; }
        Dogiri.renderCaptions();
      });
      $.add(block, startHandle);
      $.add(block, endHandle);
      $.add(block, rm);
      $.add(nodes.captionLane, block);
    }
    if (Dogiri.pendingRange) {
      const ghost = $.el('span', { className: 'dogiri-caption-ghost' });
      const startPct = Dogiri.outputFraction(Dogiri.pendingRange.start) * 100;
      const endPct = Dogiri.outputFraction(Dogiri.pendingRange.end) * 100;
      ghost.style.left = `${startPct}%`;
      ghost.style.width = `${Math.max(endPct - startPct, 0.5)}%`;
      $.add(nodes.captionLane, ghost);
    }
    Dogiri.renderCaptionPane();
    Dogiri.renderOutput();
  },

  toggleStripAudio() {
    const { nodes, state } = Dogiri;
    if (!nodes || !state || !Dogiri.hasAudio) { return; }
    const before = snapshot(state);
    state.stripAudio = !state.stripAudio;
    commitHistory(Dogiri.history, before, state);
    nodes.video.muted = state.stripAudio;
    Dogiri.renderAudioSeg();
    Dogiri.renderOutput();
  },

  async confirmRender(text: string): Promise<boolean> {
    if (!Conf['Dogiri Oversize Render Warning']) { return true; }
    const ok = await Dogiri.askConfirm(text, 'Render anyway', { remember: true });
    if (ok && Dogiri.nodes?.confirmRemember.checked) {
      Conf['Dogiri Oversize Render Warning'] = false;
      $.set('Dogiri Oversize Render Warning', false);
    }
    return !!ok;
  },

  async process() {
    if (Dogiri.renderBusy || Dogiri.exportJob || Dogiri.confirmResolve) { return; }
    const { nodes, state, file } = Dogiri;
    if (!nodes || !state || !file) { return; }
    if (!(state.duration > 0)) {
      Dogiri.notify('warning', 'Nothing to process.', 4);
      return;
    }
    const quality = Dogiri.outputQuality;
    if (Dogiri.renderedFor(quality)) { return; }
    Dogiri.renderBusy = true;
    Dogiri.closePreview();
    try {
      const settings = Dogiri.settingsFor(quality);
      if (quality === 'fit' && settings && !settings.reachable) {
        const text = `Even at minimum quality the render is unlikely to fit under ${$.bytesToString(Dogiri.fitTargetBytes())}. Shorter clips${Dogiri.keepAudio() ? ' or stripping audio' : ''} would shrink it.`;
        if (!await Dogiri.confirmRender(text)) { return; }
      } else if (quality === 'fit' && settings) {
        const advice = fitAdvice(settings, nodes.video.videoHeight, Dogiri.keepAudio(), seconds => formatTime(seconds));
        if (advice?.level === 'poor' && !await Dogiri.confirmRender(advice.text)) { return; }
      } else {
        const estimate = Dogiri.estimateFor(quality);
        if (Dogiri.maxSize && estimate > Dogiri.maxSize) {
          const text = `Estimated size ${$.bytesToString(estimate)} is over the board limit of ${$.bytesToString(Dogiri.maxSize)}. The processed file may come in under or over it. Lower quality, Fit, or shorter clips would shrink it.`;
          if (!await Dogiri.confirmRender(text)) { return; }
        }
      }
      const first = await Dogiri.runRender(quality);
      if (first && shouldRetryFit(quality, first.size, Dogiri.fitTargetBytes(), 0)) {
        Dogiri.notify('info', `Came out at ${$.bytesToString(first.size)}, over the target; processing once more a bit smaller.`, 5);
        await Dogiri.runRender(quality);
      }
    } finally {
      Dogiri.renderBusy = false;
      Dogiri.setBusy(null);
      Dogiri.renderOutput();
    }
  },

  async sendProcessed(target: 'qr' | 'file') {
    if (Dogiri.renderBusy || Dogiri.exportJob || Dogiri.confirmResolve) { return; }
    const result = Dogiri.currentResult();
    if (!result || !Dogiri.nodes) { return; }
    Dogiri.closePreview();
    await Dogiri.deliverExport(result, target);
  },

  openPreview() {
    const n = Dogiri.nodes;
    const result = Dogiri.currentResult();
    if (!n || !result) { return; }
    n.video.pause();
    Dogiri.playingOutput = false;
    if (Dogiri.previewURL) { URL.revokeObjectURL(Dogiri.previewURL); }
    Dogiri.previewURL = URL.createObjectURL(result);
    n.resultVideo.src = Dogiri.previewURL;
    n.resultPlayer.hidden = false;
    n.resultVideo.play().catch(() => {});
  },

  closePreview() {
    const n = Dogiri.nodes;
    if (n) {
      n.resultVideo.pause();
      n.resultVideo.removeAttribute('src');
      n.resultVideo.load();
      n.resultPlayer.hidden = true;
    }
    if (Dogiri.previewURL) {
      URL.revokeObjectURL(Dogiri.previewURL);
      Dogiri.previewURL = '';
    }
  },

  async runRender(quality: RenderQuality): Promise<File | null> {
    const { nodes, state, file } = Dogiri;
    if (!nodes || !state || !file) { return null; }
    const rawEstimateAtStart = Dogiri.rawEstimateFor(quality);
    const fingerprintAtStart = Dogiri.fingerprint;
    const signatureAtStart = Dogiri.signatureFor(quality);
    nodes.video.pause();
    Dogiri.playingOutput = false;
    Dogiri.setBusy(0);
    const job = exportClips({
      file,
      regions: effectivePieces(state).map(piece => ({ start: piece.start, end: piece.end })),
      captions: state.captions.map(caption => ({
        start: caption.start, end: caption.end, text: caption.text, y: caption.y, size: caption.size,
      })),
      keepAudio: Dogiri.keepAudio(),
      quality,
      fitTargetBytes: Dogiri.fitTargetBytes(),
      fitCalibration: Dogiri.calibrationFactor(),
      sourceVideoBps: Dogiri.sourceBps(),
      onProgress: fraction => { if (Dogiri.exportJob === job) { Dogiri.setBusy(fraction); } },
    });
    Dogiri.exportJob = job;
    try {
      const { blob, durationOk } = await job.promise;
      const base = file.name.replace(/\.[^.]*$/, '') || 'dogiri';
      const exported = new File([blob], `${base}-dogiri.webm`, { type: 'video/webm' });
      if (rawEstimateAtStart > 0 && fingerprintAtStart) {
        Dogiri.recordSizeRatio(fingerprintAtStart, exported.size / rawEstimateAtStart);
      }
      Dogiri.lastExport = { file: exported, signature: signatureAtStart };
      if (!durationOk) {
        Dogiri.notify('warning', 'The rendered file reports no duration; the QR may reject it.', 6);
      }
      return exported;
    } catch (error: any) {
      if (error?.message === EXPORT_CANCELLED) {
        Dogiri.notify('info', 'Dōgiri render canceled.', 3);
      } else {
        console.error(error);
        Dogiri.notify('warning', `Dōgiri render failed: ${error?.message || error}`, 6);
      }
      return null;
    } finally {
      if (Dogiri.exportJob === job) { Dogiri.exportJob = null; }
    }
  },

  async deliverExport(exported: File, target: 'qr' | 'file') {
    if (target === 'file') {
      const url = URL.createObjectURL(exported);
      const link = $.el('a', { href: url, download: exported.name }) as HTMLAnchorElement;
      $.add(d.body, link);
      link.click();
      $.rm(link);
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      Dogiri.notify('success', `Dōgiri saved ${exported.name} (${$.bytesToString(exported.size)}) to file.`, 5);
      return;
    }
    if (Dogiri.maxSize && exported.size > Dogiri.maxSize) {
      const attach = await Dogiri.askConfirm(
        `The rendered file is ${$.bytesToString(exported.size)}, over the board limit of ${$.bytesToString(Dogiri.maxSize)}.`,
        'Attach anyway',
      );
      if (!attach) { return; }
    }
    const deliver = Dogiri.onExportDone;
    const keepOriginal = Dogiri.fileSwapped;
    Dogiri.close();
    deliver?.(exported, keepOriginal);
  },
};

export default Dogiri;
