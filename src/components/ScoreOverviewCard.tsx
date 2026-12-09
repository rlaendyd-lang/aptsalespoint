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
 * 70세 어르신 맞춤: 크고 선명한 종합 점수 게이지 + 4대 항목 쉬운 설명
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

  const radius = 78;
  const circumference = Math.PI * radius;
  const clampedScore = Math.min(100, Math.max(0, simulatedTotal));
  const strokeDashoffset = circumference - (clampedScore / 100) * circumference;

  const categories = [
    {
      key: 'locationInfra',
      label: '입지·교통·학교',
      shortLabel: '입지',
      rawScore: data.scores.locationInfra.score,
      rawMax: 30,
      weightedScore: weightedBreakdown.locationInfra.score,
      weightedMax: weightedBreakdown.locationInfra.max,
      percent: Math.round(weightedBreakdown.locationInfra.ratio * 100),
      rationale: data.scores.locationInfra.rationale,
      highlights: data.scores.locationInfra.highlights,
      icon: Building2,
      accent: 'text-emerald-400',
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
      accent: 'text-sky-400',
      barColor: 'bg-sky-500',
    },
    {
      key: 'policyDev',
      label: '정부 정책·개발호재',
      shortLabel: '정책/개발',
      rawScore: data.scores.policyDev.score,
      rawMax: 20,
      weightedScore: weightedBreakdown.policyDev.score,
      weightedMax: weightedBreakdown.policyDev.max,
      percent: Math.round(weightedBreakdown.policyDev.ratio * 100),
      rationale: data.scores.policyDev.rationale,
      highlights: data.scores.policyDev.highlights,
      icon: Landmark,
      accent: 'text-violet-400',
      barColor: 'bg-violet-500',
    },
    {
      key: 'sentimentMomentum',
      label: '뉴스·사람들 반응',
      shortLabel: '여론/심리',
      rawScore: data.scores.sentimentMomentum.score,
      rawMax: 20,
      weightedScore: weightedBreakdown.sentimentMomentum.score,
      weightedMax: weightedBreakdown.sentimentMomentum.max,
      percent: Math.round(weightedBreakdown.sentimentMomentum.ratio * 100),
      rationale: data.scores.sentimentMomentum.rationale,
      highlights: data.scores.sentimentMomentum.highlights,
      icon: TrendingUp,
      accent: 'text-amber-400',
      barColor: 'bg-amber-500',
    },
  ];

  const chartData = categories.map((c) => ({
    name: c.shortLabel,
    달성률: c.percent,
  }));

  return (
    <section className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 sm:p-6 shadow-lg space-y-5">
      {/* 지역명 & 등급 배지 */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl sm:text-2xl font-extrabold text-white leading-snug">
            {data.region}
            {data.lotAddress ? ` ${data.lotAddress}` : ''}
          </h2>

          <span
            className={`shrink-0 rounded-xl border px-3.5 py-1.5 text-sm font-extrabold ${gradeInfo.bgClass} ${gradeInfo.borderClass} ${gradeInfo.colorClass}`}
          >
            {gradeInfo.grade} · {gradeInfo.description}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${
              data.precisionLevel === 'lot'
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                : 'border-amber-400/50 bg-amber-500/15 text-amber-200'
            }`}
          >
            {data.precisionLevel === 'lot'
              ? '지번 정밀 분석 (기피시설 거리 반영)'
              : '동네 평균 기준 (지번 미입력)'}
          </span>

          {isSimulated && (
            <button
              type="button"
              onClick={onResetSimulation}
              className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/50 bg-sky-500/20 px-3 py-1 text-xs font-bold text-sky-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              원래 점수로 되돌리기
            </button>
          )}
        </div>

        {/* 한눈에 보는 요약 문장 */}
        <p className="rounded-xl border border-[#334155] bg-[#0F172A]/80 p-3.5 text-base leading-relaxed text-slate-100">
          {data.summary}
        </p>

        {/* 토지이음 용도지역·건폐율·용적률 바로 확인 버튼 (상세 지번 입력 시에만 노출) */}
        {data.precisionLevel === 'lot' && data.lotAddress && (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={handleOpenTojiEum}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2.5 text-sm font-extrabold text-amber-200 transition hover:bg-amber-500/25 active:scale-[0.99]"
            >
              <span>
                토지이음에서 &apos;{data.lotAddress}&apos; 용도·건폐율·용적률 확인
              </span>
              <ExternalLink className="h-4 w-4 shrink-0" />
            </button>
            {copiedMsg && (
              <p className="text-xs font-bold text-emerald-300 text-center">{copiedMsg}</p>
            )}
          </div>
        )}
      </div>

      {/* 크고 선명한 반원형 100점 게이지 */}
      <div className="flex flex-col items-center justify-center pt-2 pb-2">
        <div className="relative w-64 h-36 flex items-end justify-center">
          <svg viewBox="0 0 200 115" className="w-full h-full overflow-visible">
            <path
              d="M 22 100 A 78 78 0 0 1 178 100"
              fill="none"
              stroke="#0F172A"
              strokeWidth="18"
              strokeLinecap="round"
            />
            <path
              d="M 22 100 A 78 78 0 0 1 178 100"
              fill="none"
              stroke={gradeInfo.hexColor}
              strokeWidth="18"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-700 ease-out"
            />
          </svg>

          <div className="absolute bottom-1 flex flex-col items-center">
            <span className="text-sm font-bold text-slate-300">종합 분양 점수</span>
            <div className="flex items-baseline gap-1">
              <span
                className={`text-5xl font-black tracking-tight tabular-nums ${gradeInfo.colorClass}`}
              >
                {simulatedTotal}
              </span>
              <span className="text-lg font-bold text-slate-300">/ 100점</span>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs font-semibold">
          <span className="text-emerald-300">80점+ 최우수</span>
          <span className="text-sky-300">65~79점 양호</span>
          <span className="text-amber-300">50~64점 조건부</span>
          <span className="text-rose-300">50점 미만 주의</span>
        </div>
      </div>

      {/* 4대 항목 큰 카드 (터치 시 쉬운 설명 펼침) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {categories.map((cat) => {
          const Icon = cat.icon;
          const isExpanded = expandedKey === cat.key;
          return (
            <div
              key={cat.key}
              className="rounded-xl border border-[#475569] bg-[#0F172A]/85 p-4 transition hover:border-slate-400"
            >
              <button
                type="button"
                onClick={() => setExpandedKey(isExpanded ? null : cat.key)}
                className="w-full text-left"
              >
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2">
                    <Icon className={`h-5 w-5 ${cat.accent}`} />
                    <span className="text-base font-bold text-white">{cat.label}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className={`text-lg font-extrabold tabular-nums ${cat.accent}`}>
                      {cat.weightedScore}
                    </span>
                    <span className="text-sm text-slate-300 tabular-nums">
                      / {cat.weightedMax}점
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="h-5 w-5 text-slate-300" />
                    ) : (
                      <ChevronDown className="h-5 w-5 text-slate-300" />
                    )}
                  </div>
                </div>

                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${cat.barColor}`}
                    style={{ width: `${cat.percent}%` }}
                  />
                </div>
              </button>

              {isExpanded && (
                <div className="mt-3.5 pt-3 border-t border-slate-700 space-y-2.5 text-sm text-slate-200">
                  <p className="leading-relaxed">{cat.rationale}</p>
                  {cat.highlights?.length > 0 && (
                    <ul className="space-y-1.5 text-sm text-slate-300">
                      {cat.highlights.map((item, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${cat.barColor}`} />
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

      {/* 주변 상업·문화·교통·학군 가점 인프라 거리 및 점수 내역 */}
      {data.positiveInfraFactors && data.positiveInfraFactors.length > 0 && (() => {
        const totalBonus = data.positiveInfraFactors.reduce(
          (sum, f) => sum + (f.bonusPoints > 0 ? f.bonusPoints : 0),
          0
        );

        return (
          <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                <h3 className="text-base font-extrabold text-white">
                  상업·문화·교통 가점 인프라 거리 내역
                </h3>
              </div>

              <span className="rounded-xl bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 px-3 py-1 text-sm font-extrabold tabular-nums">
                핵심 인프라 총 +{totalBonus}점 가점
              </span>
            </div>

            <div className="space-y-2">
              {data.positiveInfraFactors.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[#334155] bg-[#0F172A]/85 p-3 space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-xs font-bold text-emerald-300">
                        {item.category}
                      </span>
                      <span className="text-sm sm:text-base font-extrabold text-white">
                        {item.facilityName}
                      </span>
                      <span className="text-sm font-bold text-sky-300">
                        ({item.distance})
                      </span>
                    </div>

                    <span className="text-sm font-extrabold text-emerald-400 tabular-nums">
                      +{item.bonusPoints}점
                    </span>
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">{item.reason}</p>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* 주변 기피시설 거리 및 감점 내역 */}
      {data.nimbyFactors && data.nimbyFactors.length > 0 && (() => {
        const totalDeduction = data.nimbyFactors.reduce(
          (sum, f) => sum + (f.deductionPoints < 0 ? f.deductionPoints : 0),
          0
        );
        const hasDeduction = totalDeduction < 0;

        return (
          <div
            className={`rounded-2xl border p-4 space-y-3 ${
              hasDeduction
                ? 'border-rose-400/40 bg-rose-500/10'
                : 'border-emerald-400/40 bg-emerald-500/10'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {hasDeduction ? (
                  <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0" />
                ) : (
                  <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                )}
                <h3 className="text-base font-extrabold text-white">
                  주변 기피시설 거리 및 감점 내역
                </h3>
              </div>

              <span
                className={`rounded-xl px-3 py-1 text-sm font-extrabold tabular-nums ${
                  hasDeduction
                    ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                    : 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                }`}
              >
                {hasDeduction ? `입지 점수 총 ${totalDeduction}점 감점` : '기피시설 감점 없음 (0점)'}
              </span>
            </div>

            <div className="space-y-2">
              {data.nimbyFactors.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[#334155] bg-[#0F172A]/85 p-3 space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs font-bold text-slate-300">
                        {item.category}
                      </span>
                      <span className="text-sm sm:text-base font-extrabold text-white">
                        {item.facilityName}
                      </span>
                      <span className="text-sm font-bold text-amber-300">
                        ({item.distance})
                      </span>
                    </div>

                    <span
                      className={`text-sm font-extrabold tabular-nums ${
                        item.deductionPoints < 0 ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {item.deductionPoints < 0 ? `${item.deductionPoints}점` : '감점 없음'}
                    </span>
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">{item.reason}</p>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* 항목별 비교 그래프 */}
      <div className="rounded-xl border border-[#334155] bg-[#0F172A]/70 p-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-bold text-white">항목별 점수 비교 (%)</span>
          <div className="inline-flex rounded-xl border border-[#475569] bg-[#1E293B] p-1 text-xs">
            <button
              type="button"
              onClick={() => setChartType('bar')}
              className={`rounded-lg px-3 py-1.5 font-bold transition ${
                chartType === 'bar'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              막대
            </button>
            <button
              type="button"
              onClick={() => setChartType('radar')}
              className={`rounded-lg px-3 py-1.5 font-bold transition ${
                chartType === 'radar'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              육각
            </button>
          </div>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {chartType === 'bar' ? (
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 18, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  tick={{ fill: '#CBD5E1', fontSize: 12 }}
                  unit="%"
                />
                <YAxis
                  dataKey="name"
                  type="category"
                  width={76}
                  tick={{ fill: '#F8FAFC', fontSize: 12 }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    borderColor: '#475569',
                    borderRadius: '10px',
                    fontSize: '14px',
                    color: '#F8FAFC',
                  }}
                  formatter={(value) => [`${value}%`, '달성률']}
                />
                <Bar dataKey="달성률" fill="#10B981" radius={[0, 6, 6, 0]} barSize={22} />
              </BarChart>
            ) : (
              <RadarChart data={chartData} outerRadius="72%">
                <PolarGrid stroke="#334155" />
                <PolarAngleAxis dataKey="name" tick={{ fill: '#F8FAFC', fontSize: 12 }} />
                <PolarRadiusAxis
                  angle={30}
                  domain={[0, 100]}
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    borderColor: '#475569',
                    borderRadius: '10px',
                    fontSize: '14px',
                    color: '#F8FAFC',
                  }}
                  formatter={(value) => [`${value}%`, '달성률']}
                />
                <Radar
                  name="달성률"
                  dataKey="달성률"
                  stroke="#10B981"
                  fill="#10B981"
                  fillOpacity={0.35}
                />
              </RadarChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}
