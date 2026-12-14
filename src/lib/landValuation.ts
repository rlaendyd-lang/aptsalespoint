/**
 * 시행사 토지 매입 협상용 적정 땅값(대지 평당 상한선) 역산 및 다필지 탄력 단가 계산기
 */

export interface LandValuationInput {
  /** 전용 84㎡ (공급 약 34평 기준) 목표 분양가 (만원) */
  targetPrice84Manwon: number;
  /** 예상 용적률 (%) - 예: 200 */
  farPercent: number;
  /** 지주 호가 (대지 평당 만원) - 예: 350 */
  askingLandPricePerPyeong: number;
  /** 도로·공원·학교 등 기부채납 비율 (%) - 기본 20% */
  donationRatePercent?: number;
  /** 인허가~분양 소요 기간 (년) - 기본 2.5년 (브릿지·PF 이자 반영) */
  projectYears?: number;
}

export interface LandValuationResult {
  /** 분양 평당가 (만원) */
  salePricePerPyeong: number;
  /** 사업성 확보 최대 토지비 (원토지 평당 상한선, 만원) */
  maxLandPricePerPyeong: number;
  /** 기부채납 차감 후 실가용 대지 비율 (%) */
  usableLandRatePercent: number;
  /** 인허가 기간 금융비용(이자) 차감 반영 비율 (%) */
  financeCostImpactPercent: number;
  /** 호가 대비 적정가 차이 (%) */
  gapPercent: number;
  /** 판정 등급 */
  verdict: '추천' | '협상필요' | '위험';
  /** 판정 안내 문구 */
  verdictMessage: string;
  /** 지주 설득용 복사 문구 */
  persuasionScript: string;
}

export function calculateMaxLandPrice(
  regionName: string,
  input: LandValuationInput
): LandValuationResult {
  const supplyPyeong = 34;
  const salePricePerPyeong = Math.round(input.targetPrice84Manwon / supplyPyeong);
  const buildAndIndirectPerFloorPyeong = 920 + salePricePerPyeong * 0.22;
  const residualPerFloorPyeong = Math.max(
    0,
    salePricePerPyeong - buildAndIndirectPerFloorPyeong
  );
  const effectiveFarRatio = Math.max(0.8, input.farPercent / 100);

  // 기부채납(도로·공원·학교용지 등) 제외 후 실제 아파트를 지을 수 있는 가용 면적 비율
  const donationRate = Math.min(40, Math.max(0, input.donationRatePercent ?? 20));
  const usableLandRatio = (100 - donationRate) / 100;

  // 인허가~분양까지 토지비 금융비용(연 약 7% 복리/단리 감안 할인)
  const years = Math.min(6, Math.max(0.5, input.projectYears ?? 2.5));
  const financeFactor = 1 / (1 + years * 0.068);
  const financeCostImpactPercent = Number(((1 - financeFactor) * 100).toFixed(1));

  const maxLandPricePerPyeong = Math.max(
    50,
    Math.round(residualPerFloorPyeong * effectiveFarRatio * usableLandRatio * financeFactor)
  );

  const asking = Math.max(1, input.askingLandPricePerPyeong);
  const gapPercent = Number(
    (((asking - maxLandPricePerPyeong) / maxLandPricePerPyeong) * 100).toFixed(1)
  );

  let verdict: LandValuationResult['verdict'] = '추천';
  let verdictMessage =
    '기부채납과 금융이자를 빼고도 충분히 사업성이 나오는 가격입니다.';

  if (gapPercent > 15) {
    verdict = '위험';
    verdictMessage = `적정 상한선보다 ${gapPercent}% 비쌉니다. 기부채납(${donationRate}%)과 ${years}년 이자 감안 시 적자 위험이 큽니다.`;
  } else if (gapPercent > 0) {
    verdict = '협상필요';
    verdictMessage = `상한선보다 ${gapPercent}% 높습니다. 평당 ${maxLandPricePerPyeong.toLocaleString('ko-KR')}만 원 이하로 협상이 필요합니다.`;
  }

  const eok = Math.floor(input.targetPrice84Manwon / 10000);
  const man = input.targetPrice84Manwon % 10000;
  const priceLabel = man > 0 ? `${eok}억 ${man.toLocaleString('ko-KR')}만 원` : `${eok}억 원`;

  const persuasionScript = `[${regionName} 토지 협의 안내] 현재 이 지역 신축 아파트(84㎡) 적정 분양가는 ${priceLabel} 수준으로 형성되어 있습니다. 최근 상승한 건축비와 도로·공원 기부채납(${donationRate}%), 인허가 ${years}년 동안의 금융이자를 감안할 때 용적률 ${input.farPercent}% 기준 원토지 매입 단가는 평당 ${maxLandPricePerPyeong.toLocaleString('ko-KR')}만 원 이하로 맞춰야 정상적인 사업 추진이 가능합니다.`;

  return {
    salePricePerPyeong,
    maxLandPricePerPyeong,
    usableLandRatePercent: 100 - donationRate,
    financeCostImpactPercent,
    gapPercent,
    verdict,
    verdictMessage,
    persuasionScript,
  };
}

