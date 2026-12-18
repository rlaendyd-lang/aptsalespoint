'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  GraduationCap,
  MapPin,
  Palette,
  School,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  calibrateRealisticFutureScores,
  evaluateScoreConfidence,
} from '@/lib/precisionScoring';
import { buildFiveYearTimelineAndForecast } from '@/lib/timelineForecast';
import { RegionAnalysisResult } from '@/types/analysis';

interface PersonalLifestyleCardProps {
  data: RegionAnalysisResult;
  initialPriority?: PersonalPriority;
}

type PersonalPriority =
  | 'balanced'
  | 'arts_elem'
  | 'academic'
  | 'safety'
  | 'ai_future';

const PRIORITY_PRESETS: Array<{
  id: PersonalPriority;
  label: string;
  weights: {
    academic: number;
    arts: number;
    ai: number;
    school: number;
    safety: number;
  };
}> = [
  {
    id: 'balanced',
    label: '전체 균형',
    weights: { academic: 0.2, arts: 0.2, ai: 0.2, school: 0.2, safety: 0.2 },
  },
  {
    id: 'arts_elem',
    label: '초등·예체능 중시',
    weights: { academic: 0.15, arts: 0.38, ai: 0.17, school: 0.2, safety: 0.1 },
  },
  {
    id: 'academic',
    label: '중·고 입시 중시',
    weights: { academic: 0.42, arts: 0.12, ai: 0.18, school: 0.18, safety: 0.1 },
  },
  {
    id: 'safety',
    label: '전세·집값 안전',
    weights: { academic: 0.1, arts: 0.1, ai: 0.1, school: 0.15, safety: 0.55 },
  },
  {
    id: 'ai_future',
    label: 'AI·미래교육 중시',
    weights: { academic: 0.2, arts: 0.15, ai: 0.4, school: 0.1, safety: 0.15 },
  },
];

function clampScore(n: number): number {
  return Math.max(0, Math.min(98, Math.round(n)));
}

/**
 * 일반 개인용 모드 전용: 입시/예체능/AI코딩 학원가 세밀 점수 + 전세안전 + 교육·AI 미래 전망 카드
 */
