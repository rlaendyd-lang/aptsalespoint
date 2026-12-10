/**
 * 신뢰도·데이터 출처·점수 산출 파이프라인 중앙 레지스트리
 * ---------------------------------------------------------------------------
 * [자동 반영 규칙]
 * 앞으로 데이터 연동이나 점수 산출 알고리즘(신뢰도 보강)이 업데이트될 때마다
 * 아래 DATA_SOURCES_PIPELINE 또는 RELIABILITY_UPDATE_LOG 배열 맨 위에
 * 새 항목을 추가하면 ReliabilityModal UI에 자동으로 반영·표시됩니다.
 */

export interface DataSourcePipelineItem {
  id: string;
  title: string;
  sourceOrg: string;
  syncCycle: string;
  weightRole: string;
  description: string;
  reliabilityLevel: '공식 확정치' | '실시간 검색' | '계량 보정';
}

export interface ReliabilityUpdateEntry {
  date: string;
  version: string;
  title: string;
  impactBadge: string;
  items: string[];
}

export const CURRENT_RELIABILITY_OVERVIEW = {
  headline: '공공 실거래가 API + 청약홈 13,728건 이력 + 실시간 정책·고시 검색 결합 모델',
  accuracySummary:
    '단순 AI 감이 아니라 국토부 실거래가 API 확정 수치, 청약홈 과거 분양·완판 이력, 현행 대출·부동산 정책, 반경 2km 기피/가점 인프라, 타 시·군 경쟁 단지 가격을 교차 검증해 100점 만점 점수를 산출합니다.',
  transparentNote:
    '과거 청약홈 통계와 국토부 실거래가는 확정 수치를 사용하며, 향후 2~5년 미래 점수는 확정된 인프라 착공·준공 연도와 연도별 입주 물량 비율을 반영하되 실제 공고/기사 출처 링크를 함께 제공해 직접 검증할 수 있습니다.',
};

export const DATA_SOURCES_PIPELINE: DataSourcePipelineItem[] = [
  {
    id: 'molit-trade-api',
    title: '1. 전국 250+ 시군구 국토부 실거래가 & 과거 10년 연도별 추이 API',
    sourceOrg: '국토교통부 · 공공데이터포털',
    syncCycle: '조회 시 최근 확정월 + 과거 10년(2016~2026) 동월 병렬 호출',
    weightRole: '가격·수급(30점) 및 과거 10년 사이클 실데이터 고정',
    description:
      '전국 250여 개 시군구 법정동 코드를 통해 최근 매매·전세 실거래가와 과거 10년 연도별 실거래 변동률을 직접 조회해 점수 궤적에 반영합니다.',
    reliabilityLevel: '공식 확정치',
  },
  {
    id: 'applyhome-history',
    title: '2. 청약홈 과거 분양·완판 속도 이력 (2020~2026)',
    sourceOrg: '한국부동산원 청약홈',
    syncCycle: '매일 새벽 자동 갱신 + 누적 DB',
    weightRole: '가격·수급 및 시장심리 실데이터 보정',
    description:
      '전국 시·군·구별 1순위 마감률, 평균 청약 경쟁률, 초기 완판 속도를 점수에 합산해 지역별 실제 청약 체력을 반영합니다.',
    reliabilityLevel: '공식 확정치',
  },
  {
    id: 'google-grounding',
    title: '3. 실시간 국토부·지자체 고시/공고 및 보도자료·여론',
    sourceOrg: 'Gemini + Google Search 그라운딩',
    syncCycle: '조회 시 4단계 실시간 검색',
    weightRole: '정책·개발(20점) + 심리(20점) + 5년 예측',
    description:
      '도시개발구역 고시, 국가산단·GTX/철도·고속도로 착공 보도자료, 최근 3개월 커뮤니티 반응을 검색해 출처 URL과 함께 반영합니다.',
    reliabilityLevel: '실시간 검색',
  },
  {
    id: 'cross-border-school',
    title: '4. 경계 밖 실질 경쟁 생활권 & 초등학교 수용 진단',
    sourceOrg: '반경 5~10km 타 시·군 단지 + 학군 여건',
    syncCycle: '조회 시 동시 교차 분석',
    weightRole: '입지(30점) · 가격(30점) 실전 오차 제거',
    description:
      '행정구역이 달라도 수요자가 실제 비교하는 인접 신도시(예: 안성 원곡↔평택 브레인시티) 가격과 초품아 신설/과밀 여부를 반영합니다.',
    reliabilityLevel: '실시간 검색',
  },
  {
    id: 'nimby-infra-distance',
    title: '5. 브이월드(V-World) 지번 GPS 좌표·용도지역 & 시설 직선거리 실측',
    sourceOrg: '국토교통부 브이월드 공간정보 Open API',
    syncCycle: '조회 시 지오코더 + 2D데이터 + 검색 API 실시간 호출',
    weightRole: '입지·인프라(30점) 용도지역·기피/가점 거리 실측 반영',
    description:
      '입력한 주소/지번을 GPS 위경도로 변환해 실제 용도지역(주거·녹지·관리지역)을 확인하고, 반경 내 학교·역·기피시설 직선거리(m)를 직접 계산합니다.',
    reliabilityLevel: '공식 확정치',
  },
  {
    id: 'future-milestone-supply',
    title: '6. 연도별 입주 물량·인프라 준공 연동 10년 미래 예측 & 토지 역산',
    sourceOrg: '향후 3년 입주물량 + 5년·10년 도시계획/토지이음',
    syncCycle: '6개월 단위 20년(-10년~+10년) 궤적 실시간 계산',
    weightRole: '미래 5~10년 점수 + 분상제/세대수/기부채납·이자 보정',
    description:
      '입주 물량 과잉(적정 수요 1.25배↑) 구간은 보수적으로, 물량 해소·인프라 준공 연도와 10년 장기 도시계획은 탄력적으로 반영합니다.',
    reliabilityLevel: '계량 보정',
  },
];