export type ParcelStatus = '미접촉' | '협의중' | '약정' | '계약완료' | '매각거부';
export type ParcelImportance = '핵심(필수)' | '외곽(제척가능)';

export interface LandParcelItem {
  id: string;
  region: string;
  lotNumber: string;
  areaPyeong: number;
  pricePerPyeong: number;
  status: ParcelStatus;
  importance?: ParcelImportance;
  ownerMemo?: string;
}

export interface MultiParcelSummary {
  totalArea: number;
  securedArea: number;
  securedRate: number;
  avgPrice: number;
  securedAvgPrice: number;
  /** 외곽 매각거부 필지를 제척했을 때의 유효 확보율 (%) */
  effectiveRateAfterExclusion: number;
  excludedRefusalArea: number;
  coreRefusalCount: number;
  /** 기확보 단가 반영 후 남은 필지에 줄 수 있는 평당 탄력 상한가 (만원) */
  remainingFlexibleMaxPrice: number;
  remainingArea: number;
}

/**
 * 다필지 매입 현황 집계 + 외곽 제척 시뮬레이션 + 잔여 필지 탄력 상한가 계산
 */
export function summarizeMultiParcels(
  parcels: LandParcelItem[],
  targetMaxPerPyeong: number
): MultiParcelSummary {
  const totalArea = parcels.reduce((s, p) => s + p.areaPyeong, 0);
  const securedParcels = parcels.filter(
    (p) => p.status === '약정' || p.status === '계약완료'
  );
  const securedArea = securedParcels.reduce((s, p) => s + p.areaPyeong, 0);
  const securedCost = securedParcels.reduce(
    (s, p) => s + p.areaPyeong * p.pricePerPyeong,
    0
  );
  const totalCost = parcels.reduce((s, p) => s + p.areaPyeong * p.pricePerPyeong, 0);

  const securedRate =
    totalArea > 0 ? Math.round((securedArea / totalArea) * 1000) / 10 : 0;
  const avgPrice = totalArea > 0 ? Math.round(totalCost / totalArea) : 0;
  const securedAvgPrice = securedArea > 0 ? Math.round(securedCost / securedArea) : 0;

  // 외곽(제척가능)이면서 매각거부인 필지는 사업부지에서 빼고 계산 가능
  const excludedRefusalArea = parcels
    .filter(
      (p) =>
        p.status === '매각거부' &&
        (p.importance === '외곽(제척가능)' || !p.importance)
    )
    .reduce((s, p) => s + p.areaPyeong, 0);

  const coreRefusalCount = parcels.filter(
    (p) => p.status === '매각거부' && p.importance === '핵심(필수)'
  ).length;

  const effectiveTotalArea = Math.max(0, totalArea - excludedRefusalArea);
  const effectiveRateAfterExclusion =
    effectiveTotalArea > 0
      ? Math.round((securedArea / effectiveTotalArea) * 1000) / 10
      : securedRate;

  // 잔여 필지 탄력 상한가 계산:
  // (유효 전체 면적 * 목표 상한 단가 - 기확보 총액) / 남은 미확보 면적
  const remainingArea = Math.max(0, effectiveTotalArea - securedArea);
  const totalBudget = effectiveTotalArea * targetMaxPerPyeong;
  const remainingBudget = Math.max(0, totalBudget - securedCost);
  const remainingFlexibleMaxPrice =
    remainingArea > 0
      ? Math.round(remainingBudget / remainingArea)
      : targetMaxPerPyeong;

  return {
    totalArea,
    securedArea,
    securedRate,
    avgPrice,
    securedAvgPrice,
    effectiveRateAfterExclusion,
    excludedRefusalArea,
    coreRefusalCount,
    remainingFlexibleMaxPrice,
    remainingArea,
  };
}

