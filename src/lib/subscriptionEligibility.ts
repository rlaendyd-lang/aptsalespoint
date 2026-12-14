/**
 * 일반 개인용 모드 전용: 청약 가점(84점) · 다자녀 특공 배점(100점) · 5대 특별공급 자격 판정 엔진
 * - 2024~2026년 개편 청약제도(다자녀 2자녀 완화, 신생아 우선/특공, 생애최초·신혼 추첨제 등) 반영
 */

export interface UserSubscriptionProfile {
  /** 무주택 기간 (년, 만 30세 이상 또는 혼인일 이후 기준, 0~15+) */
  homelessYears: number;
  /** 부양가족 수 (본인 제외, 0~6+) */
  dependentsCount: number;
  /** 청약통장 가입기간 (년, 0~15+) */
  accountYears: number;
  /** 미성년 자녀 수 (0~4+) */
  minorChildrenCount: number;
  /** 만 6세 이하 영유아 자녀 수 (0~3+) */
  infantChildrenCount: number;
  /** 만 2세 이하 신생아 또는 태아 여부 */
  hasNewbornOrFetus: boolean;
  /** 혼인 기간 (년, 미혼/7년 초과 시 99) */
  marriageYears: number;
  /** 세대 생애최초 주택구입 여부 */
  isFirstTimeBuyer: boolean;
  /** 만 65세 이상 직계존속 3년 이상 계속 부양 여부 */
  supportsElderlyParent3Y: boolean;
  /** 해당 시·도 거주기간 (년, 0~10+) */
  residenceYears: number;
  /** 전년도 도시근로자 가구당 월평균 소득 대비 구간 (%) */
  incomePercentTier: 100 | 120 | 140 | 160 | 200;
}

export const DEFAULT_SUBSCRIPTION_PROFILE: UserSubscriptionProfile = {
  homelessYears: 5,
  dependentsCount: 2,
  accountYears: 6,
  minorChildrenCount: 2,
  infantChildrenCount: 1,
  hasNewbornOrFetus: false,
  marriageYears: 4,
  isFirstTimeBuyer: true,
  supportsElderlyParent3Y: false,
  residenceYears: 3,
  incomePercentTier: 120,
};

export interface SpecialSupplyEligibility {
  id: 'multi_child' | 'newlywed' | 'first_life' | 'newborn' | 'elderly_parent' | 'general';
  name: string;
  status: 'eligible' | 'conditional' | 'ineligible';
  statusLabel: string;
  scoreText: string;
  targetHint: string;
  detail: string;
}

export interface SubscriptionEvaluationResult {
  /** 일반공급 청약가점 (84점 만점) */
  generalScore: number;
  generalBreakdown: {
    homelessScore: number; // 최대 32점
    dependentsScore: number; // 최대 35점
    accountScore: number; // 최대 17점
  };
  /** 다자녀 특별공급 배점 (100점 만점) */
  multiChildScore: number;
  /** 지원 가능한 특공 및 일반공급 판정 리스트 */
  eligibilities: SpecialSupplyEligibility[];
  /** 가장 유리한 추천 전략 한 줄 */
  bestStrategySummary: string;
  /** 점수대별 추천 청약 지역 가이드 */
  recommendedTargetZones: Array<{
    zone: string;
    reason: string;
    minRecommendedScore: string;
  }>;
}

function calcHomelessScore84(years: number): number {
  if (years <= 0) return 0;
  const capped = Math.min(15, Math.floor(years));
  return Math.min(32, capped * 2 + 2);
}

function calcDependentsScore84(count: number): number {
  const capped = Math.min(6, Math.max(0, Math.floor(count)));
  return (capped + 1) * 5;
}

function calcAccountScore84(years: number): number {
  if (years < 0.5) return 1;
  if (years < 1) return 2;
  const capped = Math.min(15, Math.floor(years));
  return Math.min(17, capped + 2);
}

