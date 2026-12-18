/**
 * 부동산 유형별 실전 금융·대출 프로그램(브릿지론, 본PF, 산단 시설자금, 상업용 담보, 주담대 등)
 * 및 사업성 점수 연계 예상 금리 산출 모듈입니다.
 */

import type { PropertyType } from '@/types/analysis';

export interface LoanProgramPreset {
  id: string;
  label: string;
  badge: string;
  description: string;
  /** 기본 대출 비율 (LTV %, 사업비 또는 토지비 대비) */
  defaultLtvPercent: number;
  /** 기본 기간 (개월) */
  defaultMonths: number;
  /** 선택 가능한 기간 옵션 (개월 단위) */
  durationOptionsMonths: Array<{ months: number; label: string }>;
  /** 기준금리 대비 기본 가산금리 (%p) */
  baseSpreadPercent: number;
  /** 기성고 분할 인출 등을 감안한 평균 잔액 비율 (브릿지/담보=1.0, 본PF/건축자금=0.6) */
  avgUtilizationRatio: number;
  /** 자금 취급·주선 수수료율 (%) */
  originationFeePercent: number;
  /** 대출 단계 구분 (개발·분양 PF vs 준공후 장기 보유 담보) */
  loanPhase?: 'development_pf' | 'long_term_hold';
}

// 현재 한국은행 기준금리 참고 기준 (%)
export const BASE_POLICY_RATE_PERCENT = 3.0;

/**
 * 선택한 부동산 유형에 맞는 실전 대출 프로그램 목록을 반환합니다.
 */
