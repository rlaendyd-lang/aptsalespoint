/**
 * AI 부동산 분양성·입지 스코어링 웹 앱 핵심 데이터 타입 정의
 */

export type ScoreGrade = '최우수' | '양호' | '조건부' | '고위험';

/** 분석 대상 부동산 유형 (7종) */
import type { OnbidAuctionBenchmark } from '@/lib/onbidAuctionApi';

export type PropertyType =
  | 'apt_large'
  | 'apt_small'
  | 'villa'
  | 'house'
  | 'land'
  | 'factory_warehouse'
  | 'data_center'
  | 'officetel'
  | 'commercial';

/** 개인용 거래 방식: 분양·청약 / 기존 매물 매입 / 전월세 */
export type TransactionType = 'presale' | 'purchase' | 'rent';

/** 개인용 6대 부동산 대상 */
export type PersonalAssetType =
  | 'apt'
  | 'officetel'
  | 'villa'
  | 'commercial'
  | 'house'
  | 'land';

export interface CategoryScore {
  /** 항목별 획득 점수 */
  score: number;
  /** 항목별 기본 만점 (30 또는 20) */
  maxScore: number;
  /** AI 스코어링 근거 요약 */
  rationale: string;
  /** 핵심 포인트 리스트 */
  highlights: string[];
}

export interface AnnouncementItem {
  /** 발표/고시 일자 (예: 2026-10-15) */
  date: string;
  /** 출처 기관 (예: 국토교통부, 안성시청) */
  source: string;
  /** 공고/보도 제목 */
  title: string;
  /** 진행 상태 */
  status: '고시완료' | '추진중' | '검토중' | '착공' | '준공예정';
  /** 핵심 내용 요약 */
  summary: string;
  /** 분양성 영향도 */
  impact: '긍정' | '중립' | '부정';
}

export interface InfraItem {
  /** 인프라 분류 */
  category: '철도' | '도로' | '산단' | '생활·학군';
  /** 사업명 */
  name: string;
  /** 목표 일정 */
  timeline: string;
  /** 상세 설명 */
  description: string;
  /** 추진 진척률 (0~100) */
  progressPercent: number;
}

export interface NearbyComplex {
  /** 단지명 */
  name: string;
  /** 소재지 */
  location: string;
  /** 전용 84㎡ 분양가/시세 (만원 단위) */
  price84: number;
  /** 전용 59㎡ 분양가/시세 (만원 단위) */
  price59: number;
  /** 청약 경쟁률 또는 거래 동향 */
  competitionRate: string;
  /** 구분 (예: 신규분양, 기축매매, 분양예정) */
  status: string;
}

export interface UnsoldStat {
  /** 기준 시점 (예: 2026.06) */
  period: string;
  /** 미분양 세대수 */
  count: number;
  /** 비고 */
  note: string;
}

export interface SupplyForecastItem {
  /** 연도 (예: 2027년) */
  year: string;
  /** 입주 예정 세대수 */
  households: number;
  /** 지역 적정 수요 세대수 */
  appropriateDemand: number;
}

export interface KeywordTag {
  /** 키워드 텍스트 */
  text: string;
  /** 감성 톤 */
  tone: 'positive' | 'neutral' | 'negative';
}

export interface GroundingSource {
  /** 출처 제목 */
  title: string;
  /** 출처 URL */
  url: string;
}

/** 주변 기피시설 이격거리 및 감점 내역 */
export interface NimbyFactor {
  /** 기피시설 명칭 (예: 안성 공공하수처리시설, 원곡 물류단지) */
  facilityName: string;
  /** 시설 유형 (예: 하수처리장, 소각장, 변전소·송전탑, 물류·공장, 축사·묘지, 없음) */
  category: string;
  /** 대상지로부터 추정 이격 거리 (예: 약 850m, 약 1.4km) */
  distance: string;
  /** 입지 점수 감점 점수 (예: -2, -3, 0) */
  deductionPoints: number;
  /** 감점 또는 영향 설명 */
  reason: string;
}