export default function PersonalLifestyleCard({
  data,
  initialPriority = 'balanced',
}: PersonalLifestyleCardProps) {
  const [priority, setPriority] = useState<PersonalPriority>(initialPriority);

  useEffect(() => {
    setPriority(initialPriority);
  }, [initialPriority]);

  const metrics = useMemo(() => {
    const sc = data.schoolCapacity;
    const baseAcademy =
      typeof sc?.academyAccessScore === 'number'
        ? sc.academyAccessScore * 9.2
        : (data.scores.locationInfra.score / 25) * 85;

    const academicScore = clampScore(
      typeof sc?.academicScore === 'number' ? sc.academicScore : baseAcademy
    );
    const artsSportsScore = clampScore(
      typeof sc?.artsSportsScore === 'number'
        ? sc.artsSportsScore
        : baseAcademy * 0.94 + 4
    );
    const aiCodingScore = clampScore(
      typeof sc?.aiCodingScore === 'number'
        ? sc.aiCodingScore
        : baseAcademy * 0.88 +
            ((data.forecast10Y?.targetScore ?? data.scores.totalScore) - 65) * 0.4
    );

    const schoolSafeScore =
      sc?.status === '과밀·협의필요'
        ? 56
        : sc?.status === '신설추진'
        ? 76
        : clampScore(82 + (data.scores.locationInfra.score - 18));

    // 전세·집값 안전 점수: 경매 낙찰가율 + 준공 후 악성 미분양 + 전세가율 + VWorld 규제 + 공매 신탁/지분 + 가격·수급 점수 통합 (PersonalSafetyCard와 일치)
    const auctionRate = data.officialData?.courtAuction?.avgWinningRatePercent;
    const unsoldCount = data.officialData?.futureIndicators?.unsoldHousingCount ?? 0;
    const afterUnsoldCount =
      data.officialData?.futureIndicators?.afterCompletionUnsoldCount ?? 0;
    const jeonseRatio = data.officialData?.jeonseRatioPercent ?? 0;
    const regulatoryAlertsCount =
      data.officialData?.vworldLandInfo?.regulatoryAlerts?.length ?? 0;
    const trustOrShareCount =
      data.officialData?.onbidAuction?.trustOrShareCount ?? 0;

    let safetyRaw = (data.scores.priceSupply.score / 30) * 84 + 10;
    if (typeof auctionRate === 'number' && auctionRate > 0) {
      if (auctionRate < 72) safetyRaw -= 12;
      else if (auctionRate >= 85) safetyRaw += 6;
    }
    if (unsoldCount >= 1500) safetyRaw -= 8;
    if (afterUnsoldCount >= 300) safetyRaw -= 10;
    if (jeonseRatio >= 80) safetyRaw -= 12;
    else if (jeonseRatio >= 72) safetyRaw -= 4;
    if (regulatoryAlertsCount > 0) safetyRaw -= 6;
    if (trustOrShareCount > 0) safetyRaw -= 5;
    const assetSafetyScore = clampScore(safetyRaw);

    const confidence = evaluateScoreConfidence(data);

    const preset =
      PRIORITY_PRESETS.find((p) => p.id === priority) ?? PRIORITY_PRESETS[0];
    const rawCustomTotal = Math.round(
      academicScore * preset.weights.academic +
        artsSportsScore * preset.weights.arts +
        aiCodingScore * preset.weights.ai +
        schoolSafeScore * preset.weights.school +
        assetSafetyScore * preset.weights.safety
    );
    // 실측 근거가 부족하면 개인 맞춤 점수에도 동일한 보수적 신뢰도 감점 적용 (하한선 없음)
    const customTotal = clampScore(rawCustomTotal + confidence.conservativePenalty);

    // 과거·현재·5년 뒤·10년 뒤 개인 생활 점수 궤적 (동일한 보수적 상한·실측 기반 적용)
    const timeline = buildFiveYearTimelineAndForecast(data);
    const pastPoint =
      timeline.find((t) => t.monthOffset === -60) ??
      timeline.find((t) => t.phase === 'past');
    const pastBase = pastPoint ? pastPoint.totalScore : data.scores.totalScore;
    const pastDelta = pastBase - data.scores.totalScore;
    const customPast = clampScore(customTotal + pastDelta);

    const fut5Delta = (data.forecast5Y?.targetScore ?? data.scores.totalScore) - data.scores.totalScore;
    const fut10Delta = (data.forecast10Y?.targetScore ?? data.scores.totalScore) - data.scores.totalScore;
    const confirmedPositiveCount = (data.tab1Infra?.infraItems || []).filter(
      (item) =>
        item.progressPercent >= 50 ||
        /착공|개통|준공|완료/.test(`${item.timeline} ${item.description}`)
    ).length;
    const futureCalibrated = calibrateRealisticFutureScores({
      currentScore: customTotal,
      rawFuture5Y: customTotal + fut5Delta,
      rawFuture10Y: customTotal + fut10Delta,
      confirmedPositiveCount,
      hasNegativeWarning: confidence.conservativePenalty < 0 || unsoldCount >= 1500,
      netMeasuredDelta: 0,
    });

    const majorClusters =
      sc?.majorAcademyClusters ||
      `${data.region.split(' ').pop() || data.region} 중심 상권 및 역세권 학원가`;
    const artsNote =
      sc?.artsSportsNote ||
      '피아노·미술·태권도 등 예체능 학원은 주로 대단지 아파트 상가와 초등학교 통학로·역세권 주변에 모여 있습니다.';
    const eduOutlook =
      sc?.futureEduPolicyOutlook ||
      (sc?.status === '과밀·협의필요'
        ? '향후 고교학점제와 AI 디지털 교육 전환으로 특화 학군 선호는 커지지만, 단기 학교 과밀 해소가 핵심 변수입니다.'
        : '고교학점제·AI 디지털 교육 확대에 맞춰 학원가·학교 인프라가 안정된 동네의 실거주 선호도가 더 뚜렷해질 전망입니다.');
    const aiImpact =
      sc?.aiWorkLifeImpact ||
      `AI·유연근무 확산으로 출퇴근 부담이 줄어들수록 생활 편의·학군·쾌적성이 좋은 도심·핵심 주거지로 수요가 모이는 경향이 강해집니다 (10년 뒤 예상 ${
        data.forecast10Y?.targetScore ?? data.scores.totalScore
      }점).`;

    return {
      academicScore,
      artsSportsScore,
      aiCodingScore,
      schoolSafeScore,
      assetSafetyScore,
      customTotal,
      customPast,
      customFuture5Y: futureCalibrated.score5Y,
      customFuture10Y: futureCalibrated.score10Y,
      confidence,
      majorClusters,
      artsNote,
      eduOutlook,
      aiImpact,
    };
  }, [data, priority]);

  const bars = [
    {
      label: '입시·국영수 학원',
      score: metrics.academicScore,
      icon: GraduationCap,
      color: 'bg-sky-600',
      text: 'text-sky-700',
    },
    {
      label: '예체능·초등 특기',
      score: metrics.artsSportsScore,
      icon: Palette,
      color: 'bg-indigo-500',
      text: 'text-indigo-700',
    },
    {
      label: '코딩·AI 미래교육',
      score: metrics.aiCodingScore,
      icon: Bot,
      color: 'bg-cyan-600',
      text: 'text-cyan-700',
    },
    {
      label: '학교 통학·여유도',
      score: metrics.schoolSafeScore,
      icon: School,
      color: 'bg-teal-600',
      text: 'text-teal-700',
    },
    {
      label: '전세·집값 안전도',
      score: metrics.assetSafetyScore,
      icon: ShieldCheck,
      color: 'bg-blue-600',
      text: 'text-blue-700',
    },
  ];

  return (
    <section className="rounded-3xl border border-sky-200/90 bg-white p-4 sm:p-5 shadow-[0_6px_24px_rgba(2,132,199,0.08)] space-y-4">
      {/* 상단 제목 + 내 맞춤 점수 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[10px] font-extrabold text-sky-700">
              <Sparkles className="h-3 w-3" />
              우리 가족 맞춤 생활·교육 점수판
            </span>
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                metrics.confidence.tier === 'high'
                  ? 'border-sky-200 bg-sky-50 text-sky-700'
                  : metrics.confidence.tier === 'medium'
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              {metrics.confidence.label}
            </span>
          </div>
          <h3 className="mt-1 text-sm sm:text-base font-extrabold text-slate-900">
            학원가 · 예체능 · AI 미래교육 세밀 분석
          </h3>
        </div>

        <div className="rounded-2xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-right">
          <span className="block text-[10px] font-bold text-sky-700">
            선택 조건 맞춤 점수
          </span>
          <span className="text-xl font-black text-sky-700 tabular-nums">
            {metrics.customTotal}
            <span className="text-xs font-bold text-sky-600">점 / 100</span>
          </span>
        </div>
      </div>

      {/* 개인 맞춤 점수 과거 · 현재 · 5년 뒤 · 10년 뒤 보수적 궤적 */}
      <div className="grid grid-cols-4 gap-2 rounded-2xl border border-sky-100 bg-sky-50/50 p-2.5 text-center">
        <div>
          <span className="block text-[10px] font-bold text-slate-500">과거 기준</span>
          <span className="text-sm font-extrabold text-slate-700 tabular-nums">
            {metrics.customPast}점
          </span>
        </div>
        <div className="border-x border-sky-200/70">
          <span className="block text-[10px] font-bold text-sky-700">현재 맞춤</span>
          <span className="text-sm font-black text-sky-700 tabular-nums">
            {metrics.customTotal}점
          </span>
        </div>
        <div className="border-r border-sky-200/70">
          <span className="block text-[10px] font-bold text-slate-500">5년 뒤 예상</span>
          <span className="text-sm font-extrabold text-indigo-700 tabular-nums">
            {metrics.customFuture5Y}점
          </span>
        </div>
        <div>
          <span className="block text-[10px] font-bold text-slate-500">10년 뒤 예상</span>
          <span className="text-sm font-extrabold text-blue-700 tabular-nums">
            {metrics.customFuture10Y}점
          </span>
        </div>
      </div>

      {/* 가족 우선순위 선택 필터 칩 */}
      <div className="space-y-1.5">
        <span className="block text-[11px] font-bold text-slate-500">
          내가 가장 중요하게 보는 조건을 눌러보세요 (점수가 바로 바뀝니다)
        </span>
        <div className="flex flex-wrap gap-1.5">
          {PRIORITY_PRESETS.map((p) => {
            const active = priority === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPriority(p.id)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                  active
                    ? 'border-sky-600 bg-sky-600 text-white shadow-sm'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-sky-300'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5가지 세밀 점수 게이지 */}
      <div className="space-y-2.5">
        {bars.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
                  <Icon className={`h-3.5 w-3.5 ${item.text}`} />
                  {item.label}
                </span>
                <span className={`font-extrabold tabular-nums ${item.text}`}>
                  {item.score}점
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${item.color}`}
                  style={{ width: `${item.score}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* 딱 꽂히는 3가지 차별화 인사이트 (호갱노노에 없는 정보) */}
      <div className="space-y-2 pt-1">
        <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3 space-y-1">
          <p className="text-xs font-extrabold text-sky-900 flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-sky-600 shrink-0" />
            어느 쪽에 학원·예체능이 많을까요?
          </p>
          <p className="text-xs text-slate-700 leading-relaxed">
            <strong className="text-sky-800">{metrics.majorClusters}</strong> · {metrics.artsNote}
          </p>
        </div>

        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-3 space-y-1">
          <p className="text-xs font-extrabold text-indigo-900 flex items-center gap-1.5">
            <GraduationCap className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
            앞으로 5~10년, 교육정책 변화는?
          </p>
          <p className="text-xs text-slate-700 leading-relaxed">
            {metrics.eduOutlook}
          </p>
        </div>

        <div className="rounded-2xl border border-cyan-100 bg-cyan-50/50 p-3 space-y-1">
          <p className="text-xs font-extrabold text-cyan-900 flex items-center gap-1.5">
            <Bot className="h-3.5 w-3.5 text-cyan-600 shrink-0" />
            AI 발전·일자리 변화가 이 동네에 미치는 영향
          </p>
          <p className="text-xs text-slate-700 leading-relaxed">
            {metrics.aiImpact}
          </p>
        </div>
      </div>
    </section>
  );
}