export function getLoanProgramsForPropertyType(
  propertyType: PropertyType
): LoanProgramPreset[] {
  switch (propertyType) {
    case 'apt_large':
    case 'apt_small':
      return [
        {
          id: 'bridge_plus_pf',
          label: '브릿지 + 본 PF 통합',
          badge: '시행 표준',
          description: '초기 토지 브릿지론(12개월) 후 착공 시 본 PF 전환(기성고 평균 65% 인출)',
          defaultLtvPercent: 70,
          defaultMonths: 36,
          durationOptionsMonths: [
            { months: 24, label: '24개월' },
            { months: 30, label: '30개월' },
            { months: 36, label: '36개월' },
            { months: 42, label: '42개월' },
          ],
          baseSpreadPercent: 3.4,
          avgUtilizationRatio: 0.65,
          originationFeePercent: 1.5,
        },
        {
          id: 'bridge_only',
          label: '브릿지론 (토지·인허가)',
          badge: '단기 고금리',
          description: '사업승인 전 토지 매입·인허가용 단기 브릿지론 (한도 100% 일시 인출)',
          defaultLtvPercent: 65,
          defaultMonths: 12,
          durationOptionsMonths: [
            { months: 6, label: '6개월' },
            { months: 12, label: '12개월' },
            { months: 18, label: '18개월' },
          ],
          baseSpreadPercent: 4.8,
          avgUtilizationRatio: 1.0,
          originationFeePercent: 1.8,
        },
        {
          id: 'main_pf_only',
          label: '본 PF 대출 (착공·분양)',
          badge: '본사업',
          description: '인허가 완료 후 시공사 책임준공 기반 본 PF (분양대금 유입·분할 인출)',
          defaultLtvPercent: 70,
          defaultMonths: 30,
          durationOptionsMonths: [
            { months: 24, label: '24개월' },
            { months: 30, label: '30개월' },
            { months: 36, label: '36개월' },
          ],
          baseSpreadPercent: 2.9,
          avgUtilizationRatio: 0.55,
          originationFeePercent: 1.2,
        },
      ];

    case 'data_center':
      return [
        {
          id: 'dc_pf',
          label: '데이터센터 개발 PF',
          badge: '인프라 PF',
          description: '전력계통평가·수전 설비 포함 장기 본 PF (기성고 평균 65% 인출)',
          defaultLtvPercent: 70,
          defaultMonths: 36,
          durationOptionsMonths: [
            { months: 24, label: '24개월' },
            { months: 36, label: '36개월' },
            { months: 48, label: '48개월' },
          ],
          baseSpreadPercent: 2.8,
          avgUtilizationRatio: 0.65,
          originationFeePercent: 1.3,
        },
        {
          id: 'dc_bridge',
          label: '부지·전력 인허가 브릿지',
          badge: '단기 브릿지',
          description: '전력 확보 및 건축 인허가 단계 토지 매입 브릿지론',
          defaultLtvPercent: 60,
          defaultMonths: 12,
          durationOptionsMonths: [
            { months: 12, label: '12개월' },
            { months: 18, label: '18개월' },
            { months: 24, label: '24개월' },
          ],
          baseSpreadPercent: 4.2,
          avgUtilizationRatio: 1.0,
          originationFeePercent: 1.5,
        },
        {
          id: 'dc_refi_long',
          label: '준공 후 장기 담보·리파이낸싱',
          badge: '장기 보유',
          description: '임차 계약(코로케이션) 확정 후 장기 저리 담보 대환',
          defaultLtvPercent: 65,
          defaultMonths: 120,
          durationOptionsMonths: [
            { months: 60, label: '5년' },
            { months: 120, label: '10년' },
            { months: 180, label: '15년' },
          ],
          baseSpreadPercent: 2.0,
          avgUtilizationRatio: 1.0,
          originationFeePercent: 0.5,
          loanPhase: 'long_term_hold',
        },
      ];

    case 'factory_warehouse':
      return [
        {
          id: 'factory_policy_fund',
          label: '정책·산단 시설자금 대출',
          badge: '저리 정책자금',
          description: '중진공·산은·기은 등 산업시설 장기 저리 대출 (10~15년)',
          defaultLtvPercent: 75,
          defaultMonths: 120,
          durationOptionsMonths: [
            { months: 60, label: '5년' },
            { months: 120, label: '10년' },
            { months: 180, label: '15년' },
          ],
          baseSpreadPercent: 1.1,
          avgUtilizationRatio: 1.0,
          originationFeePercent: 0.2,
          loanPhase: 'long_term_hold',
        },
        {
          id: 'factory_bank_mortgage',
          label: '기업·공장 담보대출 (시중은행)',
          badge: '실수요 담보',
          description: '시중은행 기업여신 부동산 담보대출 (토지·건물 일괄)',
          defaultLtvPercent: 70,
          defaultMonths: 60,
          durationOptionsMonths: [
            { months: 36, label: '3년' },
            { months: 60, label: '5년' },
            { months: 120, label: '10년' },
          ],
          baseSpreadPercent: 1.8,
          avgUtilizationRatio: 1.0,
          originationFeePercent: 0.4,
          loanPhase: 'long_term_hold',
        },
        {
          id: 'warehouse_pf',
          label: '물류센터 건축자금(단기 PF)',
          badge: '신축 개발',
          description: '물류창고·공장 신축 후 준공 시 장기 시설자금으로 대환하는 단기 자금',
          defaultLtvPercent: 65,
          defaultMonths: 18,
          durationOptionsMonths: [
            { months: 12, label: '12개월' },
            { months: 18, label: '18개월' },
            { months: 24, label: '24개월' },
          ],
          baseSpreadPercent: 3.1,
          avgUtilizationRatio: 0.65,
          originationFeePercent: 1.0,
        },
      ];

    case 'commercial':
    case 'officetel':
      return [
        {
          id: 'commercial_mortgage',
          label: '상업·오피스텔 담보대출',
          badge: '장기 보유',
          description: '임대 수익·보유 목적의 장기 부동산 담보대출 (5~15년)',
          defaultLtvPercent: 65,
          defaultMonths: 120,
          durationOptionsMonths: [
            { months: 60, label: '5년' },
            { months: 120, label: '10년' },
            { months: 180, label: '15년' },
          ],
          baseSpreadPercent: 2.0,
          avgUtilizationRatio: 1.0,
          originationFeePercent: 0.5,
          loanPhase: 'long_term_hold',
        },
        {
          id: 'commercial_build_loan',
          label: '신축 건축자금 · 소규모 PF',
          badge: '신축 분양',
          description: '토지 매입 후 상가·오피스텔 신축 및 분양·매각용 건축자금',
          defaultLtvPercent: 65,
          defaultMonths: 18,
          durationOptionsMonths: [
            { months: 12, label: '12개월' },
            { months: 18, label: '18개월' },
            { months: 24, label: '24개월' },
          ],
          baseSpreadPercent: 3.2,
          avgUtilizationRatio: 0.65,
          originationFeePercent: 1.0,
        },
      ];

    case 'villa':
    case 'house':
      return [
        {
          id: 'villa_build_loan',
          label: '소규모 신축 건축자금',
          badge: '신축 개발',
          description: '다세대·다가구 신축 공사비 중심 단기 건축자금 (기성고 60% 인출)',
          defaultLtvPercent: 65,
          defaultMonths: 12,
          durationOptionsMonths: [
            { months: 10, label: '10개월' },
            { months: 12, label: '12개월' },
            { months: 18, label: '18개월' },
          ],
          baseSpreadPercent: 2.8,
          avgUtilizationRatio: 0.6,
          originationFeePercent: 0.8,
        },
        {
          id: 'villa_long_mortgage',
          label: '장기 주택담보 · 임대대출',
          badge: '장기 보유',
          description: '준공 후 장기 보유 또는 임대사업자 전환용 장기 주담대 (10~30년)',
          defaultLtvPercent: 60,
          defaultMonths: 240,
          durationOptionsMonths: [
            { months: 120, label: '10년' },
            { months: 240, label: '20년' },
            { months: 360, label: '30년' },
          ],
          baseSpreadPercent: 1.2,
          avgUtilizationRatio: 1.0,
          originationFeePercent: 0.3,
          loanPhase: 'long_term_hold',
        },
      ];

    case 'land':
    default:
      return [
        {
          id: 'land_mortgage',
          label: '토지 담보대출 (중장기)',
          badge: '보유·대기',
          description: '나대지·개발 대기 토지 매입용 일반 토지 담보대출 (3~10년)',
          defaultLtvPercent: 60,
          defaultMonths: 60,
          durationOptionsMonths: [
            { months: 36, label: '3년' },
            { months: 60, label: '5년' },
            { months: 120, label: '10년' },
          ],
          baseSpreadPercent: 2.3,
          avgUtilizationRatio: 1.0,
          originationFeePercent: 0.5,
          loanPhase: 'long_term_hold',
        },
        {
          id: 'land_bridge',
          label: '인허가·매각용 브릿지론',
          badge: '단기 개발',
          description: '형질변경·인허가 취득 후 단기 매각 또는 본PF 전환용 자금',
          defaultLtvPercent: 65,
          defaultMonths: 12,
          durationOptionsMonths: [
            { months: 12, label: '12개월' },
            { months: 18, label: '18개월' },
            { months: 24, label: '24개월' },
          ],
          baseSpreadPercent: 3.6,
          avgUtilizationRatio: 1.0,
          originationFeePercent: 1.2,
        },
      ];
  }
}

