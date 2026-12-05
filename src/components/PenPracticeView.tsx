import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  BookOpenCheck,
  Compass,
  Download,
  Edit3,
  Eraser,
  Eye,
  Gauge,
  Highlighter,
  Minus,
  MoreHorizontal,
  Pen,
  Pencil,
  PenTool,
  Ruler,
  Square,
  ThumbsUp,
  Trash2,
  Triangle,
  Undo2,
} from 'lucide-react';
import type {
  Category,
  GeoOverlayType,
  PaperStyle,
  PenToolType,
  Question,
  QuestionStatus,
  ToastKind,
} from '../types/exam';
import { clampMinutes, filterQuestions, getUniqueSubjects } from '../utils/examLogic';
import type { SoundEffect } from '../utils/sound';

interface PenPracticeViewProps {
  questions: Question[];
  categories: Category[];
  overrideSession: { questions: Question[]; token: number } | null;
  onClearOverride: () => void;
  onRateQuestion: (questionId: string, isGood: boolean) => void;
  onStartTimer: (minutes: number, label: string) => void;
  onPauseTimer: () => void;
  onPlaySound: (effect: SoundEffect) => void;
  onNotify: (message: string, kind: ToastKind) => void;
}

interface OverlayState {
  open: boolean;
  x: number;
  y: number;
  rotation: number;
}

const COLOR_PRESETS = ['#0f172a', '#2563eb', '#dc2626', '#16a34a', '#eab308'];

function drawArrowOnCtx(
  ctx: CanvasRenderingContext2D,
  fromx: number,
  fromy: number,
  tox: number,
  toy: number,
  width: number
) {
  const headlen = 10 + width * 1.5;
  const angle = Math.atan2(toy - fromy, tox - fromx);
  ctx.beginPath();
  ctx.moveTo(fromx, fromy);
  ctx.lineTo(tox, toy);
  ctx.lineTo(
    tox - headlen * Math.cos(angle - Math.PI / 6),
    toy - headlen * Math.sin(angle - Math.PI / 6)
  );
  ctx.moveTo(tox, toy);
  ctx.lineTo(
    tox - headlen * Math.cos(angle + Math.PI / 6),
    toy - headlen * Math.sin(angle + Math.PI / 6)
  );
  ctx.stroke();
}

