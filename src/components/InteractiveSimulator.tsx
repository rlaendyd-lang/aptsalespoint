'use client';

import { Sliders, RotateCcw } from 'lucide-react';
import { DEFAULT_WEIGHTS, formatKoreanPrice, getScoreGradeInfo } from '@/lib/scoring';
import {
  ProjectOptionConfig,
  PropertyType,
  RegionAnalysisResult,
  WeightConfig,
} from '@/types/analysis';

interface InteractiveSimulatorProps {
  data: RegionAnalysisResult;
  userMode?: 'personal' | 'pro';
  simulatedTotal?: number;
  targetPrice84: number;
  priceGapPercent: number;
  weights: WeightConfig;
  projectOptions: ProjectOptionConfig;
  onChangeTargetPrice: (price: number) => void;
  onChangeWeights: (weights: WeightConfig) => void;
  onChangeProjectOptions: (options: ProjectOptionConfig) => void;
  onReset: () => void;
}

interface SimulatorTypeProfile {
  title: string;
  priceTitle: string;
  benchmarkPrefix: string;
  secondaryPrefix: string;
  isPerPyeong: boolean;
  priceMultiplier: number;
  weightLabels: Record<keyof WeightConfig, string>;
  optionTitle: string;
  opt1Label: string;
  opt1Choices: [string, string];
  opt2Label: string;
  opt2Choices: [string, string, string];
  opt3Label: string;
  opt3Choices: [string, string];
}

