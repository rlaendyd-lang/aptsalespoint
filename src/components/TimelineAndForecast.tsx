'use client';

import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Sparkles,
} from 'lucide-react';
import { getScoreGradeInfo } from '@/lib/scoring';
import {
  buildFiveYearTimelineAndForecast,
  predictScoreForTargetDate,
} from '@/lib/timelineForecast';
import { RegionAnalysisResult } from '@/types/analysis';

interface TimelineAndForecastProps {
  data: RegionAnalysisResult;
}

/**
 * 5년/10년 목표 점수 요약 + 20년 궤적 차트 + 연도별 상세 이력 아코디언
 */
export default function TimelineAndForecast({ data }: TimelineAndForecastProps) {
  const now = useMemo(() => new Date(), []);
  const defaultTargetYear = now.getFullYear() + 2;
  const defaultTargetMonth = now.getMonth() + 1;

  const [targetYearMonth, setTargetYearMonth] = useState<string>(
    `${defaultTargetYear}-${String(defaultTargetMonth).padStart(2, '0')}`
  );
  const [showPastEvents, setShowPastEvents] = useState<boolean>(false);

  const timeline = useMemo(() => buildFiveYearTimelineAndForecast(data, now), [data, now]);

  const [parsedYear, parsedMonth] = useMemo(() => {
    const parts = targetYearMonth.split('-');
    const y = Number(parts[0]) || defaultTargetYear;
    const m = Number(parts[1]) || defaultTargetMonth;
    return [y, m];
  }, [targetYearMonth, defaultTargetYear, defaultTargetMonth]);

  const prediction = useMemo(
    () => predictScoreForTargetDate(timeline, parsedYear, parsedMonth, now),
    [timeline, parsedYear, parsedMonth, now]
  );

  const predGradeInfo = getScoreGradeInfo(prediction.totalScore);

  const setQuickOffset = (months: number) => {
    const d = new Date(now.getFullYear(), now.getMonth() + months, 1);
    setTargetYearMonth(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    );
  };

  const minMonthStr = `${now.getFullYear() - 10}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const maxMonthStr = `${now.getFullYear() + 10}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const curScore = data.scores.totalScore;
  const target5Y = data.forecast5Y?.targetScore ?? curScore;
  const target10Y = data.forecast10Y?.targetScore ?? target5Y;

  return (
    <section className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 sm:p-5 shadow-lg space-y-4">
      {/* 상단 헤더 */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400">
            <CalendarClock className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
              20년 가치 변화 전망
            </h3>
            <p className="text-[11px] text-slate-400 truncate">
              {data.region} 과거 10년 ~ 미래 10년 궤적
            </p>
          </div>
        </div>
      </div>

      {/* 1. 상단 핵심 요약: 현재 -> 5년 뒤 -> 10년 뒤 목표 점수 */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-[#334155] bg-[#0F172A]/80 p-3 text-center">
          <span className="block text-[11px] font-semibold text-slate-400">현재 점수</span>
          <span className="mt-0.5 block text-xl sm:text-2xl font-black text-white tabular-nums">
            {curScore}점
          </span>
        </div>

        <div className="rounded-xl border border-violet-500/40 bg-violet-500/10 p-3 text-center relative">
          <ArrowRight className="hidden sm:block absolute -left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
          <span className="block text-[11px] font-semibold text-violet-300">5년 뒤 목표</span>
          <span className="mt-0.5 block text-xl sm:text-2xl font-black text-violet-200 tabular-nums">
            {target5Y}점
          </span>
          <span className="text-[10px] font-bold text-emerald-300 tabular-nums">
            {target5Y - curScore >= 0 ? `+${target5Y - curScore}` : target5Y - curScore}점
          </span>
        </div>

        <div className="rounded-xl border border-sky-500/40 bg-sky-500/10 p-3 text-center relative">
          <ArrowRight className="hidden sm:block absolute -left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
          <span className="block text-[11px] font-semibold text-sky-300">10년 뒤 목표</span>
          <span className="mt-0.5 block text-xl sm:text-2xl font-black text-sky-200 tabular-nums">
            {target10Y}점
          </span>
          <span className="text-[10px] font-bold text-emerald-300 tabular-nums">
            {target10Y - curScore >= 0 ? `+${target10Y - curScore}` : target10Y - curScore}점
          </span>
        </div>
      </div>

      {/* 2. 핵심 20년 궤적 꺾은선 차트 */}
      <div className="h-56 w-full rounded-xl border border-[#334155] bg-[#0F172A]/75 p-2.5">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={timeline} margin={{ top: 24, right: 20, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
            <XAxis
              dataKey="label"
              interval={3}
              tick={{ fill: '#94A3B8', fontSize: 10 }}
            />
            <YAxis domain={[20, 100]} tick={{ fill: '#94A3B8', fontSize: 10 }} />
            <Tooltip
              contentStyle={{
                backgroundColor: '#0F172A',
                borderColor: '#334155',
                borderRadius: '10px',
                fontSize: '12px',
                color: '#F8FAFC',
              }}
              formatter={(value) => [`${value}점`, '종합 점수']}
              labelFormatter={(label, payload) => {
                const pt = payload?.[0]?.payload;
                return pt ? `${pt.yearMonth} (${label})` : String(label);
              }}
            />
            <ReferenceLine
              x="현재"
              stroke="#38BDF8"
              strokeDasharray="4 4"
              label={{ value: '현재', fill: '#38BDF8', fontSize: 10, position: 'top' }}
            />
            <Line
              type="monotone"
              dataKey="totalScore"
              stroke="#A78BFA"
              strokeWidth={2.5}
              dot={{ r: 2.5, fill: '#A78BFA' }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* 3. 시점별 타임머신 예측 카드 */}
      <div className="rounded-xl border border-violet-500/30 bg-[#0F172A]/80 p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="forecast-month-picker"
            className="text-xs font-bold text-violet-300 flex items-center gap-1.5"
          >
            <Sparkles className="h-3.5 w-3.5" />
            원하는 시점 선택
          </label>

          <input
            id="forecast-month-picker"
            type="month"
            min={minMonthStr}
            max={maxMonthStr}
            value={targetYearMonth}
            onChange={(e) => {
              if (e.target.value) setTargetYearMonth(e.target.value);
            }}
            className="rounded-lg border border-[#334155] bg-[#1E293B] px-2.5 py-1 text-xs font-semibold text-white tabular-nums focus:border-violet-400 focus:outline-none"
          />
        </div>

        {/* 빠른 시점 선택 칩 (가로 스크롤 1줄 + 우측 페이드 힌트) */}
        <div className="relative">
          <div className="flex flex-nowrap gap-1.5 overflow-x-auto no-scrollbar pr-6">
            {[
              { label: '-10년', months: -120 },
              { label: '-5년', months: -60 },
              { label: '+1년', months: 12 },
              { label: '+3년', months: 36 },
              { label: '+5년', months: 60 },
              { label: '+7년', months: 84 },
              { label: '+10년', months: 120 },
            ].map((btn) => (
              <button
                key={btn.label}
                type="button"
                onClick={() => setQuickOffset(btn.months)}
                className="shrink-0 rounded-full border border-[#334155] bg-[#1E293B] px-3 py-1 text-[11px] font-semibold text-slate-300 hover:border-violet-400 hover:text-violet-300 whitespace-nowrap"
              >
                {btn.label}
              </button>
            ))}
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-[#0F172A] to-transparent" />
        </div>

        {/* 지정 시점 예측 결과 */}
        <div className="rounded-xl border border-[#334155] bg-[#1E293B]/90 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[11px] text-slate-400">
                {prediction.yearMonth} 예상 점수
              </span>
              <div className="flex items-baseline gap-1.5">
                <span
                  className={`text-2xl font-extrabold tabular-nums ${predGradeInfo.colorClass}`}
                >
                  {prediction.totalScore}점
                </span>
                <span className="text-xs text-slate-400 tabular-nums">
                  (현재 대비{' '}
                  {prediction.totalScore - curScore >= 0
                    ? `+${prediction.totalScore - curScore}`
                    : prediction.totalScore - curScore}
                  )
                </span>
              </div>
            </div>

            <span
              className={`rounded-xl border px-2.5 py-1 text-xs font-bold ${predGradeInfo.bgClass} ${predGradeInfo.borderClass} ${predGradeInfo.colorClass}`}
            >
              {prediction.grade} · {prediction.gradeDescription}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5 text-center text-[11px] pt-1.5 border-t border-slate-700/60 tabular-nums">
            <div className="rounded-lg bg-[#0F172A] p-1.5">
              <span className="block text-[10px] text-slate-400">입지</span>
              <span className="font-bold text-emerald-400">{prediction.locationInfra}</span>
            </div>
            <div className="rounded-lg bg-[#0F172A] p-1.5">
              <span className="block text-[10px] text-slate-400">가격</span>
              <span className="font-bold text-sky-400">{prediction.priceSupply}</span>
            </div>
            <div className="rounded-lg bg-[#0F172A] p-1.5">
              <span className="block text-[10px] text-slate-400">정책</span>
              <span className="font-bold text-violet-400">{prediction.policyDev}</span>
            </div>
            <div className="rounded-lg bg-[#0F172A] p-1.5">
              <span className="block text-[10px] text-slate-400">심리</span>
              <span className="font-bold text-amber-400">{prediction.sentimentMomentum}</span>
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">{prediction.catalyst}</p>

          {prediction.sourceUrl && (
            <a
              href={prediction.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/20 transition"
            >
              <ExternalLink className="h-3 w-3 shrink-0" />
              <span>출처: {prediction.sourceTitle || '원문 보기'}</span>
            </a>
          )}
        </div>
      </div>

      {/* 4. 연도별 상세 이력 보기 아코디언 (기본 접힘) */}
      <div className="rounded-xl border border-[#334155] bg-[#0F172A]/60 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowPastEvents((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-xs sm:text-sm font-bold text-slate-200 hover:bg-slate-800/40 transition"
        >
          <span>연도별 상세 이력 보기 ({timeline.length}개 시점)</span>
          {showPastEvents ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {showPastEvents && (
          <div className="max-h-72 overflow-y-auto dark-scrollbar space-y-1.5 p-3 pt-1 border-t border-slate-800 animate-fadeIn">
            {timeline.map((pt) => (
              <div
                key={pt.monthOffset}
                className={`rounded-xl border p-2.5 text-xs flex items-start justify-between gap-3 ${
                  pt.phase === 'current'
                    ? 'border-sky-500/40 bg-sky-500/10'
                    : pt.phase === 'forecast'
                    ? 'border-violet-500/30 bg-violet-500/5'
                    : 'border-[#334155] bg-[#1E293B]/70'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-white tabular-nums">
                      {pt.yearMonth} ({pt.label})
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {pt.phase === 'past'
                        ? '과거 추정'
                        : pt.phase === 'current'
                        ? '현재'
                        : '미래 예측'}
                    </span>
                    {pt.milestoneTag && (
                      <span className="rounded bg-slate-800 border border-slate-600/80 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                        {pt.milestoneTag}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-300 leading-snug">{pt.catalyst}</p>
                  {pt.sourceUrl && (
                    <a
                      href={pt.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-400 hover:text-sky-300 underline underline-offset-2"
                    >
                      <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                      <span>출처: {pt.sourceTitle || '원문 보기'}</span>
                    </a>
                  )}
                </div>
                <span className="shrink-0 font-extrabold text-emerald-400 tabular-nums">
                  {pt.totalScore}점
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
