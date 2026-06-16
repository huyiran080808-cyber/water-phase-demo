import {
  Bold,
  Highlighter,
  List,
  ListOrdered,
  Mic2,
  Redo2,
  Type,
  Underline,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

type DemoPhase =
  | 'writing'
  | 'scrolled'
  | 'waterPointer'
  | 'selected'
  | 'listening'
  | 'processing'
  | 'completed'
  | 'mergeGesture'
  | 'mergePrompt'
  | 'mergeProcessing'
  | 'mergeCompleted';

type Point = {
  x: number;
  y: number;
};

type MotionRect = {
  x: number;
  y: number;
  width: number;
  height: number;
} | null;

type SpeechRecognitionResult = {
  isFinal: boolean;
  0: {
    transcript: string;
  };
};

type SpeechRecognitionEvent = {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResult;
  };
};

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type AIWaterCursor = {
  moveTo?: (x: number, y: number) => void;
  show?: (point?: Point) => void;
  hide?: () => void;
  destroy?: () => void;
};

type AIWaterTrigger = {
  dismiss?: () => void;
  destroy?: () => void;
};

type AIWaterCommandChip = {
  show?: (point?: Point, text?: string) => void;
  moveTo?: (x: number, y: number) => void;
  setText?: (text: string) => void;
  hide?: () => void;
  destroy?: () => void;
};

type AIWaterVoiceBubble = {
  startListening?: (point?: Point) => void;
  stopListening?: () => void;
  setTranscript?: (text: string) => void;
  show?: (point?: Point, text?: string) => void;
  hide?: () => void;
  destroy?: () => void;
};

type AIWaterMotionEffect = {
  show?: (payload?: unknown) => void;
  update?: (payload?: unknown) => void;
  hide?: () => void;
  destroy?: () => void;
};

type AIWaterWaterRippleLayer = {
  play?: () => void;
  start?: () => void;
  stop?: () => void;
  setScale?: (scale: number) => AIWaterWaterRippleLayer;
  destroy?: () => void;
};

type AIWaterEdgeGlowLayer = {
  start?: () => void;
  stop?: () => void;
  setOptions?: (options?: Record<string, unknown>) => AIWaterEdgeGlowLayer;
  destroy?: () => void;
};

type AIWaterTableSwipeMerge = {
  clear?: () => AIWaterTableSwipeMerge;
  destroy?: () => void;
};

type AIWaterRuntime = {
  createCursor?: (options?: Record<string, unknown>) => AIWaterCursor;
  createCursorTrigger?: (options?: Record<string, unknown>) => AIWaterTrigger;
  createCommandChip?: (options?: Record<string, unknown>) => AIWaterCommandChip;
  createVoiceInputBubble?: (options?: Record<string, unknown>) => AIWaterVoiceBubble;
  createWaterRippleLayer?: (options?: Record<string, unknown>) => AIWaterWaterRippleLayer;
  createEdgeGlowLayer?: (options?: Record<string, unknown>) => AIWaterEdgeGlowLayer;
  createSelectionRipple?: (options?: Record<string, unknown>) => AIWaterMotionEffect;
  createTextTransformLoader?: (options?: Record<string, unknown>) => AIWaterMotionEffect;
  createMergeGesture?: (options?: Record<string, unknown>) => AIWaterMotionEffect;
  createTableMergeLoader?: (options?: Record<string, unknown>) => AIWaterMotionEffect;
  createTableSwipeMerge?: (options?: Record<string, unknown>) => AIWaterTableSwipeMerge;
};

declare global {
  interface Window {
    AIWater?: AIWaterRuntime;
    __aiWaterRemoteLoadPromise?: Promise<AIWaterRuntime | null>;
    __waterPhaseMotionData?: {
      motionPhase: DemoPhase;
      cursorPosition: Point;
      selectionRect: MotionRect;
      targetTextRect: MotionRect;
    };
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  }
}

const phaseOrder: DemoPhase[] = [
  'writing',
  'scrolled',
  'waterPointer',
  'selected',
  'listening',
  'processing',
  'completed',
  'mergeGesture',
  'mergePrompt',
  'mergeProcessing',
  'mergeCompleted',
];

const mergeStartPhases: DemoPhase[] = ['waterPointer', 'selected', 'completed'];

const originalResult =
  '实验结束时，高频组和适度组差距比想象中大很多，尤其是留存率这块。';

const demoVoiceCommand = '结果加点数据';
const useBrowserSpeechRecognition = false;
const remoteAIWaterBase =
  'https://raw.githubusercontent.com/Pingo-od/ai-water-interactions/main/ai-water-interactions';
const remoteAIWaterScriptUrl = `${remoteAIWaterBase}/dist/ai-water-interactions.js`;
const remoteAIWaterCssUrl = `${remoteAIWaterBase}/dist/ai-water-interactions.css`;
const remoteAIWaterCursorAssetUrl = `${remoteAIWaterBase}/assets/ai-cursor.svg`;
const remoteAIWaterCommandChipAssetUrl = `${remoteAIWaterBase}/assets/ai-cursor-command-chip.svg`;
const remoteAIWaterEdgeGlowAssetUrl = `${remoteAIWaterBase}/assets/edge-glow-pad-edge-only.png`;

const revisedResult =
  '实验结束时，三组学生在各核心指标上呈现出显著分化（F=14.37，p<0.001）。适度使用组在课程掌握度（92%）与知识留存率（84%）上均优于其余两组，表明高强度 AI 使用对深层记忆编码存在抑制效应。';

const discussion =
  '高频使用组的课程掌握度（72%）与对照组（70%）相差无几，但知识留存率（52%）却低于对照组（68%）整整 16 个百分点，且批判性思维得分在实验周期内下降了 10 分。这表明 AI 工具带来的学习收益更多是短期的、表面的，并未促成深层的知识内化。这与认知科学中的“生成效应”（Generation Effect）高度吻合——Slamecka 与 Graf（1978）的实验表明，主动生成答案的学习者在长期记忆测试中表现显著优于被动接受信息者。';

const tableRows = [
  ['高频', '使用组', '72%', '52%', '-10 分'],
  ['适度', '使用组', '92%', '84%', '+9 分'],
  ['-', '对照组', '70%', '68%', '+1 分'],
];

const mergedTableRows = [
  ['高频使用组  每日 >2h', '72%', '52%', '-10 分'],
  ['适度使用组  每日 0.5–2h', '92%', '84%', '+9 分'],
  ['对照组  不使用 AI', '70%', '68%', '+1 分'],
];

function getRect(node: HTMLElement | null): MotionRect {
  if (!node) return null;
  const rect = node.getBoundingClientRect();
  return {
    x: Math.round(rect.x),
    y: Math.round(rect.y),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
  };
}

function isWaterPhase(phase: DemoPhase) {
  return phase !== 'writing' && phase !== 'scrolled';
}

function isAfterTextRewrite(phase: DemoPhase) {
  return (
    phase === 'completed' ||
    phase === 'mergeGesture' ||
    phase === 'mergePrompt' ||
    phase === 'mergeProcessing' ||
    phase === 'mergeCompleted'
  );
}

