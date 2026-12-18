/**
 * 일반 개인용 모드 전용: 일반분양(민영주택) vs 공공분양(국민주택·뉴:홈) 분리 청약 진단 엔진
 * - 일반분양(민영): 84점 청약가점제 + 민영 특공(소득 완화·추첨제)
 * - 공공분양(국민): 청약저축 납입인정총액 순위 + 소득·자산(부동산·차량) 기준 엄격 적용
 */

export type HousingSupplyTrack = 'private' | 'public';

export interface UserSubscriptionProfile {
  /** 분양 유형: 'private' (일반분양·민영주택) | 'public' (공공분양·국민주택·뉴:홈) */
  housingTrack: HousingSupplyTrack;
  /** 무주택 기간 (년, 만 30세 이상 또는 혼인일 이후 기준, 0~15+) */
  homelessYears: number;
  /** 부양가족 수 (본인 제외, 0~6+) */
  dependentsCount: number;
  /** 청약통장 가입기간 (년, 0~15+) */
  accountYears: number;
  /** 청약저축 납입인정총액 (만원, 공공분양 일반공급 순위 판단용 - 월 최대 25만원 인정) */
  savingsTotalManwon: number;
  /** 공공분양 자산 요건 충족 여부 (부동산 약 2.155억·자동차 약 3,708만원 이하 등) */
  meetsPublicAssetLimit: boolean;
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
  incomePercentTier: 100 | 120 | 130 | 140 | 150 | 160 | 200;
}

