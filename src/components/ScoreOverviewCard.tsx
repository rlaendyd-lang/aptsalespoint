'use client';

import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BarChart2,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  ExternalLink,
  Landmark,
  RotateCcw,
  TrendingUp,
} from 'lucide-react';
import { getScoreGradeInfo } from '@/lib/scoring';
import { RegionAnalysisResult } from '@/types/analysis';

interface ScoreOverviewCardProps {
  data: RegionAnalysisResult;
  simulatedTotal: number;
  adjustedPriceSupplyScore: number;
  weightedBreakdown: {
    locationInfra: { score: number; max: number; ratio: number };
    priceSupply: { score: number; max: number; ratio: number };
    policyDev: { score: number; max: number; ratio: number };
    sentimentMomentum: { score: number; max: number; ratio: number };
  };
  isSimulated: boolean;
  onResetSimulation: () => void;
}

/**
 * 토스/직방 스타일 라이트 테마 종합 점수 Hero 카드 + 3D 일러스트 + 아코디언 4대 영역
 */
export default function ScoreOverviewCard({
  data,
  simulatedTotal,
  adjustedPriceSupplyScore,
  weightedBreakdown,
  isSimulated,
  onResetSimulation,
}: ScoreOverviewCardProps) {
  const [chartType, setChartType] = useState<'bar' | 'radar'>('bar');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [isSummaryExpanded, setIsSummaryExpanded] = useState(false);
  const [isPositiveOpen, setIsPositiveOpen] = useState(false);
  const [isNimbyOpen, setIsNimbyOpen] = useState(false);
  const [isChartOpen, setIsChartOpen] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  const handleOpenTojiEum = () => {
    const fullAddr = `${data.region}${data.lotAddress ? ` ${data.lotAddress}` : ''}`;
    try {
      navigator.clipboard?.writeText(fullAddr);
      setCopiedMsg(`"${fullAddr}" 복사됨! 토지이음 검색창에 붙여넣기 하세요.`);
      setTimeout(() => setCopiedMsg(null), 4000);
    } catch {
      // 무시
    }
    window.open(
      'https://www.eum.go.kr/web/ar/lu/luLandDet.jsp',
      '_blank',
      'noopener,noreferrer'
    );
  };

  const gradeInfo = getScoreGradeInfo(simulatedTotal);

  const radius = 68;
  const circumference = Math.PI * radius;
  const clampedScore = Math.min(100, Math.max(0, simulatedTotal));
  const strokeDashoffset = circumference - (clampedScore / 100) * circumference;

  const categories = [
    {
      key: 'locationInfra',
      label: '입지·교통·학군',
      shortLabel: '입지',
      rawScore: data.scores.locationInfra.score,
      rawMax: 30,
      weightedScore: weightedBreakdown.locationInfra.score,
      weightedMax: weightedBreakdown.locationInfra.max,
      percent: Math.round(weightedBreakdown.locationInfra.ratio * 100),
      rationale: data.scores.locationInfra.rationale,
      highlights: data.scores.locationInfra.highlights,
      icon: Building2,
      accent: 'text-emerald-600',
      barColor: 'bg-emerald-500',
    },
    {
      key: 'priceSupply',
      label: '분양가·공급물량',
      shortLabel: '가격/공급',
      rawScore: adjustedPriceSupplyScore,
      rawMax: 30,
      weightedScore: weightedBreakdown.priceSupply.score,
      weightedMax: weightedBreakdown.priceSupply.max,
      percent: Math.round(weightedBreakdown.priceSupply.ratio * 100),
      rationale: data.scores.priceSupply.rationale,
      highlights: data.scores.priceSupply.highlights,
      icon: Coins,
      accent: 'text-sky-600',
      barColor: 'bg-sky-500',
    },
    {
      key: 'policyDev',
      label: '정책·개발호재',
      shortLabel: '정책/개발',
      rawScore: data.scores.policyDev.score,
      rawMax: 20,
      weightedScore: weightedBreakdown.policyDev.score,
      weightedMax: weightedBreakdown.policyDev.max,
      percent: Math.round(weightedBreakdown.policyDev.ratio * 100),
      rationale: data.scores.policyDev.rationale,
      highlights: data.scores.policyDev.highlights,
      icon: Landmark,
      accent: 'text-violet-600',
      barColor: 'bg-violet-500',
    },
    {
      key: 'sentimentMomentum',
      label: '시장 심리·여론',
      shortLabel: '여론/심리',
      rawScore: data.scores.sentimentMomentum.score,
      rawMax: 20,
      weightedScore: weightedBreakdown.sentimentMomentum.score,
      weightedMax: weightedBreakdown.sentimentMomentum.max,
      percent: Math.round(weightedBreakdown.sentimentMomentum.ratio * 100),
      rationale: data.scores.sentimentMomentum.rationale,
      highlights: data.scores.sentimentMomentum.highlights,
      icon: TrendingUp,
      accent: 'text-amber-600',
      barColor: 'bg-amber-500',
    },
  ];

  const chartData = categories.map((c) => ({
    name: c.shortLabel,
    달성률: c.percent,
  }));

  const positiveBonus = (data.positiveInfraFactors || []).reduce(
    (sum, f) => sum + (f.bonusPoints > 0 ? f.bonusPoints : 0),
    0
  );
  const nimbyDeduction = (data.nimbyFactors || []).reduce(
    (sum, f) => sum + (f.deductionPoints < 0 ? f.deductionPoints : 0),
    0
  );

  const delta5Y = data.forecast5Y ? data.forecast5Y.targetScore - simulatedTotal : null;
  const delta10Y = data.forecast10Y ? data.forecast10Y.targetScore - simulatedTotal : null;

  return (
    <section className="space-y-3">
      {/* 1. Hero 카드: 3D 랜드마크 에셋 + 지역 · 점수 · 등급 · 한줄 결론 · 5/10년 방향성 */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-4 sm:p-6 shadow-[0_6px_24px_rgba(15,23,42,0.06)] space-y-4">
        {/* 상단 타이틀 & 3D 에셋 */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`rounded-lg border px-2 py-0.5 text-[11px] font-extrabold ${gradeInfo.bgClass} ${gradeInfo.borderClass} ${gradeInfo.colorClass}`}
              >
                {gradeInfo.grade} · {gradeInfo.description}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                  data.precisionLevel === 'lot'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-slate-100 text-slate-600'
                }`}
              >
                {data.precisionLevel === 'lot' ? '지번 정밀' : '동네 평균'}
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-black text-slate-900 leading-tight">
              {data.region}
              {data.lotAddress ? ` ${data.lotAddress}` : ''}
            </h2>
          </div>

          <img
            src="/assets/hero-building-3d.jpg"
            alt="3D 모던 랜드마크 건물"
            className="w-20 h-20 sm:w-24 sm:h-24 shrink-0 rounded-2xl object-cover border border-slate-200/80 shadow-sm"
          />
        </div>

        {/* 반원형 핵심 게이지 + 5/10년 방향성 칩 */}
        <div className="flex flex-col items-center justify-center py-1">
          <div className="relative w-52 h-28 flex items-end justify-center">
            <svg viewBox="0 0 180 100" className="w-full h-full overflow-visible">
              <path
                d="M 22 90 A 68 68 0 0 1 158 90"
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="15"
                strokeLinecap="round"
              />
              <path
                d="M 22 90 A 68 68 0 0 1 158 90"
                fill="none"
                stroke={gradeInfo.hexColor}
                strokeWidth="15"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-700 ease-out"
              />
            </svg>

            <div className="absolute bottom-0 flex flex-col items-center">
              <div className="flex items-baseline gap-1">
                <span
                  className={`text-4xl sm:text-5xl font-black tracking-tight tabular-nums ${gradeInfo.colorClass}`}
                >
                  {simulatedTotal}
                </span>
                <span className="text-sm font-bold text-slate-400">/ 100</span>
              </div>
            </div>
          </div>

          {/* 5년 / 10년 방향성 칩 & 시뮬레이션 초기화 */}
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
            {data.forecast5Y && (
              <span className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-bold text-violet-700 tabular-nums">
                5년 뒤 {data.forecast5Y.targetScore}점
                {delta5Y !== null && (
                  <span className={delta5Y >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                    ({delta5Y >= 0 ? `+${delta5Y}` : delta5Y})
                  </span>
                )}
              </span>
            )}
            {data.forecast10Y && (
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-700 tabular-nums">
                10년 뒤 {data.forecast10Y.targetScore}점
                {delta10Y !== null && (
                  <span className={delta10Y >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                    ({delta10Y >= 0 ? `+${delta10Y}` : delta10Y})
                  </span>
                )}
              </span>
            )}
            {isSimulated && (
              <button
                type="button"
                onClick={onResetSimulation}
                className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700"
              >
                <RotateCcw className="h-3 w-3" />
                원점수 복원
              </button>
            )}
          </div>
        </div>

        {/* 한눈에 보는 핵심 요약 (2줄 기본 표시 + 터치로 전체 보기) */}
        <button
          type="button"
          onClick={() => setIsSummaryExpanded((v) => !v)}
          className="w-full text-left rounded-2xl border border-slate-200/80 bg-slate-50/90 p-3.5 transition hover:border-slate-300"
        >
          <p
            className={`text-sm leading-relaxed text-slate-700 font-medium ${
              isSummaryExpanded ? '' : 'line-clamp-2'
            }`}
          >
            {data.summary}
          </p>
          <span className="mt-1 inline-flex items-center gap-0.5 text-[11px] font-bold text-slate-500">
            {isSummaryExpanded ? '접기' : '요약 전체 보기'}
            {isSummaryExpanded ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </span>
        </button>

        {/* 토지이음 바로 확인 (지번 입력 시 컴팩트 링크) */}
        {data.precisionLevel === 'lot' && data.lotAddress && (
          <div>
            <button
              type="button"
              onClick={handleOpenTojiEum}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-bold text-amber-700 transition hover:bg-amber-100"
            >
              <span>토지이음에서 &apos;{data.lotAddress}&apos; 규제·용적률 확인</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </button>
            {copiedMsg && (
              <p className="mt-1 text-[11px] font-bold text-emerald-600 text-center">
                {copiedMsg}
              </p>
            )}
          </div>
        )}
      </div>

      {/* 2. 4대 영역 컴팩트 아코디언 (점수+프로그레스바 기본, 터치 시 상세 근거 펼침) */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-[0_6px_24px_rgba(15,23,42,0.06)] space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-xs font-bold text-slate-700">영역별 점수 (터치하여 근거 확인)</h3>
          <span className="text-[11px] text-slate-500">가중치 반영</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {categories.map((cat) => {
            const Icon = cat.icon;
            const isExpanded = expandedKey === cat.key;
            return (
              <div
                key={cat.key}
                className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 transition hover:border-slate-300"
              >
                <button
                  type="button"
                  onClick={() => setExpandedKey(isExpanded ? null : cat.key)}
                  className="w-full text-left"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Icon className={`h-4 w-4 shrink-0 ${cat.accent}`} />
                      <span className="text-sm font-bold text-slate-900 truncate">
                        {cat.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className={`text-sm font-extrabold tabular-nums ${cat.accent}`}>
                        {cat.weightedScore}
                      </span>
                      <span className="text-xs text-slate-400 tabular-nums">
                        /{cat.weightedMax}
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-slate-400" />
                      )}
                    </div>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${cat.barColor}`}
                      style={{ width: `${cat.percent}%` }}
                    />
                  </div>
                </button>

                {isExpanded && (
                  <div className="mt-2.5 pt-2.5 border-t border-slate-200 space-y-2 text-xs text-slate-700 animate-fadeIn">
                    <p className="leading-relaxed">{cat.rationale}</p>
                    {cat.highlights?.length > 0 && (
                      <ul className="space-y-1 text-xs text-slate-600">
                        {cat.highlights.map((item, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <span
                              className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${cat.barColor}`}
                            />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. 부가 상세 섹션 (기본 접힘 아코디언) */}
      <div className="space-y-2">
        {/* 가점 인프라 거리 아코디언 */}
        {data.positiveInfraFactors && data.positiveInfraFactors.length > 0 && (
          <div className="rounded-2xl border border-emerald-200 bg-white overflow-hidden shadow-sm">
            <button
              type="button"
              onClick={() => setIsPositiveOpen((v) => !v)}
              className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left"
            >
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                  상업·교통·학군 가점 인프라 ({data.positiveInfraFactors.length}건)
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-xs font-extrabold text-emerald-700 tabular-nums">
                  +{positiveBonus}점
                </span>
                {isPositiveOpen ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </div>
            </button>

            {isPositiveOpen && (
              <div className="px-4 pb-3.5 pt-2 space-y-2 border-t border-slate-100 animate-fadeIn">
                {data.positiveInfraFactors.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200/80 bg-slate-50 p-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                          {item.category}
                        </span>
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {item.facilityName}
                        </span>
                        <span className="text-[11px] font-semibold text-sky-600">
                          {item.distance}
                        </span>
                      </div>
                      <span className="text-xs font-extrabold text-emerald-600 tabular-nums shrink-0">
                        +{item.bonusPoints}점
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">{item.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 기피시설 거리 감점 아코디언 */}
        {data.nimbyFactors && data.nimbyFactors.length > 0 && (
          <div
            className={`rounded-2xl border bg-white overflow-hidden shadow-sm ${
              nimbyDeduction < 0 ? 'border-rose-200' : 'border-slate-200/80'
            }`}
          >
            <button
              type="button"
              onClick={() => setIsNimbyOpen((v) => !v)}
              className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left"
            >
              <div className="flex items-center gap-2 min-w-0">
                {nimbyDeduction < 0 ? (
                  <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                )}
                <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                  주변 기피시설 거리 점검 ({data.nimbyFactors.length}건)
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className={`rounded-lg border px-2 py-0.5 text-xs font-extrabold tabular-nums ${
                    nimbyDeduction < 0
                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  }`}
                >
                  {nimbyDeduction < 0 ? `${nimbyDeduction}점` : '감점 없음'}
                </span>
                {isNimbyOpen ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </div>
            </button>

            {isNimbyOpen && (
              <div className="px-4 pb-3.5 pt-2 space-y-2 border-t border-slate-100 animate-fadeIn">
                {data.nimbyFactors.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200/80 bg-slate-50 p-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                          {item.category}
                        </span>
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {item.facilityName}
                        </span>
                        <span className="text-[11px] font-semibold text-amber-600">
                          {item.distance}
                        </span>
                      </div>
                      <span
                        className={`text-xs font-extrabold tabular-nums shrink-0 ${
                          item.deductionPoints < 0 ? 'text-rose-600' : 'text-emerald-600'
                        }`}
                      >
                        {item.deductionPoints < 0 ? `${item.deductionPoints}점` : '감점 없음'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">{item.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 항목별 비교 그래프 아코디언 */}
        <div className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden shadow-sm">
          <button
            type="button"
            onClick={() => setIsChartOpen((v) => !v)}
            className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left"
          >
            <div className="flex items-center gap-2">
              <BarChart2 className="h-4 w-4 text-sky-600 shrink-0" />
              <span className="text-xs sm:text-sm font-bold text-slate-900">
                항목별 달성률 비교 그래프
              </span>
            </div>
            {isChartOpen ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>

          {isChartOpen && (
            <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-2.5 animate-fadeIn">
              <div className="flex justify-end">
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setChartType('bar')}
                    className={`rounded-md px-2.5 py-1 font-bold transition ${
                      chartType === 'bar'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    막대
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartType('radar')}
                    className={`rounded-md px-2.5 py-1 font-bold transition ${
                      chartType === 'radar'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    육각
                  </button>
                </div>
              </div>

              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  {chartType === 'bar' ? (
                    <BarChart
                      data={chartData}
                      layout="vertical"
                      margin={{ top: 4, right: 16, left: 0, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                      <XAxis
                        type="number"
                        domain={[0, 100]}
                        tick={{ fill: '#475569', fontSize: 11 }}
                        unit="%"
                      />
                      <YAxis
                        dataKey="name"
                        type="category"
                        width={68}
                        tick={{ fill: '#0F172A', fontSize: 11, fontWeight: 600 }}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }}
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          borderColor: '#E2E8F0',
                          borderRadius: '10px',
                          fontSize: '12px',
                          color: '#0F172A',
                        }}
                        formatter={(value) => [`${value}%`, '달성률']}
                      />
                      <Bar dataKey="달성률" fill="#10B981" radius={[0, 6, 6, 0]} barSize={20} />
                    </BarChart>
                  ) : (
                    <RadarChart data={chartData} outerRadius="72%">
                      <PolarGrid stroke="#CBD5E1" />
                      <PolarAngleAxis dataKey="name" tick={{ fill: '#0F172A', fontSize: 11 }} />
                      <PolarRadiusAxis
                        angle={30}
                        domain={[0, 100]}
                        tick={{ fill: '#64748B', fontSize: 10 }}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          borderColor: '#E2E8F0',
                          borderRadius: '10px',
                          fontSize: '12px',
                          color: '#0F172A',
                        }}
                        formatter={(value) => [`${value}%`, '달성률']}
                      />
                      <Radar
                        name="달성률"
                        dataKey="달성률"
                        stroke="#059669"
                        fill="#10B981"
                        fillOpacity={0.3}
                      />
                    </RadarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
