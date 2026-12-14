import { RegionAnalysisResult } from '@/types/analysis';

/**
 * 현재 보수적 정밀 채점 엔진 버전
 * - 채점 기준 개편 시 이 버전을 올리면 구버전 캐시·관심저장함 데이터도 자동으로 재보정/재분석됩니다.
 */
export const SCORING_MODEL_VERSION = '2026-12-conservative-v3';

/**
 * 과거 10년 실데이터(청약홈 56,614건·13,728개 주택형 백테스트 통계) 기반 초정밀 보수적 점수 보정 모듈.
 * - 실제 백테스트 통계상 80점 이상(최우수)은 전체의 상위 3.6%에 불과하므로,
 *   근거 없는 '무조건 80점 이상' 인플레를 막고 실측 선행지표 개수에 비례해 현실적 상승폭만 허용합니다.
 * - 일반 지역 검색(/api/analyze-region)과 유망 후보지 추천(/api/recommend-sites)이 동일한 기준을 공유합니다.
 */

export interface FutureCalibrationInput {
  currentScore: number;
  rawFuture5Y: number;
  rawFuture10Y: number;
  /** 실측된 긍정 선행지표/공식데이터 개수 (도시계획 고시, 공급공백, 인구순유입, 미분양 희소, 산단고용, 공매지지 등) */
  confirmedPositiveCount: number;
  /** 공급과잉 주의, 인구감소, 미분양 적체 등 부정적 실측 경고 존재 여부 */
  hasNegativeWarning: boolean;
  /** 실측 지표 순 가감점 합계 (futureDelta + onbidDelta + infraDelta 등) */
  netMeasuredDelta: number;
}

export interface FutureCalibrationResult {
  score5Y: number;
  score10Y: number;
  maxAllowed5YJump: number;
}

export function calibrateRealisticFutureScores(
  input: FutureCalibrationInput
): FutureCalibrationResult {
  const cur = Math.min(92, Math.max(25, Math.round(input.currentScore)));

  // 실측 선행지표 뒷받침 정도에 따른 5년 최대 상승폭 상한
  let maxAllowed5YJump = 10; // 실측 근거가 부족할 때는 보수적으로 최대 +10점 제한
  if (input.confirmedPositiveCount >= 3) {
    maxAllowed5YJump = 21; // 다수 실측 호재 동시 충족 특급 도약지
  } else if (input.confirmedPositiveCount >= 1) {
    maxAllowed5YJump = 16; // 실측 호재 확인된 유망지
  }

  if (input.hasNegativeWarning) {
    maxAllowed5YJump = Math.max(6, maxAllowed5YJump - 2);
  }

  // AI 추정치 + 실측 순가감점 반영 후, 현재 점수 대비 현실적 상한 클램핑 (하한 강제 상승 없음)
  const rawWithMeasured5Y = Math.round(input.rawFuture5Y + input.netMeasuredDelta);
  const capped5Y = Math.min(cur + maxAllowed5YJump, rawWithMeasured5Y);
  const score5Y = Math.min(89, Math.max(25, capped5Y));

  // 10년 뒤 점수는 5년 뒤 대비 추가 성숙 상한(+5 ~ +7점) 내에서 실측·근거 기반으로만 보수적 산출 (강제 상승 없음)
  const rawWithMeasured10Y = Math.round(
    (input.rawFuture10Y || score5Y) + Math.round(input.netMeasuredDelta * 0.6)
  );
  const max10YJumpFrom5Y = input.confirmedPositiveCount >= 2 ? 7 : 5;
  const score10Y = Math.min(
    92,
    Math.max(25, Math.min(score5Y + max10YJumpFrom5Y, rawWithMeasured10Y))
  );

  return {
    score5Y,
    score10Y,
    maxAllowed5YJump,
  };
}

/**
 * 기존 캐시·관심저장함·샘플 데이터 등 구버전 채점 기준으로 저장된 분석 결과를
 * 최신 보수적 채점 기준(강제 상승 하한 없음, 상한·실측 기반 보정)으로 즉시 재교정합니다.
 */
export function recalibrateRegionAnalysis(data: RegionAnalysisResult): RegionAnalysisResult {
  if (data.scoringVersion === SCORING_MODEL_VERSION) {
    return data;
  }

  const cur = Math.round(data.scores?.totalScore ?? 50);
  const infraItems = data.tab1Infra?.infraItems || [];
  const confirmedPositiveCount = infraItems.filter(
    (item) =>
      item.progressPercent >= 50 ||
      /착공|개통|준공|완료/.test(`${item.timeline} ${item.description}`)
  ).length;

  const unsold = data.tab2Market?.unsoldStats || [];
  const unsoldIncreasing =
    unsold.length >= 2 && unsold[unsold.length - 1].count > unsold[0].count;
  const supply = data.tab2Market?.supplyForecast || [];
  const oversupply = supply.some(
    (s) => s.appropriateDemand > 0 && s.households > s.appropriateDemand * 1.4
  );
  const onbid = data.officialData?.onbidAuction;
  const minBidLow =
    onbid?.sourceStatus === 'live_onbid' &&
    onbid.sampleCount > 0 &&
    typeof onbid.avgMinBidRatePercent === 'number' &&
    (onbid.avgMinBidRatePercent < 70 || onbid.avgFailedCount >= 3);

  // 권역·부동산 유형별 차등 법원 경매 하방 경고 동기화 (기존 캐시는 'apt_large' 폴백)
  const courtRate = data.officialData?.courtAuction?.avgWinningRatePercent;
  const pType = data.propertyType || 'apt_large';
  const isMetro = /서울|경기|인천/.test(data.region || '');
  const courtWarnThreshold =
    pType === 'villa' || pType === 'officetel' ? 75 : isMetro ? 80 : 68;
  const courtLow = typeof courtRate === 'number' && courtRate > 0 && courtRate < courtWarnThreshold;

  const hasNegativeWarning = unsoldIncreasing || oversupply || minBidLow || courtLow;

  const calibrated = calibrateRealisticFutureScores({
    currentScore: cur,
    rawFuture5Y: data.forecast5Y?.targetScore ?? cur,
    rawFuture10Y: data.forecast10Y?.targetScore ?? (data.forecast5Y?.targetScore ?? cur),
    confirmedPositiveCount,
    hasNegativeWarning,
    netMeasuredDelta: 0,
  });

  return {
    ...data,
    scoringVersion: SCORING_MODEL_VERSION,
    forecast5Y: data.forecast5Y
      ? {
          ...data.forecast5Y,
          targetScore: calibrated.score5Y,
        }
      : data.forecast5Y,
    forecast10Y: data.forecast10Y
      ? {
          ...data.forecast10Y,
          targetScore: calibrated.score10Y,
        }
      : data.forecast10Y,
  };
}
