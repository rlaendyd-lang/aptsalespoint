'use client';

interface DashboardSkeletonProps {
  stepIndex: number;
}

const ANALYSIS_STEPS = [
  '1. 지자체 공고·개발계획 조회 중...',
  '2. 인근 분양가·미분양·입주물량 분석 중...',
  '3. 인프라·시장 심리 스코어링 중...',
];

/**
 * 실시간 분석 진행률 및 로딩 스켈레톤 컴포넌트
 */
export default function DashboardSkeleton({ stepIndex }: DashboardSkeletonProps) {
  const safeIndex = Math.min(ANALYSIS_STEPS.length - 1, Math.max(0, stepIndex));
  const progressPercent = Math.round(((safeIndex + 1) / ANALYSIS_STEPS.length) * 100);

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* 단계별 수집 진행률 카드 */}
      <div className="rounded-3xl border border-emerald-200 bg-white p-4 shadow-[0_6px_24px_rgba(15,23,42,0.06)]">
        <div className="flex items-center justify-between text-xs font-bold text-emerald-700 mb-2">
          <span className="flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 animate-ping" />
            AI 실시간 데이터 수집 및 스코어링
          </span>
          <span className="tabular-nums">{progressPercent}%</span>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 mb-3">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-sky-500 transition-all duration-500"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="space-y-1.5">
          {ANALYSIS_STEPS.map((label, idx) => {
            const isDone = idx < safeIndex;
            const isActive = idx === safeIndex;
            return (
              <div
                key={label}
                className={`flex items-center gap-2 text-xs transition-colors ${
                  isActive
                    ? 'text-slate-900 font-bold'
                    : isDone
                    ? 'text-emerald-600 font-semibold'
                    : 'text-slate-400'
                }`}
              >
                <span
                  className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
                    isDone
                      ? 'bg-emerald-100 text-emerald-700'
                      : isActive
                      ? 'bg-sky-100 text-sky-700 animate-pulse'
                      : 'bg-slate-100 text-slate-400'
                  }`}
                >
                  {isDone ? '✓' : idx + 1}
                </span>
                <span>{label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 스켈레톤 카드 */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 space-y-4 animate-pulse shadow-sm">
        <div className="flex justify-between items-center">
          <div className="h-5 w-40 rounded bg-slate-200" />
          <div className="h-6 w-20 rounded-full bg-slate-200" />
        </div>
        <div className="mx-auto h-36 w-56 rounded-t-full bg-slate-100" />
        <div className="grid grid-cols-2 gap-3">
          <div className="h-20 rounded-xl bg-slate-100" />
          <div className="h-20 rounded-xl bg-slate-100" />
          <div className="h-20 rounded-xl bg-slate-100" />
          <div className="h-20 rounded-xl bg-slate-100" />
        </div>
      </div>
    </div>
  );
}