/** 주변 상업·문화·교통·학군 등 가점 인프라 거리 및 점수 내역 */
export interface PositiveInfraFactor {
  /** 시설 명칭 (예: 스타필드 안성, 평택지제역, 칠곡저수지 수변공원) */
  facilityName: string;
  /** 시설 유형 (교통(역·IC), 상업·쇼핑, 문화·공원, 학군·교육, 의료·병원, 일자리·산단) */
  category: string;
  /** 대상지로부터 추정 거리 또는 소요시간 (예: 도보 400m, 차량 8분(3.5km)) */
  distance: string;
  /** 입지 점수 가점 점수 (양수 정수, 예: 3, 2, 1) */
  bonusPoints: number;
  /** 가점 사유 설명 */
  reason: string;
}

/** 행정구역 경계 밖 실질 경쟁 생활권/단지 비교 */
export interface CrossBorderCompetitor {
  /** 인접 경쟁 지역명 (예: 평택 브레인시티, 화성 동탄2) */
  regionName: string;
  /** 대표 비교 단지/지구명 */
  complexName: string;
  /** 전용 84㎡ 분양가/시세 (만원) */
  price84: number;
  /** 거리/접근성 메모 (예: 차량 12분 · 6.5km) */
  distanceNote: string;
  /** 가격·상품 경쟁력 비교 요약 */
  competitiveness: string;
}

/** 초·중·고 학군 수용 및 학원가 프리미엄 진단 */
export interface SchoolCapacityInfo {
  status: '양호' | '과밀·협의필요' | '신설추진';
  note: string;
  /** 중·고교 학군 프리미엄 요약 (특목고·자사고·학업성취도 등) */
  secondarySchoolPremium?: string;
  /** 학원가 접근성 점수 (0~10점) */
  academyAccessScore?: number;
  /** 입시·교과(국영수) 학원 밀집·수준 점수 (0~100점) */
  academicScore?: number;
  /** 예체능(음악·미술·체육·수영) & 영유아 특기적성 학원 점수 (0~100점) */
  artsSportsScore?: number;
  /** 코딩·로봇·AI·미래교육 인프라 점수 (0~100점) */
  aiCodingScore?: number;
  /** 실제 지역 대표 학원가·특화 상권 위치 */
  majorAcademyClusters?: string;
  /** 예체능·특기적성 학원이 어느 쪽에 모여 있는지 쉬운 1줄 설명 */
  artsSportsNote?: string;
  /** 향후 5~10년 교육정책(고교학점제·학령인구·AI교육) 변화 전망 */
  futureEduPolicyOutlook?: string;
  /** AI 발전·재택/유연근무·첨단산업 배후가 이 동네 주거 수요에 미치는 영향 */
  aiWorkLifeImpact?: string;
}

/** 시뮬레이터 사업 조건 설정 (분양가 상한제 · 세대수 · 브랜드) */
export interface ProjectOptionConfig {
  /** 분양가 상한제 적용 여부 (공공택지 등) */
  isPriceCapApplied: boolean;
  /** 예상 세대수 규모 */
  scaleTier: 'small' | 'medium' | 'large';
  /** 시공사 브랜드 등급 */
  brandTier: 'major' | 'standard';
}

