import { LoanProgramPreset } from '@/lib/loanPrograms';
import { MassingSimulationResult } from '@/lib/massingEngine';
import { PropertyType } from '@/types/analysis';

export interface FeasibilityInput {
  /** 원토지 매입 단가 (평당 만원) */
  landPricePerPyeongManwon: number;
  /** 예상 분양가 또는 매각가 (연면적 평당 만원) */
  salePricePerFloorPyeongManwon: number;
  /** 표준 건축비 (연면적 평당 만원) */
  buildCostPerFloorPyeongManwon: number;
  /** 간접비·금융이자·분양경비·제세공과금 비율 (%) - 대출 프로그램 미연동 시 기본 20% */
  indirectAndFinanceRatePercent?: number;
  /** 부동산 유형 (지하주차장 가산 계수 분기용) */
  propertyType?: PropertyType;
  /** 선택된 대출 프로그램(브릿지·본PF 등) 연동 시 실제 금융이자·수수료 분리 계산 */
  loanProgram?: LoanProgramPreset;
  /** 대출 비율 (%) */
  ltvPercent?: number;
  /** 적용 연 이자율 (%) */
  annualRatePercent?: number;
  /** 대출 기간 (개월) */
  loanMonths?: number;
  /** 예상 분양률 (%) - 기본 100% */
  saleRatePercent?: number;
  /** 공사비 상승률 스트레스 가정 (%) - 기본 0% */
  buildCostEscalationPercent?: number;
  /** 투입 자기자본 (만 원) - 2027 비주거 PF 20% 규제 차등 금리 판별용 */
  equityManwon?: number;
}

export interface FeasibilityStressScenario {
  /** 시나리오 명칭 */
  label: string;
  /** 시나리오 적용 순이익 (억 원) */
  netProfitEok: number;
  /** 시나리오 적용 이익률 (%) */
  profitMarginPercent: number;
  /** 손익분기 분양률 (%) */
  bepSaleRatePercent: number;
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
  /** 손익분기 분양률 (%, 100% 분양 총매출 대비 총사업비 비중) */
  bepSaleRatePercent: number;
  /** 분리 산출된 PF/대출 금융비용 (억 원) */
  financeCostEok: number;
  /** 장기 보유 담보대출 시 연간 이자·금융부담액 (억 원, 선택) */
  annualDebtServiceEok?: number;
  /** 공사비 상승·분양가 하락 민감도 스트레스 테스트 결과 */
  stressScenarios: FeasibilityStressScenario[];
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

  const saleRateRatio = Math.max(0.1, Math.min(1, (input.saleRatePercent ?? 100) / 100));
  const escalationMultiplier = 1 + Math.max(-20, input.buildCostEscalationPercent ?? 0) / 100;

  // BEP 분모는 항상 100% 완판 기준 예상 총매출로 고정해 0 나눗셈 및 부분분양 왜곡 방지
  const fullRevenueManwon = Math.max(0, grossFloorPyeong * input.salePricePerFloorPyeongManwon);
  const totalRevenueManwon = fullRevenueManwon * saleRateRatio;
  const landCostManwon = massing.grossLandPyeong * input.landPricePerPyeongManwon;
  const constructionCostManwon =
    totalBuildPyeong * input.buildCostPerFloorPyeongManwon * escalationMultiplier;
  const directCostManwon = landCostManwon + constructionCostManwon;

  let financeCostManwon = 0;
  let indirectAndFinanceManwon = 0;
  let annualDebtServiceEok: number | undefined = undefined;

  if (input.loanProgram) {
    // 대출 프로그램 연동 시 간접비(10%)와 실제 PF 이자·취급수수료를 분리해 이중 계상 차단
    const ltv = (input.ltvPercent ?? input.loanProgram.defaultLtvPercent) / 100;
    const isNonResidential =
      pType === 'commercial' ||
      pType === 'officetel' ||
      pType === 'factory_warehouse' ||
      pType === 'data_center' ||
      pType === 'land';
    const months = input.loanMonths ?? input.loanProgram.defaultMonths;
    const loanPhase =
      input.loanProgram.loanPhase ?? (months >= 60 ? 'long_term_hold' : 'development_pf');
    // 2027 비주거 PF 자기자본 20% 미달 시 차등 금리 가산 (비주거 <20% +1.5%p / 주거 <20% +0.8%p)
    const equityRatio =
      typeof input.equityManwon === 'number' && directCostManwon > 0
        ? input.equityManwon / directCostManwon
        : 1 - ltv;
    const isUnderEquity20 = loanPhase === 'development_pf' && equityRatio < 0.2;
    const pfEquitySpread = !isUnderEquity20
      ? 0
      : isNonResidential
      ? 1.5
      : 0.8;
    const annualRate =
      ((input.annualRatePercent ?? (3.0 + input.loanProgram.baseSpreadPercent)) + pfEquitySpread) /
      100;
    // 개발 PF는 전체 기간을 개발원가에 반영, 장기 보유 담보대출은 착공·안정화 기간 상한(최대 2년)만 개발비에 계상
    const effectiveYears =
      loanPhase === 'long_term_hold' ? Math.min(months / 12, 2) : months / 12;
    const loanAmountManwon = directCostManwon * ltv;
    const effectiveLoanManwon = loanAmountManwon * input.loanProgram.avgUtilizationRatio;
    const interestManwon = effectiveLoanManwon * annualRate * effectiveYears;
    const feeManwon = loanAmountManwon * (input.loanProgram.originationFeePercent / 100);
    financeCostManwon = Math.round(interestManwon + feeManwon);
    if (loanPhase === 'long_term_hold') {
      annualDebtServiceEok = toEok(Math.round(effectiveLoanManwon * annualRate));
    }
    const indirectOnlyManwon = Math.round(directCostManwon * 0.1);
    indirectAndFinanceManwon = indirectOnlyManwon + financeCostManwon;
  } else {
    // 미연동 시 브릿지·PF 금융이자 + 취득세·설계·분양경비·신탁수수료 실무 표준 20%
    const indirectRate = (input.indirectAndFinanceRatePercent ?? 20) / 100;
    indirectAndFinanceManwon = Math.round(directCostManwon * indirectRate);
    financeCostManwon = Math.round(indirectAndFinanceManwon * 0.45);
  }