function getPathLength(points: Point[]) {
  return points.reduce((length, point, index) => {
    if (index === 0) return length;
    const previous = points[index - 1];
    return length + Math.hypot(point.x - previous.x, point.y - previous.y);
  }, 0);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function safeCall(fn: (() => void) | undefined) {
  try {
    fn?.();
  } catch (error) {
    console.warn('[AIWater] Remote motion call failed', error);
  }
}

function loadRemoteAIWater() {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.AIWater) return Promise.resolve(window.AIWater);
  if (window.__aiWaterRemoteLoadPromise) return window.__aiWaterRemoteLoadPromise;

  window.__aiWaterRemoteLoadPromise = (async () => {
    const cacheKey = Date.now();
    try {
      const [cssResult, jsResponse] = await Promise.all([
        fetch(`${remoteAIWaterCssUrl}?t=${cacheKey}`, { cache: 'no-store' }).catch((error) => {
          console.warn('[AIWater] Remote CSS unavailable, using local fallback styles', error);
          return null;
        }),
        fetch(`${remoteAIWaterScriptUrl}?t=${cacheKey}`, { cache: 'no-store' }),
      ]);

      if (!jsResponse.ok) {
        throw new Error(`Remote AIWater script load failed: js ${jsResponse.status}`);
      }

      if (cssResult?.ok) {
        const cssText = await cssResult.text();
        const style = document.createElement('style');
        style.dataset.aiWaterRemote = 'true';
        style.textContent = cssText;
        document.head.append(style);
      }

      const jsText = await jsResponse.text();

      const script = document.createElement('script');
      const scriptUrl = URL.createObjectURL(new Blob([jsText], { type: 'text/javascript' }));
      script.src = scriptUrl;
      document.head.append(script);
      await new Promise<void>((resolve, reject) => {
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Remote AIWater script execution failed'));
      });
      URL.revokeObjectURL(scriptUrl);

      return window.AIWater ?? null;
    } catch (error) {
      console.warn('[AIWater] Falling back to local CSS motion', error);
      return null;
    }
  })();

  return window.__aiWaterRemoteLoadPromise;
}

function useRemoteAIWater({
  phase,
  cursorPosition,
  voiceTranscript,
  voiceStatus,
  mergeCommandText,
  selectionRect,
  targetTextRect,
  tableRect,
  tableElement,
  mergePath,
  setGuidedPhase,
  setCursorPosition,
}: {
  phase: DemoPhase;
  cursorPosition: Point;
  voiceTranscript: string;
  voiceStatus: 'idle' | 'listening' | 'unsupported' | 'error';
  mergeCommandText: string;
  selectionRect: MotionRect;
  targetTextRect: MotionRect;
  tableRect: MotionRect;
  tableElement: HTMLDivElement | null;
  mergePath: Point[];
  setGuidedPhase: (phase: DemoPhase) => void;
  setCursorPosition: React.Dispatch<React.SetStateAction<Point>>;
}) {
  const [runtime, setRuntime] = useState<AIWaterRuntime | null>(null);
  const cursorRef = useRef<AIWaterCursor | null>(null);
  const triggerRef = useRef<AIWaterTrigger | null>(null);
  const commandChipRef = useRef<AIWaterCommandChip | null>(null);
  const voiceBubbleRef = useRef<AIWaterVoiceBubble | null>(null);
  const wakeRippleRef = useRef<AIWaterWaterRippleLayer | null>(null);
  const edgeGlowRef = useRef<AIWaterEdgeGlowLayer | null>(null);
  const tableSwipeRef = useRef<AIWaterTableSwipeMerge | null>(null);
  const futureEffectsRef = useRef<Record<string, AIWaterMotionEffect | null>>({});
  const phaseRef = useRef(phase);
  const previousPhaseRef = useRef(phase);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    let cancelled = false;
    loadRemoteAIWater().then((nextRuntime) => {
      if (!cancelled) setRuntime(nextRuntime);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!runtime) return undefined;

    if (!cursorRef.current && typeof runtime.createCursor === 'function') {
      cursorRef.current = runtime.createCursor({
        assetUrl: remoteAIWaterCursorAssetUrl,
        width: 133,
        height: 131,
        hotspotX: 50,
        hotspotY: 37,
      });
    }

    if (!commandChipRef.current && typeof runtime.createCommandChip === 'function') {
      commandChipRef.current = runtime.createCommandChip({
        assetUrl: remoteAIWaterCommandChipAssetUrl,
        text: '说出任何你想问的...',
        width: 365,
        height: 198,
        offsetX: -28,
        offsetY: -70,
      });
    }

    if (!voiceBubbleRef.current && typeof runtime.createVoiceInputBubble === 'function') {
      voiceBubbleRef.current = runtime.createVoiceInputBubble({
        text: '正在聆听...',
        listeningText: '正在聆听...',
        unsupportedText: '浏览器不支持语音识别',
        cursorAssetUrl: remoteAIWaterCursorAssetUrl,
        lang: 'zh-CN',
      });
    }

    if (!wakeRippleRef.current && typeof runtime.createWaterRippleLayer === 'function') {
      wakeRippleRef.current = runtime.createWaterRippleLayer({
        fullScreen: true,
        autoPlay: false,
        loop: false,
        duration: 2600,
        renderScale: 0.68,
        maxRenderPixels: 180000,
        maxDpr: 1.25,
        sourceX: 0.5,
        sourceY: 1.05,
        ringCount: 3,
        scale: 0.5,
      });
    }

    if (!edgeGlowRef.current && typeof runtime.createEdgeGlowLayer === 'function') {
      edgeGlowRef.current = runtime.createEdgeGlowLayer({
        fullScreen: true,
        autoPlay: false,
        assetUrl: remoteAIWaterEdgeGlowAssetUrl,
      });
    }

    return () => {
      safeCall(() => cursorRef.current?.destroy?.());
      safeCall(() => commandChipRef.current?.destroy?.());
      safeCall(() => voiceBubbleRef.current?.destroy?.());
      safeCall(() => wakeRippleRef.current?.destroy?.());
      safeCall(() => edgeGlowRef.current?.destroy?.());
      safeCall(() => tableSwipeRef.current?.destroy?.());
      Object.values(futureEffectsRef.current).forEach((effect) => safeCall(() => effect?.destroy?.()));
      cursorRef.current = null;
      commandChipRef.current = null;
      voiceBubbleRef.current = null;
      wakeRippleRef.current = null;
      edgeGlowRef.current = null;
      tableSwipeRef.current = null;
      futureEffectsRef.current = {};
    };
  }, [runtime]);

  useEffect(() => {
    if (!runtime || triggerRef.current || typeof runtime.createCursorTrigger !== 'function') {
      return undefined;
    }

    triggerRef.current = runtime.createCursorTrigger({
      autoHide: false,
      shakeThreshold: 2,
      shakeWindow: 1100,
      minShakeDistance: 8,
      minShakeSpeed: 80,
      horizontalDominance: 1.05,
      cursor: cursorRef.current ?? undefined,
      cursorOptions: {
        assetUrl: remoteAIWaterCursorAssetUrl,
        width: 133,
        height: 131,
        hotspotX: 50,
        hotspotY: 37,
      },
      onActivate: ({ point }: { point?: Point }) => {
        if (phaseRef.current === 'writing' || phaseRef.current === 'scrolled') {
          setGuidedPhase('waterPointer');
          if (point) cursorRef.current?.moveTo?.(point.x, point.y);
        }
      },
    });

    return () => {
      safeCall(() => triggerRef.current?.destroy?.());
      triggerRef.current = null;
    };
  }, [runtime, setGuidedPhase]);

  useEffect(() => {
    if (!runtime || !tableElement || tableSwipeRef.current || typeof runtime.createTableSwipeMerge !== 'function') {
      return undefined;
    }

    tableSwipeRef.current = runtime.createTableSwipeMerge({
      target: tableElement,
      cursorAssetUrl: remoteAIWaterCursorAssetUrl,
      finishDelay: 900,
      clearTrailDelay: 900,
      onSelect: (payload?: { rect?: { left: number; top: number; width: number; height: number } }) => {
        if (!mergeStartPhases.includes(phaseRef.current) && phaseRef.current !== 'mergeGesture') {
          tableSwipeRef.current?.clear?.();
          return;
        }

        if (phaseRef.current !== 'mergeGesture') {
          setGuidedPhase('mergeGesture');
        }

        const rect = payload?.rect;
        if (rect) {
          setCursorPosition({
            x: rect.left + rect.width + 22,
            y: rect.top + rect.height + 22,
          });
        }
      },
      onMerge: (payload?: { rect?: { left: number; top: number; width: number; height: number } }) => {
        if (!mergeStartPhases.includes(phaseRef.current) && phaseRef.current !== 'mergeGesture') {
          tableSwipeRef.current?.clear?.();
          return;
        }

        const rect = payload?.rect;
        if (rect) {
          setCursorPosition({
            x: rect.left + rect.width + 30,
            y: rect.top + rect.height + 26,
          });
        }

        setGuidedPhase('mergePrompt');
      },
    });

    return () => {
      safeCall(() => tableSwipeRef.current?.destroy?.());
      tableSwipeRef.current = null;
    };
  }, [runtime, setCursorPosition, setGuidedPhase, tableElement]);

  useEffect(() => {
    if (!runtime) return;
    const previousPhase = previousPhaseRef.current;
    previousPhaseRef.current = phase;

    if (phase === 'mergeProcessing' || phase === 'mergeCompleted') {
      safeCall(() => tableSwipeRef.current?.clear?.());
    }

    if (
      phase === 'waterPointer' &&
      (previousPhase === 'writing' || previousPhase === 'scrolled')
    ) {
      safeCall(() => wakeRippleRef.current?.play?.());
    }

    if (isWaterPhase(phase)) {
      safeCall(() => edgeGlowRef.current?.start?.());
    } else {
      safeCall(() => edgeGlowRef.current?.stop?.());
    }

    const cursor = cursorRef.current;
    const chip = commandChipRef.current;
    const voice = voiceBubbleRef.current;
    const hasTableSwipeMerge = typeof runtime.createTableSwipeMerge === 'function';
    const shouldShowCursor =
      phase === 'waterPointer' ||
      phase === 'selected' ||
      phase === 'processing' ||
      phase === 'completed' ||
      phase === 'mergeGesture' ||
      phase === 'mergePrompt' ||
      phase === 'mergeProcessing' ||
      phase === 'mergeCompleted';
    const shouldShowVoice = phase === 'listening';
    const chipText = phase === 'mergePrompt' ? mergeCommandText || ' ' : '说出任何你想问的...';
    const shouldShowChip = phase === 'waterPointer' || phase === 'selected';
    const shouldShowStandaloneCursor = shouldShowCursor && !shouldShowChip && !(hasTableSwipeMerge && phase === 'mergeGesture');

    safeCall(() => cursor?.moveTo?.(cursorPosition.x, cursorPosition.y));

    if (shouldShowVoice) {
      safeCall(() => cursor?.hide?.());
      safeCall(() => chip?.hide?.());
      safeCall(() => voice?.show?.(cursorPosition, voiceTranscript || (voiceStatus === 'unsupported' ? '浏览器不支持语音识别' : '正在聆听...')));
      return;
    }

    safeCall(() => voice?.hide?.());
    if (shouldShowStandaloneCursor) {
      safeCall(() => cursor?.show?.(cursorPosition));
    } else {
      safeCall(() => cursor?.hide?.());
    }

    if (shouldShowChip) {
      safeCall(() => chip?.show?.(cursorPosition, chipText));
    } else {
      safeCall(() => chip?.hide?.());
    }
  }, [cursorPosition, mergeCommandText, phase, runtime, voiceStatus, voiceTranscript]);

  useEffect(() => {
    if (!runtime) return;
    const voice = voiceBubbleRef.current;
    if (phase !== 'listening') return;
    safeCall(() => voice?.setTranscript?.(voiceTranscript || (voiceStatus === 'unsupported' ? '浏览器不支持语音识别' : '正在聆听...')));
  }, [phase, runtime, voiceStatus, voiceTranscript]);

  useEffect(() => {
    if (!runtime) return;
    const getEffect = (key: string, factoryName: keyof AIWaterRuntime) => {
      if (futureEffectsRef.current[key]) return futureEffectsRef.current[key];
      const factory = runtime[factoryName];
      if (typeof factory !== 'function') return null;
      const effect = (factory as (options?: Record<string, unknown>) => AIWaterMotionEffect)({});
      futureEffectsRef.current[key] = effect;
      return effect;
    };

    const selectionEffect = getEffect('selectionRipple', 'createSelectionRipple');
    const selectionPayload = { phase, selectionRect, targetTextRect };
    if (selectionEffect && (phase === 'selected' || phase === 'listening' || phase === 'processing')) {
      safeCall(() => selectionEffect.show?.(selectionPayload));
      safeCall(() => selectionEffect.update?.(selectionPayload));
    } else {
      safeCall(() => selectionEffect?.hide?.());
    }

    const textLoader = getEffect('textTransformLoader', 'createTextTransformLoader');
    if (textLoader && phase === 'processing') {
      safeCall(() => textLoader.show?.({ phase, targetTextRect }));
      safeCall(() => textLoader.update?.({ phase, targetTextRect }));
    } else {
      safeCall(() => textLoader?.hide?.());
    }

    const mergeGesture = getEffect('mergeGesture', 'createMergeGesture');
    if (mergeGesture && (phase === 'mergeGesture' || phase === 'mergePrompt')) {
      safeCall(() => mergeGesture.show?.({ phase, path: mergePath, tableRect }));
      safeCall(() => mergeGesture.update?.({ phase, path: mergePath, tableRect }));
    } else {
      safeCall(() => mergeGesture?.hide?.());
    }

    const tableMergeLoader = getEffect('tableMergeLoader', 'createTableMergeLoader');
    if (tableMergeLoader && phase === 'mergeProcessing') {
      safeCall(() => tableMergeLoader.show?.({ phase, tableRect }));
      safeCall(() => tableMergeLoader.update?.({ phase, tableRect }));
    } else {
      safeCall(() => tableMergeLoader?.hide?.());
    }
  }, [mergePath, phase, runtime, selectionRect, tableRect, targetTextRect]);

  return {
    isAvailable: Boolean(runtime),
    hasSelectionRipple: typeof runtime?.createSelectionRipple === 'function',
    hasTextTransformLoader: typeof runtime?.createTextTransformLoader === 'function',
    hasMergeGesture: typeof runtime?.createMergeGesture === 'function',
    hasTableMergeLoader: typeof runtime?.createTableMergeLoader === 'function',
    hasTableSwipeMerge: typeof runtime?.createTableSwipeMerge === 'function',
    hasEdgeGlow: typeof runtime?.createEdgeGlowLayer === 'function',
  };
}