export interface StressDsrProfile {
  /** 권역 구분 (수도권·규제지역 vs 지방 한시 유예) */
  regionTier: 'capital_regulated' | 'non_capital_deferred';
  /** 기본 스트레스 금리 (%p, 3단계 1.50%p / 수도권 상향 최대 3.0%p / 지방 0.75%p) */
  baseStressRatePercent: number;
  /** 금리유형 반영 비율 (변동 100%, 고정·주기형 30% 감면 반영) */
  rateTypeWeight: number;
  /** 실제 적용되는 스트레스 가산금리 (%p) */
  appliedStressSpreadPercent: number;
  /** DSR 심사 적용 금리 (% = 명목금리 + 스트레스 가산금리) */
  dsrScreeningRatePercent: number;
  /** 수도권 시가 구간별 주담대 한도 주의 여부 */
  hasCapitalLoanCapRisk: boolean;
  /** 요약 설명 */
  summaryNote: string;
}

/**
 * 스트레스 DSR 3단계(수도권·규제지역 상향 하한 vs 지방 한시 완화, 변동 100% vs 고정·주기형 감면) 산출
 */
export function calculateStressDsrProfile(params: {
  region?: string;
  rateType: 'fixed' | 'periodic' | 'mixed' | 'variable';
  nominalRatePercent: number;
  propertyPriceManwon?: number;
}): StressDsrProfile {
  const regionStr = params.region || '';
  const isCapital = /서울|경기|인천|수도권/.test(regionStr);
  const isRegulatedCore = /강남|서초|송파|용산/.test(regionStr);
  const priceManwon = params.propertyPriceManwon ?? 0;

  const regionTier: StressDsrProfile['regionTier'] = isCapital
    ? 'capital_regulated'
    : 'non_capital_deferred';

  // 수도권은 3단계 상향(기본 1.50%p, 규제핵심·고가주택 2.25~3.00%p), 지방은 한시 완화(0.75%p)
  let baseStressRatePercent = 0.75;
  if (isCapital) {
    baseStressRatePercent =
      isRegulatedCore || priceManwon >= 150000
        ? 3.0
        : priceManwon >= 90000
        ? 2.25
        : 1.5;
  }

  // 순수고정(0.0) · 주기형(0.3) · 혼합형(0.6) · 변동금리(1.0) 스트레스 가중치 적용
  const rateTypeWeight =
    params.rateType === 'variable'
      ? 1.0
      : params.rateType === 'mixed'
      ? 0.6
      : params.rateType === 'periodic'
      ? 0.3
      : 0.0;
  const appliedStressSpreadPercent = Number(
    (baseStressRatePercent * rateTypeWeight).toFixed(2)
  );
  const dsrScreeningRatePercent = Number(
    (params.nominalRatePercent + appliedStressSpreadPercent).toFixed(2)
  );
  const hasCapitalLoanCapRisk = isCapital && priceManwon >= 120000;

  const tierLabel = isCapital
    ? isRegulatedCore || priceManwon >= 150000
      ? '수도권·고가 상향'
      : '수도권 3단계'
    : '지방 완화 유예';
  const rateLabel =
    params.rateType === 'variable'
      ? '변동 100%'
      : params.rateType === 'mixed'
      ? '혼합형 60%'
      : params.rateType === 'periodic'
      ? '주기형 30%'
      : '순수고정 0%';
  const summaryNote = `DSR 심사금리 ${dsrScreeningRatePercent}% (${tierLabel} · ${rateLabel} +${appliedStressSpreadPercent}%p)`;

  return {
    regionTier,
    baseStressRatePercent,
    rateTypeWeight,
    appliedStressSpreadPercent,
    dsrScreeningRatePercent,
    hasCapitalLoanCapRisk,
    summaryNote,
  };
}

