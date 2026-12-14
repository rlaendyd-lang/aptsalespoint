import { SCORING_MODEL_VERSION } from '@/lib/precisionScoring';
import { HistoryPoint, RegionAnalysisResult } from '@/types/analysis';

/** 기본 즐겨찾기(Pinned Regions) 초기 목록 (미리 채우지 않고 사용자가 직접 저장한 지역만 표시) */
export const DEFAULT_PINNED_REGIONS: string[] = [];

/** 초기 기본값: 경기도 안성시 원곡면 샘플 분석 데이터 */
export const ANSEONG_WONGOK_SAMPLE: RegionAnalysisResult = {
  region: '경기도 안성시 원곡면',
  scoringVersion: SCORING_MODEL_VERSION,
  analyzedAt: new Date().toISOString(),
  summary:
    '평택 고덕·삼성캠퍼스 직주근접 배후지와 서울~세종 고속도로 남안성·안성바우덕이IC 개통 수혜가 기대되나, 안성시·인접 평택권의 입주 및 미분양 물량 부담으로 인해 84㎡ 기준 4억 원대 초중반의 철저한 가격 경쟁력 확보가 필수적인 시장입니다.',
  scores: {
    locationInfra: {
      score: 21,
      maxScore: 30,
      rationale:
        '평택 고덕국제신도시 및 삼성전자 평택캠퍼스 차량 15~20분대 직주근접 입지와 평택제천고속도로·경부고속도로 접근성이 우수하나, 원곡면 자체 철도역 부재 및 도보권 학군·상업 인프라 부족이 감점 요인입니다.',
      highlights: [
        '삼성전자 평택캠퍼스·원곡물류단지 차량 15분대 직주근접',
        '서울~세종(포천~세종) 고속도로 안성 구간 개통으로 광역 접근성 개선',
        '자체 철도망 부재 및 초·중학교 통학 여건 보완 필요',
      ],
    },
    priceSupply: {
      score: 18,
      maxScore: 30,
      rationale:
        '인접 평택 브레인시티·고덕 대비 1억 원 내외 낮은 분양가 포지셔닝이 가능하나, 안성시 내 누적 미분양 잔여 물량과 향후 2~3년 평택·안성권 동시 입주 물량 부담으로 가격 민감도가 매우 높습니다.',
      highlights: [
        '인근 평택 신축(5.3~5.8억) 대비 분양가 메리트 확보 시 수요 흡수 가능',
        '안성시 미분양 관리 및 인접 평택시 공급 과잉 영향권',
        '구축 대비 신축 프리미엄 수용 한계선 존재 (84㎡ 4.5억 전후)',
      ],
    },
    policyDev: {
      score: 15,
      maxScore: 20,
      rationale:
        '안성 동신 반도체 소부장 특화단지 지정 및 원곡면 일대 도시개발·물류·산업 인프라 확충이 추진 중이나, 실제 착공 및 배후 주거 수요 유입까지는 중장기적 시차가 존재합니다.',
      highlights: [
        '안성 동신 일반산단(반도체 소부장 특화단지) 추진 모멘텀',
        '원곡면 칠곡·내가천 일대 지구단위계획 및 도시개발 검토',
        '경기도 남부 반도체 메가클러스터 배후 주거지 편입 기대',
      ],
    },
    sentimentMomentum: {
      score: 12,
      maxScore: 20,
      rationale:
        '교통망 개통 호재에도 불구하고 경기 남부 외곽 지역 전반의 청약 관망세와 "미분양 리스크" 키워드 노출이 지속되어, 브랜드·계약 조건(계약금 5%, 중도금 무이자 등) 없이는 단기 완판이 쉽지 않은 심리 상태입니다.',
      highlights: [
        '고속도로 개통·반도체 클러스터 기대감과 미분양 우려 공존',
        '실수요자 중심의 저가 매수·선착순 분양 선호 뚜렷',
        '초기 청약 경쟁률보다 정당계약 이후 완판 속도 전략 중요',
      ],
    },
    totalScore: 66,
    grade: '양호',
    gradeDescription: '선별적 청약 흥행',
  },
  priceBenchmark: {
    nearbyNewAvg84: 49500,
    nearbyOldAvg84: 36500,
    nearbyAvg59: 37500,
    defaultTargetPrice84: 45500,
    priceCompetitivenessNote:
      '평택 브레인시티·지제역 인근 신축 84㎡(5.2~5.7억) 대비 약 15% 이상 저렴한 4.4~4.6억 원대 책정 시 실수요자 유입이 가능합니다.',
  },
  forecast5Y: {
    targetScore: 74,
    catalyst: '안성 동신 반도체 소부장 특화단지 착공 가시화 및 서울~세종 고속도로 배후 수요 유입 반영',
  },
  forecast10Y: {
    targetScore: 78,
    catalyst: '경기 남부 반도체 메가클러스터 정착 및 평택~안성 광역교통망 연계 성숙기 도달',
  },
  historicalEvents10Y: [
    { year: 2017, eventType: '보도자료', title: '서울~세종 고속도로 안성 구간 기본설계 본격화', scoreImpact: 2 },
    { year: 2020, eventType: '커뮤니티', title: '비규제지역 풍선효과 및 평택 고덕 배후 대체지 주목', scoreImpact: 3 },
    { year: 2022, eventType: '커뮤니티', title: '금리 급등 및 안성·평택권 공급 증가로 청약 관망세 전환', scoreImpact: -3 },
    { year: 2023, eventType: '고시·공고', title: '안성 동신 일반산단 반도체 소부장 특화단지 지정 발표', scoreImpact: 4 },
    { year: 2025, eventType: '인프라', title: '서울~세종 고속도로 안성~구리 구간 개통 및 접근성 개선', scoreImpact: 3 },
  ],
  tab1Infra: {
    announcements: [
      {
        date: '2026-09-18',
        source: '국토교통부',
        title: '서울~세종 고속도로 안성~용인~구리 구간 개통 및 남안성 연계망 정비',
        status: '준공예정',
        summary:
          '안성에서 서울 동남권 및 세종 방면 이동 시간이 대폭 단축되며, 원곡면 및 공도읍 일대 수도권 남부 물류·주거 접근성이 개선되었습니다.',
        impact: '긍정',
      },
      {
        date: '2026-07-24',
        source: '경기도·안성시',
        title: '안성 동신 일반산업단지(반도체 소부장 특화단지) 산업단지계획 승인 절차 진행',
        status: '추진중',
        summary:
          '약 157만㎡ 규모의 반도체 소재·부품·장비 특화단지 조성으로 향후 상주 고용인구 및 배후 주거 수요 확대가 전망됩니다.',
        impact: '긍정',
      },
      {
        date: '2026-05-12',
        source: '안성시청',
        title: '원곡면 칠곡리·반제리 일대 도시개발 및 기반시설 정비 고시',
        status: '고시완료',
        summary:
          '주거지 확장에 따른 도로 확포장 및 상하수도 기반시설 확충 계획이 단계적으로 고시되어 사업 인허가 여건이 정비되고 있습니다.',
        impact: '긍정',
      },
      {
        date: '2026-03-30',
        source: '국토교통부',
        title: '평택~부발선 단선전철 사전타당성 및 안성역 신설 노선 검토 지속',
        status: '검토중',
        summary:
          '안성 철도망 구축을 위한 국가철도망 반영 추진이 이어지고 있으나, 실제 착공 및 개통까지는 장기 과제로 분류됩니다.',
        impact: '중립',
      },
    ],
    infraItems: [
      {
        category: '도로',
        name: '서울~세종 고속도로 (안성~구리 구간)',
        timeline: '2025년 개통 / 연계도로 2027년 완료',
        description:
          '수도권 동남부(강동·성남·용인) 직결 교통축 확보로 서울 출퇴근 및 광역 이동성 개선.',
        progressPercent: 92,
      },
      {
        category: '산단',
        name: '안성 동신 반도체 소부장 특화단지 & 원곡물류단지',
        timeline: '2027년 착공 / 2030년 준공 목표',
        description:
          '기존 원곡·서안성 물류벨트와 평택 삼성캠퍼스, 동신 소부장 단지를 잇는 직주근접 산업 벨트.',
        progressPercent: 48,
      },
      {
        category: '철도',
        name: '평택~부발선 (안성 경유) & GTX-A·C 평택 연장 연계',
        timeline: '제5차 국가철도망 구축계획 반영 추진 중',
        description:
          '원곡면 자체 역사는 없으나 평택지제역(SRT·1호선·GTX 연장 추진) 차량 15~20분 이용권.',
        progressPercent: 25,
      },
      {
        category: '생활·학군',
        name: '공도·평택 생활권 공유 및 칠곡저수지 수변 인프라',
        timeline: '상시 이용 / 공도 스타필드 10분대',
        description:
          '스타필드 안성, 평택 소사벌 상권을 차량 10~15분 내 공유하나 단지 내 초등학교 신설/통학 대책 중요.',
        progressPercent: 65,
      },
    ],
  },
  tab2Market: {
    nearbyComplexes: [
      {
        name: '평택 브레인시티 대광로제비앙',
        location: '평택시 장안동',
        price84: 53500,
        price59: 40500,
        competitionRate: '1.8 : 1 (선착순 마감)',
        status: '신규분양',
      },
      {
        name: '안성 공도 해링턴플레이스 진사',
        location: '안성시 공도읍',
        price84: 48900,
        price59: 37200,
        competitionRate: '0.9 : 1 (일부 잔여)',
        status: '신규분양',
      },
      {
        name: '안성 원곡 e편한세상(가칭 비교군)',
        location: '안성시 원곡면',
        price84: 43800,
        price59: 33500,
        competitionRate: '1.2 : 1',
        status: '기존신축',
      },
      {
        name: '안성 공도 서해그랑블',
        location: '안성시 공도읍',
        price84: 36500,
        price59: 28000,
        competitionRate: '실거래 보합세',
        status: '기축매매',
      },
    ],
    unsoldStats: [
      { period: '2025.09', count: 1420, note: '공도·당왕 일대 잔여물량' },
      { period: '2025.12', count: 1280, note: '할인·조건변경 소진' },
      { period: '2026.03', count: 1150, note: '신규 공급 일시 감소' },
      { period: '2026.06', count: 1090, note: '완만한 감소세 유지' },
      { period: '2026.09', count: 980, note: '1천 세대 하회, 선별 소진' },
    ],
    supplyForecast: [
      { year: '2026년', households: 3200, appropriateDemand: 1800 },
      { year: '2027년', households: 2450, appropriateDemand: 1850 },
      { year: '2028년', households: 1650, appropriateDemand: 1900 },
    ],
    recentCompetitionSummary:
      '안성·평택 외곽 권역 최근 청약은 평균 0.8~2.1:1 수준으로 초기 청약 완판보다는 4억 원대 초중반 합리적 분양가와 금융 혜택 기반의 선착순 계약 소진 패턴을 보이고 있습니다.',
  },
  tab3Strategy: {
    sentiment: {
      positive: 38,
      neutral: 34,
      negative: 28,
    },
    keywords: [
      { text: '평택 직주근접', tone: 'positive' },
      { text: '서울세종고속도로', tone: 'positive' },
      { text: '스타필드 생활권', tone: 'positive' },
      { text: '미분양 우려', tone: 'negative' },
      { text: '평택 공급물량', tone: 'negative' },
      { text: '4억대 분양가', tone: 'neutral' },
      { text: '중도금 무이자', tone: 'neutral' },
      { text: '초품아 여부', tone: 'negative' },
    ],
    opportunities: [
      '평택 고덕·브레인시티 대비 7,000만~1억 원 낮은 대체 주거 수요 흡수 가능',
      '서울~세종 고속도로 개통 및 안성 동신 소부장 특화단지 장기 성장성',
      '2028년 이후 안성시 신규 입주 물량 급감에 따른 수급 정상화 전환점',
    ],
    risks: [
      '인접 평택시(브레인시티·화양지구) 대규모 공급 물량과 직접적인 수요 경쟁',
      '84㎡ 분양가 4.8억 원 초과 시 가격 저항선 발생 및 초기 미분양 장기화 우려',
      '철도역 비역세권 및 도보 통학권 학군·상권 미성숙으로 인한 실거주 불편 인식',
    ],
    strategy: {
      recommendedPriceBand:
        '전용 84㎡ 기준 4억 3,000만 ~ 4억 6,500만 원(3.3㎡당 1,280만 ~ 1,380만 원대) 책정 권장. 5억 원 근접 시 평택 신축 대비 가격 메리트 상실.',
      optimalTiming:
        '인접 평택 브레인시티·공도읍 기존 잔여 물량이 추가 소진되고 고속도로 연계 효과가 가시화되는 2027년 상반기 이후 분양 또는 선분양 후 중도금 유예 전략 유효.',
      productAndFinance:
        '계약금 5% 정액제(1차 1,000만 원) + 중도금 전액 무이자 + 발코니 확장 무상 옵션 패키지로 초기 자금 부담을 최소화하고, 셔틀버스 지원 및 커뮤니티 특화(캠핑·수변 뷰)로 가족 단위 실수요를 공략해야 합니다.',
    },
    unsoldDiscountStatus: '일부혜택',
    unsoldDiscountNote: '인근 공도·원곡 잔여물량 중심 계약금 5%·중도금 무이자 조건 적용 중',
    nearbyLivingComparison: '평택 브레인시티·고덕 신축 대비 대중교통 인프라는 열위하나, 분양가 약 15% 저렴하고 고속도로 IC 접근성 우수',
  },
  schoolCapacity: {
    status: '양호',
    note: '원곡초 배정 가능하며 대규모 개발 시 학교용지 협의 필요',
    secondarySchoolPremium: '안성·평택권 중·고교 통학권으로 학군 프리미엄은 보통 수준',
    academyAccessScore: 4,
  },
  sources: [
    {
      title: '국토교통부 주택통계 및 미분양 현황',
      url: 'https://www.molit.go.kr',
    },
    {
      title: '한국부동산원 청약홈 분양정보',
      url: 'https://www.applyhome.co.kr',
    },
    {
      title: '안성시청 도시개발 고시·공고',
      url: 'https://www.anseong.go.kr',
    },
  ],
  positiveInfraFactors: [
    {
      facilityName: '삼성전자 평택캠퍼스 (직주근접 배후)',
      category: '일자리·산단',
      distance: '약 8.5km (차량 15분)',
      bonusPoints: 4,
      reason: '국내 최대 반도체 캠퍼스 차량 15분대 출퇴근 입지로 실수요 배후 기반 우수 (+4점)',
    },
    {
      facilityName: '스타필드 안성 (대형 복합쇼핑몰)',
      category: '상업·쇼핑',
      distance: '약 4.8km (차량 10분)',
      bonusPoints: 3,
      reason: '경기 남부 핵심 대형 쇼핑·외식·문화 복합시설을 10분 내 이용 가능 (+3점)',
    },
    {
      facilityName: '서울~세종 고속도로 남안성·안성바우덕이IC',
      category: '교통(역·IC)',
      distance: '약 5.2km (차량 8분)',
      bonusPoints: 3,
      reason: '수도권 동남부 및 세종 방면 광역 도로망 직결 수혜 (+3점)',
    },
    {
      facilityName: '칠곡저수지 수변공원 · 카페거리',
      category: '문화·공원',
      distance: '약 1.1km (도보·차량 3분)',
      bonusPoints: 2,
      reason: '도심 인근 수변 산책로와 여가·문화 공간 인접으로 쾌적성 가점 (+2점)',
    },
  ],
  nimbyFactors: [
    {
      facilityName: '원곡 물류단지 (대형 화물차 통행)',
      category: '물류·공장',
      distance: '약 1.2km',
      deductionPoints: -2,
      reason: '인근 대형 물류단지 진출입 화물차 통행에 따른 소음·통학 안전 우려로 입지 점수 2점 감점',
    },
    {
      facilityName: '서안성 변전소·송전선로 권역',
      category: '변전소·송전탑',
      distance: '약 1.8km',
      deductionPoints: -1,
      reason: '외곽 일부 구간 송전탑 조망 간섭 가능성으로 1점 감점 (상세 지번 입력 시 정밀 거리 확인 가능)',
    },
  ],
  isCached: false,
  isSampleData: true,
};

/** 초기 시계열 히스토리 샘플 (안성시 원곡면) */
export const ANSEONG_WONGOK_HISTORY: HistoryPoint[] = [
  {
    date: '09/15',
    timestamp: Date.now() - 1000 * 60 * 60 * 24 * 60,
    totalScore: 61,
    locationInfra: 19,
    priceSupply: 17,
    policyDev: 14,
    sentimentMomentum: 11,
  },
  {
    date: '10/15',
    timestamp: Date.now() - 1000 * 60 * 60 * 24 * 30,
    totalScore: 63,
    locationInfra: 20,
    priceSupply: 17,
    policyDev: 15,
    sentimentMomentum: 11,
  },
  {
    date: '11/15',
    timestamp: Date.now() - 1000 * 60 * 60 * 24 * 15,
    totalScore: 65,
    locationInfra: 21,
    priceSupply: 18,
    policyDev: 14,
    sentimentMomentum: 12,
  },
  {
    date: '오늘',
    timestamp: Date.now(),
    totalScore: 66,
    locationInfra: 21,
    priceSupply: 18,
    policyDev: 15,
    sentimentMomentum: 12,
  },
];