function getSimulatorTypeProfile(propertyType: PropertyType = 'apt_large'): SimulatorTypeProfile {
  switch (propertyType) {
    case 'villa':
      return {
        title: '빌라·다세대 목표 분양가 & 가중치 시뮬레이터',
        priceTitle: '목표 분양가 (전용 59㎡ · 투룸/쓰리룸 기준)',
        benchmarkPrefix: '인근 신축 빌라 평균',
        secondaryPrefix: '구축 빌라 평균',
        isPerPyeong: false,
        priceMultiplier: 0.62,
        weightLabels: {
          locationInfra: '역세권·생활편의',
          priceSupply: '분양가·전세가율',
          policyDev: '정비·도시계획',
          sentimentMomentum: '환금성·임대수요',
        },
        optionTitle: '빌라 사업성 · 주차 · 입지 조건 (분양·임대 보정)',
        opt1Label: '안심전세·보증한도',
        opt1Choices: ['일반 분양', 'HUG 보증기준 (+4점)'],
        opt2Label: '세대당 주차·규모',
        opt2Choices: ['협소 (-4)', '1:1 주차', '자주식·다동 (+4)'],
        opt3Label: '역세권 도보권',
        opt3Choices: ['비역세권', '초역세권 (+3)'],
      };
    case 'house':
      return {
        title: '단독·다가구 목표 매각가 & 가중치 시뮬레이터',
        priceTitle: '목표 매각가 (대지 60평 + 주택 기준)',
        benchmarkPrefix: '인근 신축 단독 평균',
        secondaryPrefix: '구축 단독 평균',
        isPerPyeong: false,
        priceMultiplier: 1.15,
        weightLabels: {
          locationInfra: '주거쾌적·도로접면',
          priceSupply: '토지·건축 가성비',
          policyDev: '지구단위·규제',
          sentimentMomentum: '실거주·세컨 수요',
        },
        optionTitle: '단독주택 입지 · 도로 · 기반시설 조건',
        opt1Label: '기반시설(상하수·가스)',
        opt1Choices: ['미인입', '완비 (+4점)'],
        opt2Label: '대지·도로 여건',
        opt2Choices: ['협소도로 (-4)', '6m 도로', '코너·8m+ (+4)'],
        opt3Label: '남향·조망권',
        opt3Choices: ['일반', '정남향·조망 (+3)'],
      };
    case 'land':
      return {
        title: '소규모 토지 목표 매각가 & 가중치 시뮬레이터',
        priceTitle: '목표 토지 매각가 (평당 만원 기준)',
        benchmarkPrefix: '인근 토지 실거래 평균',
        secondaryPrefix: '공시지가 환산 기준',
        isPerPyeong: true,
        priceMultiplier: 1,
        weightLabels: {
          locationInfra: '도로접면·용도지역',
          priceSupply: '실거래·공시가 격차',
          policyDev: '개발호재·인허가',
          sentimentMomentum: '지가 상승 기대감',
        },
        optionTitle: '토지 형상 · 도로 · 인허가 여건 (환금성 보정)',
        opt1Label: '인허가·전용 용이성',
        opt1Choices: ['규제·절차 보통', '즉시 건축가능 (+4점)'],
        opt2Label: '도로 접면·필지규모',
        opt2Choices: ['맹지·협소 (-4)', '4m 도로접', '2차선+·정형 (+4)'],
        opt3Label: '토목·평탄지 여부',
        opt3Choices: ['경사·성토', '완전 평탄지 (+3)'],
      };
    case 'factory_warehouse':
      return {
        title: '공장·물류창고 목표가 & 가중치 시뮬레이터',
        priceTitle: '목표 개발·매각가 (연면적 평당 기준)',
        benchmarkPrefix: '인근 물류·산단 평균',
        secondaryPrefix: '유사 부지 평균',
        isPerPyeong: true,
        priceMultiplier: 1,
        weightLabels: {
          locationInfra: 'IC·물류 교통망',
          priceSupply: '지가·건축원가',
          policyDev: '산단·물류 인허가',
          sentimentMomentum: '화주·임차 수요',
        },
        optionTitle: '물류·산업시설 교통 · 진입 · 설비 조건',
        opt1Label: 'IC·고속도로 접근',
        opt1Choices: ['15분 이상', 'IC 10분 내 (+4점)'],
        opt2Label: '부지·물류센터 규모',
        opt2Choices: ['소형 창고 (-4)', '중형 일반', '대형 복합물류 (+4)'],
        opt3Label: '트레일러·층고 여건',
        opt3Choices: ['일반 사양', '대형차·층고10m+ (+3)'],
      };
    case 'data_center':
      return {
        title: '데이터센터·AI시설 목표가 & 가중치 시뮬레이터',
        priceTitle: '목표 개발·매각가 (연면적 평당 기준)',
        benchmarkPrefix: '인근 첨단시설 기준가',
        secondaryPrefix: '권역 기준 시세',
        isPerPyeong: true,
        priceMultiplier: 1,
        weightLabels: {
          locationInfra: '전력·변전소·용수',
          priceSupply: '부지·전력단가',
          policyDev: '분산에너지법·규제',
          sentimentMomentum: 'AI·클라우드 수요',
        },
        optionTitle: '데이터센터 전력계통 · 수전용량 · 입지 조건',
        opt1Label: '전력계통영향평가',
        opt1Choices: ['협의 진행', '변전소 여유·통과 (+4점)'],
        opt2Label: '수전 용량 규모',
        opt2Choices: ['10MW 미만 (-4)', '20~40MW', '40MW+ 하이퍼 (+4)'],
        opt3Label: '민원·비주거 격리',
        opt3Choices: ['주거 인접', '산단·민원Zero (+3)'],
      };
    case 'officetel':
      return {
        title: '오피스텔 목표 분양가 & 가중치 시뮬레이터',
        priceTitle: '목표 분양가 (전용 29~40㎡ · 1.5룸/투룸 기준)',
        benchmarkPrefix: '인근 오피스텔 평균',
        secondaryPrefix: '구축 오피스텔 평균',
        isPerPyeong: false,
        priceMultiplier: 0.58,
        weightLabels: {
          locationInfra: '역세권·업무지구',
          priceSupply: '임대수익·전세가율',
          policyDev: '세제·용적률여건',
          sentimentMomentum: '임차 회전·거래량',
        },
        optionTitle: '오피스텔 입지 · 주차 · 임대수익 조건',
        opt1Label: '역세권·업무배후',
        opt1Choices: ['도보 10분+', '초역세권·직주근접 (+4점)'],
        opt2Label: '단지·주차 규모',
        opt2Choices: ['기계식·협소 (-4)', '100~300실', '300실+ 자주식 (+4)'],
        opt3Label: '평면·임차 경쟁력',
        opt3Choices: ['원룸형', '1.5~2룸·테라스 (+3)'],
      };
    case 'commercial':
      return {
        title: '상가·근린상업 목표가 & 가중치 시뮬레이터',
        priceTitle: '목표 분양·매각가 (연면적 평당 기준)',
        benchmarkPrefix: '인근 상업시설 평균',
        secondaryPrefix: '유사 상권 평균',
        isPerPyeong: true,
        priceMultiplier: 1,
        weightLabels: {
          locationInfra: '유동인구·가시성',
          priceSupply: '임대료·공실위험',
          policyDev: '상업용도·주차',
          sentimentMomentum: '배후입주·상권활성',
        },
        optionTitle: '상가 입지 · 배후 수요 · 큰길가 가시성',
        opt1Label: '고정 동네 수요 상권',
        opt1Choices: ['일반 배후', '3,000세대+ 배후 (+4점)'],
        opt2Label: '큰길가 코너·눈에 띄는 자리',
        opt2Choices: ['골목 이면 (-4)', '중로 접면', '대로변 코너 (+4)'],
        opt3Label: '병원·프랜차이즈 입점 유리',
        opt3Choices: ['일반 근생', '메디컬·프랜차이즈 (+3)'],
      };
    case 'apt_small':
    case 'apt_large':
    default:
      return {
        title: '목표 분양가 & 가중치 시뮬레이터',
        priceTitle: '목표 분양가 (전용 84㎡ 기준)',
        benchmarkPrefix: '인근 신축 평균',
        secondaryPrefix: '구축 평균',
        isPerPyeong: false,
        priceMultiplier: 1,
        weightLabels: {
          locationInfra: '입지·인프라',
          priceSupply: '가격·수급',
          policyDev: '정책·개발',
          sentimentMomentum: '시장 분위기·거래량',
        },
        optionTitle: '사업 방식 · 세대수 · 브랜드 조건 (청약 흥행 보정)',
        opt1Label: '분양가 상한제',
        opt1Choices: ['일반 민간', '분양가 상한제 (+4점)'],
        opt2Label: '예상 세대수',
        opt2Choices: ['500미만 (-4)', '500~999', '1,000+ (+4)'],
        opt3Label: '시공사 브랜드',
        opt3Choices: ['일반 중견', '1군 브랜드 (+3)'],
      };
  }
}