export const RELIABILITY_UPDATE_LOG: ReliabilityUpdateEntry[] = [
  {
    date: '2026-12-10',
    version: 'v3.1',
    title: '10년 부동산 정책 연표 & 지역별 10년 고시·보도·커뮤니티 변곡점 통합',
    impactBadge: '10년 풀데이터 완성',
    items: [
      '2016~2026년 대한민국 연도별 부동산 정책(11·3/8·2/9·13/12·16/6·17/1·3/DSR) 과거 점수 직접 가감',
      '지역별 지난 10년(2016~2026) 실제 고시·보도자료·커뮤니티 변곡점(historicalEvents10Y) 검색·반영',
    ],
  },
  {
    date: '2026-12-10',
    version: 'v3.0',
    title: '과거 10년 실거래 사이클 & 미래 10년 장기 예측 전면 개편',
    impactBadge: '20년 장기 체계',
    items: [
      '국토부 실거래가 API 조회 범위를 5년에서 과거 10년(2016~2026년 전체 사이클)으로 확대',
      '시계열 타임머신 및 백테스팅 궤적을 -10년 ~ 현재 ~ +10년(총 20년 궤적)으로 개편',
      '정밀 분석 및 유망 후보지 추천에 5년 뒤(2031년) + 10년 뒤(2036년) 장기 예측 점수 동시 산출',
    ],
  },
  {
    date: '2026-12-09',
    version: 'v2.9',
    title: '거래량 모멘텀·노후 갈아타기 수요·공시지가·무순위 필터링 추가',
    impactBadge: '프로 리서치급 완성',
    items: [
      '국토부 실거래 전년 동월 대비 거래량 증감률(%) 선행 모멘텀 가감점 적용',
      '준공 20년 이상 노후 아파트 거래 비율(%) 기반 지역 내 갈아타기 교체 수요 채점',
      '브이월드 개별공시지가(평당·㎡당) 직접 조회 및 표시',
      '청약홈 무순위(줍줍) 잔여세대 공고 빈도 집계로 허수 청약 필터링 보정',
      '지역 실거래 시세 대비 목표 분양가 구매력 부담률(고금리·DSR 감안) 반영',
    ],
  },
  {
    date: '2026-12-09',
    version: 'v2.8',
    title: '전세가율·규제구역·고정 수치 수학 채점 & 인구 추이 통합',
    impactBadge: '점수 일관성 극대화',
    items: [
      '국토부 아파트 전월세 실거래가 API 연동으로 실제 전세가율(%) 산출 및 하방 지지력 채점',
      '브이월드 2D데이터로 개발제한구역·상수원·군사보호구역 인허가 규제 리스크 자동 검출',
      '공식 API 확정 수치(전세가율·실측거리·규제·인구 순이동)는 AI가 아닌 고정 수학 공식으로 직접 채점',
      '시·군·구별 3040 인구 순이동(유입/정체/유출) 반영 및 Supabase 누적 사후 추적 카운트 연동',
    ],
  },
  {
    date: '2026-12-09',
    version: 'v2.7',
    title: 'Supabase 영구 DB 저장소 어댑터 연동',
    impactBadge: '데이터 영구 보존',
    items: [
      '지역별 분석 결과·시계열 히스토리 영구 저장소(region_analysis_cache) 연동',
      '매일 새벽 3시 청약홈 증분 수집 통계(live_backtest_snapshots) 재배포 후에도 영구 유지',
    ],
  },
  {
    date: '2026-12-09',
    version: 'v2.6',
    title: '국토부 브이월드(V-World) 공간정보 API 직접 연동',
    impactBadge: '지번 실측 연동',
    items: [
      '지오코더 API를 통해 입력 주소·지번의 정확한 GPS 위·경도 좌표 자동 변환',
      '2D데이터 API(LT_C_UQ111)로 해당 필지/중심지의 실제 용도지역 직접 조회',
      '검색 API + Haversine 공식으로 주변 학교·역·마트·기피시설 실제 직선거리(m) 실측 반영',
    ],
  },
  {
    date: '2026-12-09',
    version: 'v2.5',
    title: '전국 250+ 시군구 실거래가 전면 확대 & 과거 5년 실데이터 연동',
    impactBadge: '전국 실거래 고정',
    items: [
      '대한민국 17개 시·도 250여 개 전체 시·군·구 법정동 코드(LAWD_CD) 매핑 완료',
      '과거 5년 시계열(-5년~-1년)에 국토부 연도별 실거래가 변동률 직접 반영',
      '유망 개발 후보지 추천 목록의 현재 점수도 청약홈 과거 이력 및 국토부 실거래가로 실데이터 보정',
    ],
  },
  {
    date: '2026-12-09',
    version: 'v2.4',
    title: '국토부 실거래가 API 직접 연동 & 5대 실전 리스크 보강',
    impactBadge: '정확도 대폭 향상',
    items: [
      '국토교통부 아파트 매매 실거래가 Open API 직접 연결로 84㎡ 환산 확정 시세 반영',
      '행정구역 경계를 넘는 반경 5~10km 실질 경쟁 생활권(타 시·군 신도시) 비교 추가',
      '초등학교 배정·과밀 학급·신설 추진 수용 여부 진단 추가',
      '시뮬레이터에 분양가 상한제(+4점)·세대수 규모(±4점)·1군 브랜드(+3점) 조건 추가',
      '토지 매입 계산기에 도로·공원 기부채납(15~25%) 및 인허가 기간 금융이자 차감 반영',
    ],
  },
  {
    date: '2026-12-09',
    version: 'v2.3',
    title: '미래 예측 시계열 연도별 인프라·입주물량·출처 링크 연동',
    impactBadge: '예측 투명성 강화',
    items: [
      '추천 후보지 5년 예측 점수와 상세 화면 미래 예측 궤적(+5년) 일치화',
      '연도별 인프라 개통·준공 일정과 입주 물량 과잉/해소 비율에 따른 가중치 차등 반영',
      '과거·미래 시점별 실제 Google 검색 원문 출처(URL) 클릭 검증 버튼 추가',
    ],
  },
  {
    date: '2026-12-08',
    version: 'v2.2',
    title: '청약홈 과거 실데이터 합산 & 기피·가점 인프라 거리 수치화',
    impactBadge: '현장성 강화',
    items: [
      '2020~2026년 시·군·구 청약홈 1순위 마감률·완판 속도 실데이터 점수 합산',
      '반경 2km 기피시설 감점 내역 및 상업·문화·학군·교통 가점 거리 명시',
      '매일 새벽 권역별 청약홈 최신 통계 자동 수집 및 동적 보정치(-2~+2점) 적용',
    ],
  },
];