export interface RegionAnalysisResult {
  /** 분석 대상 지역명 */
  region: string;
  /** 분석 대상 부동산 유형 */
  propertyType?: PropertyType;
  /** 선택적 상세 지번/도로명 주소 */
  lotAddress?: string;
  /** 분석 정밀도 ('lot': 지번 정밀, 'dong': 읍면동 광역) */
  precisionLevel?: 'lot' | 'dong';
  /** 채점 엔진 버전 (구버전 캐시·보관함 데이터 자동 재보정·무효화 판별용) */
  scoringVersion?: string;
  /** 분석 일시 (ISO 문자열) */
  analyzedAt: string;
  /** 지역 핵심 요약 한 줄 */
  summary: string;
  /** 4대 평가 항목 및 종합 점수 */
  scores: {
    /** 입지·인프라 (기본 30점) */
    locationInfra: CategoryScore;
    /** 가격 경쟁력·수급 (기본 30점) */
    priceSupply: CategoryScore;
    /** 정책·개발 환경 (기본 20점) */
    policyDev: CategoryScore;
    /** 시장 심리·모멘텀 (기본 20점) */
    sentimentMomentum: CategoryScore;
    /** 종합 점수 (100점 만점) */
    totalScore: number;
    /** 등급 */
    grade: ScoreGrade;
    /** 등급 상세 설명 */
    gradeDescription: string;
  };
  /** 분양가 시뮬레이터용 기준 시세 데이터 */
  priceBenchmark: {
    /** 인근 신축/분양 84㎡ 평균가 (만원) */
    nearbyNewAvg84: number;
    /** 인근 기축 84㎡ 실거래 평균가 (만원) */
    nearbyOldAvg84: number;
    /** 인근 59㎡ 평균가 (만원) */
    nearbyAvg59: number;
    /** 기본 권장/목표 분양가 84㎡ (만원) */
    defaultTargetPrice84: number;
    /** 가격 경쟁력 코멘트 */
    priceCompetitivenessNote: string;
  };
  /** 탭 1: 정부·지자체 공고 & 미래 인프라 */
  tab1Infra: {
    announcements: AnnouncementItem[];
    infraItems: InfraItem[];
  };
  /** 탭 2: 부동산 시장 데이터 & 수급 비교 */
  tab2Market: {
    nearbyComplexes: NearbyComplex[];
    unsoldStats: UnsoldStat[];
    supplyForecast: SupplyForecastItem[];
    recentCompetitionSummary: string;
  };
  /** 탭 3: 시장 심리 & 사업성 전략 제언 */
  tab3Strategy: {
    sentiment: {
      positive: number;
      neutral: number;
      negative: number;
    };
    keywords: KeywordTag[];
    opportunities: string[];
    risks: string[];
    strategy: {
      recommendedPriceBand: string;
      optimalTiming: string;
      productAndFinance: string;
    };
    /** 미분양 할인 분양(계약금 완화·중도금 무이자 등) 현황 */
    unsoldDiscountStatus?: '할인없음' | '일부혜택' | '적극할인';
    /** 미분양 할인 조건 상세 메모 */
    unsoldDiscountNote?: string;
    /** 주변 기축·신축 대비 실거주 환경 비교 */
    nearbyLivingComparison?: string;
  };
  /** Google Search 그라운딩 출처 목록 */
  sources?: GroundingSource[];
  /** 주변 기피시설 거리 및 감점 내역 */
  nimbyFactors?: NimbyFactor[];
  /** 주변 상업·문화·교통·학군 등 가점 인프라 거리 및 점수 내역 */
  positiveInfraFactors?: PositiveInfraFactor[];
  /** 5년 뒤 공시·인프라 완공 반영 예상 점수 및 근거 */
  forecast5Y?: {
    targetScore: number;
    catalyst: string;
  };
  /** 10년 뒤 장기 도시기본계획·국가철도망·배후수요 성숙 반영 예상 점수 및 근거 */
  forecast10Y?: {
    targetScore: number;
    catalyst: string;
  };
  /** 지난 10년간(2016~2026) 해당 지역 핵심 고시·보도자료·커뮤니티 변곡점 */
  historicalEvents10Y?: HistoricalEvent10Y[];
  /** 행정구역 경계 밖 실질 경쟁 생활권 비교 */
  crossBorderCompetitors?: CrossBorderCompetitor[];
  /** 초등학교 신설·배정 및 학군 수용 진단 */
  schoolCapacity?: SchoolCapacityInfo;
  /** 공공데이터 API 직접 조회 확정 수치 */
  officialData?: {
    lawdCd: string;
    dealYmd: string;
    aptTradeAvg84: number | null;
    aptTradeCount: number;
    /** 국토부 아파트 전세 실거래 84㎡ 환산 평균가 (만원) */
    aptJeonseAvg84?: number | null;
    /** 토지 실거래 평당 평균가 (만원, 읍면동·개발용지·절사평균 반영) */
    landAvgPerPyeongManwon?: number | null;
    /** 참고용 시군구 전체 토지 단순 평균 (임야·농지 포함, 만원) */
    landRawAvgPerPyeongManwon?: number | null;
    /** 토지 단가 필터링 기준 설명 */
    landFilterNote?: string | null;
    /** 실제 전세가율 (%) */
    jeonseRatioPercent?: number | null;
    /** 전년 동월 대비 거래량 증감률 (%) */
    tradeVolumeChangePercent?: number | null;
    /** 20년 이상 노후 아파트 거래 비율 (%) - 갈아타기 수요 지표 */
    aging20PlusRatioPercent?: number | null;
    sourceLabel: string;
    /** 과거 10년 연도별 국토부 실거래 84㎡ 환산 평균가 */
    yearlyTradeAvg84?: Array<{ year: number; avg84: number; count: number }>;
    /** 브이월드 공간정보 API 실측 용도지역, 공시지가, 규제지역 및 시설 직선거리 */
    vworldLandInfo?: {
      address: string;
      lat: number;
      lng: number;
      landUseZones: string[];
      regulatoryAlerts?: string[];
      officialLandPricePerSqm?: number | null;
      officialLandPricePerPyeongManwon?: number | null;
      /** 브이월드 연속지적도 실제 필지 경계 좌표 (미터 단위 상대 좌표) */
      parcelPolygonMeters?: Array<{ x: number; y: number }>;
      /** 다필지 합필 시 각 필지별 경계 좌표 배열 */
      parcelPolygonsMeters?: Array<Array<{ x: number; y: number }>>;
      /** 지적도 폴리곤 계산 면적 (㎡) */
      parcelAreaSqm?: number | null;
      nearbyMeasuredFacilities: Array<{
        name: string;
        category: '학교' | '교통' | '상업·생활' | '기피시설';
        distanceMeters: number;
        /** 지도 마커 및 버퍼 시각화용 실측 위·경도 */
        lat?: number;
        lng?: number;
        /** 지하화·옥내화·공원화 등 친환경 완화 시설 여부 */
        mitigated?: boolean;
      }>;
      /** 반경 약 10km 내 GIS 실측(기존 개통 + 개통 예정) 고속도로 IC·JC 핀 및 거리별 가중치 목록 */
      highwayICs?: Array<{
        name: string;
        lat: number;
        lng: number;
        distanceMeters: number;
        distanceTier?: '초근접' | '핵심접근권' | '유효생활권' | '원거리';
        weightScore?: number;
        status?: 'open' | 'planned';
        routeName?: string;
        expectedOpenYear?: string;
      }>;
      /** 국토부 도시계획시설·지구단위계획 고시 요약 */
      urbanPlanSummary?: {
        districtUnitPlanCount: number;
        unexecutedRoadCount: number;
        unexecutedSchoolPublicCount: number;
        unexecutedParkCount: number;
        highlights: string[];
      };
    };
    /** 공식 API 수치 기반 고정 채점 보정 메모 */
    deterministicNotes?: string[];
    /** 인구 순이동(유입/유출) 추이 */
    populationTrend?: {
      status: '유입' | '정체' | '유출';
      note: string;
    };
    /** 5대 미래가치 선행지표 실측 요약 (건축HUB·행안부·산단공·KOSIS) */
    futureIndicators?: {
      recentPermitCount?: number | null;
      recentPermitTotalAreaSqm?: number | null;
      populationStatNote?: string | null;
      populationChangePercent?: number | null;
      supplyPressureStatus?: '공급과잉경고' | '적정공급' | '공급공백수혜' | null;
      factoryRegistryNote?: string | null;
      unsoldHousingCount?: number | null;
      afterCompletionUnsoldCount?: number | null;
      unsoldIsSidoFallback?: boolean;
      unsoldHousingNote?: string | null;
      activeSources: string[];
    };
    /** 캠코 온비드 공매 감정평가·최저입찰가 실측 벤치마크 */
    onbidAuction?: OnbidAuctionBenchmark;
    /** 대법원 법원 경매 실시간 웹 리서치 요약 및 주요 진행·유찰 사건 */
    courtAuction?: CourtAuctionSummary;
    /** 대한민국 상위 국가계획(제5차 국토종합계획·제4차 수도권정비계획·국가철도망·국가산단·도심융합특구) 매핑 */
    nationalPlanContext?: {
      capitalZone: string;
      matchedPlans: string[];
      summaryNotes: string[];
    };
  };
  /** 서버 캐시 응답 여부 */
  isCached?: boolean;
  /** 초기 탑재 샘플 데이터 여부 */
  isSampleData?: boolean;
  /** 유망 후보지 추천에서 넘어온 자동 합필 모드 여부 */
  isRecommendedAutoAssemble?: boolean;
}