/**
 * 안 판다는 지주 설득용 우회 협상 카드 4종
 */
export const NEGOTIATION_ALTERNATIVES = [
  {
    title: '1. 계약금 소액 + 인허가 조건부 약정서(MOU)',
    desc: '지금 당장 다 팔지 않더라도, 사업승인 조건부 약정서만 먼저 써주시면 잔금은 인허가 완료 시 지급해 세금과 매도 시점을 조율할 수 있습니다.',
    copyText:
      '지금 당장 잔금을 치르는 일반 매매가 아니라, 인허가 완료 시점에 잔금을 드리는 조건부 매매 약정으로 진행하면 양도 시점과 세금 부담을 훨씬 유리하게 맞추실 수 있습니다.',
  },
  {
    title: '2. 현금 대신 신축 상가·아파트 대물변제(대토)',
    desc: '월세나 임대소득이 끊기는 걸 걱정하는 지주에게 매각 대금 일부를 준공 후 상가·아파트 분양권으로 돌려드리는 방식입니다.',
    copyText:
      '땅값 전액을 현금으로 받으시는 대신 일부는 준공 후 새 아파트나 1층 상가로 대물변제 받으시면, 앞으로도 안정적인 월세·임대 수익을 계속 이어가실 수 있습니다.',
  },
  {
    title: '3. 지주 공동사업(지분 참여) 전환',
    desc: '토지를 현물 출자해 시행 이익을 함께 나누는 방식으로, 양도소득세 즉시 부담을 줄이고 개발 수익을 공유할 수 있습니다.',
    copyText:
      '단순 매각이 부담스러우시면 토지를 현물 출자 형태로 공동사업에 참여하셔서, 향후 분양 수익을 지분대로 함께 나누시는 방법도 검토 가능합니다.',
  },
  {
    title: '4. 외곽 제척 설계 또는 95% 매도청구 안내',
    desc: '외곽 필지라면 빼고 설계(제척)가 가능하며, 사업부지 95% 이상 확보 시 법적으로 매도청구(감정가 매수)가 진행됨을 정중히 안내합니다.',
    copyText:
      '주변 필지 대부분이 이미 약정에 참여하고 있어 95% 이상 확보 시 법적 매도청구 절차(감정평가 금액 기준)로 넘어가게 됩니다. 그 전에 원만한 협의 조건으로 매도하시는 편이 유리합니다.',
  },
];

export interface CourtAuctionEffectiveInput {
  appraisalManwon: number;
  minBidManwon: number;
  failedCount: number;
  assumedRightsAmountManwon?: number;
  specialRightsFlags?: string[];
  evictionMonths?: number;
}

/**
 * 법원 경매 물건의 선순위 인수채권, 특수권리(유치권·법정지상권·선순위임차인),
 * 예상 명도기간(금융비용·명도비)을 반영한 실질부담률(%)을 산출합니다.
 */
export function evaluateCourtAuctionEffectiveCost(input: CourtAuctionEffectiveInput): {
  effectiveTotalManwon: number;
  effectiveCostRatePercent: number;
  evictionMonths: number;
} {
  const app = Math.max(1, Math.round(input.appraisalManwon));
  const minBid = Math.max(0, Math.round(input.minBidManwon));
  const assumed = Math.max(0, Math.round(input.assumedRightsAmountManwon || 0));
  const flags = input.specialRightsFlags || [];
  const hasSevereRight = flags.some((f) => /유치권|법정지상권|선순위|가처분|대지권미등기/.test(f));

  // 명도기간 추정: 기본 4개월 + 특수권리 존재 시 +5개월 + 유찰 2회 이상 시 +1개월
  const evictionMonths =
    input.evictionMonths ??
    4 + (hasSevereRight ? 5 : flags.length > 0 ? 2 : 0) + (input.failedCount >= 2 ? 1 : 0);

  // 명도기간 중 보유 금융비용(연 6.5% 기준) + 기본 명도·소송 예비비(최저가의 1.5%, 특수권리 시 4%)
  const holdingInterest = Math.round(minBid * 0.065 * (evictionMonths / 12));
  const evictionExpense = Math.round(minBid * (hasSevereRight ? 0.04 : 0.015));

  const effectiveTotalManwon = minBid + assumed + holdingInterest + evictionExpense;
  const effectiveCostRatePercent = Number(((effectiveTotalManwon / app) * 100).toFixed(1));

  return {
    effectiveTotalManwon,
    effectiveCostRatePercent,
    evictionMonths,
  };
}