export function App() {
  const [phase, setPhase] = useState<DemoPhase>('writing');
  const [cursorPosition, setCursorPosition] = useState<Point>({ x: 1196, y: 648 });
  const [isDraggingTarget, setIsDraggingTarget] = useState(false);
  const [isTargetDragPreview, setIsTargetDragPreview] = useState(false);
  const [isDrawingMerge, setIsDrawingMerge] = useState(false);
  const [mergePath, setMergePath] = useState<Point[]>([]);
  const [paperScroll, setPaperScroll] = useState(0);
  const [hasRewriteCompleted, setHasRewriteCompleted] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceStatus, setVoiceStatus] = useState<'idle' | 'listening' | 'unsupported' | 'error'>('idle');
  const [mergeCommandText, setMergeCommandText] = useState('');
  const targetTextRef = useRef<HTMLSpanElement>(null);
  const targetLineRef = useRef<HTMLParagraphElement>(null);
  const selectionRef = useRef<HTMLSpanElement>(null);
  const tableWrapRef = useRef<HTMLDivElement>(null);
  const targetDragStart = useRef<Point | null>(null);
  const targetDragActive = useRef(false);
  const moveTrail = useRef<
    Array<{ x: number; y: number; t: number; axis: 'x' | 'y'; direction: number; distance: number }>
  >([]);
  const holdTimer = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = useRef('');
  const typewriterTimers = useRef<number[]>([]);
  const mergeTypewriterTimers = useRef<number[]>([]);

  const targetText = hasRewriteCompleted || isAfterTextRewrite(phase) ? revisedResult : originalResult;
  const hasSelection =
    phase === 'selected' ||
    phase === 'listening' ||
    phase === 'processing';
  const isMergeTable = phase === 'mergeCompleted';

  const setGuidedPhase = useCallback((nextPhase: DemoPhase) => {
    setPhase(nextPhase);
    setHasRewriteCompleted(isAfterTextRewrite(nextPhase));
    if (nextPhase !== 'selected') {
      setIsDraggingTarget(false);
      setIsTargetDragPreview(false);
      targetDragActive.current = false;
    }
  }, []);

  const setPhaseByIndex = useCallback(
    (index: number) => {
      const nextPhase = phaseOrder[index];
      if (nextPhase) setGuidedPhase(nextPhase);
    },
    [setGuidedPhase],
  );

  const selectionRect = getRect(selectionRef.current);
  const targetTextRect = getRect(targetTextRef.current);
  const tableRect = getRect(tableWrapRef.current);
  const remoteAIWater = useRemoteAIWater({
    phase,
    cursorPosition,
    voiceTranscript,
    voiceStatus,
    mergeCommandText,
    selectionRect,
    targetTextRect,
    tableRect,
    tableElement: tableWrapRef.current,
    mergePath,
    setGuidedPhase,
    setCursorPosition,
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const index = Number(event.key) - 1;
      if (index >= 0 && index < phaseOrder.length) {
        setPhaseByIndex(index);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setPhaseByIndex]);

  useEffect(() => {
    if (phase === 'processing') {
      const timer = window.setTimeout(() => setGuidedPhase('completed'), 1900);
      return () => window.clearTimeout(timer);
    }

    if (phase === 'mergeProcessing') {
      const timer = window.setTimeout(() => {
        setMergePath([]);
        setGuidedPhase('mergeCompleted');
      }, 2000);
      return () => window.clearTimeout(timer);
    }

    return undefined;
  }, [phase, setGuidedPhase]);

  useEffect(() => {
    mergeTypewriterTimers.current.forEach((timer) => window.clearTimeout(timer));
    mergeTypewriterTimers.current = [];

    if (phase !== 'mergePrompt') {
      setMergeCommandText('');
      return undefined;
    }

    const command = '合并单元格';
    setMergeCommandText('');

    const startTimer = window.setTimeout(() => {
      [...command].forEach((character, index) => {
        const characterTimer = window.setTimeout(() => {
          setMergeCommandText(command.slice(0, index + 1));
        }, index * 90);
        mergeTypewriterTimers.current.push(characterTimer);
      });

      const finishTimer = window.setTimeout(
        () => setGuidedPhase('mergeProcessing'),
        command.length * 90 + 520,
      );
      mergeTypewriterTimers.current.push(finishTimer);
    }, 130);

    mergeTypewriterTimers.current.push(startTimer);

    return () => {
      mergeTypewriterTimers.current.forEach((timer) => window.clearTimeout(timer));
      mergeTypewriterTimers.current = [];
    };
  }, [phase, setGuidedPhase]);

  useEffect(() => {
    if (
      phase !== 'mergeGesture' ||
      !isDrawingMerge ||
      mergePath.length < 4 ||
      getPathLength(mergePath) < 70
    ) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      setIsDrawingMerge(false);
      setGuidedPhase('mergePrompt');
    }, 320);

    return () => window.clearTimeout(timer);
  }, [isDrawingMerge, mergePath, phase, setGuidedPhase]);

  useEffect(() => {
    if (phase !== 'selected') return undefined;

    const timer = window.setTimeout(() => setGuidedPhase('listening'), 650);
    return () => window.clearTimeout(timer);
  }, [phase, setGuidedPhase]);

  useEffect(() => {
    if (phase !== 'listening') {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      typewriterTimers.current.forEach((timer) => window.clearTimeout(timer));
      typewriterTimers.current = [];
      if (phase !== 'processing') {
        setVoiceStatus('idle');
      }
      return undefined;
    }

    transcriptRef.current = '';
    setVoiceTranscript('');
    setVoiceStatus('listening');

    const playRecognizedCommand = (command: string) => {
      typewriterTimers.current.forEach((timer) => window.clearTimeout(timer));
      typewriterTimers.current = [];
      transcriptRef.current = command;
      setVoiceTranscript('');

      const startTimer = window.setTimeout(() => {
        [...command].forEach((character, index) => {
          const characterTimer = window.setTimeout(() => {
            setVoiceTranscript(command.slice(0, index + 1));
          }, index * 55);
          typewriterTimers.current.push(characterTimer);
        });

        const finishTimer = window.setTimeout(
          () => setGuidedPhase('processing'),
          command.length * 55 + 760,
        );
        typewriterTimers.current.push(finishTimer);
      }, 360);

      typewriterTimers.current.push(startTimer);
    };

    const fallbackTimer = window.setTimeout(() => playRecognizedCommand(demoVoiceCommand), 2000);
    typewriterTimers.current.push(fallbackTimer);

    if (!useBrowserSpeechRecognition) {
      return () => {
        typewriterTimers.current.forEach((timer) => window.clearTimeout(timer));
        typewriterTimers.current = [];
      };
    }

    const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!Recognition) {
      setVoiceStatus('unsupported');
      return () => {
        typewriterTimers.current.forEach((timer) => window.clearTimeout(timer));
        typewriterTimers.current = [];
      };
    }

    const recognition = new Recognition();
    recognitionRef.current = recognition;
    recognition.lang = 'zh-CN';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let transcript = '';
      let hasFinalResult = false;

      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        transcript += result[0].transcript;
        hasFinalResult = hasFinalResult || result.isFinal;
      }

      const normalizedTranscript = transcript.trim();
      if (!normalizedTranscript) return;

      transcriptRef.current = normalizedTranscript;
      if (hasFinalResult || normalizedTranscript.length >= 4) {
        const command = normalizedTranscript.includes('结果')
          ? demoVoiceCommand
          : normalizedTranscript;
        playRecognizedCommand(command);
      }
    };

    recognition.onerror = () => {
      setVoiceStatus('error');
      if (!transcriptRef.current) {
        playRecognizedCommand(demoVoiceCommand);
      }
    };

    recognition.onend = () => {
      if (phase === 'listening' && transcriptRef.current) {
        playRecognizedCommand(transcriptRef.current);
      }
    };

    try {
      recognition.start();
    } catch {
      setVoiceStatus('error');
      playRecognizedCommand(demoVoiceCommand);
    }

    return () => {
      typewriterTimers.current.forEach((timer) => window.clearTimeout(timer));
      typewriterTimers.current = [];
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.stop();
    };
  }, [phase, setGuidedPhase]);

  useEffect(() => {
    const motionData = {
      motionPhase: phase,
      cursorPosition,
      selectionRect: getRect(selectionRef.current),
      targetTextRect: getRect(targetTextRef.current),
    };

    window.__waterPhaseMotionData = motionData;
    document.body.dataset.motionPhase = phase;
    document.body.dataset.cursorPosition = `${cursorPosition.x},${cursorPosition.y}`;
    document.body.dataset.selectionRect = JSON.stringify(motionData.selectionRect);
    document.body.dataset.targetTextRect = JSON.stringify(motionData.targetTextRect);
    window.dispatchEvent(new CustomEvent('water-phase-motion', { detail: motionData }));
  }, [phase, cursorPosition, targetText]);

  const handleWheel = useCallback(
    (event: React.WheelEvent) => {
      if (Math.abs(event.deltaY) < 8) return;
      if (phase === 'writing') {
        setPaperScroll(0);
        setGuidedPhase('scrolled');
        return;
      }

      if (phase !== 'processing' && !isDrawingMerge) {
        setPaperScroll((currentScroll) => clamp(currentScroll + event.deltaY, 0, 260));
      }
    },
    [isDrawingMerge, phase, setGuidedPhase],
  );

  useEffect(() => {
    const handleNativeWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) < 8) return;
      if (phase === 'writing') {
        setPaperScroll(0);
        setGuidedPhase('scrolled');
      }
    };

    window.addEventListener('wheel', handleNativeWheel, { passive: true });
    return () => window.removeEventListener('wheel', handleNativeWheel);
  }, [phase, setGuidedPhase]);

  const processCursorMove = useCallback(
    (nextPoint: Point) => {
      setCursorPosition(nextPoint);

      if (remoteAIWater.isAvailable) return;
      if (hasRewriteCompleted || (phase !== 'writing' && phase !== 'scrolled')) return;

      const now = performance.now();
      const previous = moveTrail.current[moveTrail.current.length - 1];
      const deltaX = previous ? nextPoint.x - previous.x : 0;
      const deltaY = previous ? nextPoint.y - previous.y : 0;
      const absX = Math.abs(deltaX);
      const absY = Math.abs(deltaY);
      const distance = Math.hypot(deltaX, deltaY);

      if (!previous) {
        moveTrail.current = [{ ...nextPoint, t: now, axis: 'x', direction: 1, distance: 0 }];
        return;
      }

      if (distance < 3) return;

      const axis = absX >= absY ? 'x' : 'y';
      const direction = Math.sign(axis === 'x' ? deltaX : deltaY) || 1;
      if (axis !== 'x' || absX < 6 || absX < absY * 1.05) return;

      moveTrail.current = [
        ...moveTrail.current.filter((point) => now - point.t < 1400),
        { ...nextPoint, t: now, axis, direction, distance },
      ];

      const turns = moveTrail.current.reduce((count, point, index, trail) => {
        if (index === 0) return count;
        const previousPoint = trail[index - 1];
        return point.axis === previousPoint.axis && point.direction !== previousPoint.direction
          ? count + 1
          : count;
      }, 0);
      const horizontalDistance = moveTrail.current.reduce((sum, point, index, trail) => {
        if (index === 0) return sum;
        return sum + Math.abs(point.x - trail[index - 1].x);
      }, 0);
      const xValues = moveTrail.current.map((point) => point.x);
      const xSpan = Math.max(...xValues) - Math.min(...xValues);

      if (turns >= 2 && horizontalDistance >= 90 && xSpan >= 36) {
        setGuidedPhase('waterPointer');
        moveTrail.current = [];
      }
    },
    [remoteAIWater.isAvailable, hasRewriteCompleted, phase, setGuidedPhase],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent) => {
      processCursorMove({ x: event.clientX, y: event.clientY });
    },
    [processCursorMove],
  );

  const handleMouseMove = useCallback(
    (event: React.MouseEvent) => {
      processCursorMove({ x: event.clientX, y: event.clientY });
    },
    [processCursorMove],
  );

  useEffect(() => {
    const handleNativeMouseMove = (event: MouseEvent) => {
      processCursorMove({ x: event.clientX, y: event.clientY });
    };

    window.addEventListener('mousemove', handleNativeMouseMove);
    return () => window.removeEventListener('mousemove', handleNativeMouseMove);
  }, [processCursorMove]);

  const beginTargetDrag = useCallback(
    (point: Point) => {
      if (phase !== 'waterPointer') return;
      window.getSelection()?.removeAllRanges();
      targetDragActive.current = true;
      targetDragStart.current = point;
      setCursorPosition(point);
      setIsDraggingTarget(true);
      setIsTargetDragPreview(false);
    },
    [phase],
  );

  const startTargetDrag = useCallback(
    (event: React.PointerEvent) => {
      if (phase !== 'waterPointer') return;
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      beginTargetDrag({ x: event.clientX, y: event.clientY });
    },
    [beginTargetDrag, phase],
  );

  const updateTargetDrag = useCallback(
    (event: React.PointerEvent | PointerEvent) => {
      if (!targetDragActive.current || phase !== 'waterPointer' || !targetDragStart.current) return;

      const deltaX = event.clientX - targetDragStart.current.x;
      const deltaY = event.clientY - targetDragStart.current.y;
      setCursorPosition({ x: event.clientX, y: event.clientY });
      window.getSelection()?.removeAllRanges();
      if (Math.hypot(deltaX, deltaY) >= 6) {
        setIsTargetDragPreview(true);
      }
      if (Math.hypot(deltaX, deltaY) >= 28 && Math.abs(deltaX) >= 18) {
        window.getSelection()?.removeAllRanges();
        targetDragActive.current = false;
        setIsDraggingTarget(false);
        setIsTargetDragPreview(false);
        setGuidedPhase('selected');
      }
    },
    [phase, setGuidedPhase],
  );

  useEffect(() => {
    const isInsideTargetGestureZone = (event: PointerEvent | MouseEvent) => {
      const targetRect = targetLineRef.current?.getBoundingClientRect();
      const tableRect = tableWrapRef.current?.getBoundingClientRect();
      if (!targetRect) return false;

      const left = targetRect.left - 36;
      const right = targetRect.right + 36;
      const top = targetRect.top - 46;
      const tableTop = tableRect?.top ?? targetRect.bottom + 84;
      const bottom = Math.min(targetRect.bottom + 58, tableTop - 8);

      return (
        event.clientX >= left &&
        event.clientX <= right &&
        event.clientY >= top &&
        event.clientY <= bottom
      );
    };

    const handleWindowPointerDown = (event: PointerEvent) => {
      if (phase !== 'waterPointer') return;
      if (targetDragActive.current) return;
      if (!isInsideTargetGestureZone(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      beginTargetDrag({ x: event.clientX, y: event.clientY });
    };
    const handleWindowMouseDown = (event: MouseEvent) => {
      if (phase !== 'waterPointer') return;
      if (targetDragActive.current) return;
      if (!isInsideTargetGestureZone(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      beginTargetDrag({ x: event.clientX, y: event.clientY });
    };
    const handleWindowPointerMove = (event: PointerEvent) => {
      if (targetDragActive.current) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      updateTargetDrag(event);
    };
    const handleWindowMouseMove = (event: MouseEvent) => {
      if (targetDragActive.current) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      updateTargetDrag(event as PointerEvent);
    };
    const handleWindowPointerUp = () => {
      window.getSelection()?.removeAllRanges();
      targetDragStart.current = null;
      targetDragActive.current = false;
      setIsDraggingTarget(false);
      setIsTargetDragPreview(false);
    };

    window.addEventListener('pointerdown', handleWindowPointerDown, { capture: true });
    window.addEventListener('mousedown', handleWindowMouseDown, { capture: true });
    window.addEventListener('pointermove', handleWindowPointerMove, { capture: true });
    window.addEventListener('pointerup', handleWindowPointerUp, { capture: true });
    window.addEventListener('pointercancel', handleWindowPointerUp, { capture: true });
    window.addEventListener('mousemove', handleWindowMouseMove, { capture: true });
    window.addEventListener('mouseup', handleWindowPointerUp, { capture: true });

    return () => {
      window.removeEventListener('pointerdown', handleWindowPointerDown, { capture: true });
      window.removeEventListener('mousedown', handleWindowMouseDown, { capture: true });
      window.removeEventListener('pointermove', handleWindowPointerMove, { capture: true });
      window.removeEventListener('pointerup', handleWindowPointerUp, { capture: true });
      window.removeEventListener('pointercancel', handleWindowPointerUp, { capture: true });
      window.removeEventListener('mousemove', handleWindowMouseMove, { capture: true });
      window.removeEventListener('mouseup', handleWindowPointerUp, { capture: true });
    };
  }, [beginTargetDrag, phase, updateTargetDrag]);

  const endTargetDrag = useCallback(
    (event: React.PointerEvent) => {
      if (!isDraggingTarget) return;
      event.currentTarget.releasePointerCapture(event.pointerId);
      setIsDraggingTarget(false);
      setIsTargetDragPreview(false);
      targetDragActive.current = false;
      targetDragStart.current = null;
    },
    [isDraggingTarget],
  );

  const startTargetMouseDrag = useCallback(
    (event: React.MouseEvent) => {
      if (phase !== 'waterPointer') return;
      event.preventDefault();
      event.stopPropagation();
      beginTargetDrag({ x: event.clientX, y: event.clientY });
    },
    [beginTargetDrag, phase],
  );

  const updateTargetMouseDrag = useCallback(
    (event: React.MouseEvent) => updateTargetDrag(event.nativeEvent as PointerEvent),
    [updateTargetDrag],
  );

  const endTargetMouseDrag = useCallback(() => {
    window.getSelection()?.removeAllRanges();
    targetDragStart.current = null;
    targetDragActive.current = false;
    setIsDraggingTarget(false);
    setIsTargetDragPreview(false);
  }, []);

  const startListening = useCallback(() => {
    if (phase === 'selected') {
      setVoiceTranscript('');
      setGuidedPhase('listening');
    } else if (phase === 'listening') {
      setVoiceTranscript((currentTranscript) => currentTranscript || demoVoiceCommand);
      setGuidedPhase('processing');
    }
  }, [phase, setGuidedPhase]);

  const holdToListen = useCallback(() => {
    if (phase !== 'selected') return;
    holdTimer.current = window.setTimeout(() => setGuidedPhase('listening'), 420);
  }, [phase, setGuidedPhase]);

  const cancelHold = useCallback(() => {
    if (holdTimer.current) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
  }, []);

  const pointInTable = useCallback((event: React.PointerEvent | PointerEvent) => {
    const rect = tableWrapRef.current?.getBoundingClientRect();
    if (!rect) return null;

    return {
      x: Math.max(0, Math.min(rect.width, event.clientX - rect.left)),
      y: Math.max(0, Math.min(rect.height, event.clientY - rect.top)),
    };
  }, []);

  const startMergeDrawing = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!mergeStartPhases.includes(phase)) return;
      const point = pointInTable(event);
      if (!point) return;

      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      setCursorPosition({ x: event.clientX, y: event.clientY });
      setIsDrawingMerge(true);
      setMergePath([point]);
      setGuidedPhase('mergeGesture');
    },
    [phase, pointInTable, setGuidedPhase],
  );

  const updateMergeDrawing = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!isDrawingMerge || phase !== 'mergeGesture') return;
      const point = pointInTable(event);
      if (!point) return;

      setCursorPosition({ x: event.clientX, y: event.clientY });
      setMergePath((points) => {
        const previous = points[points.length - 1];
        if (previous && Math.hypot(point.x - previous.x, point.y - previous.y) < 4) {
          return points;
        }
        return [...points, point];
      });
    },
    [isDrawingMerge, phase, pointInTable],
  );

  const finishMergeDrawing = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!isDrawingMerge) return;

      setIsDrawingMerge(false);
      setCursorPosition({ x: event.clientX, y: event.clientY });

      if (phase === 'mergeGesture' && mergePath.length >= 4 && getPathLength(mergePath) >= 70) {
        setGuidedPhase('mergePrompt');
      } else if (phase === 'mergeGesture') {
        setMergePath([]);
        setGuidedPhase(hasRewriteCompleted ? 'completed' : 'waterPointer');
      }
    },
    [hasRewriteCompleted, isDrawingMerge, mergePath, phase, setGuidedPhase],
  );

  const stageClass = useMemo(() => `stage phase-${phase}`, [phase]);

  return (
    <main
      className={stageClass}
      onPointerMove={handlePointerMove}
      onMouseMove={handleMouseMove}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onWheel={handleWheel}
    >
      <div className="desktop-surface">
        <div className="document-shell">
          <Toolbar />
          <article className="paper-window">
            <div
              className="paper-content"
              style={{ '--paper-scroll': `${paperScroll}px` } as React.CSSProperties}
            >
              <HeaderBlock />
              <Divider />
              <section className="paper-section">
                <h2>摘要</h2>
                <p>
                  本研究面向全国 12 所高校共 286 名在校大学生，通过问卷调查与实验对照，探讨 AI
                  辅助学习工具对学习效率、知识留存率及批判性思维能力的影响。结果表明，合理使用 AI
                  工具的学生学习效率平均提升 23.4%，但过度依赖者的批判性思维得分显著下降。研究提出“适度介入”使用模型，为高校制定
                  AI 工具使用规范提供参考依据。
                </p>
              </section>
              <section className="paper-section">
                <h2>1. 引言</h2>
                <p>
                  近年来，以 ChatGPT、文心一言为代表的大语言模型迅速普及，深刻改变了大学生的学习方式。据
                  2024 年教育部调查数据，国内高校中 78.3% 的在校学生每周至少使用一次 AI
                  工具辅助学习，其中以 AI 工具作为主要学习手段的学生占比已达 31.6%。然而，学界对 AI
                  工具是否真正提升了学习质量，目前仍存在较大争议。本研究希望通过实验数据，对这一问题给出更具说服力的回答。
                </p>
              </section>
              <section className="paper-section">
                <h2>2. 研究设计</h2>
                <p>
                  本研究采用混合研究方法，前期通过问卷收集 286 名学生的 AI
                  工具使用习惯基线数据，随后将被试随机分为三组：高频使用组（每日使用时长 &gt;2 小时，n=94）、适度使用组（每日
                  0.5–2 小时，n=102）与对照组（不使用 AI 工具，n=90）。实验周期为 8
                  周，结束后分别测试各组的课程掌握度、知识留存率以及批判性思维量表得分（CT-Scale）。
                </p>
              </section>
              <section className="paper-section result-section">
                <h2>3. 结果分析</h2>
                <p
                  ref={targetLineRef}
                  className={`target-line ${
                    isTargetDragPreview && phase === 'waterPointer' ? 'is-dragging' : ''
                  } ${hasSelection ? 'is-selected' : ''} ${phase === 'processing' ? 'is-processing' : ''} ${
                    phase === 'completed' ? 'is-completed' : ''
                  }`}
                >
                  <span
                    ref={hasSelection ? selectionRef : undefined}
                    className="target-selection"
                  >
                    <span ref={targetTextRef}>{targetText}</span>
                    {phase === 'processing' && (
                      <ProcessingCausticLoader />
                    )}
                  </span>
                  <span
                    className="target-drag-capture"
                    aria-hidden="true"
                    onPointerDown={startTargetDrag}
                    onPointerMove={updateTargetDrag}
                    onPointerUp={endTargetDrag}
                    onPointerCancel={endTargetDrag}
                    onMouseDown={startTargetMouseDrag}
                    onMouseMove={updateTargetMouseDrag}
                    onMouseUp={endTargetMouseDrag}
                  />
                </p>
              </section>
              <ResultTable
                isMerged={isMergeTable}
                phase={phase}
                path={mergePath}
                tableWrapRef={tableWrapRef}
                onPointerDown={startMergeDrawing}
                onPointerMove={updateMergeDrawing}
                onPointerUp={finishMergeDrawing}
                useRemoteMergeGesture={remoteAIWater.hasMergeGesture}
                useRemoteTableMergeLoader={remoteAIWater.hasTableMergeLoader}
                useRemoteTableSwipeMerge={remoteAIWater.hasTableSwipeMerge}
              />
              <section className="paper-section discussion-section">
                <h2>4. 讨论</h2>
                <p>{discussion}</p>
              </section>
            </div>
          </article>
        </div>
      </div>

      {isWaterPhase(phase) && !remoteAIWater.hasEdgeGlow && <WaterAura />}
      {isWaterPhase(phase) && !remoteAIWater.isAvailable && (
        <WaterCursor
          phase={phase}
          position={cursorPosition}
          voiceTranscript={voiceTranscript}
          voiceStatus={voiceStatus}
          mergeCommandText={mergeCommandText}
          onBubbleClick={startListening}
          onBubblePointerDown={holdToListen}
        />
      )}
      {phase === 'mergePrompt' && remoteAIWater.isAvailable && (
        <MergeCommandBubble position={cursorPosition} text={mergeCommandText} />
      )}
    </main>
  );
}