function calcMultiChildScore100(p: UserSubscriptionProfile): number {
  // 1. 미성년 자녀수 (최대 40점: 2명 25, 3명 35, 4명+ 40)
  const childScore =
    p.minorChildrenCount >= 4
      ? 40
      : p.minorChildrenCount === 3
      ? 35
      : p.minorChildrenCount === 2
      ? 25
      : 0;
  // 2. 영유아(만 6세 이하) 자녀수 (최대 15점: 1명 5, 2명 10, 3명+ 15)
  const infantScore = Math.min(15, Math.max(0, p.infantChildrenCount) * 5);
  // 3. 무주택 기간 (최대 20점: 1년당 2점, 10년+ 20점)
  const homelessScore = Math.min(20, Math.max(0, p.homelessYears) * 2);
  // 4. 해당 시·도 거주기간 (최대 15점: 1년 5, 5년 10, 10년+ 15)
  const resScore =
    p.residenceYears >= 10
      ? 15
      : p.residenceYears >= 5
      ? 10
      : p.residenceYears >= 1
      ? 5
      : 0;
  // 5. 청약통장 가입기간 (최대 5점: 10년+ 5, 5년+ 3, 1년+ 1)
  const accScore =
    p.accountYears >= 10 ? 5 : p.accountYears >= 5 ? 3 : p.accountYears >= 1 ? 1 : 0;
  // 6. 세대 구성 (한부모/3세대 등 가산 5점은 기본 미반영 보수적 산정)
  return Math.min(100, childScore + infantScore + homelessScore + resScore + accScore);
}

