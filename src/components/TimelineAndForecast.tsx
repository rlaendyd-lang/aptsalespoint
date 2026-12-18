'use client';

import Image from 'next/image';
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
import type { UserMode } from '@/components/ModeSelectorModal';

interface TimelineAndForecastProps {
  data: RegionAnalysisResult;
  userMode?: UserMode;
}

/**
 * 상업용 라이트 테마: 3D 일러스트 + 5년/10년 목표 점수 요약 + 20년 궤적 차트 + 연도별 상세 이력 아코디언
 */
export default function TimelineAndForecast({
  data,
  userMode = 'pro',
}: TimelineAndForecastProps) {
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
  const pt5Y = timeline.find((p) => p.monthOffset === 60);
  const pt10Y = timeline.find((p) => p.monthOffset === 120);
  const target5Y = data.forecast5Y?.targetScore ?? pt5Y?.totalScore ?? curScore;
  const target10Y = data.forecast10Y?.targetScore ?? pt10Y?.totalScore ?? target5Y;

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-4 sm:p-6 shadow-[0_6px_24px_rgba(15,23,42,0.06)] space-y-4">
      {/* 상단 헤더 + 3D 일러스트 */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Image
            src="/assets/growth-chart-3d.jpg"
            alt="3D 미래가치 상승 그래프"
            width={64}
            height={64}
            className="w-14 h-14 sm:w-16 sm:h-16 shrink-0 rounded-2xl object-cover border border-slate-200/80 shadow-sm"
          />
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
              20년 가치 변화 전망
            </h3>
            <p className="text-xs text-slate-500 truncate">
              {data.region} 과거 10년 ~ 미래 10년 궤적
            </p>
          </div>
        </div>
      </div>

      {/* 1. 상단 핵심 요약: 현재 -> 5년 뒤 -> 10년 뒤 목표 점수 */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-center">
          <span className="block text-[11px] font-semibold text-slate-500">현재 점수</span>
          <span className="mt-0.5 block text-xl sm:text-2xl font-black text-slate-900 tabular-nums">
            {curScore}점
          </span>
        </div>

        <div className="rounded-2xl border border-violet-200 bg-violet-50 p-3 text-center relative">
          <ArrowRight className="hidden sm:block absolute -left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          <span className="block text-[11px] font-semibold text-violet-700">5년 뒤 목표</span>
          <span className="mt-0.5 block text-xl sm:text-2xl font-black text-violet-700 tabular-nums">
            {target5Y}점
          </span>
          <span className="text-[10px] font-bold text-emerald-600 tabular-nums">
            {target5Y - curScore >= 0 ? `+${target5Y - curScore}` : target5Y - curScore}점
          </span>
        </div>

        <div className="rounded-2xl border border-sky-200 bg-sky-50 p-3 text-center relative">
          <ArrowRight className="hidden sm:block absolute -left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          <span className="block text-[11px] font-semibold text-sky-700">10년 뒤 목표</span>
          <span className="mt-0.5 block text-xl sm:text-2xl font-black text-sky-700 tabular-nums">
            {target10Y}점
          </span>
          <span className="text-[10px] font-bold text-emerald-600 tabular-nums">
            {target10Y - curScore >= 0 ? `+${target10Y - curScore}` : target10Y - curScore}점
          </span>
        </div>
      </div>

      {/* 2. 핵심 20년 궤적 꺾은선 차트 */}
      <div className="h-56 w-full rounded-2xl border border-slate-200 bg-slate-50/70 p-2.5">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={timeline} margin={{ top: 24, right: 30, left: -12, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
            <XAxis
              dataKey="label"
              interval={5}
              padding={{ left: 10, right: 16 }}
              tick={{ fill: '#475569', fontSize: 10 }}
            />
            <YAxis domain={[20, 100]} tick={{ fill: '#475569', fontSize: 10 }} />
            <Tooltip
              contentStyle={{
                backgroundColor: '#FFFFFF',
                borderColor: '#E2E8F0',
                borderRadius: '10px',
                fontSize: '12px',
                color: '#0F172A',
              }}
              formatter={(value) => [`${value}점`, '종합 점수']}
              labelFormatter={(label, payload) => {
                const pt = payload?.[0]?.payload;
                return pt ? `${pt.yearMonth} (${label})` : String(label);
              }}
            />
            <ReferenceLine
              x="현재"
              stroke="#2563EB"
              strokeDasharray="4 4"
              label={{ value: '현재', fill: '#2563EB', fontSize: 10, fontWeight: 700, position: 'top' }}
            />
            <Line
              type="monotone"
              dataKey="totalScore"
              stroke="#7C3AED"
              strokeWidth={2.5}
              dot={{ r: 2.5, fill: '#7C3AED' }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* 3. 시점별 타임머신 예측 카드 */}
      <div className="rounded-2xl border border-violet-200/80 bg-violet-50/40 p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="forecast-month-picker"
            className="text-xs font-bold text-violet-700 flex items-center gap-1.5"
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
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 tabular-nums focus:border-violet-500 focus:outline-none"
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
                className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-700 hover:border-violet-400 hover:text-violet-700 whitespace-nowrap"
              >
                {btn.label}
              </button>
            ))}
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-violet-50/90 to-transparent" />
        </div>

        {/* 지정 시점 예측 결과 */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] text-slate-500">
                {prediction.yearMonth} 예상 점수
              </span>
              <div className="flex flex-wrap items-baseline gap-1.5">
                <span
                  className={`text-2xl font-extrabold tabular-nums whitespace-nowrap ${predGradeInfo.colorClass}`}
                >
                  {prediction.totalScore}점
                </span>
                <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                  (현재 대비{' '}
                  {prediction.totalScore - curScore >= 0
                    ? `+${prediction.totalScore - curScore}`
                    : prediction.totalScore - curScore}
                  )
                </span>
              </div>
            </div>

            <span
              className={`shrink-0 whitespace-nowrap rounded-xl border px-2.5 py-1 text-xs font-bold ${predGradeInfo.bgClass} ${predGradeInfo.borderClass} ${predGradeInfo.colorClass}`}
            >
              {prediction.grade} · {prediction.gradeDescription}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5 text-center text-[11px] pt-1.5 border-t border-slate-100 tabular-nums">
            <div className="rounded-lg bg-slate-50 p-1.5">
              <span className="block text-[10px] text-slate-500">입지</span>
              <span className="font-bold text-emerald-600">{prediction.locationInfra}</span>
            </div>
            <div className="rounded-lg bg-slate-50 p-1.5">
              <span className="block text-[10px] text-slate-500">가격</span>
              <span className="font-bold text-sky-600">{prediction.priceSupply}</span>
            </div>
            <div className="rounded-lg bg-slate-50 p-1.5">
              <span className="block text-[10px] text-slate-500">정책</span>
              <span className="font-bold text-violet-600">{prediction.policyDev}</span>
            </div>
            <div className="rounded-lg bg-slate-50 p-1.5">
              <span className="block text-[10px] text-slate-500">심리</span>
              <span className="font-bold text-amber-600">{prediction.sentimentMomentum}</span>
            </div>
          </div>

          <p className="text-xs text-slate-700 leading-relaxed">{prediction.catalyst}</p>

          {prediction.sourceUrl && (
            <a
              href={prediction.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 transition"
            >
              <ExternalLink className="h-3 w-3 shrink-0" />
              <span>출처: {prediction.sourceTitle || '원문 보기'}</span>
            </a>
          )}
        </div>
      </div>

      {/* 4. 연도별 상세 이력 보기 아코디언 (기본 접힘) */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowPastEvents((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-xs sm:text-sm font-bold text-slate-800 hover:bg-slate-100 transition"
        >
          <span>연도별 상세 이력 보기 ({timeline.length}개 시점)</span>
          {showPastEvents ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {showPastEvents && (
          <div className="max-h-72 overflow-y-auto dark-scrollbar space-y-1.5 p-3 pt-1 border-t border-slate-200 bg-white animate-fadeIn">
            {timeline.map((pt) => (
              <div
                key={pt.monthOffset}
                className={`rounded-xl border p-2.5 text-xs flex items-start justify-between gap-3 ${
                  pt.phase === 'current'
                    ? 'border-sky-200 bg-sky-50'
                    : pt.phase === 'forecast'
                    ? 'border-violet-200 bg-violet-50/50'
                    : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-slate-900 tabular-nums">
                      {pt.yearMonth} ({pt.label})
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {pt.phase === 'past'
                        ? '과거 추정'
                        : pt.phase === 'current'
                        ? '현재'
                        : '미래 예측'}
                    </span>
                    {pt.milestoneTag && (
                      <span className="rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">
                        {pt.milestoneTag}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 leading-snug">{pt.catalyst}</p>
                  {pt.sourceUrl && (
                    <a
                      href={pt.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-600 hover:text-sky-700 underline underline-offset-2"
                    >
                      <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                      <span>출처: {pt.sourceTitle || '원문 보기'}</span>
                    </a>
                  )}
                </div>
                <span className="shrink-0 font-extrabold text-emerald-600 tabular-nums">
                  {pt.totalScore}점
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {userMode === 'personal' && (
        <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5 space-y-1.5">
          <p className="text-xs font-extrabold text-sky-900">
            🎓 미래 교육정책 · 🤖 AI 시대 변화가 이 동네 미래 점수에 미치는 영향
          </p>
          <p className="text-xs text-slate-700 leading-relaxed">
            • <strong className="text-sky-800">교육정책:</strong>{' '}
            {data.schoolCapacity?.futureEduPolicyOutlook ||
              '고교학점제와 AI 디지털 교육 전환에 따라 학원가·학교 인프라가 안정된 핵심 주거지로의 선호가 높아집니다.'}
          </p>
          <p className="text-xs text-slate-700 leading-relaxed">
            • <strong className="text-sky-800">AI·일자리 변화:</strong>{' '}
            {data.schoolCapacity?.aiWorkLifeImpact ||
              'AI·유연근무 확산으로 생활·교통·교육 환경이 우수한 지역의 장기 실거주 가치가 더욱 두드러집니다.'}
          </p>
        </div>
      )}
    </section>
  );
}