function formatTypePrice(
  raw84PriceManwon: number,
  propertyType: PropertyType,
  profile: SimulatorTypeProfile,
  officialLandPerPyeong?: number | null
): string {
  if (profile.isPerPyeong) {
    // 토지·공장·데이터센터는 평당 만원 단위로 직관적 환산 표시
    const basePerPyeong =
      propertyType === 'land'
        ? officialLandPerPyeong || Math.max(80, Math.round(raw84PriceManwon / 120))
        : propertyType === 'factory_warehouse'
        ? Math.max(350, Math.round(raw84PriceManwon / 75))
        : propertyType === 'commercial'
        ? Math.max(900, Math.round(raw84PriceManwon / 22))
        : Math.max(1200, Math.round(raw84PriceManwon / 28));
    return `평당 ${basePerPyeong.toLocaleString('ko-KR')}만 원`;
  }
  const scaled = Math.round((raw84PriceManwon * profile.priceMultiplier) / 500) * 500;
  return formatKoreanPrice(scaled);
}

/**
 * 부동산 유형별 맞춤형 목표가 & 4대 항목 가중치 시뮬레이터
 */
export default function InteractiveSimulator({
  data,
  userMode = 'pro',
  simulatedTotal,
  targetPrice84,
  priceGapPercent,
  weights,
  projectOptions,
  onChangeTargetPrice,
  onChangeWeights,
  onChangeProjectOptions,
  onReset,
}: InteractiveSimulatorProps) {
  const isPersonal = userMode === 'personal';
  const propertyType: PropertyType = data.propertyType || 'apt_large';
  const profile = getSimulatorTypeProfile(propertyType);

  const benchmark = data.priceBenchmark.nearbyNewAvg84 || 50000;
  const minPrice = Math.max(15000, Math.round((benchmark * 0.65) / 500) * 500);
  const maxPrice = Math.round((benchmark * 1.35) / 500) * 500;

  const officialLandPyeong = data.officialData?.landAvgPerPyeongManwon;
  const displayTarget = profile.isPerPyeong
    ? formatTypePrice(
        targetPrice84,
        propertyType,
        profile,
        officialLandPyeong
          ? Math.round(officialLandPyeong * (targetPrice84 / benchmark))
          : null
      )
    : formatTypePrice(targetPrice84, propertyType, profile);

  const displayBenchmark = formatTypePrice(benchmark, propertyType, profile, officialLandPyeong);
  const displaySecondary = profile.isPerPyeong
    ? propertyType === 'land' && data.officialData?.vworldLandInfo?.officialLandPricePerPyeongManwon
      ? `평당 ${data.officialData.vworldLandInfo.officialLandPricePerPyeongManwon.toLocaleString('ko-KR')}만 원`
      : formatTypePrice(data.priceBenchmark.nearbyOldAvg84 || benchmark * 0.75, propertyType, profile)
    : formatTypePrice(data.priceBenchmark.nearbyOldAvg84, propertyType, profile);
  const displayMin = formatTypePrice(
    minPrice,
    propertyType,
    profile,
    officialLandPyeong ? Math.round(officialLandPyeong * 0.65) : null
  );
  const displayMax = formatTypePrice(
    maxPrice,
    propertyType,
    profile,
    officialLandPyeong ? Math.round(officialLandPyeong * 1.35) : null
  );

  const weightSum =
    weights.locationInfra +
    weights.priceSupply +
    weights.policyDev +
    weights.sentimentMomentum;

  const handleWeightSlider = (key: keyof WeightConfig, value: number) => {
    onChangeWeights({
      ...weights,
      [key]: value,
    });
  };

  const isPriceCheaper = priceGapPercent <= 0;
  const liveScore = simulatedTotal ?? data.scores.totalScore;
  const liveGrade = getScoreGradeInfo(liveScore, userMode);

  const weightItems: Array<{
    key: keyof WeightConfig;
    label: string;
    defaultVal: number;
    accent: string;
  }> = [
    {
      key: 'locationInfra',
      label: profile.weightLabels.locationInfra,
      defaultVal: DEFAULT_WEIGHTS.locationInfra,
      accent: isPersonal ? 'accent-sky-600' : 'accent-emerald-600',
    },
    {
      key: 'priceSupply',
      label: profile.weightLabels.priceSupply,
      defaultVal: DEFAULT_WEIGHTS.priceSupply,
      accent: isPersonal ? 'accent-sky-600' : 'accent-emerald-600',
    },
    {
      key: 'policyDev',
      label: profile.weightLabels.policyDev,
      defaultVal: DEFAULT_WEIGHTS.policyDev,
      accent: isPersonal ? 'accent-sky-600' : 'accent-emerald-600',
    },
    {
      key: 'sentimentMomentum',
      label: profile.weightLabels.sentimentMomentum,
      defaultVal: DEFAULT_WEIGHTS.sentimentMomentum,
      accent: isPersonal ? 'accent-sky-600' : 'accent-emerald-600',
    },
  ];

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-[0_6px_24px_rgba(15,23,42,0.06)] space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-50 border border-sky-200 text-sky-600">
            <Sliders className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              {isPersonal ? '내 기준 가중치 · 적정 가격 시뮬레이터' : profile.title}
            </h3>
            <p className="text-[11px] text-slate-500">
              슬라이더 조정 시 종합 점수와 등급이 실시간 변동됩니다
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="whitespace-nowrap shrink-0 inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:border-slate-300 hover:bg-slate-100"
        >
          <RotateCcw className="h-3 w-3 shrink-0" />
          기본값
        </button>
      </div>

      {/* 실시간 시뮬레이션 예상 점수 뱃지 바 */}
      <div
        className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 ${
          isPersonal
            ? 'border-sky-200 bg-sky-50/70'
            : 'border-emerald-200 bg-emerald-50/70'
        }`}
      >
        <span className="text-xs font-bold text-slate-800">실시간 예상 점수</span>
        <div className="flex items-center gap-2">
          <span className={`text-lg font-black tabular-nums ${liveGrade.colorClass}`}>
            {liveScore}점
          </span>
          <span
            className={`rounded-lg border px-2 py-0.5 text-[11px] font-extrabold ${liveGrade.bgClass} ${liveGrade.borderClass} ${liveGrade.colorClass}`}
          >
            {liveGrade.grade} · {liveGrade.description}
          </span>
        </div>
      </div>

      {/* 1. 목표가 슬라이더 (유형별 맞춤 단위) */}
      <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-bold text-slate-800">
              {profile.priceTitle}
            </span>
            <p className="text-[11px] text-slate-500 tabular-nums">
              {profile.benchmarkPrefix} {displayBenchmark} · {profile.secondaryPrefix}{' '}
              {displaySecondary}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-base font-extrabold text-slate-900 tabular-nums">
              {displayTarget}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                isPriceCheaper
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}
            >
              {priceGapPercent > 0 ? `+${priceGapPercent}%` : `${priceGapPercent}%`}
            </span>
          </div>
        </div>

        <input
          type="range"
          min={minPrice}
          max={maxPrice}
          step={500}
          value={targetPrice84}
          onChange={(e) => onChangeTargetPrice(Number(e.target.value))}
          className="w-full h-2 rounded-lg bg-slate-200 cursor-pointer accent-emerald-600"
        />

        <div className="flex justify-between text-[10px] text-slate-500 tabular-nums">
          <span>{displayMin}</span>
          <span className="text-slate-600 font-medium">
            {profile.benchmarkPrefix}: {displayBenchmark}
          </span>
          <span>{displayMax}</span>
        </div>
      </div>

      {/* 2. 4대 항목 가중치 슬라이더 (트랙 색상 bg-slate-200 통일) */}
      <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-3">
        <div className="flex flex-col gap-1 break-keep">
          <span className="text-xs font-bold text-slate-800">
            사업 전략별 평가 가중치 조절
          </span>
          <span className="text-[11px] text-slate-500 tabular-nums">
            원점수 합계 {weightSum} (100% 자동 환산)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {weightItems.map((item) => {
            const val = weights[item.key];
            const normalizedPct = weightSum > 0 ? Math.round((val / weightSum) * 100) : 25;
            return (
              <div key={item.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-700 font-medium">{item.label}</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {normalizedPct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={60}
                  step={5}
                  value={val}
                  onChange={(e) => handleWeightSlider(item.key, Number(e.target.value))}
                  className={`w-full h-2 rounded-lg bg-slate-200 cursor-pointer ${item.accent}`}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. 유형별 사업 조건 설정 */}
      <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-3">
        <span className="block text-xs font-bold text-slate-800">
          {profile.optionTitle}
        </span>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="space-y-1">
            <span className="block text-[11px] text-slate-500 font-medium">{profile.opt1Label}</span>
            <div className="flex gap-1">
              {[
                { label: profile.opt1Choices[0], val: false },
                { label: profile.opt1Choices[1], val: true },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() =>
                    onChangeProjectOptions({ ...projectOptions, isPriceCapApplied: opt.val })
                  }
                  className={`flex-1 min-h-[44px] rounded-lg border px-2 py-1.5 leading-tight text-[11px] font-bold transition ${
                    projectOptions.isPriceCapApplied === opt.val
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <span className="block text-[11px] text-slate-500 font-medium">{profile.opt2Label}</span>
            <div className="flex gap-1">
              {[
                { label: profile.opt2Choices[0], val: 'small' as const },
                { label: profile.opt2Choices[1], val: 'medium' as const },
                { label: profile.opt2Choices[2], val: 'large' as const },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() =>
                    onChangeProjectOptions({ ...projectOptions, scaleTier: opt.val })
                  }
                  className={`flex-1 min-h-[44px] rounded-lg border px-1.5 py-1.5 leading-tight text-[11px] font-bold transition ${
                    projectOptions.scaleTier === opt.val
                      ? 'border-sky-600 bg-sky-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <span className="block text-[11px] text-slate-500 font-medium">{profile.opt3Label}</span>
            <div className="flex gap-1">
              {[
                { label: profile.opt3Choices[0], val: 'standard' as const },
                { label: profile.opt3Choices[1], val: 'major' as const },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() =>
                    onChangeProjectOptions({ ...projectOptions, brandTier: opt.val })
                  }
                  className={`flex-1 min-h-[44px] rounded-lg border px-2 py-1.5 leading-tight text-[11px] font-bold transition ${
                    projectOptions.brandTier === opt.val
                      ? 'border-amber-500 bg-amber-500 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