export function evaluateUserSubscription(
  p: UserSubscriptionProfile
): SubscriptionEvaluationResult {
  const homelessScore = calcHomelessScore84(p.homelessYears);
  const dependentsScore = calcDependentsScore84(p.dependentsCount);
  const accountScore = calcAccountScore84(p.accountYears);
  const generalScore = homelessScore + dependentsScore + accountScore;
  const multiChildScore = calcMultiChildScore100(p);

  const eligibilities: SpecialSupplyEligibility[] = [];

  // 1. 다자녀 특별공급
  if (p.minorChildrenCount >= 2) {
    const isIncomeOk = p.incomePercentTier <= 120;
    eligibilities.push({
      id: 'multi_child',
      name: '다자녀 가구 특공',
      status: isIncomeOk ? 'eligible' : 'conditional',
      statusLabel: isIncomeOk ? '지원 가능' : '민영/추첨 검토',
      scoreText: `${multiChildScore}점 / 100점`,
      targetHint:
        multiChildScore >= 75
          ? '수도권 핵심 신도시·인기 단지 당첨권'
          : multiChildScore >= 55
          ? '경기 외곽·지방 광역시·비규제 단지 유리'
          : '비선호 타입·추첨/선착순 병행 추천',
      detail: isIncomeOk
        ? `미성년 ${p.minorChildrenCount}자녀 요건과 소득 기준을 충족합니다. 2자녀 완화로 공공·민영 모두 도전 가능합니다.`
        : `2자녀 이상 요건은 충족하나 소득 120% 초과 시 공공분양은 제한될 수 있어 민영 특공 추첨·일반을 함께 확인하세요.`,
    });
  } else {
    eligibilities.push({
      id: 'multi_child',
      name: '다자녀 가구 특공',
      status: 'ineligible',
      statusLabel: '요건 미충족',
      scoreText: '-',
      targetHint: '미성년 자녀 2명 이상부터 가능',
      detail: '태아·입양아 포함 미성년 자녀가 2명 이상이어야 지원할 수 있습니다.',
    });
  }

  // 2. 신생아 특별공급 / 우선공급
  if (p.hasNewbornOrFetus) {
    eligibilities.push({
      id: 'newborn',
      name: '신생아 특공·우선공급',
      status: 'eligible',
      statusLabel: '최우선 유리',
      scoreText: '우선공급 대상',
      targetHint: '공공분양(뉴:홈)·민영 신혼/생애최초 20% 우선 배정',
      detail: '만 2세 이하 자녀(태아 포함) 가구로 공공 신생아 특공 및 민영 특공 우선공급 물량을 노릴 수 있어 당첨 확률이 매우 높습니다.',
    });
  } else {
    eligibilities.push({
      id: 'newborn',
      name: '신생아 특공·우선공급',
      status: 'ineligible',
      statusLabel: '해당 없음',
      scoreText: '-',
      targetHint: '만 2세 이하 자녀·태아 가구 대상',
      detail: '입주자모집공고일 기준 2세 이하 자녀 또는 임신 중인 경우 해당합니다.',
    });
  }

  // 3. 신혼부부 특별공급
  if (p.marriageYears <= 7) {
    const incomeOk = p.incomePercentTier <= 140;
    eligibilities.push({
      id: 'newlywed',
      name: '신혼부부 특공',
      status: incomeOk ? 'eligible' : 'conditional',
      statusLabel: incomeOk ? '지원 가능' : '추첨제(30%) 가능',
      scoreText: `혼인 ${p.marriageYears}년차`,
      targetHint:
        p.minorChildrenCount >= 1
          ? '자녀 있는 1순위 해당 (유리)'
          : '무자녀 2순위·추첨제 도전',
      detail: incomeOk
        ? `혼인 7년 이내 및 소득 기준 충족! 자녀 수(${p.minorChildrenCount}명)에 따라 우선·일반·추첨 물량 순으로 배정됩니다.`
        : '소득 140% 초과 시에도 민영 신혼부부 특공 추첨제(30%)로 도전 가능합니다(자산 요건 확인).',
    });
  } else {
    eligibilities.push({
      id: 'newlywed',
      name: '신혼부부 특공',
      status: 'ineligible',
      statusLabel: '기간 초과',
      scoreText: '-',
      targetHint: '혼인신고일 7년 이내 대상',
      detail: '혼인 7년을 초과한 경우 신혼부부 특공 대신 다자녀·생애최초·일반공급을 활용하세요.',
    });
  }

  // 4. 생애최초 특별공급
  if (p.isFirstTimeBuyer) {
    const incomeOk = p.incomePercentTier <= 160;
    eligibilities.push({
      id: 'first_life',
      name: '생애최초 특공',
      status: incomeOk ? 'eligible' : 'conditional',
      statusLabel: incomeOk ? '지원 가능' : '추첨제(30%) 가능',
      scoreText: '추첨제 중심',
      targetHint: '무주택·5년+ 근로소득세 납부 시 인기 단지 도전 가능',
      detail: incomeOk
        ? '생애최초 무주택 세대 + 소득 기준 충족! 100% 추첨제(민영 우선/일반) 구간이 있어 가점이 낮아도 당첨 기회가 큽니다.'
        : '소득 160% 초과라도 민영주택 생애최초 추첨제(30%) 지원이 가능합니다(부동산 가액 3.3억 초과 시 제한 가능).',
    });
  } else {
    eligibilities.push({
      id: 'first_life',
      name: '생애최초 특공',
      status: 'ineligible',
      statusLabel: '주택소유 이력',
      scoreText: '-',
      targetHint: '세대원 전원 주택 소유 이력 없어야 가능',
      detail: '과거 주택을 소유한 적이 없어야 지원 가능합니다.',
    });
  }

  // 5. 노부모 부양 특별공급
  if (p.supportsElderlyParent3Y) {
    eligibilities.push({
      id: 'elderly_parent',
      name: '노부모 부양 특공',
      status: generalScore >= 55 ? 'eligible' : 'conditional',
      statusLabel: '지원 가능',
      scoreText: `가점 ${generalScore}점`,
      targetHint: '일반공급보다 낮은 커트라인 형성',
      detail: '만 65세 이상 직계존속을 3년 이상 부양 중이며, 일반공급 가점(84점) 순으로 당첨자를 선정합니다.',
    });
  } else {
    eligibilities.push({
      id: 'elderly_parent',
      name: '노부모 부양 특공',
      status: 'ineligible',
      statusLabel: '해당 없음',
      scoreText: '-',
      targetHint: '만 65세 이상 부모 3년+ 동거 부양 시',
      detail: '세대주로서 만 65세 이상 직계존속을 3년 이상 계속 부양하는 경우 지원 가능합니다.',
    });
  }

  // 6. 일반공급 (가점제 + 추첨제)
  eligibilities.push({
    id: 'general',
    name: '일반공급 (가점·추첨)',
    status: generalScore >= 55 ? 'eligible' : 'conditional',
    statusLabel: generalScore >= 60 ? '가점제 유력' : '중대형 추첨 병행',
    scoreText: `${generalScore}점 / 84점`,
    targetHint:
      generalScore >= 65
        ? '서울·수도권 인기 단지 가점제 도전권'
        : generalScore >= 50
        ? '경기 남부/북부·지방 주요 단지 안정권'
        : '85㎡ 초과 추첨제(비규제 60~100%) 전략 권장',
    detail: `무주택(${homelessScore}점) + 부양가족(${dependentsScore}점) + 통장(${accountScore}점) 합계 ${generalScore}점입니다.`,
  });

  // 최적 전략 요약
  let bestStrategySummary = '';
  if (p.hasNewbornOrFetus) {
    bestStrategySummary = '신생아 특공·우선공급이 가장 당첨 확률이 높습니다. 공공분양(뉴:홈)과 민영 특공을 최우선으로 노리세요.';
  } else if (p.minorChildrenCount >= 2 && multiChildScore >= 60) {
    bestStrategySummary = `다자녀 특공(${multiChildScore}점)이 일반가점(${generalScore}점)보다 경쟁력이 높습니다. 2자녀 완화 단지를 우선 공략하세요.`;
  } else if (p.marriageYears <= 7) {
    bestStrategySummary = '신혼부부 특공과 생애최초(추첨)를 병행하고, 비규제 85㎡ 초과 추첨 물량도 함께 노리는 투트랙 전략이 유리합니다.';
  } else if (p.isFirstTimeBuyer) {
    bestStrategySummary = `생애최초 특공(추첨제)으로 수도권·신도시 대단지를 노리면서 일반공급(${generalScore}점)을 병행하세요.`;
  } else {
    bestStrategySummary = `일반공급 가점 ${generalScore}점 기준에 맞춰 ${generalScore >= 60 ? '가점제 중심 인기 단지' : '추첨제 비중이 높은 85㎡ 초과·비규제 단지'}를 공략하세요.`;
  }

  // 점수대별 추천 청약 가능 지역 가이드
  const recommendedTargetZones: SubscriptionEvaluationResult['recommendedTargetZones'] = [];
  if (generalScore >= 65 || multiChildScore >= 75 || p.hasNewbornOrFetus) {
    recommendedTargetZones.push({
      zone: '서울 핵심지 · 과천 · 판교 · 분당',
      reason: '고득점 가점·신생아·다자녀 우선배정으로 강남3구/마용성/과천 등 분양가 상한제 인기 단지 도전 가능',
      minRecommendedScore: '가점 65점+ / 다자녀 75점+ / 신생아',
    });
  }
  if (generalScore >= 52 || multiChildScore >= 60 || p.isFirstTimeBuyer || p.marriageYears <= 7) {
    recommendedTargetZones.push({
      zone: '동탄2 · 평택 고덕 · 수원 · 인천 검단 · 하남',
      reason: 'GTX·반도체 배후 신도시 중 50~60점대 또는 생애최초·신혼·다자녀 추첨/특공 당첨 사례가 가장 많은 권역',
      minRecommendedScore: '가점 50~64점 / 특공 추첨 가능',
    });
  }
  recommendedTargetZones.push({
    zone: '천안·아산 · 대전·세종 · 부산·대구 핵심지',
    reason: '비규제지역 추첨제 비중이 높고 다자녀·신혼 특공 경쟁률이 상대적으로 완만해 실거주 진입 장벽이 낮음',
    minRecommendedScore: '가점 35점+ / 추첨제 전 구간',
  });

  return {
    generalScore,
    generalBreakdown: {
      homelessScore,
      dependentsScore,
      accountScore,
    },
    multiChildScore,
    eligibilities,
    bestStrategySummary,
    recommendedTargetZones,
  };
}