/**
 * 기준금리 + 프로그램 가산금리 + 사업성 점수(신용/분양성) 우대·가산 + 고정/변동금리 차이 및
 * 스트레스 DSR 3단계 심사금리를 반영한 예상 연 이자율(%)과 산출 내역을 계산합니다.
 */
export function estimateLoanRate(
  program: LoanProgramPreset,
  rateType: 'fixed' | 'periodic' | 'mixed' | 'variable',
  regionScore: number,
  options?: {
    region?: string;
    propertyPriceManwon?: number;
  }
): {
  estimatedRatePercent: number;
  scoreSpreadAdjust: number;
  fixedPremium: number;
  stressSpreadPercent: number;
  dsrScreeningRatePercent: number;
  stressNote: string;
  breakdownNote: string;
} {
  // 점수 80점 이상 우수 사업지는 금융권 심사 우대(-0.4%p), 60점 미만은 위험 가산(+0.8%p)
  let scoreSpreadAdjust = 0;
  if (regionScore >= 80) scoreSpreadAdjust = -0.4;
  else if (regionScore >= 70) scoreSpreadAdjust = -0.2;
  else if (regionScore < 60) scoreSpreadAdjust = 0.8;

  // 순수고정금리는 변동금리 대비 약 +0.3%p, 주기형은 +0.15%p 안정 프리미엄 반영
  const fixedPremium =
    rateType === 'fixed' ? 0.3 : rateType === 'periodic' ? 0.15 : 0;

  const estimatedRatePercent = Number(
    Math.max(
      2.8,
      BASE_POLICY_RATE_PERCENT +
        program.baseSpreadPercent +
        scoreSpreadAdjust +
        fixedPremium
    ).toFixed(2)
  );

  const stressProfile = calculateStressDsrProfile({
    region: options?.region,
    rateType,
    nominalRatePercent: estimatedRatePercent,
    propertyPriceManwon: options?.propertyPriceManwon,
  });

  const scoreLabel =
    scoreSpreadAdjust < 0
      ? `사업성 우대 ${scoreSpreadAdjust}%p`
      : scoreSpreadAdjust > 0
      ? `위험 가산 +${scoreSpreadAdjust}%p`
      : '보통 신용';

  const breakdownNote = `기준금리 ${BASE_POLICY_RATE_PERCENT}% + 상품 가산 ${program.baseSpreadPercent}%p (${scoreLabel}${
    fixedPremium > 0 ? ` · 고정금리 +${fixedPremium}%p` : ''
  }) · ${stressProfile.summaryNote}`;

  return {
    estimatedRatePercent,
    scoreSpreadAdjust,
    fixedPremium,
    stressSpreadPercent: stressProfile.appliedStressSpreadPercent,
    dsrScreeningRatePercent: stressProfile.dsrScreeningRatePercent,
    stressNote: stressProfile.summaryNote,
    breakdownNote,
  };
}

