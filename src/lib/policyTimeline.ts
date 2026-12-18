import { resolveNationalPlanContext } from '@/lib/nationalPlans';
import { PropertyType } from '@/types/analysis';

/**
 * 대한민국 10년 연도별 국토교통부 공시 및 핵심 부동산 정책 연표 (2016 ~ 2026)
 * - 과거 10년(-120개월) 시계열 채점 시 해당 연도의 실제 정책·금리·규제 환경 직접 반영
 * - 현재(2026년 12월) 실시간 지역 분석 시 현행 정책 반영
 */

export interface PolicyContext {
  year: number;
  label: string;
  keyPolicies: string[];
  /** 정책·개발 환경 점수 보정치 (-4 ~ +4) */
  policyScoreDelta: number;
  /** 시장 심리·대출 유동성 보정치 (-4 ~ +5) */
  macroSentimentDelta: number;
}

export type PolicyRegulationTier = 'regulated_core' | 'metro_non_regulated' | 'non_metro';

/**
 * 연도·지역별 규제 등급 판별 (2023.01.03 대책 이후 강남3구·용산만 규제핵심 유지, 그 외 수도권은 비규제 전환)
 */
export function getPolicyTierForYear(region: string, year: number): PolicyRegulationTier {
  const isMetro = /서울|경기|인천/.test(region);
  if (!isMetro) return 'non_metro';
  if (year >= 2023) {
    return /강남|서초|송파|용산/.test(region) ? 'regulated_core' : 'metro_non_regulated';
  }
  if (year >= 2017) {
    return /서울|과천|성남|분당|하남|광명|수원|용인|화성|동탄|세종/.test(region)
      ? 'regulated_core'
      : 'metro_non_regulated';
  }
  return 'metro_non_regulated';
}

export function getPolicyContextForYear(
  year: number,
  isMetro: boolean,
  tier?: PolicyRegulationTier
): PolicyContext {
  if (year <= 2016) {
    return {
      year,
      label: '11·3 부동산 대책 (조정대상지역 도입 · 저금리 분양 활황)',
      keyPolicies: [
        '11·3 대책: 서울·과천·경기 일부 및 부산·세종 조정대상지역 지정 및 전매제한 강화',
        '1%대 초저금리 기조 속 청약 1순위 자격 완화 효과 지속',
      ],
      policyScoreDelta: isMetro ? 1 : 2,
      macroSentimentDelta: 3,
    };
  }
  if (year === 2017) {
    return {
      year,
      label: '8·2 부동산 대책 (투기과열지구 부활 · LTV/DTI 40% 규제)',
      keyPolicies: [
        '8·2 대책: 서울 전역·과천·세종 투기과열지구 지정 및 재건축 조합원 지위 양도 제한',
        '다주택자 양도세 중과 예고 및 LTV·DTI 40% 강화',
      ],
      policyScoreDelta: isMetro ? -1 : 1,
      macroSentimentDelta: isMetro ? 2 : 1,
    };
  }
  if (year === 2018) {
    return {
      year,
      label: '9·13 부동산 대책 (종부세 강화 · 3기 신도시 발표)',
      keyPolicies: [
        '9·13 대책: 규제지역 내 유주택자 주담대 제한 및 종부세율 인상',
        '수도권 3기 신도시(남양주 왕숙·하남 교산·인천 계양·과천) 1·2차 입지 발표',
      ],
      policyScoreDelta: isMetro ? 0 : 1,
      macroSentimentDelta: 1,
    };
  }
  if (year === 2019) {
    return {
      year,
      label: '12·16 부동산 대책 (15억 초과 주담대 금지 · 민간 분상제)',
      keyPolicies: [
        '12·16 대책: 시가 15억 초과 아파트 주담대 금지 및 민간택지 분양가상한제 확대',
        'GTX-A 착공 및 신도시 광역교통 개선대책 발표',
      ],
      policyScoreDelta: isMetro ? 1 : 0,
      macroSentimentDelta: isMetro ? 2 : 0,
    };
  }
  if (year === 2020) {
    return {
      year,
      label: '6·17 / 7·10 대책 · 임대차 3법 (전국 규제지역 확대)',
      keyPolicies: [
        '수도권 대부분 및 지방 주요 도심 조정대상·투기과열지구 대거 지정',
        '임대차 3법 시행 및 초저금리(0.5%) 속 비규제·지방 풍선효과 확산',
      ],
      policyScoreDelta: isMetro ? 1 : 2,
      macroSentimentDelta: 4,
    };
  }
  if (year === 2021) {
    return {
      year,
      label: '2·4 공급대책 · 가계부채 총량관리 (역대 분양 흥행 정점)',
      keyPolicies: [
        '2·4 대책: 도심 공공주택 복합사업 및 3기 신도시 사전청약 개시',
        '하반기 가계부채 총량규제 및 기준금리 인상 시작 전 청약 열기 최고조',
      ],
      policyScoreDelta: 2,
      macroSentimentDelta: 5,
    };
  }
  if (year === 2022) {
    return {
      year,
      label: '금리 급등기 및 DSR 규제 본격화 (2022.11 일부 규제 해제)',
      keyPolicies: [
        '차주단위 DSR 2·3단계 전면 시행으로 대출 여력 축소',
        '기준금리 급격한 인상에 따른 청약 수요 급랭',
        '2022년 11월 서울·과천·성남·하남·광명 외 규제지역 대거 해제',
      ],
      policyScoreDelta: isMetro ? 0 : -1,
      macroSentimentDelta: -2,
    };
  }
  if (year === 2023) {
    return {
      year,
      label: '1·3 대책 전면 규제 완화 및 특례보금자리론',
      keyPolicies: [
        '1·3 부동산 대책: 강남3구·용산 외 전국 규제지역 해제 및 전매제한 완화',
        '특례보금자리론(9억 이하) 한시 공급으로 실수요 하방 지지',
        '용인 첨단 시스템반도체 국가산단 등 국가전략산업 공시 발표',
      ],
      policyScoreDelta: 2,
      macroSentimentDelta: -2,
    };
  }
  if (year === 2024) {
    return {
      year,
      label: '청약제도 개편(부부 중복청약) 및 스트레스 DSR 1·2단계',
      keyPolicies: [
        '신생아 특례대출 출시 및 부부 중복청약·신혼특공 기준 완화',
        '스트레스 DSR 1·2단계 시행(수도권 가산금리 차등 적용)',
        '노후계획도시 특별법 시행 및 GTX-A 일부 구간 개통',
      ],
      policyScoreDelta: 2,
      macroSentimentDelta: isMetro ? 1 : -1,
    };
  }
  // 2025 ~ 2026 (현재): 규제핵심지(분상제·실거주·DSR상향) vs 수도권 비규제 vs 지방 미분양권 차등 반영
  const resolvedTier: PolicyRegulationTier =
    tier ?? (isMetro ? 'metro_non_regulated' : 'non_metro');
  const policyScoreDelta =
    resolvedTier === 'regulated_core' ? 1 : resolvedTier === 'metro_non_regulated' ? 2 : 1;
  const macroSentimentDelta =
    resolvedTier === 'regulated_core' ? 0 : resolvedTier === 'metro_non_regulated' ? 1 : -2;

  return {
    year,
    label: '스트레스 DSR 3단계 시행 및 지방 미분양 지원·초양극화 정책기',
    keyPolicies: [
      '스트레스 DSR 3단계 전면 시행으로 수도권·규제지역 가계대출 한도 관리 강화',
      '강남3구·용산 분상제/실거주의무/지자체 분양가 고시 vs 지방 준공 후 미분양 취득세 감면',
      '제5차 국가철도망·반도체 메가클러스터 및 3기 신도시 공급 가속화',
    ],
    policyScoreDelta,
    macroSentimentDelta,
  };
}

