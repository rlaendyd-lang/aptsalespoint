import { MassingSimulationResult } from '@/lib/massingEngine';
import { PropertyType } from '@/types/analysis';

export interface FeasibilityInput {
  /** 원토지 매입 단가 (평당 만원) */
  landPricePerPyeongManwon: number;
  /** 예상 분양가 또는 매각가 (연면적 평당 만원) */
  salePricePerFloorPyeongManwon: number;
  /** 표준 건축비 (연면적 평당 만원) */
  buildCostPerFloorPyeongManwon: number;
  /** 간접비·금융이자·분양경비·제세공과금 비율 (%) - 기본 18% */
  indirectAndFinanceRatePercent?: number;
  /** 부동산 유형 (지하주차장 가산 계수 분기용) */
  propertyType?: PropertyType;
}

export interface FeasibilityResult {
  /** 예상 총 분양/매각 매출 (억 원) */
  totalRevenueEok: number;
  /** 총 토지 매입비 (억 원) */
  landCostEok: number;
  /** 총 건축 공사비 (억 원) */
  constructionCostEok: number;
  /** 간접비·금융이자·제세공과금 (억 원) */
  indirectAndFinanceCostEok: number;
  /** 총 사업비 (억 원) */
  totalCostEok: number;
  /** 예상 개발 순이익 (세전, 억 원) */
  netProfitEok: number;
  /** 매출 대비 사업이익률 (%) */
  profitMarginPercent: number;
  /** 사업성 판정 */
  verdict: '우수' | '적정' | '부족';
}

export function getDefaultBuildCostPerPyeong(propertyType: PropertyType = 'apt_large'): number {
  switch (propertyType) {
    case 'apt_large':
    case 'apt_small':
      return 780; // 아파트 실무 표준 도급공사비 평당 780만원 (지하포함 1.18배 환산 시 지상기준 약 920만원)
    case 'villa':
    case 'house':
      return 700;
    case 'officetel':
      return 800; // 빌트인·설비 포함 오피스텔 실무 표준
    case 'commercial':
      return 680; // 근린상가 실무 표준
    case 'factory_warehouse':
      return 480;
    case 'data_center':
      return 1450; // 특수 수변전·UPS·냉각 설비 포함
    case 'land':
      return 550;
    default:
      return 780;
  }
}

/**
 * 가설계 규모(총 대지면적, 지상+지하 환산 연면적) 기반 예상 사업수지 산출
 */
export function calculateProjectFeasibility(
  massing: MassingSimulationResult,
  input: FeasibilityInput
): FeasibilityResult {
  const toEok = (manwon: number) => Number((manwon / 10000).toFixed(1));

  // 부동산 유형별 지하층(주차장·설비층) 연면적 가산 계수 차등 적용
  const pType = input.propertyType || 'apt_large';
  const undergroundMultiplier =
    pType === 'apt_large' || pType === 'apt_small'
      ? 1.18
      : pType === 'officetel' || pType === 'data_center'
      ? 1.2
      : pType === 'commercial'
      ? 1.12
      : pType === 'villa'
      ? 1.08
      : pType === 'factory_warehouse'
      ? 1.04
      : 1.05;

  const grossFloorPyeong = massing.maxTotalFloorAreaPyeong;
  const totalBuildPyeong = Math.round(grossFloorPyeong * undergroundMultiplier);

  const totalRevenueManwon = grossFloorPyeong * input.salePricePerFloorPyeongManwon;
  const landCostManwon = massing.grossLandPyeong * input.landPricePerPyeongManwon;
  const constructionCostManwon = totalBuildPyeong * input.buildCostPerFloorPyeongManwon;
  // 브릿지·PF 금융이자 + 취득세·설계·분양경비·신탁수수료 실무 표준 20%
  const indirectRate = (input.indirectAndFinanceRatePercent ?? 20) / 100;
  const indirectAndFinanceManwon = Math.round(
    (landCostManwon + constructionCostManwon) * indirectRate
  );

  const totalCostManwon =
    landCostManwon + constructionCostManwon + indirectAndFinanceManwon;
  const netProfitManwon = totalRevenueManwon - totalCostManwon;
  const profitMarginPercent =
    totalRevenueManwon > 0
      ? Number(((netProfitManwon / totalRevenueManwon) * 100).toFixed(1))
      : 0;

  let verdict: FeasibilityResult['verdict'] = '적정';
  if (profitMarginPercent >= 15) verdict = '우수';
  else if (profitMarginPercent < 8) verdict = '부족';

  return {
    totalRevenueEok: toEok(totalRevenueManwon),
    landCostEok: toEok(landCostManwon),
    constructionCostEok: toEok(constructionCostManwon),
    indirectAndFinanceCostEok: toEok(indirectAndFinanceManwon),
    totalCostEok: toEok(totalCostManwon),
    netProfitEok: toEok(netProfitManwon),
    profitMarginPercent,
    verdict,
  };
}