  const totalCostManwon = directCostManwon + indirectAndFinanceManwon;
  const netProfitManwon = totalRevenueManwon - totalCostManwon;
  const profitMarginPercent =
    totalRevenueManwon > 0
      ? Number(((netProfitManwon / totalRevenueManwon) * 100).toFixed(1))
      : 0;

  const bepSaleRatePercent =
    fullRevenueManwon > 0
      ? Number(Math.min(200, Math.max(0, (totalCostManwon / fullRevenueManwon) * 100)).toFixed(1))
      : 100;

  // 공사비 상승(+10%) · 분양가 하락(-5%) · PF 금리(+1.5%p) 민감도 스트레스 테스트 산출
  const buildStressScenario = (
    label: string,
    costUpside: number,
    priceDownside: number,
    extraRatePct = 0
  ): FeasibilityStressScenario => {
    const sRev = fullRevenueManwon * (1 - priceDownside);
    const sBuild = constructionCostManwon * (1 + costUpside);
    const sDirect = landCostManwon + sBuild;
    const sIndirectRatio = directCostManwon > 0 ? indirectAndFinanceManwon / directCostManwon : 0.2;
    const sExtraInterest =
      extraRatePct > 0 && input.loanProgram
        ? Math.round(
            directCostManwon *
              ((input.ltvPercent ?? input.loanProgram.defaultLtvPercent) / 100) *
              input.loanProgram.avgUtilizationRatio *
              (extraRatePct / 100) *
              ((input.loanMonths ?? input.loanProgram.defaultMonths) / 12)
          )
        : 0;
    const sTotalCost = sDirect * (1 + sIndirectRatio) + sExtraInterest;
    const sProfit = sRev - sTotalCost;
    const sMargin = sRev > 0 ? Number(((sProfit / sRev) * 100).toFixed(1)) : 0;
    const sBep =
      sRev > 0 ? Number(Math.min(200, Math.max(0, (sTotalCost / sRev) * 100)).toFixed(1)) : 100;
    return {
      label,
      netProfitEok: toEok(sProfit),
      profitMarginPercent: sMargin,
      bepSaleRatePercent: sBep,
    };
  };

  const stressScenarios: FeasibilityStressScenario[] = [
    buildStressScenario('공사비 +10% 상승', 0.1, 0),
    buildStressScenario('분양가 -5% 하락', 0, 0.05),
    buildStressScenario('PF 금리 +1.5%p 상승', 0, 0, 1.5),
    buildStressScenario('복합 위기 (원가+10%·분양가-5%)', 0.1, 0.05),
  ];

  const worstStressLoss = stressScenarios[stressScenarios.length - 1].netProfitEok < 0;

  const isNonResidentialVerdict =
    pType === 'commercial' ||
    pType === 'officetel' ||
    pType === 'factory_warehouse' ||
    pType === 'data_center' ||
    pType === 'land';
  const minMarginForGood = isNonResidentialVerdict ? 18 : 15;
  const maxBepForGood = isNonResidentialVerdict ? 74 : 80;
  const minMarginForPass = isNonResidentialVerdict ? 11 : 8;
  const maxBepForPass = isNonResidentialVerdict ? 84 : 90;

  // 비주거 PF 자기자본 20% 미만 시 '우수' 판정 제한('적정' 상한)
  const capByPfEquity =
    input.loanProgram?.loanPhase === 'development_pf' &&
    isNonResidentialVerdict &&
    ((typeof input.equityManwon === 'number' && directCostManwon > 0
      ? input.equityManwon / directCostManwon
      : 1 - (input.ltvPercent ?? input.loanProgram.defaultLtvPercent) / 100) < 0.2);

  let verdict: FeasibilityResult['verdict'] = '적정';
  if (profitMarginPercent < minMarginForPass || bepSaleRatePercent > maxBepForPass) {
    verdict = '부족';
  } else if (
    !capByPfEquity &&
    profitMarginPercent >= minMarginForGood &&
    bepSaleRatePercent <= maxBepForGood &&
    !worstStressLoss
  ) {
    verdict = '우수';
  }

  return {
    totalRevenueEok: toEok(totalRevenueManwon),
    landCostEok: toEok(landCostManwon),
    constructionCostEok: toEok(constructionCostManwon),
    indirectAndFinanceCostEok: toEok(indirectAndFinanceManwon),
    totalCostEok: toEok(totalCostManwon),
    netProfitEok: toEok(netProfitManwon),
    profitMarginPercent,
    verdict,
    bepSaleRatePercent,
    financeCostEok: toEok(financeCostManwon),
    ...(annualDebtServiceEok !== undefined ? { annualDebtServiceEok } : {}),
    stressScenarios,
  };
}