/**
 * 현재 시점(2026년 12월) 실시간 AI 분석용 현행 부동산 정책 프롬프트 블록
 */
export function getCurrentPolicyPromptBlock(
  region?: string,
  propertyType: PropertyType = 'apt_large'
): string {
  const nationalBlock = region
    ? `\n\n${resolveNationalPlanContext(region, propertyType).promptBlock}`
    : '';
  const isNonResidentialDev =
    propertyType === 'commercial' ||
    propertyType === 'officetel' ||
    propertyType === 'factory_warehouse' ||
    propertyType === 'data_center' ||
    propertyType === 'land';
  const sectorPolicyLine = isNonResidentialDev
    ? '\n4. [기업·비주거 PF 규제] 2027년 비주거 PF 자기자본비율 20% 위험가중치 차등 규제 예고에 따라 자기자본 부족 시 브릿지 연장·본PF 전환 거절 및 조달금리 급등(EOD) 리스크를 [정책·개발 20점]과 [tab3Strategy.risks]에 반영하세요.'
    : '\n4. [정비·분양권 정책] 재개발·모아타운·신통기획 정비사업 대상지인 경우 지자체 권리산정기준일 고시일과 기준일 이후 신축·지분쪼개기 현금청산 위험을 [tab1Infra.announcements]와 [tab3Strategy.risks]에 반드시 확인·명시하세요.';

  return `[현행 국토부 공시 및 부동산 정책 필수 반영 사항 (2026년 12월 기준)]
1. 금융·대출 규제: 스트레스 DSR 3단계 시행(수도권·규제지역 가산금리 상향 vs 지방 한시 완화) 및 고가 분양가 단지의 실수요자 자금 조달 부담 감점 요인 반영.
2. 청약·분양가 고시·세제: 강남3구·용산 분양가상한제·전매제한·실거주의무, 지자체 분양가 심의·고시 적정성, 공사비 상승에 따른 사업성 압박, 지방 준공 후 미분양 감면·CR리츠 적용 여부.
3. 최신 국토부·지자체 국가계획·공시: 제5차 국토종합계획(균형·스마트국토), 제4차 수도권정비계획(과밀억제·성장관리·자연보전권역), 제4·5차 국가철도망(GTX-A~F 및 지방 광역·고속철도), 제2차 고속도로 건설계획(지하화·신설), 신규 국가산단 15곳, 기회발전특구·도심융합특구·교육발전특구, 토지거래허가구역·개발행위허가제한 고시 현황을 반드시 Google Search로 확인해 [정책·개발 환경 20점]과 [가격·수급 30점]에 직접 반영하세요.${sectorPolicyLine}${nationalBlock}`;
}
