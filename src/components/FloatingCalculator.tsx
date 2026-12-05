import React, { useEffect, useRef, useState } from 'react';
import { Calculator, X } from 'lucide-react';
import {
  evaluateMathExpression,
  evaluateMathFunc,
  type ScientificFunc,
} from '../utils/examLogic';

interface FloatingCalculatorProps {
  open: boolean;
  onClose: () => void;
}

export const FloatingCalculator: React.FC<FloatingCalculatorProps> = ({
  open,
  onClose,
}) => {
  const calcRef = useRef<HTMLDivElement | null>(null);
  const [expression, setExpression] = useState<string>('');
  const [history, setHistory] = useState<string>('');
  const [errorDisplay, setErrorDisplay] = useState<boolean>(false);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(
    null
  );

  const dragState = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    initialLeft: number;
    initialTop: number;
  }>({ active: false, startX: 0, startY: 0, initialLeft: 0, initialTop: 0 });

  useEffect(() => {
    const onMove = (clientX: number, clientY: number) => {
      if (!dragState.current.active || !calcRef.current) return;
      const el = calcRef.current;
      const dx = clientX - dragState.current.startX;
      const dy = clientY - dragState.current.startY;
      const nextLeft = Math.max(
        8,
        Math.min(
          window.innerWidth - el.offsetWidth - 8,
          dragState.current.initialLeft + dx
        )
      );
      const nextTop = Math.max(
        8,
        Math.min(
          window.innerHeight - el.offsetHeight - 8,
          dragState.current.initialTop + dy
        )
      );
      setPosition({ left: nextLeft, top: nextTop });
    };

    const handleMouseMove = (e: MouseEvent) => onMove(e.clientX, e.clientY);
    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) onMove(e.touches[0].clientX, e.touches[0].clientY);
    };
    const handleEnd = () => {
      dragState.current.active = false;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleEnd);
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleEnd);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleEnd);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleEnd);
    };
  }, []);

  if (!open) return null;

  const startDrag = (clientX: number, clientY: number) => {
    if (!calcRef.current) return;
    const rect = calcRef.current.getBoundingClientRect();
    dragState.current = {
      active: true,
      startX: clientX,
      startY: clientY,
      initialLeft: rect.left,
      initialTop: rect.top,
    };
    setPosition({ left: rect.left, top: rect.top });
  };

  const handleInput = (val: string) => {
    setErrorDisplay(false);
    setExpression((prev) => {
      if (prev === '0' && /^[0-9]$/.test(val)) return val;
      return prev + val;
    });
  };

  const handleClear = () => {
    setErrorDisplay(false);
    setExpression('');
    setHistory('');
  };

  const handleBackspace = () => {
    setErrorDisplay(false);
    setExpression((prev) => {
      if (prev.endsWith('Math.PI')) return prev.slice(0, -7);
      return prev.slice(0, -1);
    });
  };

  const handleFunc = (fn: ScientificFunc) => {
    try {
      const { result, inputValue } = evaluateMathFunc(fn, expression);
      setErrorDisplay(false);
      setHistory(`${fn}(${inputValue})`);
      setExpression(String(result));
    } catch {
      setErrorDisplay(true);
      setExpression('');
    }
  };

  const handleEvaluate = () => {
    if (!expression.trim()) return;
    try {
      const displayExpr = expression.replace(/Math\.PI/g, 'π');
      const result = evaluateMathExpression(expression);
      setErrorDisplay(false);
      setHistory(`${displayExpr} =`);
      setExpression(String(result));
    } catch {
      setErrorDisplay(true);
      setExpression('');
    }
  };

  const displayValue = errorDisplay
    ? 'Error'
    : expression.replace(/Math\.PI/g, 'π') || '0';

  return (
    <aside
      ref={calcRef}
      id="floating-calculator"
      aria-label="ម៉ាស៊ីនគិតលេខវិទ្យាសាស្ត្រ"
      style={
        position
          ? { left: `${position.left}px`, top: `${position.top}px` }
          : undefined
      }
      className={`fixed z-40 w-72 bg-white/95 dark:bg-slate-800/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl select-none ${
        position ? '' : 'top-24 left-4 sm:left-10'
      }`}
    >
      <div
        id="calc-drag-handle"
        onMouseDown={(e) => startDrag(e.clientX, e.clientY)}
        onTouchStart={(e) => {
          if (e.touches[0]) startDrag(e.touches[0].clientX, e.touches[0].clientY);
        }}
        className="flex items-center justify-between px-3.5 py-2 bg-slate-100/90 dark:bg-slate-700/90 rounded-t-2xl cursor-move border-b border-slate-200 dark:border-slate-600"
      >
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
          <Calculator className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span>ម៉ាស៊ីនគិតលេខ</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="បិទម៉ាស៊ីនគិតលេខ"
          className="p-1 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-lg text-slate-500 dark:text-slate-300"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3 space-y-2.5">
        <div className="bg-slate-100 dark:bg-slate-900 p-2.5 rounded-xl text-right border border-slate-200 dark:border-slate-700">
          <div
            data-testid="calc-history"
            className="text-[11px] text-slate-400 h-4 overflow-hidden font-mono"
          >
            {history}
          </div>
          <input
            type="text"
            data-testid="calc-display"
            aria-label="លទ្ធផលម៉ាស៊ីនគិតលេខ"
            value={displayValue}
            readOnly
            className="w-full bg-transparent text-right text-xl font-bold font-mono outline-none text-slate-800 dark:text-white"
          />
        </div>

        {/* Scientific Row */}
        <div className="grid grid-cols-5 gap-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => handleFunc('sin')}
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-blue-100 dark:hover:bg-slate-600 transition"
          >
            sin
          </button>
          <button
            type="button"
            onClick={() => handleFunc('cos')}
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-blue-100 dark:hover:bg-slate-600 transition"
          >
            cos
          </button>
          <button
            type="button"
            onClick={() => handleFunc('tan')}
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-blue-100 dark:hover:bg-slate-600 transition"
          >
            tan
          </button>
          <button
            type="button"
            onClick={() => handleFunc('sqrt')}
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-blue-100 dark:hover:bg-slate-600 transition"
          >
            √
          </button>
          <button
            type="button"
            onClick={() => handleFunc('sq')}
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-blue-100 dark:hover:bg-slate-600 transition"
          >
            x²
          </button>
          <button
            type="button"
            onClick={() => handleInput('(')}
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-blue-100 dark:hover:bg-slate-600 transition"
          >
            (
          </button>
          <button
            type="button"
            onClick={() => handleInput(')')}
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-blue-100 dark:hover:bg-slate-600 transition"
          >
            )
          </button>
          <button
            type="button"
            onClick={() => handleInput('Math.PI')}
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-blue-100 dark:hover:bg-slate-600 transition"
          >
            π
          </button>
          <button
            type="button"
            onClick={() => handleFunc('log')}
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-blue-100 dark:hover:bg-slate-600 transition"
          >
            log
          </button>
          <button
            type="button"
            onClick={() => handleFunc('ln')}
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-blue-100 dark:hover:bg-slate-600 transition"
          >
            ln
          </button>
        </div>

        {/* Main Keypad */}
        <div className="grid grid-cols-4 gap-1.5 text-sm font-bold">
          <button
            type="button"
            onClick={handleClear}
            className="p-2.5 rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-400 hover:bg-rose-200 transition"
          >
            AC
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            className="p-2.5 rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 hover:bg-amber-200 transition"
          >
            ⌫
          </button>
          <button
            type="button"
            onClick={() => handleInput('%')}
            className="p-2.5 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 transition"
          >
            %
          </button>
          <button
            type="button"
            onClick={() => handleInput('/')}
            className="p-2.5 rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400 hover:bg-blue-200 transition"
          >
            ÷
          </button>

          {['7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleInput(digit)}
              className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700/60 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleInput('*')}
            className="p-2.5 rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400 hover:bg-blue-200 transition"
          >
            ×
          </button>

          {['4', '5', '6'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleInput(digit)}
              className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700/60 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleInput('-')}
            className="p-2.5 rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400 hover:bg-blue-200 transition"
          >
            −
          </button>

          {['1', '2', '3'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleInput(digit)}
              className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700/60 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleInput('+')}
            className="p-2.5 rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400 hover:bg-blue-200 transition"
          >
            +
          </button>

          <button
            type="button"
            onClick={() => handleInput('0')}
            className="col-span-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700/60 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => handleInput('.')}
            className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700/60 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
          >
            .
          </button>
          <button
            type="button"
            onClick={handleEvaluate}
            className="p-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition"
          >
            =
          </button>
        </div>
      </div>
    </aside>
  );
};
