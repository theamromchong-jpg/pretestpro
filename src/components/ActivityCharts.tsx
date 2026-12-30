import React, { useState } from 'react';
import type { DailyChartPoint, TrendChartPoint } from '../utils/activityTracker';

interface ActivityBarChartProps {
  data: DailyChartPoint[];
  metric: 'minutes' | 'count';
}

export const ActivityBarChart: React.FC<ActivityBarChartProps> = ({ data, metric }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 640;
  const height = 220;
  const padLeft = 40;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 34;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const getVals = (d: DailyChartPoint) =>
    metric === 'minutes'
      ? {
          study: d.studyMinutes,
          exam: d.examMinutes,
          work: d.workMinutes,
          total: d.totalMinutes,
          unit: 'នាទី',
        }
      : {
          study: d.studyCount,
          exam: d.examCount,
          work: d.workCount,
          total: d.totalCount,
          unit: 'ដង',
        };

  const maxVal = Math.max(
    metric === 'minutes' ? 10 : 4,
    ...data.map((d) => getVals(d).total)
  );
  const niceMax = Math.ceil(maxVal / (metric === 'minutes' ? 10 : 2)) * (metric === 'minutes' ? 10 : 2);
  const stepX = chartW / Math.max(1, data.length);
  const barW = Math.min(34, Math.max(8, stepX * 0.62));

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(niceMax * t));
  const hasAny = data.some((d) => getVals(d).total > 0);
  const activePoint = hoverIdx !== null ? data[hoverIdx] : null;
  const activeVals = activePoint ? getVals(activePoint) : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-blue-600" />
            បានរៀន
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
            បានប្រឡង
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
            ការងារទូទៅ
          </span>
        </div>
        {activePoint && activeVals ? (
          <span className="font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
            {activePoint.dateKey} · សរុប {activeVals.total} {activeVals.unit} (រៀន {activeVals.study} · ប្រឡង {activeVals.exam} · ការងារ {activeVals.work})
          </span>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">
            ប៉ះលើសសរដើម្បីមើលព័ត៌មានលម្អិត
          </span>
        )}
      </div>

      <div className="relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-56 min-w-[320px]"
          role="img"
          aria-label="ក្រាបសសរសកម្មភាពប្រចាំថ្ងៃ"
        >
          {ticks.map((t) => {
            const y = padTop + chartH - (t / Math.max(1, niceMax)) * chartH;
            return (
              <g key={t}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  className="stroke-slate-200 dark:stroke-slate-700"
                  strokeDasharray={t === 0 ? undefined : '4 4'}
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 text-[11px] tabular-nums"
                >
                  {t}
                </text>
              </g>
            );
          })}

          {data.map((d, idx) => {
            const vals = getVals(d);
            const cx = padLeft + stepX * idx + stepX / 2;
            const x = cx - barW / 2;
            const hStudy = (vals.study / Math.max(1, niceMax)) * chartH;
            const hExam = (vals.exam / Math.max(1, niceMax)) * chartH;
            const hWork = (vals.work / Math.max(1, niceMax)) * chartH;
            const yStudy = padTop + chartH - hStudy;
            const yExam = yStudy - hExam;
            const yWork = yExam - hWork;
            const showLabel = data.length <= 10 || idx % Math.ceil(data.length / 8) === 0 || idx === data.length - 1;
            const isHovered = hoverIdx === idx;

            return (
              <g
                key={d.dateKey}
                className="cursor-pointer"
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
                onClick={() => setHoverIdx(hoverIdx === idx ? null : idx)}
              >
                <rect
                  x={padLeft + stepX * idx}
                  y={padTop}
                  width={stepX}
                  height={chartH}
                  className={isHovered ? 'fill-slate-100/80 dark:fill-slate-700/40' : 'fill-transparent'}
                />
                {vals.study > 0 && (
                  <rect
                    x={x}
                    y={yStudy}
                    width={barW}
                    height={Math.max(2, hStudy)}
                    rx={vals.exam === 0 && vals.work === 0 ? 4 : 0}
                    className="fill-blue-600 transition-opacity"
                  />
                )}
                {vals.exam > 0 && (
                  <rect
                    x={x}
                    y={yExam}
                    width={barW}
                    height={Math.max(2, hExam)}
                    rx={vals.work === 0 ? 4 : 0}
                    className="fill-amber-500 transition-opacity"
                  />
                )}
                {vals.work > 0 && (
                  <rect
                    x={x}
                    y={yWork}
                    width={barW}
                    height={Math.max(2, hWork)}
                    rx={4}
                    className="fill-emerald-500 transition-opacity"
                  />
                )}
                {showLabel && (
                  <text
                    x={cx}
                    y={height - 10}
                    textAnchor="middle"
                    className="fill-slate-500 dark:fill-slate-400 text-[10px] tabular-nums"
                  >
                    {d.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {!hasAny && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="text-xs font-medium text-slate-400 dark:text-slate-500 bg-white/90 dark:bg-slate-800/90 px-3 py-1.5 rounded-lg">
              មិនទាន់មានទិន្នន័យក្នុងកាលបរិច្ឆេទនេះនៅឡើយទេ
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

interface ProgressLineChartProps {
  data: TrendChartPoint[];
  series: 'accuracy' | 'xp';
}

export const ProgressLineChart: React.FC<ProgressLineChartProps> = ({ data, series }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 640;
  const height = 220;
  const padLeft = 44;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 34;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const isAcc = series === 'accuracy';
  const maxVal = isAcc
    ? 100
    : Math.max(100, Math.ceil(Math.max(...data.map((d) => d.cumulativeXp), 0) / 50) * 50);

  const ticks = isAcc
    ? [0, 25, 50, 75, 100]
    : [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(maxVal * t));

  const xFor = (i: number) =>
    data.length <= 1 ? padLeft + chartW / 2 : padLeft + (i / (data.length - 1)) * chartW;
  const yFor = (val: number) =>
    padTop + chartH - (Math.max(0, Math.min(maxVal, val)) / Math.max(1, maxVal)) * chartH;

  const validPoints = data
    .map((d, idx) => ({
      idx,
      x: xFor(idx),
      val: isAcc ? d.accuracyPct : d.cumulativeXp,
      raw: d,
    }))
    .filter((p): p is { idx: number; x: number; val: number; raw: TrendChartPoint } => p.val !== null);

  const linePath = validPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${yFor(p.val).toFixed(1)}`)
    .join(' ');

  const areaPath =
    validPoints.length > 0
      ? `${linePath} L ${validPoints[validPoints.length - 1].x.toFixed(1)} ${(
          padTop + chartH
        ).toFixed(1)} L ${validPoints[0].x.toFixed(1)} ${(padTop + chartH).toFixed(1)} Z`
      : '';

  const hasMeaningful = isAcc
    ? validPoints.length > 0
    : validPoints.some((p) => p.val > 0);
  const activePoint = hoverIdx !== null ? data[hoverIdx] : null;
  const gradId = isAcc ? 'trendAccGrad' : 'trendXpGrad';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <span
            className={`w-2.5 h-2.5 rounded-full ${isAcc ? 'bg-indigo-600' : 'bg-amber-500'}`}
          />
          {isAcc ? 'និន្នាការភាពត្រឹមត្រូវប្រចាំថ្ងៃ (%)' : 'កំណើន XP សរុបតាមថ្ងៃ'}
        </span>
        {activePoint ? (
          <span className="font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
            {activePoint.dateKey} ·{' '}
            {isAcc
              ? activePoint.accuracyPct !== null
                ? `ភាពត្រឹមត្រូវ ${activePoint.accuracyPct}%`
                : 'គ្មានសំណួរ'
              : `XP សរុប ${activePoint.cumulativeXp} (+${activePoint.dailyXp})`}
          </span>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">
            ប៉ះលើចំណុចក្រាបដើម្បីមើលតម្លៃ
          </span>
        )}
      </div>

      <div className="relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-56 min-w-[320px]"
          role="img"
          aria-label="ក្រាបខ្សែវឌ្ឍនភាព"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={isAcc ? '#4f46e5' : '#f59e0b'}
                stopOpacity="0.24"
              />
              <stop
                offset="100%"
                stopColor={isAcc ? '#4f46e5' : '#f59e0b'}
                stopOpacity="0.01"
              />
            </linearGradient>
          </defs>

          {ticks.map((t) => {
            const y = yFor(t);
            return (
              <g key={t}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  className="stroke-slate-200 dark:stroke-slate-700"
                  strokeDasharray={t === 0 ? undefined : '4 4'}
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 text-[11px] tabular-nums"
                >
                  {isAcc ? `${t}%` : t}
                </text>
              </g>
            );
          })}

          {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke={isAcc ? '#4f46e5' : '#f59e0b'}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {data.map((d, idx) => {
            const showLabel =
              data.length <= 10 ||
              idx % Math.ceil(data.length / 8) === 0 ||
              idx === data.length - 1;
            const val = isAcc ? d.accuracyPct : d.cumulativeXp;
            const cx = xFor(idx);
            const cy = val !== null ? yFor(val) : null;
            const isHovered = hoverIdx === idx;
            return (
              <g
                key={d.dateKey}
                className="cursor-pointer"
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
                onClick={() => setHoverIdx(hoverIdx === idx ? null : idx)}
              >
                <rect
                  x={cx - Math.max(10, chartW / Math.max(2, data.length * 2))}
                  y={padTop}
                  width={Math.max(20, chartW / Math.max(1, data.length))}
                  height={chartH}
                  fill="transparent"
                />
                {cy !== null && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isHovered ? 6 : validPoints.length <= 12 ? 4 : 2.5}
                    className={
                      isAcc
                        ? 'fill-indigo-600 stroke-white dark:stroke-slate-800'
                        : 'fill-amber-500 stroke-white dark:stroke-slate-800'
                    }
                    strokeWidth="2"
                  />
                )}
                {showLabel && (
                  <text
                    x={cx}
                    y={height - 10}
                    textAnchor="middle"
                    className="fill-slate-500 dark:fill-slate-400 text-[10px] tabular-nums"
                  >
                    {d.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {!hasMeaningful && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="text-xs font-medium text-slate-400 dark:text-slate-500 bg-white/90 dark:bg-slate-800/90 px-3 py-1.5 rounded-lg">
              មិនទាន់មានទិន្នន័យវឌ្ឍនភាពក្នុងកាលបរិច្ឆេទនេះនៅឡើយទេ
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