export interface CourtAuctionItem {
  /** 사건번호 (예: 2025타경12345) */
  caseNumber: string;
  /** 물건 종류 (예: 아파트, 토지, 공장, 근린상가) */
  propertyCategory: string;
  /** 소재지 및 물건명 */
  address: string;
  /** 감정평가액 (만원) */
  appraisalManwon: number;
  /** 최저입찰가 (만원) */
  minBidManwon: number;
  /** 감정가 대비 최저가율 (%) */
  minBidRatePercent: number;
  /** 유찰 횟수 */
  failedCount: number;
  /** 진행 상태 (예: 매각기일 예정, 유찰 2회, 최근 낙찰) */
  auctionStatus: string;
  /** 특이사항 (임차인 대항력, 지분, 맹지 주의 등) */
  note?: string;
  /** 선순위 추정 인수금액 (만원) */
  assumedRightsAmountManwon?: number;
  /** 특수권리 플래그 (유치권, 법정지상권, 선순위임차인, 지분경매 등) */
  specialRightsFlags?: string[];
  /** 명도기간·인수채권 보정 실질부담률 (감정가 대비 %) */
  effectiveCostRatePercent?: number;
}

export interface CourtAuctionSummary {
  /** 최근 해당 시군구 평균 낙찰가율 (%) */
  avgWinningRatePercent?: number | null;
  /** 법원 경매 시장 분위기 요약 */
  recentCasesNote: string;
  /** 주요 진행·유찰·낙찰 사건 목록 */
  items: CourtAuctionItem[];
}