function drawParabolaOnCtx(
  ctx: CanvasRenderingContext2D,
  vx: number,
  vy: number,
  px: number,
  py: number,
  color: string
) {
  const dx = px - vx;
  const dy = py - vy;
  if (Math.abs(dx) < 2) return;
  const a = dy / (dx * dx);
  const span = Math.abs(dx) * 1.3;
  ctx.beginPath();
  for (let x = vx - span; x <= vx + span; x += 2) {
    const y = vy + a * Math.pow(x - vx, 2);
    if (x === vx - span) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(vx, vy, 3, 0, Math.PI * 2);
  ctx.fill();
}

export const PenPracticeView: React.FC<PenPracticeViewProps> = ({
  questions,
  categories,
  overrideSession,
  onClearOverride,
  onRateQuestion,
  onStartTimer,
  onPauseTimer,
  onPlaySound,
  onNotify,
}) => {
  // Setup state
  const [subject, setSubject] = useState<string>('all');
  const [categoryId, setCategoryId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<QuestionStatus | 'all'>('all');
  const [countInput, setCountInput] = useState<string>('5');
  const [minutesInput, setMinutesInput] = useState<string>('30');

  // Active workspace session
  const [sessionQuestions, setSessionQuestions] = useState<Question[] | null>(null);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [showSolution, setShowSolution] = useState<boolean>(false);

  // Drawing tool state
  const [tool, setTool] = useState<PenToolType>('pen');
  const [penColor, setPenColor] = useState<string>('#0f172a');
  const [penWidth, setPenWidth] = useState<number>(4);
  const [paperStyle, setPaperStyle] = useState<PaperStyle>('paper-exam');
  const [palmRejection, setPalmRejection] = useState<boolean>(false);

  // Interactive geometry overlays
  const [overlays, setOverlays] = useState<Record<GeoOverlayType, OverlayState>>({
    ruler: { open: false, x: 64, y: 64, rotation: 0 },
    setsquare: { open: false, x: 112, y: 112, rotation: 0 },
    protractor: { open: false, x: 180, y: 80, rotation: 0 },
  });

  // Canvas & pointer refs
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef<boolean>(false);
  const startPtRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastPtRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const snapshotRef = useRef<ImageData | null>(null);
  const undoStackRef = useRef<ImageData[]>([]);
  const overlayDragRef = useRef<{
    type: GeoOverlayType | null;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ type: null, startX: 0, startY: 0, origX: 0, origY: 0 });

  const subjects = getUniqueSubjects(questions);

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;
    const rect = wrapper.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width || wrapper.clientWidth || 800));
    const height = Math.max(1, Math.floor(rect.height || wrapper.clientHeight || 500));
    if (canvas.width === width && canvas.height === height) return;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    let tempImage: ImageData | null = null;
    if (canvas.width > 0 && canvas.height > 0) {
      try {
        tempImage = ctx.getImageData(0, 0, canvas.width, canvas.height);
      } catch {
        tempImage = null;
      }
    }

    canvas.width = width;
    canvas.height = height;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (tempImage) {
      ctx.putImageData(tempImage, 0, 0);
    }
  }, []);

  const clearCanvasSurface = useCallback((saveUndo = true) => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.width === 0 || canvas.height === 0) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    if (saveUndo) {
      if (undoStackRef.current.length > 20) undoStackRef.current.shift();
      undoStackRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, []);

  // Resize canvas when workspace activates or window resizes
  useEffect(() => {
    if (!sessionQuestions) return;
    const id = window.setTimeout(() => {
      resizeCanvas();
    }, 40);
    window.addEventListener('resize', resizeCanvas);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [sessionQuestions, resizeCanvas]);

  // Reset canvas cleanly when moving between questions
  useEffect(() => {
    if (!sessionQuestions) return;
    setShowSolution(false);
    undoStackRef.current = [];
    const id = window.setTimeout(() => {
      resizeCanvas();
      clearCanvasSurface(false);
    }, 30);
    return () => window.clearTimeout(id);
  }, [sessionQuestions, currentIndex, resizeCanvas, clearCanvasSurface]);

  // Launch custom session when navigating from Mistakes Review
  useEffect(() => {
    if (!overrideSession || overrideSession.questions.length === 0) return;
    const mins = clampMinutes(minutesInput, 30, 180);
    setSessionQuestions(overrideSession.questions);
    setCurrentIndex(0);
    setShowSolution(false);
    onStartTimer(mins, 'ហ្វឹកហាត់សរសេរ');
  }, [overrideSession]);

  const handleStart = () => {
    const count = Math.max(1, Math.min(50, parseInt(countInput, 10) || 5));
    const mins = clampMinutes(minutesInput, 30, 180);
    const filtered = filterQuestions(questions, {
      type: 'essay',
      subject,
      categoryId,
      status: statusFilter,
      count,
    });

    if (filtered.length === 0) {
      onNotify('រកមិនឃើញលំហាត់សរសេរតាមលក្ខខណ្ឌនេះទេ!', 'warning');
      return;
    }

    onClearOverride();
    setSessionQuestions(filtered);
    setCurrentIndex(0);
    setShowSolution(false);
    onStartTimer(mins, 'ហ្វឹកហាត់សរសេរ');
  };

  const handleExit = () => {
    onPauseTimer();
    onClearOverride();
    setSessionQuestions(null);
  };

  const saveUndoState = () => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.width === 0 || canvas.height === 0) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    if (undoStackRef.current.length > 20) undoStackRef.current.shift();
    undoStackRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    if (!canvas || undoStackRef.current.length === 0) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const imgData = undoStackRef.current.pop();
    if (imgData) ctx.putImageData(imgData, 0, 0);
  };

  const handleDownloadPNG = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `ExamPrep_Work_${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    onNotify('បានទាញយកសន្លឹកកិច្ចការជារូបភាព PNG!', 'success');
  };

  const handleTogglePalmRejection = () => {
    const next = !palmRejection;
    setPalmRejection(next);
    if (next) {
      onNotify(
        'បានបើកមុខងារ Huawei Pen / Stylus Only (ការពារបាតដៃប៉ះ)',
        'success'
      );
    } else {
      onNotify('អនុញ្ញាតទាំងប៊ិក Stylus និងម្រាមដៃ', 'info');
    }
  };

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement> | PointerEvent) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      pressure: e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (palmRejection && e.pointerType === 'touch') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    isDrawingRef.current = true;
    canvas.setPointerCapture(e.pointerId);
    saveUndoState();

    const pos = getPointerPos(e);
    startPtRef.current = pos;
    lastPtRef.current = pos;
    snapshotRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);

    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    if (palmRejection && e.pointerType === 'touch') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const nativeEv = e.nativeEvent;
    const events: PointerEvent[] =
      typeof nativeEv.getCoalescedEvents === 'function'
        ? nativeEv.getCoalescedEvents()
        : [nativeEv];
    const pos = getPointerPos(e);

    ctx.globalAlpha = 1.0;
    ctx.setLineDash([]);
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineWidth = penWidth * 4;
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
      return;
    }

    if (tool === 'pen' || tool === 'pencil' || tool === 'highlighter') {
      ctx.strokeStyle = penColor;
      const evList = events.length > 0 ? events : [nativeEv];
      for (const ev of evList) {
        const pt = getPointerPos(ev);
        if (tool === 'highlighter') {
          ctx.globalAlpha = 0.35;
          ctx.lineWidth = penWidth * 4;
        } else if (tool === 'pencil') {
          ctx.globalAlpha = 0.75;
          ctx.lineWidth = Math.max(1, penWidth * 0.6);
        } else {
          const pressureFactor =
            ev.pointerType === 'pen' ? 0.45 + pt.pressure * 1.1 : 1;
          ctx.lineWidth = penWidth * pressureFactor;
        }
        const midX = (lastPtRef.current.x + pt.x) / 2;
        const midY = (lastPtRef.current.y + pt.y) / 2;
        ctx.quadraticCurveTo(lastPtRef.current.x, lastPtRef.current.y, midX, midY);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(midX, midY);
        lastPtRef.current = pt;
      }
      return;
    }

    if (snapshotRef.current) {
      ctx.putImageData(snapshotRef.current, 0, 0);
    }
    ctx.strokeStyle = penColor;
    ctx.lineWidth = penWidth;

    const sx = startPtRef.current.x;
    const sy = startPtRef.current.y;

    if (tool === 'line') {
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
    } else if (tool === 'dashed') {
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
    } else if (tool === 'rect') {
      ctx.strokeRect(sx, sy, pos.x - sx, pos.y - sy);
    } else if (tool === 'arrow') {
      drawArrowOnCtx(ctx, sx, sy, pos.x, pos.y, penWidth);
    } else if (tool === 'compass') {
      const radius = Math.hypot(pos.x - sx, pos.y - sy);
      ctx.beginPath();
      ctx.arc(sx, sy, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = penColor;
      ctx.beginPath();
      ctx.arc(sx, sy, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (tool === 'parabola') {
      drawParabolaOnCtx(ctx, sx, sy, pos.x, pos.y, penColor);
    }
  };

  const handleCanvasPointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.globalAlpha = 1.0;
      ctx.setLineDash([]);
      ctx.globalCompositeOperation = 'source-over';
    }
  };

  const toggleOverlay = (type: GeoOverlayType) => {
    setOverlays((prev) => ({
      ...prev,
      [type]: { ...prev[type], open: !prev[type].open },
    }));
  };

  const rotateOverlay = (type: GeoOverlayType, delta: number) => {
    setOverlays((prev) => ({
      ...prev,
      [type]: { ...prev[type], rotation: (prev[type].rotation + delta) % 360 },
    }));
  };

  const startOverlayDrag = (
    type: GeoOverlayType,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    overlayDragRef.current = {
      type,
      startX: e.clientX,
      startY: e.clientY,
      origX: overlays[type].x,
      origY: overlays[type].y,
    };
  };

  const moveOverlayDrag = (
    type: GeoOverlayType,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (overlayDragRef.current.type !== type) return;
    const dx = e.clientX - overlayDragRef.current.startX;
    const dy = e.clientY - overlayDragRef.current.startY;
    setOverlays((prev) => ({
      ...prev,
      [type]: {
        ...prev[type],
        x: overlayDragRef.current.origX + dx,
        y: overlayDragRef.current.origY + dy,
      },
    }));
  };

  const endOverlayDrag = () => {
    overlayDragRef.current.type = null;
  };

  if (!sessionQuestions) {
    return (
      <div className="bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm max-w-3xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-3 rounded-2xl bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-400">
            <PenTool className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold">
              កំណត់ការហ្វឹកហាត់សរសេរតាមប៊ិក & គូសវាស
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              គាំទ្រការសរសេរលើ Tablet (Stylus Pen) និងឧបករណ៍ធរណីមាត្រ
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
          <div>
            <label htmlFor="pen-subject" className="block text-sm font-semibold mb-1.5">
              មុខវិជ្ជា
            </label>
            <select
              id="pen-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
            >
              <option value="all">គ្រប់មុខវិជ្ជាទាំងអស់</option>
              {subjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="pen-category" className="block text-sm font-semibold mb-1.5">
              ប្រភេទវិញ្ញាសា
            </label>
            <select
              id="pen-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
            >
              <option value="all">គ្រប់ប្រភេទវិញ្ញាសា</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="pen-status" className="block text-sm font-semibold mb-1.5">
              ស្ថានភាពលំហាត់
            </label>
            <select
              id="pen-status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as QuestionStatus | 'all')
              }
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
            >
              <option value="all">ទាំងអស់</option>
              <option value="unlearned">មិនទាន់បានធ្វើ</option>
              <option value="learned">បានធ្វើរួច</option>
              <option value="review">ត្រូវហាត់បន្ថែម</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pen-count" className="block text-sm font-semibold mb-1.5">
                ចំនួនលំហាត់
              </label>
              <input
                id="pen-count"
                type="number"
                min={1}
                max={50}
                value={countInput}
                onChange={(e) => setCountInput(e.target.value)}
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
              />
            </div>
            <div>
              <label htmlFor="pen-minutes" className="block text-sm font-semibold mb-1.5">
                កំណត់នាទី
              </label>
              <input
                id="pen-minutes"
                type="number"
                min={1}
                max={180}
                value={minutesInput}
                onChange={(e) => setMinutesInput(e.target.value)}
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-sm outline-none"
              />
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleStart}
          className="w-full py-3.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold shadow-md transition flex items-center justify-center gap-2"
        >
          <Edit3 className="w-5 h-5" />
          <span>បើកក្តារសរសេរលំហាត់</span>
        </button>
      </div>
    );
  }

  const currentQ = sessionQuestions[currentIndex];
  const total = sessionQuestions.length;

  const toolButtons: {
    id: PenToolType;
    title: string;
    icon?: React.FC<{ className?: string }>;
    label?: string;
    rotate?: boolean;
  }[] = [
    { id: 'pen', title: 'ប៊ិក (Pen)', icon: Pen },
    { id: 'pencil', title: 'ខ្មៅដៃ (Pencil)', icon: Pencil },
    { id: 'highlighter', title: 'ហាយឡាយ (Highlighter)', icon: Highlighter },
    { id: 'line', title: 'បន្ទាត់ត្រង់', icon: Minus, rotate: true },
    { id: 'dashed', title: 'បន្ទាត់ដាច់ៗ', icon: MoreHorizontal },
    { id: 'arrow', title: 'ព្រួញ', icon: ArrowUpRight },
    { id: 'rect', title: 'ប្រអប់ចតុកោណ', icon: Square },
    { id: 'compass', title: 'ដែកឈានគូសរង្វង់ (Compass)', icon: Compass },
    { id: 'parabola', title: 'គូសប៉ារ៉ាបូល (Parabola)', label: '∪ ប៉ារ៉ាបូល' },
  ];

  return (
    <div className="space-y-3">
      {/* Question Header */}
      <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={handleExit}
            aria-label="ត្រឡប់ទៅផ្ទាំងកំណត់"
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 shrink-0 mt-0.5"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-400">
                លំហាត់ទី {currentIndex + 1} / {total}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {currentQ.subject}
              </span>
            </div>
            <h3 className="font-bold text-base sm:text-lg mt-1">{currentQ.question}</h3>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <button
            type="button"
            onClick={() => setShowSolution((prev) => !prev)}
            className="px-3.5 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-300 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Eye className="w-4 h-4" />
            <span>អត្រាកំណែគំរូ</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPNG}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Download className="w-4 h-4" />
            <span>PNG</span>
          </button>
        </div>
      </div>

      {/* Sample Solution Drawer */}
      {showSolution && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-4 rounded-2xl">
          <h4 className="font-bold text-sm text-amber-800 dark:text-amber-300 mb-1 flex items-center gap-1.5">
            <BookOpenCheck className="w-4 h-4" />
            <span>អត្រាកំណែ និងដំណោះស្រាយគំរូ៖</span>
          </h4>
          <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">
            {currentQ.explanation || 'មិនមានអត្រាកំណែគំរូទេ។'}
          </p>
        </div>
      )}

      {/* Drawing Toolbar */}
      <div className="bg-white dark:bg-slate-800 p-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 shadow-sm">
        <div className="flex flex-wrap items-center gap-1">
          {toolButtons.map((btn, i) => {
            const Icon = btn.icon;
            const active = tool === btn.id;
            return (
              <React.Fragment key={btn.id}>
                {i === 3 && (
                  <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />
                )}
                <button
                  type="button"
                  onClick={() => setTool(btn.id)}
                  title={btn.title}
                  aria-label={btn.title}
                  aria-pressed={active}
                  className={`${
                    btn.label ? 'px-2.5 py-2 text-xs font-bold' : 'p-2'
                  } rounded-xl transition ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {Icon ? (
                    <Icon className={`w-4 h-4 ${btn.rotate ? '-rotate-45' : ''}`} />
                  ) : (
                    btn.label
                  )}
                </button>
              </React.Fragment>
            );
          })}

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

          {/* Geometry Overlay Toggles */}
          <button
            type="button"
            onClick={() => toggleOverlay('ruler')}
            title="បន្ទាត់ម៉ែត្រ (Ruler)"
            aria-pressed={overlays.ruler.open}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition ${
              overlays.ruler.open
                ? 'bg-amber-500 text-white'
                : 'bg-slate-100 dark:bg-slate-700 hover:bg-amber-100 dark:hover:bg-slate-600'
            }`}
          >
            <Ruler className="w-3.5 h-3.5" />
            <span>បន្ទាត់ម៉ែត្រ</span>
          </button>

          <button
            type="button"
            onClick={() => toggleOverlay('setsquare')}
            title="បន្ទាត់កែង (Set Square)"
            aria-pressed={overlays.setsquare.open}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition ${
              overlays.setsquare.open
                ? 'bg-amber-500 text-white'
                : 'bg-slate-100 dark:bg-slate-700 hover:bg-amber-100 dark:hover:bg-slate-600'
            }`}
          >
            <Triangle className="w-3.5 h-3.5" />
            <span>បន្ទាត់កែង</span>
          </button>

          <button
            type="button"
            onClick={() => toggleOverlay('protractor')}
            title="រ៉ាប័រទ័រ (Protractor)"
            aria-pressed={overlays.protractor.open}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition ${
              overlays.protractor.open
                ? 'bg-amber-500 text-white'
                : 'bg-slate-100 dark:bg-slate-700 hover:bg-amber-100 dark:hover:bg-slate-600'
            }`}
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>រ៉ាប័រទ័រ</span>
          </button>

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

          <button
            type="button"
            onClick={() => setTool('eraser')}
            title="ជ័រលុប (Eraser)"
            aria-label="ជ័រលុប"
            aria-pressed={tool === 'eraser'}
            className={`p-2 rounded-xl transition ${
              tool === 'eraser'
                ? 'bg-blue-600 text-white'
                : 'hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <Eraser className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleTogglePalmRejection}
            title="ការពារបាតដៃប៉ះ (Huawei Pen Lite / Stylus Only)"
            aria-pressed={palmRejection}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition ${
              palmRejection
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" />
            <span>{palmRejection ? 'Huawei Pen Only' : 'Pen + Touch'}</span>
          </button>
        </div>

        {/* Colors & Thickness */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-700 p-1 rounded-xl">
            {COLOR_PRESETS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`ពណ៌ ${c}`}
                onClick={() => setPenColor(c)}
                style={{ backgroundColor: c }}
                className={`w-5 h-5 rounded-full border shadow-sm transition ${
                  penColor === c ? 'ring-2 ring-blue-500 border-white scale-110' : 'border-white'
                }`}
              />
            ))}
            <input
              type="color"
              aria-label="ជ្រើសរើសពណ៌បន្ថែម"
              value={penColor}
              onChange={(e) => setPenColor(e.target.value)}
              className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
            />
          </div>

          <select
            aria-label="កម្រាស់ប៊ិក"
            value={penWidth}
            onChange={(e) => setPenWidth(parseInt(e.target.value, 10))}
            className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold outline-none"
          >
            <option value={2}>ស្តើង (2px)</option>
            <option value={4}>មធ្យម (4px)</option>
            <option value={8}>ក្រាស់ (8px)</option>
            <option value={16}>ធំ (16px)</option>
          </select>
        </div>

        {/* Paper Style & Undo/Clear */}
        <div className="flex items-center gap-1.5">
          <select
            aria-label="ប្រភេទក្រដាស"
            value={paperStyle}
            onChange={(e) => setPaperStyle(e.target.value as PaperStyle)}
            className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-semibold outline-none"
          >
            <option value="paper-exam">ក្រដាសប្រឡងស្តង់ដា</option>
            <option value="paper-grid">ក្រឡាការ៉ូ</option>
            <option value="paper-lined">បន្ទាត់ផ្តេក</option>
            <option value="paper-dotted">ក្រឡាចំណុច</option>
            <option value="paper-blank">ក្រដាសទទេ</option>
          </select>

          <button
            type="button"
            onClick={handleUndo}
            title="ត្រឡប់ក្រោយ (Undo)"
            aria-label="ត្រឡប់ក្រោយ"
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
          >
            <Undo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => clearCanvasSurface(true)}
            title="លុបទាំងអស់"
            aria-label="លុបផ្ទាំងគំនូរទាំងអស់"
            className="p-2 rounded-xl bg-rose-100 hover:bg-rose-200 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Canvas Container with Interactive Geometry Tools Overlay */}
      <div
        ref={wrapperRef}
        id="canvas-wrapper"
        className={`relative w-full h-[480px] sm:h-[580px] rounded-2xl border-2 border-slate-200 dark:border-slate-700 overflow-hidden shadow-inner ${paperStyle}`}
      >
        <canvas
          ref={canvasRef}
          id="drawing-canvas"
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={handleCanvasPointerUp}
          className="drawing-surface w-full h-full block"
        />

        {/* Interactive Ruler (បន្ទាត់ម៉ែត្រ) */}
        {overlays.ruler.open && (
          <div
            data-testid="geo-ruler"
            onPointerDown={(e) => startOverlayDrag('ruler', e)}
            onPointerMove={(e) => moveOverlayDrag('ruler', e)}
            onPointerUp={endOverlayDrag}
            style={{
              left: `${overlays.ruler.x}px`,
              top: `${overlays.ruler.y}px`,
              transform: `rotate(${overlays.ruler.rotation}deg)`,
              transformOrigin: 'center center',
            }}
            className="absolute z-20 cursor-move select-none"
          >
            <div className="relative w-[360px] h-14 bg-amber-200/80 dark:bg-amber-500/30 backdrop-blur-[2px] border border-amber-500 rounded-md shadow-md flex flex-col justify-between px-2 py-1">
              <div className="flex justify-between items-end w-full h-4 border-b border-amber-600/40 text-[9px] font-mono font-bold text-slate-800 dark:text-amber-200">
                <span>0cm</span>
                <span>1</span>
                <span>2</span>
                <span>3</span>
                <span>4</span>
                <span>5</span>
                <span>6</span>
                <span>7</span>
                <span>8</span>
                <span>9</span>
                <span>10</span>
                <span>11</span>
                <span>12cm</span>
              </div>
              <div className="flex items-center justify-between text-[10px] text-amber-900 dark:text-amber-200 font-bold">
                <span>បន្ទាត់ម៉ែត្រ (អូសដើម្បីរំកិល)</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="បង្វិលបន្ទាត់ម៉ែត្រទៅឆ្វេង"
                    onClick={() => rotateOverlay('ruler', -5)}
                    className="px-1.5 py-0.5 bg-white/80 dark:bg-slate-800 rounded text-xs"
                  >
                    ↺
                  </button>
                  <button
                    type="button"
                    aria-label="បង្វិលបន្ទាត់ម៉ែត្រទៅស្តាំ"
                    onClick={() => rotateOverlay('ruler', 5)}
                    className="px-1.5 py-0.5 bg-white/80 dark:bg-slate-800 rounded text-xs"
                  >
                    ↻
                  </button>
                  <button
                    type="button"
                    aria-label="បិទបន្ទាត់ម៉ែត្រ"
                    onClick={() => toggleOverlay('ruler')}
                    className="px-1.5 py-0.5 bg-rose-500 text-white rounded text-xs"
                  >
                    ✕
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Interactive Set Square (បន្ទាត់កែង 90-45-45) */}
        {overlays.setsquare.open && (
          <div
            data-testid="geo-setsquare"
            onPointerDown={(e) => startOverlayDrag('setsquare', e)}
            onPointerMove={(e) => moveOverlayDrag('setsquare', e)}
            onPointerUp={endOverlayDrag}
            style={{
              left: `${overlays.setsquare.x}px`,
              top: `${overlays.setsquare.y}px`,
              transform: `rotate(${overlays.setsquare.rotation}deg)`,
              transformOrigin: '20px 180px',
            }}
            className="absolute z-20 cursor-move select-none"
          >
            <div className="relative w-52 h-52">
              <svg viewBox="0 0 200 200" className="w-full h-full drop-shadow-md">
                <polygon
                  points="10,190 190,190 10,10"
                  fill="rgba(56, 189, 248, 0.25)"
                  stroke="#0284c7"
                  strokeWidth="2"
                />
                <polygon
                  points="35,165 125,165 35,75"
                  fill="rgba(255, 255, 255, 0.4)"
                  stroke="#0284c7"
                  strokeWidth="1"
                />
                <rect
                  x="10"
                  y="175"
                  width="15"
                  height="15"
                  fill="none"
                  stroke="#dc2626"
                  strokeWidth="1.5"
                />
                <text x="42" y="155" fontSize="10" fontWeight="bold" fill="#0369a1">
                  90° បន្ទាត់កែង
                </text>
              </svg>
              <div className="absolute bottom-2 right-2 flex gap-1">
                <button
                  type="button"
                  aria-label="បង្វិលបន្ទាត់កែងទៅឆ្វេង"
                  onClick={() => rotateOverlay('setsquare', -5)}
                  className="px-1.5 py-0.5 bg-white/90 dark:bg-slate-800 border rounded text-xs font-bold"
                >
                  ↺
                </button>
                <button
                  type="button"
                  aria-label="បង្វិលបន្ទាត់កែងទៅស្តាំ"
                  onClick={() => rotateOverlay('setsquare', 5)}
                  className="px-1.5 py-0.5 bg-white/90 dark:bg-slate-800 border rounded text-xs font-bold"
                >
                  ↻
                </button>
                <button
                  type="button"
                  aria-label="បិទបន្ទាត់កែង"
                  onClick={() => toggleOverlay('setsquare')}
                  className="px-1.5 py-0.5 bg-rose-500 text-white rounded text-xs font-bold"
                >
                  ✕
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Interactive Protractor (រ៉ាប័រទ័រ 180°) */}
        {overlays.protractor.open && (
          <div
            data-testid="geo-protractor"
            onPointerDown={(e) => startOverlayDrag('protractor', e)}
            onPointerMove={(e) => moveOverlayDrag('protractor', e)}
            onPointerUp={endOverlayDrag}
            style={{
              left: `${overlays.protractor.x}px`,
              top: `${overlays.protractor.y}px`,
              transform: `rotate(${overlays.protractor.rotation}deg)`,
              transformOrigin: 'center bottom',
            }}
            className="absolute z-20 cursor-move select-none"
          >
            <div className="relative w-72 h-40">
              <svg viewBox="0 0 300 160" className="w-full h-full drop-shadow-md">
                <path
                  d="M 10,150 A 140,140 0 0,1 290,150 Z"
                  fill="rgba(168, 85, 247, 0.2)"
                  stroke="#7e22ce"
                  strokeWidth="2"
                />
                <path
                  d="M 60,150 A 90,90 0 0,1 240,150 Z"
                  fill="rgba(255, 255, 255, 0.4)"
                  stroke="#7e22ce"
                  strokeWidth="1"
                />
                <line
                  x1="150"
                  y1="150"
                  x2="150"
                  y2="10"
                  stroke="#7e22ce"
                  strokeDasharray="3,3"
                  strokeWidth="1"
                />
                <circle cx="150" cy="150" r="4" fill="#dc2626" />
                <text x="142" y="26" fontSize="10" fontWeight="bold" fill="#6b21a8">
                  90°
                </text>
                <text x="20" y="144" fontSize="9" fontWeight="bold" fill="#6b21a8">
                  180°
                </text>
                <text x="262" y="144" fontSize="9" fontWeight="bold" fill="#6b21a8">
                  0°
                </text>
              </svg>
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1">
                <button
                  type="button"
                  aria-label="បង្វិលរ៉ាប័រទ័រទៅឆ្វេង"
                  onClick={() => rotateOverlay('protractor', -5)}
                  className="px-1.5 py-0.5 bg-white/90 dark:bg-slate-800 border rounded text-xs font-bold"
                >
                  ↺
                </button>
                <button
                  type="button"
                  aria-label="បង្វិលរ៉ាប័រទ័រទៅស្តាំ"
                  onClick={() => rotateOverlay('protractor', 5)}
                  className="px-1.5 py-0.5 bg-white/90 dark:bg-slate-800 border rounded text-xs font-bold"
                >
                  ↻
                </button>
                <button
                  type="button"
                  aria-label="បិទរ៉ាប័រទ័រ"
                  onClick={() => toggleOverlay('protractor')}
                  className="px-1.5 py-0.5 bg-rose-500 text-white rounded text-xs font-bold"
                >
                  ✕
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Self-Assessment & Next Controls */}
      <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            វាយតម្លៃខ្លួនឯង៖
          </span>
          <button
            type="button"
            onClick={() => {
              onPlaySound('correct');
              onRateQuestion(currentQ.id, true);
              onNotify('អស្ចារ្យ! បានកត់ត្រាថាធ្វើបានល្អ', 'success');
            }}
            className="px-4 py-2 rounded-xl bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <ThumbsUp className="w-4 h-4" />
            <span>ធ្វើបានល្អ</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onPlaySound('wrong');
              onRateQuestion(currentQ.id, false);
              onNotify('បានកត់ត្រាទុកក្នុងបញ្ជីត្រូវហាត់បន្ថែម', 'warning');
            }}
            className="px-4 py-2 rounded-xl bg-rose-100 hover:bg-rose-200 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <AlertTriangle className="w-4 h-4" />
            <span>ត្រូវហាត់បន្ថែម</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 disabled:opacity-50 text-xs font-bold"
          >
            មុន
          </button>
          <button
            type="button"
            onClick={() => {
              if (currentIndex < total - 1) {
                setCurrentIndex((prev) => prev + 1);
              } else {
                onNotify('អ្នកបានបញ្ចប់លំហាត់ទាំងអស់ហើយ!', 'success');
              }
            }}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold"
          >
            បន្ទាប់
          </button>
        </div>
      </div>
    </div>
  );
};
