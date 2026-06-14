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

declare global {
  interface Window {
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

const originalResult =
  '实验结束时，高频组和适度组差距比想象中大很多，尤其是留存率这块。';

const demoVoiceCommand = '结果加点数据';
const useBrowserSpeechRecognition = false;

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

export function App() {
  const [phase, setPhase] = useState<DemoPhase>('writing');
  const [cursorPosition, setCursorPosition] = useState<Point>({ x: 1196, y: 648 });
  const [isDraggingTarget, setIsDraggingTarget] = useState(false);
  const [isDrawingMerge, setIsDrawingMerge] = useState(false);
  const [mergePath, setMergePath] = useState<Point[]>([]);
  const [paperScroll, setPaperScroll] = useState(0);
  const [hasRewriteCompleted, setHasRewriteCompleted] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceStatus, setVoiceStatus] = useState<'idle' | 'listening' | 'unsupported' | 'error'>('idle');
  const targetTextRef = useRef<HTMLSpanElement>(null);
  const selectionRef = useRef<HTMLSpanElement>(null);
  const tableWrapRef = useRef<HTMLDivElement>(null);
  const targetDragStart = useRef<Point | null>(null);
  const moveTrail = useRef<
    Array<{ x: number; y: number; t: number; axis: 'x' | 'y'; direction: number; distance: number }>
  >([]);
  const holdTimer = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = useRef('');
  const typewriterTimers = useRef<number[]>([]);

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
    }
  }, []);

  const setPhaseByIndex = useCallback(
    (index: number) => {
      const nextPhase = phaseOrder[index];
      if (nextPhase) setGuidedPhase(nextPhase);
    },
    [setGuidedPhase],
  );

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

    if (phase === 'mergePrompt') {
      const timer = window.setTimeout(() => setGuidedPhase('mergeProcessing'), 650);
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

    const timer = window.setTimeout(() => setGuidedPhase('listening'), 180);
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
    [hasRewriteCompleted, phase, setGuidedPhase],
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

  const startTargetDrag = useCallback(
    (event: React.PointerEvent) => {
      if (phase !== 'waterPointer') return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      targetDragStart.current = { x: event.clientX, y: event.clientY };
      setIsDraggingTarget(true);
    },
    [phase],
  );

  const updateTargetDrag = useCallback(
    (event: React.PointerEvent | PointerEvent) => {
      if (!isDraggingTarget || phase !== 'waterPointer' || !targetDragStart.current) return;

      const deltaX = event.clientX - targetDragStart.current.x;
      const deltaY = event.clientY - targetDragStart.current.y;
      if (Math.hypot(deltaX, deltaY) >= 28 && Math.abs(deltaX) >= 18) {
        setGuidedPhase('selected');
      }
    },
    [isDraggingTarget, phase, setGuidedPhase],
  );

  useEffect(() => {
    const handleWindowPointerMove = (event: PointerEvent) => updateTargetDrag(event);
    const handleWindowMouseMove = (event: MouseEvent) => updateTargetDrag(event as PointerEvent);
    const handleWindowPointerUp = () => {
      targetDragStart.current = null;
      setIsDraggingTarget(false);
    };

    if (isDraggingTarget) {
      window.addEventListener('pointermove', handleWindowPointerMove);
      window.addEventListener('pointerup', handleWindowPointerUp);
      window.addEventListener('pointercancel', handleWindowPointerUp);
      window.addEventListener('mousemove', handleWindowMouseMove);
      window.addEventListener('mouseup', handleWindowPointerUp);
    }

    return () => {
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', handleWindowPointerUp);
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowPointerUp);
    };
  }, [isDraggingTarget, updateTargetDrag]);

  const endTargetDrag = useCallback(
    (event: React.PointerEvent) => {
      if (!isDraggingTarget) return;
      event.currentTarget.releasePointerCapture(event.pointerId);
      setIsDraggingTarget(false);
      targetDragStart.current = null;
    },
    [isDraggingTarget],
  );

  const startTargetMouseDrag = useCallback(
    (event: React.MouseEvent) => {
      if (phase !== 'waterPointer') return;
      event.preventDefault();
      targetDragStart.current = { x: event.clientX, y: event.clientY };
      setIsDraggingTarget(true);
    },
    [phase],
  );

  const updateTargetMouseDrag = useCallback(
    (event: React.MouseEvent) => updateTargetDrag(event.nativeEvent as PointerEvent),
    [updateTargetDrag],
  );

  const endTargetMouseDrag = useCallback(() => {
    targetDragStart.current = null;
    setIsDraggingTarget(false);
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
      if (phase !== 'completed') return;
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
        setGuidedPhase('completed');
      }
    },
    [isDrawingMerge, mergePath, phase, setGuidedPhase],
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
                  className={`target-line ${hasSelection ? 'is-selected' : ''} ${
                    phase === 'processing' ? 'is-processing' : ''
                  } ${phase === 'completed' ? 'is-completed' : ''}`}
                >
                  <span
                    ref={hasSelection ? selectionRef : undefined}
                    className="target-selection"
                    onPointerDown={startTargetDrag}
                    onPointerMove={updateTargetDrag}
                    onPointerUp={endTargetDrag}
                    onPointerCancel={endTargetDrag}
                    onMouseDown={startTargetMouseDrag}
                    onMouseMove={updateTargetMouseDrag}
                    onMouseUp={endTargetMouseDrag}
                  >
                    <span ref={targetTextRef}>{targetText}</span>
                    {phase === 'processing' && <span className="water-loading" />}
                  </span>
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
              />
              <section className="paper-section discussion-section">
                <h2>4. 讨论</h2>
                <p>{discussion}</p>
              </section>
            </div>
          </article>
        </div>
      </div>

      {isWaterPhase(phase) && <WaterAura />}
      {isWaterPhase(phase) && (
        <WaterCursor
          phase={phase}
          position={cursorPosition}
          voiceTranscript={voiceTranscript}
          voiceStatus={voiceStatus}
          onBubbleClick={startListening}
          onBubblePointerDown={holdToListen}
        />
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
}: {
  isMerged: boolean;
  phase: DemoPhase;
  path: Point[];
  tableWrapRef: React.RefObject<HTMLDivElement | null>;
  onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerUp: (event: React.PointerEvent<HTMLDivElement>) => void;
}) {
  const pathData =
    path.length > 0
      ? path.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ')
      : '';

  return (
    <div
      ref={tableWrapRef}
      className={`table-interaction phase-${phase} ${isMerged ? 'is-merged' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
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

      {pathData && (phase === 'mergeGesture' || phase === 'mergePrompt') && (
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

function MergeBubble() {
  return (
    <>
      <Mic2 size={24} strokeWidth={2.2} />
      <span>合并单元格</span>
    </>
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
  onBubbleClick,
  onBubblePointerDown,
}: {
  phase: DemoPhase;
  position: Point;
  voiceTranscript: string;
  voiceStatus: 'idle' | 'listening' | 'unsupported' | 'error';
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
            <MergeBubble />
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