/** 시계열 점수 히스토리 포인트 */
export interface HistoryPoint {
  /** 표시용 날짜/시간 */
  date: string;
  /** 타임스탬프 (ms) */
  timestamp: number;
  /** 종합 점수 */
  totalScore: number;
  /** 입지·인프라 점수 */
  locationInfra: number;
  /** 가격 경쟁력·수급 점수 */
  priceSupply: number;
  /** 정책·개발 환경 점수 */
  policyDev: number;
  /** 시장 심리·모멘텀 점수 */
  sentimentMomentum: number;
}

/** 시뮬레이터 가중치 설정 (합계 100) */
export interface WeightConfig {
  locationInfra: number;
  priceSupply: number;
  policyDev: number;
  sentimentMomentum: number;
}

/** 과거 분양 사례 백테스팅 시계열 포인트 */
export interface BacktestTimelinePoint {
  /** 시점 라벨 (예: '분양 3년 전', '분양 2년 전', '분양 1년 전', '6개월 전', '최종 분양') */
  stage: string;
  /** 종합 점수 (100점 만점) */
  totalScore: number;
  /** 입지·인프라 (30) */
  locationInfra: number;
  /** 가격·수급 (30) */
  priceSupply: number;
  /** 정책·개발 (20) */
  policyDev: number;
  /** 심리·모멘텀 (20) */
  sentimentMomentum: number;
  /** 해당 시점 핵심 이벤트 유형 */
  eventType: '기준점' | '국가공시' | '보도자료' | '커뮤니티' | '공급·시황';
  /** 시점별 변동 원인 설명 */
  eventDescription: string;
}

