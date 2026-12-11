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
          description: '초기 토지 브릿지론(12개월) 후 착공 시 본 PF 전환(기성고 평균 60% 인출)',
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

/**
 * 기준금리 + 프로그램 가산금리 + 사업성 점수(신용/분양성) 우대·가산 + 고정/변동금리 차이를 반영한
 * 예상 연 이자율(%)과 산출 내역을 계산합니다.
 */
export function estimateLoanRate(
  program: LoanProgramPreset,
  rateType: 'fixed' | 'variable',
  regionScore: number
): {
  estimatedRatePercent: number;
  scoreSpreadAdjust: number;
  fixedPremium: number;
  breakdownNote: string;
} {
  // 점수 80점 이상 우수 사업지는 금융권 심사 우대(-0.4%p), 60점 미만은 위험 가산(+0.8%p)
  let scoreSpreadAdjust = 0;
  if (regionScore >= 80) scoreSpreadAdjust = -0.4;
  else if (regionScore >= 70) scoreSpreadAdjust = -0.2;
  else if (regionScore < 60) scoreSpreadAdjust = 0.8;

  // 고정금리는 변동금리 대비 약 +0.3%p 안정 프리미엄 반영
  const fixedPremium = rateType === 'fixed' ? 0.3 : 0;

  const estimatedRatePercent = Number(
    Math.max(
      2.8,
      BASE_POLICY_RATE_PERCENT +
        program.baseSpreadPercent +
        scoreSpreadAdjust +
        fixedPremium
    ).toFixed(2)
  );

  const scoreLabel =
    scoreSpreadAdjust < 0
      ? `사업성 우대 ${scoreSpreadAdjust}%p`
      : scoreSpreadAdjust > 0
      ? `위험 가산 +${scoreSpreadAdjust}%p`
      : '보통 신용';

  const breakdownNote = `기준금리 ${BASE_POLICY_RATE_PERCENT}% + 상품 가산 ${program.baseSpreadPercent}%p (${scoreLabel}${
    fixedPremium > 0 ? ` · 고정금리 +${fixedPremium}%p` : ''
  })`;

  return {
    estimatedRatePercent,
    scoreSpreadAdjust,
    fixedPremium,
    breakdownNote,
  };
}