function Toolbar() {
  return (
    <div className="toolbar" aria-hidden="true">
      <Redo2 size={18} strokeWidth={2.1} />
      <Type size={19} strokeWidth={2.1} />
      <Underline size={19} strokeWidth={2.1} />
      <Highlighter className="active-tool" size={18} strokeWidth={2.1} />
      <Bold size={19} strokeWidth={2.1} />
      <List size={18} strokeWidth={2.1} />
      <ListOrdered size={18} strokeWidth={2.1} />
    </div>
  );
}

function HeaderBlock() {
  return (
    <header className="paper-header">
      <h1>AI 辅助工具对大学生学习效率的提升研究</h1>
      <p>北京大学信息管理与信息系统专业&nbsp;&nbsp;2026 级</p>
    </header>
  );
}

function Divider() {
  return <div className="divider" />;
}

function ResultTable({
  isMerged,
  phase,
  path,
  tableWrapRef,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  useRemoteMergeGesture,
  useRemoteTableMergeLoader,
  useRemoteTableSwipeMerge,
}: {
  isMerged: boolean;
  phase: DemoPhase;
  path: Point[];
  tableWrapRef: React.RefObject<HTMLDivElement | null>;
  onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerUp: (event: React.PointerEvent<HTMLDivElement>) => void;
  useRemoteMergeGesture: boolean;
  useRemoteTableMergeLoader: boolean;
  useRemoteTableSwipeMerge: boolean;
}) {
  const pathData =
    path.length > 0
      ? path.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ')
      : '';

  return (
    <div
      ref={tableWrapRef}
      className={`table-interaction phase-${phase} ${isMerged ? 'is-merged' : ''} ${
        useRemoteTableSwipeMerge ? 'is-remote-table-swipe' : ''
      }`}
      onPointerDown={useRemoteTableSwipeMerge ? undefined : onPointerDown}
      onPointerMove={useRemoteTableSwipeMerge ? undefined : onPointerMove}
      onPointerUp={useRemoteTableSwipeMerge ? undefined : onPointerUp}
      onPointerCancel={useRemoteTableSwipeMerge ? undefined : onPointerUp}
    >
      {isMerged ? (
        <table className="result-table merged-table">
          <thead>
            <tr>
              <th>使用频率分组</th>
              <th>课程掌握度</th>
              <th>知识留存率</th>
              <th>CT 得分变化</th>
            </tr>
          </thead>
          <tbody>
            {mergedTableRows.map((row) => (
              <tr key={row.join('-')}>
                {row.map((cell) => (
                  <td key={cell}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <table className="result-table">
          <thead>
            <tr>
              <th>使用频率</th>
              <th>组别</th>
              <th>课程掌握度</th>
              <th>知识留存率</th>
              <th>CT 得分变化</th>
            </tr>
          </thead>
          <tbody>
            {tableRows.map((row) => (
              <tr key={row.join('-')}>
                {row.map((cell) => (
                  <td key={cell}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="merge-gesture-capture" aria-hidden="true" />

      {pathData && !useRemoteTableSwipeMerge && (phase === 'mergeGesture' || phase === 'mergePrompt') && (
        <svg className="merge-gesture-layer" aria-hidden="true">
          <path className="merge-gesture-glow" d={pathData} />
          <path className="merge-gesture-stroke" d={pathData} />
        </svg>
      )}

      {phase === 'mergeProcessing' && (
        <div className="merge-processing-overlay" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </div>
      )}
    </div>
  );
}

function MergeBubble({ text }: { text: string }) {
  return (
    <span>{text || ' '}</span>
  );
}

function ProcessingCausticLoader() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const context = canvas.getContext('2d');
    if (!context) return undefined;

    let frame = 0;
    let dpr = 1;
    let start = 0;
    const clampValue = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
    const smoothstep = (a: number, b: number, value: number) => {
      const n = clampValue((value - a) / (b - a), 0, 1);
      return n * n * (3 - 2 * n);
    };

    const fitCanvas = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
    };

    const fluidCapsulePath = (
      x: number,
      y: number,
      width: number,
      height: number,
      bulgeCenter: number,
      bulge: number,
      phase: number,
    ) => {
      const radius = height / 2;
      const cy = y + radius;
      const steps = 180;
      const localAmp = bulge * 0.06;
      const radiusAt = (px: number) => {
        const g = Math.exp(-(((px - bulgeCenter) / (width * 0.18)) ** 2));
        return radius + bulge * g;
      };
      const centerYAt = (px: number) => cy + Math.sin(px * 0.035 + phase) * localAmp;
      const yOnCapsule = (px: number, sign: -1 | 1) => {
        let baseHalf;
        if (px < x + radius) {
          const dx = px - (x + radius);
          baseHalf = Math.sqrt(Math.max(0, radius * radius - dx * dx));
        } else if (px > x + width - radius) {
          const dx = px - (x + width - radius);
          baseHalf = Math.sqrt(Math.max(0, radius * radius - dx * dx));
        } else {
          baseHalf = radius;
        }

        return centerYAt(px) + sign * baseHalf * (radiusAt(px) / radius);
      };

      const points: Array<[number, number]> = [];
      for (let index = 0; index <= steps; index += 1) {
        const px = x + width * (index / steps);
        points.push([px, yOnCapsule(px, -1)]);
      }
      for (let index = steps; index >= 0; index -= 1) {
        const px = x + width * (index / steps);
        points.push([px, yOnCapsule(px, 1)]);
      }

      context.beginPath();
      const last = points[points.length - 1];
      const first = points[0];
      context.moveTo((last[0] + first[0]) * 0.5, (last[1] + first[1]) * 0.5);
      for (let index = 0; index < points.length; index += 1) {
        const point = points[index];
        const nextPoint = points[(index + 1) % points.length];
        context.quadraticCurveTo(
          point[0],
          point[1],
          (point[0] + nextPoint[0]) * 0.5,
          (point[1] + nextPoint[1]) * 0.5,
        );
      }
      context.closePath();
    };

    const draw = (timestamp: number) => {
      if (!start) start = timestamp;
      const time = (timestamp - start) / 1000;
      const width = canvas.width;
      const height = canvas.height;
      context.clearRect(0, 0, width, height);
      context.save();
      context.scale(dpr, dpr);

      const viewWidth = canvas.clientWidth;
      const viewHeight = canvas.clientHeight;
      const cycle = 3.25;
      const progress = (time % cycle) / cycle;
      const pillWidth = Math.max(1, viewWidth - 24);
      const pillHeight = clampValue(viewHeight * 0.38, 22, 30);
      const x = 12;
      const y = (viewHeight - pillHeight) / 2 + 1;
      const sweepWidth = pillWidth * 0.38;
      const pass1 = smoothstep(0.02, 0.12, progress) * (1 - smoothstep(0.43, 0.53, progress));
      const pass2 = smoothstep(0.38, 0.5, progress) * (1 - smoothstep(0.76, 0.86, progress));
      const progress1 = smoothstep(0.02, 0.5, progress);
      const progress2 = smoothstep(0.38, 0.82, progress);
      const sweepX1 = x - pillWidth * 0.28 + progress1 * (pillWidth + sweepWidth * 0.22);
      const sweepX2 = x - pillWidth * 0.28 + progress2 * (pillWidth + sweepWidth * 0.22);
      const sweepC1 = sweepX1 + sweepWidth * 0.5;
      const sweepC2 = sweepX2 + sweepWidth * 0.5;
      const dominant2 = pass1 < 0.045 && pass2 > 0;
      const sweepC = dominant2 ? sweepC2 : sweepC1;
      const sweepActive = Math.max(pass1, pass2);
      const inPill = clampValue(1 - Math.abs(sweepC - (x + pillWidth / 2)) / (pillWidth * 0.62), 0, 1) * sweepActive;
      const bulge = 1.6 + 10.4 * inPill;
      const phase = time * 4.8;
      const settlePos = dominant2 ? progress2 : progress1;
      const solidStop = clampValue(settlePos * 0.86 + 0.08, 0, 1);

      context.shadowColor = 'rgba(190,226,255,.42)';
      context.shadowBlur = 13 + inPill * 14;
      context.filter = `blur(${1.1 + inPill * 0.7}px)`;
      fluidCapsulePath(x, y, pillWidth, pillHeight, sweepC, bulge * 0.44, phase);
      const glass = context.createLinearGradient(x, y, x + pillWidth, y);
      glass.addColorStop(0, 'rgba(251,253,255,.72)');
      glass.addColorStop(clampValue(solidStop - 0.22, 0, 1), 'rgba(188,220,255,.42)');
      glass.addColorStop(clampValue(solidStop - 0.03, 0, 1), 'rgba(224,236,255,.5)');
      glass.addColorStop(clampValue(solidStop + 0.13, 0, 1), 'rgba(156,202,255,.2)');
      glass.addColorStop(1, 'rgba(255,255,255,.12)');
      context.fillStyle = glass;
      context.fill();
      context.filter = 'none';
      context.shadowBlur = 0;

      context.save();
      context.filter = `blur(${7 + inPill * 7}px)`;
      context.globalAlpha = 0.46;
      fluidCapsulePath(x, y, pillWidth, pillHeight, sweepC, bulge * 0.68, phase);
      const soft = context.createLinearGradient(x, y, x + pillWidth, y);
      soft.addColorStop(0, 'rgba(255,255,255,.84)');
      soft.addColorStop(0.35, 'rgba(96,171,255,.34)');
      soft.addColorStop(0.58, 'rgba(20,74,175,.16)');
      soft.addColorStop(0.82, 'rgba(236,243,255,.6)');
      soft.addColorStop(1, 'rgba(255,255,255,.78)');
      context.fillStyle = soft;
      context.fill();
      context.restore();

      context.save();
      context.filter = `blur(${3.4 + inPill * 2.2}px)`;
      fluidCapsulePath(x, y, pillWidth, pillHeight, sweepC, bulge * 0.56, phase);
      const body = context.createLinearGradient(x, y, x + pillWidth, y);
      body.addColorStop(0, 'rgba(255,255,255,.58)');
      body.addColorStop(clampValue(solidStop - 0.18, 0, 1), 'rgba(174,211,255,.28)');
      body.addColorStop(clampValue(solidStop + 0.03, 0, 1), 'rgba(226,239,255,.38)');
      body.addColorStop(clampValue(solidStop + 0.2, 0, 1), 'rgba(82,146,236,.12)');
      body.addColorStop(1, 'rgba(255,255,255,.1)');
      context.fillStyle = body;
      context.fill();
      context.filter = 'none';

      context.save();
      context.globalCompositeOperation = 'screen';
      context.filter = `blur(${14 + inPill * 16}px)`;
      const drawBloom = (cx: number, active: number) => {
        const local = clampValue(1 - Math.abs(cx - (x + pillWidth / 2)) / (pillWidth * 0.62), 0, 1) * active;
        if (local <= 0.001) return;
        const bloom = context.createRadialGradient(cx, y + pillHeight * 0.5, 0, cx, y + pillHeight * 0.5, pillHeight * (1.75 + local * 0.9));
        bloom.addColorStop(0, `rgba(255,255,255,${(0.8 * local).toFixed(3)})`);
        bloom.addColorStop(0.32, `rgba(140,211,255,${(0.5 * local).toFixed(3)})`);
        bloom.addColorStop(0.62, `rgba(118,96,255,${(0.34 * local).toFixed(3)})`);
        bloom.addColorStop(1, 'rgba(255,255,255,0)');
        context.fillStyle = bloom;
        context.beginPath();
        context.ellipse(cx, y + pillHeight * 0.5, pillHeight * (1.8 + local * 0.7), pillHeight * (0.74 + local * 0.42), 0, 0, Math.PI * 2);
        context.fill();
      };
      drawBloom(sweepC1, pass1);
      drawBloom(sweepC2, pass2);
      context.restore();

      const drawSweep = (cx: number, active: number) => {
        const local = clampValue(1 - Math.abs(cx - (x + pillWidth / 2)) / (pillWidth * 0.62), 0, 1) * active;
        if (local <= 0.001) return;
        const sweepPos = clampValue((cx - x) / pillWidth, 0, 1);
        const sweep = context.createLinearGradient(x, y, x + pillWidth, y);
        sweep.addColorStop(0, 'rgba(255,255,255,0)');
        sweep.addColorStop(clampValue(sweepPos - 0.38, 0, 1), 'rgba(255,255,255,0)');
        sweep.addColorStop(clampValue(sweepPos - 0.16, 0, 1), `rgba(255,255,255,${(0.46 * local).toFixed(3)})`);
        sweep.addColorStop(clampValue(sweepPos + 0.04, 0, 1), `rgba(138,213,255,${(0.32 * local).toFixed(3)})`);
        sweep.addColorStop(clampValue(sweepPos + 0.24, 0, 1), `rgba(113,91,255,${(0.2 * local).toFixed(3)})`);
        sweep.addColorStop(clampValue(sweepPos + 0.42, 0, 1), 'rgba(255,255,255,0)');
        sweep.addColorStop(1, 'rgba(255,255,255,0)');
        context.fillStyle = sweep;
        context.save();
        context.filter = `blur(${5.8 + local * 5.5}px)`;
        fluidCapsulePath(x, y, pillWidth, pillHeight, sweepC, bulge * 0.56, phase);
        context.fill();
        context.restore();
      };
      drawSweep(sweepC1, pass1);
      drawSweep(sweepC2, pass2);

      context.restore();
      context.restore();
      frame = requestAnimationFrame(draw);
    };

    fitCanvas();
    const resizeObserver = new ResizeObserver(fitCanvas);
    resizeObserver.observe(canvas);
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} className="processing-caustic-loader" aria-hidden="true" />;
}

function MergeCommandBubble({ position, text }: { position: Point; text: string }) {
  return (
    <div
      className="merge-command-layer"
      style={{ '--cursor-x': `${position.x}px`, '--cursor-y': `${position.y}px` } as React.CSSProperties}
      aria-hidden="true"
    >
      <div className="voice-bubble is-merge">
        <MergeBubble text={text} />
      </div>
    </div>
  );
}

function WaterAura() {
  return (
    <div className="water-aura" aria-hidden="true">
      <span className="aura-edge aura-top" />
      <span className="aura-edge aura-right" />
      <span className="aura-edge aura-bottom" />
      <span className="aura-edge aura-left" />
    </div>
  );
}

function WaterCursor({
  phase,
  position,
  voiceTranscript,
  voiceStatus,
  mergeCommandText,
  onBubbleClick,
  onBubblePointerDown,
}: {
  phase: DemoPhase;
  position: Point;
  voiceTranscript: string;
  voiceStatus: 'idle' | 'listening' | 'unsupported' | 'error';
  mergeCommandText: string;
  onBubbleClick: () => void;
  onBubblePointerDown: () => void;
}) {
  const shouldShowPrompt = phase === 'waterPointer';
  const shouldShowSpeech = phase === 'listening';
  const shouldShowSelectedBubble = phase === 'selected';
  const shouldShowMergeBubble = phase === 'mergePrompt';

  return (
    <div
      className="cursor-layer"
      style={{ '--cursor-x': `${position.x}px`, '--cursor-y': `${position.y}px` } as React.CSSProperties}
      aria-hidden="true"
    >
      <div className={`water-pointer ${phase === 'completed' || phase === 'mergeCompleted' ? 'is-calm' : ''}`} />
      {(shouldShowPrompt || shouldShowSelectedBubble || shouldShowSpeech || shouldShowMergeBubble) && (
        <button
          className={`voice-bubble ${shouldShowSpeech ? 'is-listening' : ''} ${
            shouldShowMergeBubble ? 'is-merge' : ''
          }`}
          onClick={onBubbleClick}
          onPointerDown={onBubblePointerDown}
          type="button"
        >
          {shouldShowMergeBubble ? (
            <MergeBubble text={mergeCommandText} />
          ) : shouldShowSpeech ? (
            <>
              <Mic2 size={24} strokeWidth={2.2} />
              <span>
                {voiceTranscript ||
                  (voiceStatus === 'unsupported' ? '浏览器不支持语音识别' : '正在聆听...')}
              </span>
            </>
          ) : (
            <span>说出任何你想问的...</span>
          )}
        </button>
      )}
    </div>
  );
}