/** 과거 분양 사례 백테스팅 케이스 */
export interface BacktestCase {
  id: string;
  /** 유형 태그 */
  categoryBadge: string;
  /** 유형 구분 */
  categoryType: 'success' | 'turnaround' | 'fail' | 'conditional';
  /** 대표 지역/권역 */
  regionName: string;
  /** 대표 비교 단지/지구 설명 */
  projectLabel: string;
  /** 분양 당시 최종 점수 */
  finalScore: number;
  /** 분양 당시 등급 */
  finalGrade: ScoreGrade;
  /** 실제 청약 경쟁률 및 분양 결과 */
  actualOutcome: string;
  /** 핵심 시사점 */
  keyTakeaway: string;
  /** 3년 전 ~ 최종 분양 시계열 데이터 */
  timeline: BacktestTimelinePoint[];
}

/** 스코어링 루브릭 항목 */
export interface ScoringRubricItem {
  category: string;
  maxScore: number;
  weightPercent: number;
  coreQuestion: string;
  plusFactors: string[];
  minusFactors: string[];
}

/** 지난 10년(2016~2026) 지역 핵심 고시·보도자료·커뮤니티 변곡점 */
export interface HistoricalEvent10Y {
  /** 발생 연도 (2016 ~ 2026) */
  year: number;
  /** 이벤트 구분 */
  eventType: '고시·공고' | '보도자료' | '커뮤니티' | '인프라';
  /** 핵심 내용 요약 */
  title: string;
  /** 당시 분양성 점수에 미친 영향 (-5 ~ +5점) */
  scoreImpact: number;
}

/** 10년 전 ~ 현재 ~ 미래 10년 6개월 단위 시계열 포인트 */
export interface HalfYearTrajectoryPoint {
  /** 시점 라벨 (예: '-10년', '-5년', ..., '현재', '+5년', '+10년') */
  label: string;
  /** 현재 기준 개월 오프셋 (-120 ~ +120) */
  monthOffset: number;
  /** 해당 시점 연월 (예: '2021.12', '2026.12', '2028.12') */
  yearMonth: string;
  /** 과거/현재/미래 구분 */
  phase: 'past' | 'current' | 'forecast';
  /** 종합 점수 (100점 만점) */
  totalScore: number;
  /** 입지·인프라 (30) */
  locationInfra: number;
  /** 가격·수급 (30) */
  priceSupply: number;
  /** 정책·개발 (20) */
  policyDev: number;
  /** 심리·모멘텀 (20) */
  sentimentMomentum: number;
  /** 주요 변동 이벤트 (공시/보도/인프라/수급) */
  catalyst: string;
  /** 변동 요인 구분 태그 (예: 인프라 준공, 입주물량 해소, 청약홈 실데이터) */
  milestoneTag?: string;
  /** 근거 출처 도메인/제목 */
  sourceTitle?: string;
  /** 근거 출처 URL */
  sourceUrl?: string;
}

/** 1,000+ 단지 백테스팅 단건 레코드 */
export interface BacktestComplexRecord {
  id: string;
  name: string;
  region: string;
  pattern: '흥행완판' | '정책반전' | '선별소진' | '공급과잉미달';
  /** 분양 5년 전 점수 */
  scoreMinus5Y: number;
  /** 분양 3년 전 점수 */
  scoreMinus3Y: number;
  /** 분양 1년 전 점수 */
  scoreMinus1Y: number;
  /** 최종 분양 시점 점수 */
  finalScore: number;
  /** 실제 청약 경쟁률 */
  competitionRate: number;
  /** 실제 6개월 내 완판 여부 */
  isSoldOut: boolean;
  /** 5년 내 최대 점수 상승 촉매 */
  mainCatalyst: string;
  /** 5년 전~분양 시점 6개월 단위(11포인트) 궤적 */
  trajectory: Array<{ stage: string; score: number }>;
}

