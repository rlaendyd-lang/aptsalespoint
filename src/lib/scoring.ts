import {
  ProjectOptionConfig,
  RegionAnalysisResult,
  ScoreGrade,
  WeightConfig,
} from '@/types/analysis';

/** 기본 가중치 (30 / 30 / 20 / 20 = 100%) */
export const DEFAULT_WEIGHTS: WeightConfig = {
  locationInfra: 30,
  priceSupply: 30,
  policyDev: 20,
  sentimentMomentum: 20,
};

/** 기본 사업 조건 (일반 민간 · 500~999세대 · 일반 브랜드) */
export const DEFAULT_PROJECT_OPTIONS: ProjectOptionConfig = {
  isPriceCapApplied: false,
  scaleTier: 'medium',
  brandTier: 'standard',
};

/** 점수(0~100)에 따른 등급 및 설명 반환 */
export function getScoreGradeInfo(
  totalScore: number,
  userMode: 'personal' | 'pro' | 'partner' = 'pro'
): {
  grade: ScoreGrade;
  description: string;
  colorClass: string;
  bgClass: string;
  borderClass: string;
  hexColor: string;
} {
  const isPersonal = userMode === 'personal';
  if (totalScore >= 80) {
    return {
      grade: '최우수',
      description: isPersonal ? '살기 좋고 가치 탄탄' : '흥행 유력 시장',
      colorClass: isPersonal ? 'text-sky-700' : 'text-emerald-700',
      bgClass: isPersonal ? 'bg-sky-50' : 'bg-emerald-50',
      borderClass: isPersonal ? 'border-sky-200' : 'border-emerald-200',
      hexColor: isPersonal ? '#0284C7' : '#10B981',
    };
  }
  if (totalScore >= 65) {
    return {
      grade: '양호',
      description: isPersonal ? '안정적 · 살펴볼 만함' : '선별적 청약 흥행',
      colorClass: 'text-sky-700',
      bgClass: 'bg-sky-50',
      borderClass: 'border-sky-200',
      hexColor: '#0284C7',
    };
  }
  if (totalScore >= 50) {
    return {
      grade: '조건부',
      description: isPersonal ? '조건 꼼꼼히 비교 필요' : '가격 민감형 시장',
      colorClass: 'text-amber-700',
      bgClass: 'bg-amber-50',
      borderClass: 'border-amber-200',
      hexColor: '#D97706',
    };
  }
  return {
    grade: '고위험',
    description: isPersonal ? '가격·공급 주의 필요' : '공급 과잉/미분양 경계',
    colorClass: 'text-rose-700',
    bgClass: 'bg-rose-50',
    borderClass: 'border-rose-200',
    hexColor: '#E11D48',
  };
}

/**
 * 만원 단위 금액을 한국어 표기로 변환 (예: 45500 -> "4억 5,500만")
 */
export function formatKoreanPrice(manwon: number): string {
  if (!Number.isFinite(manwon) || manwon <= 0) return '-';
  const eok = Math.floor(manwon / 10000);
  const rest = Math.round(manwon % 10000);
  if (eok === 0) {
    return `${rest.toLocaleString('ko-KR')}만`;
  }
  if (rest === 0) {
    return `${eok}억`;
  }
  return `${eok}억 ${rest.toLocaleString('ko-KR')}만`;
}

/**
 * 목표 분양가(84㎡) 및 사용자 가중치에 따른 실시간 시뮬레이션 점수 계산
 */