export interface PublicFundLink {
  id: string;
  agency: string;
  name: string;
  benefit: string;
  targetNote: string;
  url: string;
  phone?: string;
}

/**
 * 선택한 부동산 유형에 맞춰 실제 신청·공고 조회가 가능한 공적자금·정책금융 기관 링크를 반환합니다.
 */
export function getPublicFundsForPropertyType(
  propertyType: PropertyType
): PublicFundLink[] {
  switch (propertyType) {
    case 'factory_warehouse':
      return [
        {
          id: 'kosmes_fund',
          agency: '중진공',
          name: '신성장기반·시설 정책자금',
          benefit: '시중 금리 대비 저리 장기(최대 10~15년)',
          targetNote: '공장·물류·제조 중소기업 부지 매입 및 시설 건축',
          url: 'https://www.kosmes.or.kr',
          phone: '1357',
        },
        {
          id: 'bizinfo_local',
          agency: '기업마당',
          name: '지자체 중소기업 육성자금',
          benefit: '지자체 이차보전(이자 1.5~3.0% 지원)',
          targetNote: '전국 시·도·시군구 산업단지 및 개별입지 기업',
          url: 'https://www.bizinfo.go.kr',
        },
        {
          id: 'kodit_guarantee',
          agency: '신용보증기금',
          name: '시설자금·녹색성장 보증',
          benefit: '담보 한도 보강 + 우대금리 연계',
          targetNote: '시중은행(기은·산은 등) 시설자금 대출 보증서 발급',
          url: 'https://www.kodit.co.kr',
          phone: '1588-6565',
        },
      ];

    case 'apt_large':
    case 'apt_small':
      return [
        {
          id: 'hug_pf',
          agency: 'HUG',
          name: '주택도시보증공사 PF·분양보증',
          benefit: '신용 보강으로 PF 조달 금리 절감',
          targetNote: '공동주택 사업계획승인 단지 본 PF 및 분양보증',
          url: 'https://www.khug.or.kr',
          phone: '1566-9009',
        },
        {
          id: 'nhuf_rental',
          agency: '주택도시기금',
          name: '공공지원 민간임대·기금 출자',
          benefit: '저리 기금 융자 및 HUG 보증 연계',
          targetNote: '임대 연계·민간분양 전환 사업자',
          url: 'https://nhuf.molit.go.kr',
          phone: '1566-9009',
        },
      ];

    case 'data_center':
      return [
        {
          id: 'kdb_infra',
          agency: 'KDB산업은행',
          name: '첨단전략산업·인프라 금융',
          benefit: '대규모 장기 PF·시설자금 지원',
          targetNote: '데이터센터·전력수전·AI 인프라 구축 사업',
          url: 'https://www.kdb.co.kr',
          phone: '1588-1500',
        },
        {
          id: 'moef_fund',
          agency: '기재부·산은',
          name: '지역활성화 투자펀드',
          benefit: '비수도권·산단 인프라 정책 출자·융자',
          targetNote: '지자체 연계 대규모 데이터센터·물류·복합 개발',
          url: 'https://www.moef.go.kr',
        },
      ];

    case 'commercial':
    case 'officetel':
      return [
        {
          id: 'semas_fund',
          agency: '소진공',
          name: '소상공인 정책자금 (시설·임차)',
          benefit: '고정·저리 정책자금 지원',
          targetNote: '상가 실입주 사업자·소상공인 시설 투자',
          url: 'https://www.semas.or.kr',
          phone: '1533-0100',
        },
        {
          id: 'hug_officetel',
          agency: 'HUG',
          name: '오피스텔·준주택 PF/모기지 보증',
          benefit: '신축 자금 조달 보증 및 금리 절감',
          targetNote: '주거용 오피스텔·도시형생활주택 개발 사업자',
          url: 'https://www.khug.or.kr',
          phone: '1566-9009',
        },
        {
          id: 'koreg_guarantee',
          agency: '지역신보',
          name: '신용보증재단 사업자 보증',
          benefit: '시·도별 소상공인 저리 특례보증',
          targetNote: '상가·근린생활시설 매입 및 운영 자금',
          url: 'https://www.koreg.or.kr',
        },
      ];

    case 'villa':
    case 'house':
      return [
        {
          id: 'nhuf_small_build',
          agency: '주택도시기금',
          name: '소규모주택정비·자율주택 사업비 융자',
          benefit: '총 사업비의 50~70% 저리 융자(연 2%대)',
          targetNote: '다세대·다가구·소규모 정비 신축 건축주',
          url: 'https://nhuf.molit.go.kr',
          phone: '1566-9009',
        },
        {
          id: 'hf_mortgage',
          agency: 'HF주택금융공사',
          name: '보금자리론 · 주택보증 안내',
          benefit: '장기 고정금리(10~30년) 모기지',
          targetNote: '준공 후 주택 취득·장기 보유 실수요자',
          url: 'https://www.hf.go.kr',
          phone: '1688-8114',
        },
      ];

    case 'land':
    default:
      return [
        {
          id: 'bizinfo_land',
          agency: '기업마당',
          name: '지자체 창업·입지·시설 보조금 조회',
          benefit: '지역별 토지·사업장 투자 지원 공고',
          targetNote: '개발·창업 부지 매입 및 인허가 추진 사업자',
          url: 'https://www.bizinfo.go.kr',
        },
        {
          id: 'ekr_land',
          agency: '농어촌공사',
          name: '농지·귀농·농촌개발 자금 안내',
          benefit: '농지 매입·개발 관련 정책자금',
          targetNote: '농림·계획관리지역 토지 실수요자',
          url: 'https://www.ekr.or.kr',
          phone: '1577-7770',
        },
        {
          id: 'kodit_land',
          agency: '신용보증기금',
          name: '사업용 부지 시설자금 보증',
          benefit: '사업장 신축 목적 토지 매입 보증 연계',
          targetNote: '법인·개인사업자 실사업장 부지 확보',
          url: 'https://www.kodit.co.kr',
          phone: '1588-6565',
        },
      ];
  }
}
