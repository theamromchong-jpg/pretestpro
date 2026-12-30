import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Clock,
  Eye,
  Layers,
  Trash2,
} from 'lucide-react';
import {
  formatDurationKhmer,
  formatKhmerDateTime,
  toLocalDateKey,
} from '../utils/activityTracker';
import {
  DEFAULT_USAGE_FILTER,
  USAGE_SECTIONS,
  USAGE_SECTION_MAP,
  buildDailyUsageSeries,
  buildSectionBreakdown,
  buildUsageSummary,
  filterUsageLogs,
  type UsageFilterState,
  type UsageLogEntry,
} from '../utils/usageTracker';

interface UsageAnalyticsPanelProps {
  logs: UsageLogEntry[];
  onDeleteLog: (id: string) => void;
  onClearAllLogs: () => void;
}

export const UsageAnalyticsPanel: React.FC<UsageAnalyticsPanelProps> = ({
  logs,
  onDeleteLog,
  onClearAllLogs,
}) => {
  const [filter, setFilter] = useState<UsageFilterState>(DEFAULT_USAGE_FILTER);
  const [chartDays, setChartDays] = useState<7 | 14 | 30>(14);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [confirmClear, setConfirmClear] = useState<boolean>(false);

  const filteredLogs = useMemo(
    () => filterUsageLogs(logs, filter),
    [logs, filter]
  );

  const summary = useMemo(
    () => buildUsageSummary(filteredLogs),
    [filteredLogs]
  );

  const breakdown = useMemo(
    () => buildSectionBreakdown(filteredLogs),
    [filteredLogs]
  );

  const dailySeries = useMemo(
    () => buildDailyUsageSeries(filteredLogs, chartDays),
    [filteredLogs, chartDays]
  );

  // SVG bar chart geometry
  const width = 640;
  const height = 210;
  const padLeft = 42;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 34;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const maxMin = Math.max(5, ...dailySeries.map((d) => d.minutes));
  const niceMax = Math.ceil(maxMin / 5) * 5;
  const stepX = chartW / Math.max(1, dailySeries.length);
  const barW = Math.min(34, Math.max(8, stepX * 0.62));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(niceMax * t));
  const activePoint = hoverIdx !== null ? dailySeries[hoverIdx] : null;
  const hasChartData = dailySeries.some((d) => d.durationSec > 0);
  const maxSectionSec = Math.max(1, ...breakdown.map((b) => b.totalSec));

  return (
    <div className="space-y-6" data-testid="usage-analytics-panel">
      {/* Filter Bar */}
      <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900/60 rounded-lg">
            {(
              [
                { id: 'today', label: 'ថ្ងៃនេះ' },
                { id: '7d', label: '7 ថ្ងៃ' },
                { id: '30d', label: '30 ថ្ងៃ' },
                { id: 'all', label: 'ទាំងអស់' },
                { id: 'custom', label: 'កំណត់ថ្ងៃ/ម៉ោង' },
              ] as { id: UsageFilterState['preset']; label: string }[]
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setFilter((prev) => ({
                    ...prev,
                    preset: p.id,
                    ...(p.id === 'custom' && !prev.fromDate
                      ? {
                          fromDate: toLocalDateKey(Date.now() - 6 * 86_400_000),
                          toDate: toLocalDateKey(Date.now()),
                        }
                      : {}),
                  }));
                  if (p.id === '7d') setChartDays(7);
                  else if (p.id === '30d') setChartDays(30);
                }}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition whitespace-nowrap ${
                  filter.preset === p.id
                    ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="usage-section-filter" className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
              ផ្នែក:
            </label>
            <select
              id="usage-section-filter"
              value={filter.section}
              onChange={(e) =>
                setFilter((prev) => ({
                  ...prev,
                  section: e.target.value as UsageFilterState['section'],
                }))
              }
              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100"
            >
              <option value="all">គ្រប់ផ្នែកទាំងអស់</option>
              {USAGE_SECTIONS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filter.preset === 'custom' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-700/70">
            <label className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
              <span>ចាប់ពីថ្ងៃ</span>
              <input
                type="date"
                value={filter.fromDate}
                onChange={(e) => setFilter((prev) => ({ ...prev, fromDate: e.target.value }))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-xs tabular-nums"
              />
            </label>
            <label className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
              <span>ដល់ថ្ងៃ</span>
              <input
                type="date"
                value={filter.toDate}
                onChange={(e) => setFilter((prev) => ({ ...prev, toDate: e.target.value }))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-xs tabular-nums"
              />
            </label>
            <label className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
              <span>ចាប់ពីម៉ោង</span>
              <input
                type="time"
                value={filter.fromTime}
                onChange={(e) => setFilter((prev) => ({ ...prev, fromTime: e.target.value }))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-xs tabular-nums"
              />
            </label>
            <label className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
              <span>ដល់ម៉ោង</span>
              <input
                type="time"
                value={filter.toTime}
                onChange={(e) => setFilter((prev) => ({ ...prev, toTime: e.target.value }))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-xs tabular-nums"
              />
            </label>
          </div>
        )}
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>រយៈពេលសរុប</span>
          </div>
          <p className="text-xl font-bold text-slate-900 dark:text-white tabular-nums" data-testid="usage-total-duration">
            {formatDurationKhmer(summary.totalDurationSec)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            មធ្យម {formatDurationKhmer(summary.avgSessionSec)} / លើក
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Eye className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>ចំនួនដងចូលប្រើ</span>
          </div>
          <p className="text-xl font-bold text-slate-900 dark:text-white tabular-nums" data-testid="usage-total-visits">
            {summary.totalVisits} ដង
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {summary.activeDays} ថ្ងៃសកម្ម
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Layers className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>ផ្នែកប្រើញឹកញាប់ជាងគេ</span>
          </div>
          <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
            {summary.mostUsedSection ? summary.mostUsedSection.shortLabel : 'មិនទាន់មាន'}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {summary.mostUsedSection
              ? formatDurationKhmer(summary.mostUsedSectionSec)
              : 'ចាប់ផ្តើមប្រើកម្មវិធី'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Activity className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span>រយៈពេលសកម្មថ្ងៃនេះ</span>
          </div>
          <p className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatDurationKhmer(summary.todayDurationSec)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            រាប់ពេលបើកមើលផ្ទាល់
          </p>
        </div>
      </div>

      {/* Charts Row: Section Breakdown + Daily App Usage Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* Horizontal Breakdown Chart */}
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>ការបែងចែកពេលវេលាតាមផ្នែក</span>
            </h3>
            <span className="text-xs text-slate-400 dark:text-slate-500 tabular-nums">
              {breakdown.filter((b) => b.visits > 0).length}/{USAGE_SECTIONS.length} ផ្នែក
            </span>
          </div>

          <div className="space-y-3">
            {breakdown.map((item) => {
              const barPct = item.totalSec > 0 ? Math.max(4, Math.round((item.totalSec / maxSectionSec) * 100)) : 0;
              return (
                <div key={item.meta.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-100 truncate flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: item.meta.dotColor }}
                      />
                      {item.meta.label}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                      {formatDurationKhmer(item.totalSec)} · {item.visits} ដង · {item.sharePct}%
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 dark:bg-slate-700/70 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${item.meta.barBgClass}`}
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Daily Usage SVG Bar Chart */}
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
              <span>នាទីប្រើប្រាស់ប្រចាំថ្ងៃ</span>
            </h3>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-900/60 rounded-lg">
              {([7, 14, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setChartDays(days)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition tabular-nums ${
                    chartDays === days
                      ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {days} ថ្ងៃ
                </button>
              ))}
            </div>
          </div>

          <div className="text-xs min-h-[18px]">
            {activePoint ? (
              <span className="font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
                {activePoint.dateKey} · {activePoint.minutes} នាទី ({activePoint.visits} ដង)
              </span>
            ) : (
              <span className="text-slate-400 dark:text-slate-500">
                ប៉ះលើសសរដើម្បីមើលនាទីប្រើប្រាស់ប្រចាំថ្ងៃ
              </span>
            )}
          </div>

          <div className="relative w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-52 min-w-[300px]"
              role="img"
              aria-label="ក្រាបសសរនាទីប្រើប្រាស់កម្មវិធីប្រចាំថ្ងៃ"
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

              {dailySeries.map((d, idx) => {
                const cx = padLeft + stepX * idx + stepX / 2;
                const x = cx - barW / 2;
                const h = (d.minutes / Math.max(1, niceMax)) * chartH;
                const y = padTop + chartH - h;
                const showLabel =
                  dailySeries.length <= 14 || idx % 4 === 0 || idx === dailySeries.length - 1;
                const isHover = hoverIdx === idx;
                return (
                  <g
                    key={d.dateKey}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoverIdx(idx)}
                    onMouseLeave={() => setHoverIdx(null)}
                    onClick={() => setHoverIdx(idx)}
                  >
                    <rect
                      x={padLeft + stepX * idx}
                      y={padTop}
                      width={stepX}
                      height={chartH}
                      fill={isHover ? 'rgba(139, 92, 246, 0.08)' : 'transparent'}
                    />
                    {d.minutes > 0 && (
                      <rect
                        x={x}
                        y={y}
                        width={barW}
                        height={Math.max(3, h)}
                        rx={Math.min(5, barW / 3)}
                        fill="#7c3aed"
                        opacity={isHover ? 1 : 0.88}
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

            {!hasChartData && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <p className="text-xs text-slate-400 dark:text-slate-500 bg-white/85 dark:bg-slate-800/85 px-3 py-1.5 rounded-lg">
                  មិនទាន់មានទិន្នន័យការប្រើប្រាស់ក្នុងចន្លោះពេលនេះទេ
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Section Visit History List */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
              ប្រវត្តិចូលប្រើតាមផ្នែក ({filteredLogs.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              កត់ត្រាដោយស្វ័យប្រវត្តិពេលអ្នកប្តូរផ្នែក ឬចាកចេញពីផ្ទាំងកម្មវិធី
            </p>
          </div>

          {logs.length > 0 && (
            <div className="flex items-center gap-2">
              {confirmClear ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmClear(false);
                      onClearAllLogs();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition"
                  >
                    បញ្ជាក់សម្អាត
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition"
                  >
                    បោះបង់
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  data-testid="clear-usage-logs-btn"
                  onClick={() => setConfirmClear(true)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>សម្អាតទាំងអស់</span>
                </button>
              )}
            </div>
          )}
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Clock className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              មិនទាន់មានប្រវត្តិចូលប្រើនៅឡើយទេ
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              រាល់ពេលអ្នកចូលប្រើផ្នែកផ្សេងៗក្នុងកម្មវិធី ប្រព័ន្ធនឹងកត់ត្រារយៈពេល និងចំនួនដងនៅទីនេះដោយស្វ័យប្រវត្តិ។
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-700/70">
            {filteredLogs.slice(0, 120).map((log) => {
              const meta = USAGE_SECTION_MAP[log.section] || USAGE_SECTIONS[0];
              return (
                <div
                  key={log.id}
                  data-testid="usage-log-row"
                  className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-700/30 transition"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: meta.dotColor }}
                      />
                      <span className={`font-bold ${meta.colorClass}`}>
                        {meta.label}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                        ·
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatKhmerDateTime(log.startedAtMs)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate pl-4">
                      {meta.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 tabular-nums">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      {formatDurationKhmer(log.durationSec)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteLog(log.id)}
                      aria-label="លុបកំណត់ត្រានេះ"
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