export const DEFAULT_SUBSCRIPTION_PROFILE: UserSubscriptionProfile = {
  housingTrack: 'private',
  homelessYears: 5,
  dependentsCount: 2,
  accountYears: 6,
  savingsTotalManwon: 1200,
  meetsPublicAssetLimit: true,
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
  housingTrack: HousingSupplyTrack;
  /** 일반공급 청약가점 (민영 84점 만점) */
  generalScore: number;
  generalBreakdown: {
    homelessScore: number; // 최대 32점
    dependentsScore: number; // 최대 35점
    accountScore: number; // 최대 17점
  };
  /** 공공분양 일반공급 청약저축 납입인정총액 (만원) */
  savingsTotalManwon: number;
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

// 민영·공공 다자녀 배점 (100점 만점 기준)
function calcMultiChildScore100(p: UserSubscriptionProfile, track: HousingSupplyTrack): number {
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
  // 3. 무주택 기간 (민영 10년+ 20점 / 공공 무주택 가산 동일)
  const homelessScore = Math.min(20, Math.max(0, p.homelessYears) * 2);
  // 4. 해당 시·도 거주기간 (최대 15점)
  const resScore =
    p.residenceYears >= 10
      ? 15
      : p.residenceYears >= 5
      ? 10
      : p.residenceYears >= 1
      ? 5
      : 0;
  // 5. 청약통장 가입기간 (공공은 납입횟수·기간 가산 5점, 민영 동일 최대 5점)
  const accScore =
    track === 'public'
      ? (p.savingsTotalManwon ?? 1200) >= 1200
        ? 5
        : (p.savingsTotalManwon ?? 1200) >= 600
        ? 3
        : 1
      : p.accountYears >= 10
      ? 5
      : p.accountYears >= 5
      ? 3
      : p.accountYears >= 1
      ? 1
      : 0;

  return Math.min(100, childScore + infantScore + homelessScore + resScore + accScore);
}

export function evaluateUserSubscription(
  p: UserSubscriptionProfile
): SubscriptionEvaluationResult {
  const track: HousingSupplyTrack = p.housingTrack === 'public' ? 'public' : 'private';
  const savingsTotalManwon = p.savingsTotalManwon ?? 1200;
  const meetsPublicAssetLimit = p.meetsPublicAssetLimit ?? true;

  const homelessScore = calcHomelessScore84(p.homelessYears);
  const dependentsScore = calcDependentsScore84(p.dependentsCount);
  const accountScore = calcAccountScore84(p.accountYears);
  const generalScore = homelessScore + dependentsScore + accountScore;
  const multiChildScore = calcMultiChildScore100(p, track);

  const eligibilities: SpecialSupplyEligibility[] = [];

  if (track === 'public') {
    // ================= [공공분양 · 국민주택 · 뉴:홈 기준] =================
    // 1. 공공 다자녀 특공: 미성년 2자녀+ AND 소득 120% 이하 AND 공공 자산기준 충족 필수
    if (p.minorChildrenCount >= 2) {
      const incomeOk = p.incomePercentTier <= 120;
      const eligible = incomeOk && meetsPublicAssetLimit;
      eligibilities.push({
        id: 'multi_child',
        name: '공공 다자녀 특공',
        status: eligible ? 'eligible' : 'ineligible',
        statusLabel: eligible
          ? '공공 지원 가능'
          : !meetsPublicAssetLimit
          ? '자산기준 초과 불가'
          : '소득 120% 초과 불가',
        scoreText: eligible ? `${multiChildScore}점 / 100점` : '자격 제한',
        targetHint: eligible
          ? multiChildScore >= 75
            ? '3기 신도시·서울 뉴:홈 당첨 유력'
            : '경기 외곽·지방 공공분양 도전권'
          : '민영 다자녀 특공으로 전환 추천',
        detail: eligible
          ? `공공분양 다자녀 기준(2자녀+·소득 120% 이하·자산요건)을 모두 충족하며 배점은 ${multiChildScore}점입니다.`
          : !meetsPublicAssetLimit
          ? '공공분양은 부동산·차량 자산 기준 초과 시 다자녀 특공 지원이 불가합니다. 일반분양(민영)으로 전환해 확인하세요.'
          : '공공분양 다자녀 특공은 도시근로자 월평균 소득 120% 이하만 가능합니다. 민영 다자녀 특공을 공략하세요.',
      });
    } else {
      eligibilities.push({
        id: 'multi_child',
        name: '공공 다자녀 특공',
        status: 'ineligible',
        statusLabel: '자녀수 미충족',
        scoreText: '-',
        targetHint: '미성년 자녀 2명 이상부터 가능',
        detail: '태아·입양아 포함 미성년 자녀가 2명 이상이어야 지원할 수 있습니다.',
      });
    }

    // 2. 공공 신생아 특공 (뉴:홈 신생아 특별공급: 소득 140%/150% + 자산기준)
    if (p.hasNewbornOrFetus) {
      const incomeOk = p.incomePercentTier <= 140;
      const eligible = incomeOk && meetsPublicAssetLimit;
      eligibilities.push({
        id: 'newborn',
        name: '공공 신생아 특공 (뉴:홈)',
        status: eligible ? 'eligible' : 'conditional',
        statusLabel: eligible ? '최우선 지원 가능' : '자산·소득 확인',
        scoreText: eligible ? '공공 신생아 1순위' : '기준 초과 주의',
        targetHint: '뉴:홈 공공분양 물량 중 신생아 특공 최우선 배정',
        detail: eligible
          ? '만 2세 이하 자녀(태아 포함) + 소득·자산 기준 충족! 공공분양에서 가장 당첨 확률이 높은 트랙입니다.'
          : '공공 신생아 특공은 소득(140~150%)과 부동산·차량 자산 기준을 확인해야 합니다.',
      });
    } else {
      eligibilities.push({
        id: 'newborn',
        name: '공공 신생아 특공 (뉴:홈)',
        status: 'ineligible',
        statusLabel: '해당 없음',
        scoreText: '-',
        targetHint: '만 2세 이하 자녀·태아 가구 대상',
        detail: '입주자모집공고일 기준 만 2세 이하 자녀 또는 태아가 있는 경우 해당합니다.',
      });
    }

    // 3. 공공 신혼부부 특공 (소득 130% 이하 + 자산기준)
    if (p.marriageYears <= 7) {
      const incomeOk = p.incomePercentTier <= 130;
      const eligible = incomeOk && meetsPublicAssetLimit;
      eligibilities.push({
        id: 'newlywed',
        name: '공공 신혼부부 특공',
        status: eligible ? 'eligible' : 'ineligible',
        statusLabel: eligible
          ? '지원 가능'
          : !meetsPublicAssetLimit
          ? '자산기준 초과 불가'
          : '소득 기준 초과',
        scoreText: `혼인 ${p.marriageYears}년차`,
        targetHint: eligible ? '자녀 유무·소득 100% 이하 우선배정' : '민영 신혼 추첨제 권장',
        detail: eligible
          ? '공공분양 신혼부부 소득(130%, 우선 100%)·자산 기준을 충족합니다.'
          : '소득 130% 초과 또는 공공 자산기준 초과 시 공공분양 신혼 특공 대신 민영 신혼 추첨(30%)을 노리세요.',
      });
    } else {
      eligibilities.push({
        id: 'newlywed',
        name: '공공 신혼부부 특공',
        status: 'ineligible',
        statusLabel: '기간 초과',
        scoreText: '-',
        targetHint: '혼인 7년 이내 무주택 세대',
        detail: '혼인 7년 초과 시 생애최초·다자녀 또는 저축총액 일반공급으로 지원해야 합니다.',
      });
    }

    // 4. 공공 생애최초 특공 (소득 130% 이하 + 자산기준 + 5년 소득세 납부)
    if (p.isFirstTimeBuyer) {
      const incomeOk = p.incomePercentTier <= 130;
      const eligible = incomeOk && meetsPublicAssetLimit;
      eligibilities.push({
        id: 'first_life',
        name: '공공 생애최초 특공',
        status: eligible ? 'eligible' : 'ineligible',
        statusLabel: eligible ? '추첨 지원 가능' : '소득·자산 초과 불가',
        scoreText: '100% 추첨제',
        targetHint: '저축총액 600만원+ & 5년 소득세 납부 시',
        detail: eligible
          ? '공공 생애최초는 선착순/추첨제이므로 저축총액이 적어도 소득·자산 요건만 맞으면 당첨을 노릴 수 있습니다.'
          : '공공 생애최초는 소득(130%)·자산 기준 초과 시 불가하므로 민영 생애최초 추첨(30%)으로 전환하세요.',
      });
    } else {
      eligibilities.push({
        id: 'first_life',
        name: '공공 생애최초 특공',
        status: 'ineligible',
        statusLabel: '주택소유 이력',
        scoreText: '-',
        targetHint: '세대원 전원 무주택 생애최초',
        detail: '과거 주택 소유 이력이 없어야 지원 가능합니다.',
      });
    }

    // 5. 공공 노부모 부양 특공 (저축총액 순위 + 자산기준)
    if (p.supportsElderlyParent3Y) {
      const eligible = p.incomePercentTier <= 120 && meetsPublicAssetLimit;
      eligibilities.push({
        id: 'elderly_parent',
        name: '공공 노부모 부양 특공',
        status: eligible ? 'eligible' : 'ineligible',
        statusLabel: eligible ? '지원 가능' : '소득·자산 초과',
        scoreText: `저축 ${savingsTotalManwon.toLocaleString('ko-KR')}만`,
        targetHint: '저축총액 순으로 선정 (민영 가점과 다름)',
        detail: '공공 노부모 부양은 가점제(84점)가 아니라 청약저축 납입인정총액이 많은 순으로 당첨됩니다.',
      });
    } else {
      eligibilities.push({
        id: 'elderly_parent',
        name: '공공 노부모 부양 특공',
        status: 'ineligible',
        statusLabel: '해당 없음',
        scoreText: '-',
        targetHint: '만 65세 이상 직계존속 3년+ 부양',
        detail: '세대주로서 만 65세 이상 직계존속을 3년 이상 부양 중일 때 해당합니다.',
      });
    }

    // 6. 공공 일반공급 (가점제가 아니라 청약저축 납입인정총액 순위!)
    eligibilities.push({
      id: 'general',
      name: '공공 일반공급 (저축총액 순위)',
      status:
        !meetsPublicAssetLimit
          ? 'ineligible'
          : savingsTotalManwon >= 1500
          ? 'eligible'
          : 'conditional',
        statusLabel: !meetsPublicAssetLimit
          ? '자산기준 초과 불가'
          : savingsTotalManwon >= 2400
          ? '서울·핵심지 안정권 (월25만↑ 기준)'
          : savingsTotalManwon >= 1800
          ? '서울·수도권 경합권'
          : savingsTotalManwon >= 1200
          ? '경기·신도시 권역'
          : '추첨제 병행 권장',
        scoreText: `${savingsTotalManwon.toLocaleString('ko-KR')}만 원`,
        targetHint: '84점 가점제가 아닌 청약저축 납입총액 순(월 25만 상향 반영)',
        detail: `공공분양 일반공급은 가점이 아니라 통장 납입인정총액(${savingsTotalManwon.toLocaleString(
          'ko-KR'
        )}만 원) 순서로 뽑습니다. 월 25만 원 상향 이후 서울·핵심지는 2,000~2,400만 원 이상이 안정권입니다.`,
    });
  } else {
    // ================= [일반분양 · 민영주택 기준] =================
    // 1. 민영 다자녀 특공 (소득 제한 없이 지원 가능, 120% 이하는 우선/일반 유리)
    if (p.minorChildrenCount >= 2) {
      const isIncomePriority = p.incomePercentTier <= 120;
      eligibilities.push({
        id: 'multi_child',
        name: '민영 다자녀 특공',
        status: 'eligible',
        statusLabel: isIncomePriority ? '우선·일반 지원 가능' : '민영 추첨·일반 가능',
        scoreText: `${multiChildScore}점 / 100점`,
        targetHint:
          multiChildScore >= 75
            ? '수도권 핵심 신도시·인기 단지 당첨권'
            : multiChildScore >= 55
            ? '경기 외곽·지방 광역시·비규제 단지 유리'
            : '비선호 타입·추첨/선착순 병행 추천',
        detail: isIncomePriority
          ? `민영주택은 자산 제한 없이 100점 배점(${multiChildScore}점)으로 경쟁하며, 소득 120% 이하로 우선/일반공급에 모두 유리합니다.`
          : `민영주택 다자녀 특공은 소득 120%를 초과해도 100점 배점(${multiChildScore}점) 및 추첨 물량으로 지원 가능합니다(공공분양은 제한).`,
      });
    } else {
      eligibilities.push({
        id: 'multi_child',
        name: '민영 다자녀 특공',
        status: 'ineligible',
        statusLabel: '요건 미충족',
        scoreText: '-',
        targetHint: '미성년 자녀 2명 이상부터 가능',
        detail: '태아·입양아 포함 미성년 자녀가 2명 이상이어야 지원할 수 있습니다.',
      });
    }

    // 2. 민영 신생아 우선공급
    if (p.hasNewbornOrFetus) {
      eligibilities.push({
        id: 'newborn',
        name: '민영 신생아 우선공급',
        status: 'eligible',
        statusLabel: '최우선 유리',
        scoreText: '신혼·생애최초 20% 우선',
        targetHint: '민영 신혼·생애최초 물량 내 20% 우선 배정',
        detail:
          '만 2세 이하 자녀(태아 포함) 가구로 민영 신혼부부·생애최초 특공에서 20% 신생아 우선공급 물량을 배정받아 매우 유리합니다.',
      });
    } else {
      eligibilities.push({
        id: 'newborn',
        name: '민영 신생아 우선공급',
        status: 'ineligible',
        statusLabel: '해당 없음',
        scoreText: '-',
        targetHint: '만 2세 이하 자녀·태아 가구 대상',
        detail: '입주자모집공고일 기준 2세 이하 자녀 또는 임신 중인 경우 해당합니다.',
      });
    }

    // 3. 민영 신혼부부 특공
    if (p.marriageYears <= 7) {
      const incomeOk = p.incomePercentTier <= 140;
      eligibilities.push({
        id: 'newlywed',
        name: '민영 신혼부부 특공',
        status: incomeOk ? 'eligible' : 'conditional',
        statusLabel: incomeOk ? '지원 가능' : '추첨제(30%) 가능',
        scoreText: `혼인 ${p.marriageYears}년차`,
        targetHint:
          p.minorChildrenCount >= 1
            ? '자녀 있는 1순위 해당 (유리)'
            : '무자녀 2순위·추첨제 도전',
        detail: incomeOk
          ? `혼인 7년 이내 및 민영 소득 기준(140%) 충족! 자녀 수(${p.minorChildrenCount}명) 순으로 배정됩니다.`
          : '소득 140% 초과 시에도 민영 신혼부부 특공 추첨제(30%)로 도전 가능합니다.',
      });
    } else {
      eligibilities.push({
        id: 'newlywed',
        name: '민영 신혼부부 특공',
        status: 'ineligible',
        statusLabel: '기간 초과',
        scoreText: '-',
        targetHint: '혼인신고일 7년 이내 대상',
        detail: '혼인 7년을 초과한 경우 다자녀·생애최초·일반공급(84점)을 활용하세요.',
      });
    }

    // 4. 민영 생애최초 특공
    if (p.isFirstTimeBuyer) {
      const incomeOk = p.incomePercentTier <= 160;
      eligibilities.push({
        id: 'first_life',
        name: '민영 생애최초 특공',
        status: incomeOk ? 'eligible' : 'conditional',
        statusLabel: incomeOk ? '지원 가능' : '추첨제(30%) 가능',
        scoreText: '추첨제 중심',
        targetHint: '무주택·5년+ 근로소득세 납부 시 인기 단지 도전 가능',
        detail: incomeOk
          ? '민영 생애최초 무주택 세대 + 소득 기준(160%) 충족! 100% 추첨제라 가점이 낮아도 당첨 기회가 큽니다.'
          : '소득 160% 초과라도 민영주택 생애최초 추첨제(30%) 지원이 가능합니다.',
      });
    } else {
      eligibilities.push({
        id: 'first_life',
        name: '민영 생애최초 특공',
        status: 'ineligible',
        statusLabel: '주택소유 이력',
        scoreText: '-',
        targetHint: '세대원 전원 주택 소유 이력 없어야 가능',
        detail: '과거 주택을 소유한 적이 없어야 지원 가능합니다.',
      });
    }

    // 5. 민영 노부모 부양 특공 (84점 가점제)
    if (p.supportsElderlyParent3Y) {
      eligibilities.push({
        id: 'elderly_parent',
        name: '민영 노부모 부양 특공',
        status: generalScore >= 55 ? 'eligible' : 'conditional',
        statusLabel: '지원 가능',
        scoreText: `가점 ${generalScore}점`,
        targetHint: '일반공급보다 낮은 커트라인 형성',
        detail: '만 65세 이상 직계존속을 3년 이상 부양 중이며, 일반공급 가점(84점) 순으로 당첨자를 선정합니다.',
      });
    } else {
      eligibilities.push({
        id: 'elderly_parent',
        name: '민영 노부모 부양 특공',
        status: 'ineligible',
        statusLabel: '해당 없음',
        scoreText: '-',
        targetHint: '만 65세 이상 부모 3년+ 동거 부양 시',
        detail: '세대주로서 만 65세 이상 직계존속을 3년 이상 계속 부양하는 경우 지원 가능합니다.',
      });
    }

    // 6. 민영 일반공급 (84점 가점제 + 추첨제)
    eligibilities.push({
      id: 'general',
      name: '민영 일반공급 (84점 가점·추첨)',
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
  }

  // 트랙별 최적 전략 요약
  let bestStrategySummary = '';
  if (track === 'public') {
    if (!meetsPublicAssetLimit) {
      bestStrategySummary =
        '현재 공공분양 자산 기준을 초과해 공공분양(국민주택) 특공·일반공급 지원이 어렵습니다. 상단에서 [일반분양(민영)]으로 전환해 전략을 세우세요.';
    } else if (p.hasNewbornOrFetus) {
      bestStrategySummary =
        '공공분양(뉴:홈) 신생아 특공이 가장 당첨 확률이 높습니다. 소득·자산 기준 충족 시 최우선으로 지원하세요.';
    } else if (p.minorChildrenCount >= 2 && p.incomePercentTier <= 120) {
      bestStrategySummary = `공공 다자녀 특공(${multiChildScore}점)과 저축총액(${savingsTotalManwon.toLocaleString(
        'ko-KR'
      )}만 원) 일반공급을 함께 노리세요.`;
    } else {
      bestStrategySummary = `공공분양 일반공급은 가점제가 아닌 청약저축 납입총액(${savingsTotalManwon.toLocaleString(
        'ko-KR'
      )}만 원) 순입니다. ${
        savingsTotalManwon >= 1500
          ? '수도권 공공택지 본청약을 노려보세요.'
          : '생애최초/신혼 추첨형이나 민영 추첨제를 병행하세요.'
      }`;
    }
  } else {
    if (p.hasNewbornOrFetus) {
      bestStrategySummary =
        '민영 신혼·생애최초 20% 신생아 우선공급이 가장 유리합니다. 일반가점과 병행해 핵심 단지를 노리세요.';
    } else if (p.minorChildrenCount >= 2 && multiChildScore >= 60) {
      bestStrategySummary = `민영 다자녀 특공(${multiChildScore}점)이 일반가점(${generalScore}점)보다 경쟁력이 높습니다. 2자녀 완화·추첨 물량을 우선 공략하세요.`;
    } else if (p.marriageYears <= 7) {
      bestStrategySummary =
        '민영 신혼부부 특공과 생애최초(추첨)를 병행하고, 비규제 85㎡ 초과 추첨 물량도 함께 노리는 투트랙 전략이 유리합니다.';
    } else if (p.isFirstTimeBuyer) {
      bestStrategySummary = `민영 생애최초 특공(추첨제)으로 수도권·신도시 대단지를 노리면서 일반공급(${generalScore}점)을 병행하세요.`;
    } else {
      bestStrategySummary = `민영 일반공급 가점 ${generalScore}점 기준에 맞춰 ${
        generalScore >= 60 ? '가점제 중심 인기 단지' : '추첨제 비중이 높은 85㎡ 초과·비규제 단지'
      }를 공략하세요.`;
    }
  }

  // 트랙·점수대별 추천 청약 가능 지역 가이드 (2026 초양극화·거주기간 요건 반영)
  const residenceWarning =
    p.residenceYears < 2
      ? ' · ⚠️ 당해지역(1~2년) 거주요건 미충족 시 기타지역 경쟁(주소지 이전 선행 권장)'
      : '';
  const recommendedTargetZones: SubscriptionEvaluationResult['recommendedTargetZones'] = [];
  if (track === 'public') {
    if (meetsPublicAssetLimit && (savingsTotalManwon >= 1800 || multiChildScore >= 75 || p.hasNewbornOrFetus)) {
      recommendedTargetZones.push({
        zone: '서울 마곡·수방사·고덕강일 · 과천 · 하남 교산',
        reason: `저축총액 1,800만 원+ 또는 공공 특공으로 시세차익 큰 서울·수도권 뉴:홈 도전 가능(실거주의무·현금 잔금 여력 확인 필수${residenceWarning})`,
        minRecommendedScore: '저축 1,800만+ / 다자녀 75점+ / 신생아',
      });
    }
    recommendedTargetZones.push({
      zone: '남양주 왕숙 · 인천 계양 · 부천 대장 · 고양 창릉',
      reason: '3기 신도시 공공분양(국민주택) 본청약 물량이 풍부해 1,200만~1,800만 원대 및 특공 당첨 가능권',
      minRecommendedScore: '저축 1,200만+ / 공공 특공 가능',
    });
    recommendedTargetZones.push({
      zone: '파주 운정 · 평택 · 지방 거점 공공분양 (선별 주의)',
      reason: '저축총액 600만~1,000만 원대로 진입 장벽이 낮으나, 일부 외곽·지방은 미분양·입주물량을 반드시 함께 확인하세요.',
      minRecommendedScore: '저축 600만+ / 입지 선별 필수',
    });
  } else {
    if (generalScore >= 65 || multiChildScore >= 75 || p.hasNewbornOrFetus) {
      recommendedTargetZones.push({
        zone: '서울 핵심지 · 과천 · 판교 · 분당 (현금부자 리그)',
        reason: `강남3구/마용성/과천 등 분상제 인기 단지는 고득점(65~70점+)과 스트레스 DSR 대출 한도 축소에 따른 현금 여력이 필수입니다${residenceWarning}`,
        minRecommendedScore: '가점 65점+ / 현금·DSR 확인',
      });
    }
    if (generalScore >= 52 || multiChildScore >= 60 || p.isFirstTimeBuyer || p.marriageYears <= 7) {
      recommendedTargetZones.push({
        zone: '동탄2 · 수원 · 하남 · 인천 검단 (선별 경쟁권)',
        reason: '반도체·GTX 배후 선호 신도시는 특공·추첨 당첨 사례가 많으나 단지·브랜드별 양극화가 커 실거래 안전마진 비교가 필요합니다.',
        minRecommendedScore: '가점 50~64점 / 특공·브랜드 선별',
      });
    }
    recommendedTargetZones.push({
      zone: '수도권 외곽 · 비규제 85㎡ 초과 추첨제 (김포·양주·평택 등)',
      reason: '가점 50점 미만·1인가구도 추첨제로 진입 가능하나, 평택·양주 등 공급 적체 구간은 미달·할인분양 여부를 먼저 확인하세요.',
      minRecommendedScore: '가점 50점 미만 / 추첨제 선별',
    });
    recommendedTargetZones.push({
      zone: '천안·아산 · 대전·세종 · 부산·대구 (미달·양극화 경계)',
      reason: '비규제 추첨제 문턱은 낮지만 2026년 기준 지방 미분양·준공 후 악성 미분양 적체가 심해 1군 브랜드·핵심지 외에는 보수적 접근이 필요합니다.',
      minRecommendedScore: '가점 35점+ / 미분양 검증 필수',
    });
  }

  return {
    housingTrack: track,
    generalScore,
    generalBreakdown: {
      homelessScore,
      dependentsScore,
      accountScore,
    },
    savingsTotalManwon,
    multiChildScore,
    eligibilities,
    bestStrategySummary,
    recommendedTargetZones,
  };
}