export function simulateScores(
  data: RegionAnalysisResult,
  targetPrice84: number,
  weights: WeightConfig,
  projectOptions: ProjectOptionConfig = DEFAULT_PROJECT_OPTIONS
): {
  totalScore: number;
  grade: ScoreGrade;
  gradeDescription: string;
  priceGapPercent: number;
  adjustedPriceSupplyScore: number;
  weightedBreakdown: {
    locationInfra: { score: number; max: number; ratio: number };
    priceSupply: { score: number; max: number; ratio: number };
    policyDev: { score: number; max: number; ratio: number };
    sentimentMomentum: { score: number; max: number; ratio: number };
  };
} {
  const benchmark = data.priceBenchmark.nearbyNewAvg84 || 50000;
  const defaultTarget = data.priceBenchmark.defaultTargetPrice84 || benchmark;

  // 인근 신축 평균 대비 목표 분양가 격차 (%) : 음수면 저렴, 양수면 비쌈
  const priceGapPercent = Number((((targetPrice84 - benchmark) / benchmark) * 100).toFixed(1));

  // 기본 목표가 대비 가격 변동에 따른 가격 경쟁력 점수 조정 (1% 저렴할 때마다 +0.45점, 비쌀 때마다 -0.55점)
  const deltaFromDefaultPercent = ((targetPrice84 - defaultTarget) / benchmark) * 100;
  const basePriceScore = data.scores.priceSupply.score;
  const adjustment =
    deltaFromDefaultPercent <= 0
      ? Math.abs(deltaFromDefaultPercent) * 0.45
      : -deltaFromDefaultPercent * 0.55;

  const adjustedPriceSupplyScore = Math.max(
    2,
    Math.min(30, Math.round((basePriceScore + adjustment) * 10) / 10)
  );

  // 각 항목의 달성률 (0~1)
  const locRatio = Math.min(1, Math.max(0, data.scores.locationInfra.score / 30));
  const priceRatio = Math.min(1, Math.max(0, adjustedPriceSupplyScore / 30));
  const policyRatio = Math.min(1, Math.max(0, data.scores.policyDev.score / 20));
  const sentRatio = Math.min(1, Math.max(0, data.scores.sentimentMomentum.score / 20));

  // 가중치 합계로 정규화
  const weightSum =
    weights.locationInfra +
    weights.priceSupply +
    weights.policyDev +
    weights.sentimentMomentum || 100;

  const normLoc = (weights.locationInfra / weightSum) * 100;
  const normPrice = (weights.priceSupply / weightSum) * 100;
  const normPolicy = (weights.policyDev / weightSum) * 100;
  const normSent = (weights.sentimentMomentum / weightSum) * 100;

  const wLoc = Math.round(locRatio * normLoc * 10) / 10;
  const wPrice = Math.round(priceRatio * normPrice * 10) / 10;
  const wPolicy = Math.round(policyRatio * normPolicy * 10) / 10;
  const wSent = Math.round(sentRatio * normSent * 10) / 10;

  const totalScore = Math.min(100, Math.max(0, Math.round(wLoc + wPrice + wPolicy + wSent)));

  // 사업 조건(분양가 상한제 · 세대수 · 브랜드) 실전 보정치 반영
  // 분상제는 기본형건축비 현실화·전매/실거주의무 부담을 감안해 시세 대비 안전마진 연동 차등 가점
  const priceCapBonus = !projectOptions.isPriceCapApplied
    ? 0
    : Number.isFinite(priceGapPercent) && priceGapPercent <= -15
    ? 3
    : Number.isFinite(priceGapPercent) && priceGapPercent <= -5
    ? 1
    : 0;
  const scaleBonus =
    projectOptions.scaleTier === 'large'
      ? 4
      : projectOptions.scaleTier === 'small'
      ? -4
      : 0;
  const brandBonus = projectOptions.brandTier === 'major' ? 3 : 0;
  // 시뮬레이터 가산 보너스 합계가 과도하게 부풀려지지 않도록 최대 +5점 상한 제한
  const totalOptionsAdjust = Math.min(5, priceCapBonus + scaleBonus + brandBonus);
  const finalTotalScore = Math.min(
    100,
    Math.max(0, totalScore + totalOptionsAdjust)
  );
  const gradeInfo = getScoreGradeInfo(finalTotalScore);

  return {
    totalScore: finalTotalScore,
    grade: gradeInfo.grade,
    gradeDescription: gradeInfo.description,
    priceGapPercent,
    adjustedPriceSupplyScore: Math.round(adjustedPriceSupplyScore),
    weightedBreakdown: {
      locationInfra: { score: wLoc, max: Math.round(normLoc), ratio: locRatio },
      priceSupply: { score: wPrice, max: Math.round(normPrice), ratio: priceRatio },
      policyDev: { score: wPolicy, max: Math.round(normPolicy), ratio: policyRatio },
      sentimentMomentum: { score: wSent, max: Math.round(normSent), ratio: sentRatio },
    },
  };
}
