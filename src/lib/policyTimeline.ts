/**
 * 대한민국 연도별 국토교통부 공시 및 핵심 부동산 정책 컨텍스트 (2020 ~ 2026)
 * - 과거 백테스팅 시 해당 공고 연도의 정책 환경 반영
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

export function getPolicyContextForYear(year: number, isMetro: boolean): PolicyContext {
  if (year <= 2021) {
    return {
      year,
      label: '규제지역 확대 및 초저금리 유동성기 (6·17/7·10 대책, 분상제)',
      keyPolicies: [
        '수도권 대부분 및 지방 주요 지역 조정대상·투기과열지구 지정',
        '민간택지 분양가상한제 및 전매제한·실거주의무 강화',
        '초저금리 유동성 및 생애최초/신혼부부 특별공급 확대',
      ],
      policyScoreDelta: isMetro ? 2 : 1,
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
  // 2025 ~ 2026 (현재)
  return {
    year,
    label: '스트레스 DSR 3단계 시행 및 지방 미분양 지원·초양극화 정책기',
    keyPolicies: [
      '스트레스 DSR 3단계 전면 시행으로 가계대출 한도 관리 강화',
      '지방 준공 후 미분양 취득세·종부세 감면 및 CR리츠 매입 지원 정책',
      '제5차 국가철도망·반도체 메가클러스터 및 3기 신도시 공급 가속화',
    ],
    policyScoreDelta: isMetro ? 2 : 1,
    macroSentimentDelta: isMetro ? 1 : -2,
  };
}

/**
 * 현재 시점(2026년 12월) 실시간 AI 분석용 현행 부동산 정책 프롬프트 블록
 */
export function getCurrentPolicyPromptBlock(): string {
  return `[현행 국토부 공시 및 부동산 정책 필수 반영 사항 (2026년 12월 기준)]
1. 금융·대출 규제: 스트레스 DSR 3단계 시행에 따른 실수요자 대출 한도 제약(특히 수도권 고분양가 단지 청약 시 자금 조달 부담 감점 요인 반영).
2. 청약·세제 정책: 강남3구·용산 외 비규제지역 전매제한·실거주의무 완화 여부, 신생아 특례·다자녀·신혼부부 특별공급 확대 수혜 여부, 지방(비수도권) 준공 후 미분양 취득세 감면·CR리츠 정책 적용 여부.
3. 최신 국토부·지자체 공시: 국가철도망 구축계획, GTX 연장·개통, 국가산업단지·특화단지 지정, 3기 신도시·도시개발구역 고시 현황을 반드시 Google Search로 확인해 [정책·개발 환경 20점]과 [가격·수급 30점]에 직접 반영하세요.`;
}