/** 1,000+ 단지 백테스팅 집계 통계 */
export interface BacktestAggregateStats {
  totalCount: number;
  dataSourceMode: 'benchmark_cohort' | 'public_api';
  correlationR: number;
  rocAuc: number;
  overallAccuracy: number;
  gradeBuckets: Array<{
    gradeLabel: string;
    scoreRange: string;
    sampleCount: number;
    soldOutCount: number;
    soldOutRate: number;
    avgCompetitionRate: number;
  }>;
  avgFiveYearTrajectory: Array<{
    stage: string;
    soldOutAvg: number;
    turnaroundAvg: number;
    unsoldAvg: number;
  }>;
  sentimentImpactStats?: Array<{
    label: string;
    sampleCount: number;
    soldOutRate: number;
    avgCompetitionRate: number;
  }>;
  sampleRecords: BacktestComplexRecord[];
}

/** 즐겨찾기 일일 스코어링 스냅샷 */
export interface DailySnapshot {
  /** YYYY-MM-DD */
  dateKey: string;
  timestamp: number;
  region: string;
  totalScore: number;
  locationInfra: number;
  priceSupply: number;
  policyDev: number;
  sentimentMomentum: number;
  grade: ScoreGrade;
  note: string;
  /** 해당 시점 점수 변동 주요 원인 요약 */
  reasons?: string[];
}

export type ReportPeriod = 'monthly' | 'quarterly' | 'semiannual' | 'annual';

/** 기간별 모니터링 보고서 */
export interface MonitoringReport {
  region: string;
  period: ReportPeriod;
  periodLabel: string;
  generatedAt: string;
  snapshotCount: number;
  startScore: number;
  endScore: number;
  scoreDelta: number;
  avgScore: number;
  minScore: number;
  maxScore: number;
  currentGrade: ScoreGrade;
  executiveSummary: string;
  keyChanges: string[];
  /** 항목별 상승/하락 구체적 원인 분석 */
  detailedDrivers: Array<{
    category: string;
    deltaText: string;
    reason: string;
  }>;
  /** 기간 내 주요 변화 이벤트 로그 */
  timelineEvents: Array<{
    date: string;
    score: number;
    description: string;
  }>;
  /** 가점 인프라 및 기피시설 요약 */
  infraAndNimbySummary: string[];
  opportunities: string[];
  risks: string[];
  actionRecommendation: string;
  markdownContent: string;
}

/** 추천 후보지 인근 부동산·마을·행정기관 연락처 */
export interface LocalContactInfo {
  role: string;
  name: string;
  phone?: string;
  addressHint?: string;
}

/** 미개발 유망 후보지 추천 항목 */
export interface RecommendedSite {
  region: string;
  sampleAreaHint: string;
  /** 토지이음 조회용 구역 중심 대표 지번 (예: 칠곡리 285) */
  representativeLot?: string;
  /** 시골(읍·면·리) 지역 여부 */
  isRuralArea?: boolean;
  /** 인근 부동산 및 마을(이장·면사무소) 연락처 목록 */
  localContacts?: LocalContactInfo[];
  /** 현재 시점 엄격 루브릭 기준 점수 (예: 55) */
  currentScore: number;
  /** 5년 뒤 정부 공시·인프라 반영 예상 점수 (예: 83) */
  futureScore5Y: number;
  /** 10년 뒤 장기 도시계획·배후수요 성숙 반영 예상 점수 (예: 88) */
  futureScore10Y?: number;
  /** 현재 점수가 낮지만 5년 뒤 80점+로 오르는 핵심 근거 */
  scoreJumpReason: string;
  recommendedPrice84: string;
  catalystSummary: string;
  supplyGapReason: string;
  landCheckTip: string;
  /** 기개발·타인 개발예정·법령 개발불가 제외 검증 결과 */
  developabilityCheck?: string;
}
