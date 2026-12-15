/**
 * 랜드 인사이트 단일 통합 가중치 기준표 (Single Source of Truth)
 * - 모든 API(정밀분석 analyze-region, 추천 recommend-sites, AI 맞춤검색 personal-ai-search)와
 *   국가계획·GIS·선행지표 엔진이 동일한 영향력 등급(Tier)과 상·하한 캡을 공유하도록 통일합니다.
 */

export const SCORE_WEIGHT_STANDARD = {
  /** 통합 가감점 합계 상·하한 캡 (중복 지표 합산으로 점수 왜곡 방지) */
  caps: {
    currentTotalMin: -6,
    currentTotalMax: 6,
    futureTotalMin: -5,
    futureTotalMax: 5,
    nationalPolicyMin: -2,
    nationalPolicyMax: 2,
    nationalFutureMin: -1,
    nationalFutureMax: 2,
  },

  /** Tier 1: 핵심 실물·수급 지표 (직접적 가격·안전 영향력, ±2 ~ ±3점) */
  tier1: {
    jeonseDangerRatioPercent: 80,
    jeonseDangerDelta: -3, // 깡통전세 고위험
    jeonseSafeMinPercent: 55,
    jeonseSafeMaxPercent: 70,
    jeonseSafeDelta: 2, // 적정 전세가율 안전
    landOverpricedMultiple: 5.0,
    landOverpricedDelta: -2, // 공시지가 대비 5배 이상 고평가
    landValueMultiple: 3.0,
    landValueDelta: 2, // 공시지가 대비 3배 이하 저평가
    regulatoryAlertDelta: -3, // 그린벨트·상수원 등 중대 규제 저촉
  },

  /** Tier 2: 중장기 선행·국가계획 지표 (구조적 수요 변화, ±1 ~ ±2점) */
  tier2: {
    supplyGapDelta: 2, // 건축HUB 향후 3년 공급부족
    supplyExcessDelta: -2, // 건축HUB 인허가 공급과잉
    populationInflowPercent: 1.0,
    populationInflowDelta: 2, // 행안부 인구 순유입 +1.0%↑
    populationOutflowPercent: -1.5,
    populationOutflowDelta: -2, // 행안부 인구 유출 -1.5%↓
    unsoldHighCount: 2000,
    unsoldHighDelta: -2, // KOSIS 시군구 미분양 2,000호↑
    unsoldLowCount: 200,
    unsoldLowDelta: 1, // 미분양 200호↓ 희소
    afterCompletionUnsoldHighCount: 500,
    afterCompletionUnsoldDelta: -1, // 준공 후 악성 미분양 500호↑
  },

  /** Tier 3: 보조·모멘텀 지표 (거래활력·고시·수급지수, ±1점) */
  tier3: {
    tradeVolumeSurgePercent: 20,
    tradeVolumeSurgeDelta: 1, // 전년 동월 대비 거래량 +20%↑
    tradeVolumeDropPercent: -25,
    tradeVolumeDropDelta: -1, // 전년 동월 대비 거래량 -25%↓
    districtUnitPlanDelta: 1, // 브이월드 지구단위계획 공식 고시
    rebIndexHigh: 102,
    rebIndexHighDelta: 1, // 한국부동산원 매매수급지수 102↑
    rebIndexLow: 85,
    rebIndexLowDelta: -1, // 매매수급지수 85 미만 위축
  },
} as const;

/** 현재 입지·수급·정책 총 보정치 단일 상·하한 캡 (-6 ~ +6점) */
export function clampCurrentAdjustmentTotal(rawDelta: number): number {
  return Math.max(
    SCORE_WEIGHT_STANDARD.caps.currentTotalMin,
    Math.min(SCORE_WEIGHT_STANDARD.caps.currentTotalMax, Math.round(rawDelta))
  );
}

/** 미래 5·10년 선행지표·국가계획 총 보정치 단일 상·하한 캡 (-5 ~ +5점) */
export function clampFutureAdjustmentTotal(rawDelta: number): number {
  return Math.max(
    SCORE_WEIGHT_STANDARD.caps.futureTotalMin,
    Math.min(SCORE_WEIGHT_STANDARD.caps.futureTotalMax, Math.round(rawDelta))
  );
}
