import {
  PersonalAssetType,
  PropertyType,
  TransactionType,
} from '@/types/analysis';

export interface PropertyTypeMeta {
  id: PropertyType;
  label: string;
  shortLabel: string;
  priceUnitLabel: string;
  recommendedPriceTitle: string;
  recommendedPriceExample: string;
  description: string;
  rubricPrompt: string;
}

export const PROPERTY_TYPES: PropertyTypeMeta[] = [
  {
    id: 'apt_large',
    label: '대단지 아파트 (500세대+)',
    shortLabel: '대단지 아파트',
    priceUnitLabel: '전용 84㎡ 기준',
    recommendedPriceTitle: '권장 분양가(84㎡)',
    recommendedPriceExample: '4억 3,000만~4억 6,000만 원',
    description: '분양성·청약 경쟁률·학군·광역교통·대규모 입주물량 중심',
    rubricPrompt: `[대상 유형: 대단지 아파트 (500세대 이상)]
- 입지·인프라(30점): 광역교통망, 초품아/학군, 직주근접, 대규모 상권, 기피시설 이격거리.
- 가격·수급(30점): 인근 비교 단지 84㎡ 분양가·실거래가 마진, 미분양, 향후 3년 입주물량.
- 정책·개발(20점): 분상제/전매제한, 국가산단·철도 고시, 초등학교 신설 수용 여부.
- 심리·모멘텀(20점): 청약 경쟁률, 보도자료·커뮤니티 여론, 거래량 추이.`,
  },
  {
    id: 'apt_small',
    label: '500세대 미만 아파트',
    shortLabel: '500세대 미만',
    priceUnitLabel: '전용 84㎡ 기준',
    recommendedPriceTitle: '권장 분양가(84㎡)',
    recommendedPriceExample: '3억 8,000만~4억 2,000만 원',
    description: '초근접 역·상권 의존도·거래 회전율(환금성)·주차여건 중심',
    rubricPrompt: `[대상 유형: 500세대 미만 소규모·나홀로 아파트]
- 입지·인프라(30점): 자체 상권이 없으므로 도보 500m 이내 지하철역·마트·초등학교 초근접성을 최우선 채점.
- 가격·수급(30점): 거래 회전율(환금성), 인근 대단지 대비 가격 할인폭(최소 10~15% 저렴해야 경쟁력), 세대당 주차대수 여건.
- 정책·개발(20점): 소규모 정비·생활SOC·역세권 개발 수혜.
- 심리·모멘텀(20점): 실거래 건수 유지 여부 및 실수요 가성비 여론.`,
  },
  {
    id: 'villa',
    label: '빌라 (다세대·연립)',
    shortLabel: '빌라·다세대',
    priceUnitLabel: '전용 59㎡(환산) 기준',
    recommendedPriceTitle: '권장 분양가(59㎡)',
    recommendedPriceExample: '2억 4,000만~3억 1,000만 원',
    description: '전세가율(HUG 126% 보증한도)·역세권·재개발/모아타운 노후도 중심',
    rubricPrompt: `[대상 유형: 빌라 (다세대·연립주택)]
- 입지·인프라(30점): 도보 500m 역세권·버스 접근성, 주차 가능 환경, 생활편의.
- 가격·수급(30점): 연립·다세대 실거래가 대비 분양/매수가, HUG 전세보증보험 가입 한도(공시가 126%) 충족 여부 및 역전세(깡통전세) 위험 엄격 감점.
- 정책·개발(20점): 모아타운·신속통합기획·재개발 구역 지정 및 노후도 요건 충족 여부(입주권 기대감).
- 심리·모멘텀(20점): 빌라 기피/선호 여론, 월세·임차 수요 및 정비사업 추진 속도.`,
  },
  {
    id: 'house',
    label: '단독·다가구주택',
    shortLabel: '단독·다가구',
    priceUnitLabel: '대지·연면적 기준',
    recommendedPriceTitle: '권장 매각가(대지·주택)',
    recommendedPriceExample: '5억 5,000만~7억 5,000만 원',
    description: '대지 지분 가치·월세 임대수익률·도로 접도 및 증축 여력 중심',
    rubricPrompt: `[대상 유형: 단독·다가구주택]
- 입지·인프라(30점): 대학가·산단·역세권 직주근접(월세 임차 수요), 4m 이상 도로 접도 및 주차 여건.
- 가격·수급(30점): 건물 감가보다 토지(대지 지분) 가치 대비 매수가 적정성, 예상 임대수익률(연 4~6%+ 여부).
- 정책·개발(20점): 용도지역(제1·2종일반주거 등) 건폐율·용적률 활용 여력, 규제지역/지구단위계획 제한 여부.
- 심리·모멘텀(20점): 다가구 원룸/투룸 임차 수요 및 상권·주거환경 개선 보도.`,
  },
  {
    id: 'land',
    label: '소규모 토지 (나대지·전·답·임야)',
    shortLabel: '소규모 토지',
    priceUnitLabel: '평당가 기준',
    recommendedPriceTitle: '권장 토지 매입가(평당)',
    recommendedPriceExample: '평당 250만~380만 원',
    description: '용도지역·개발행위허가·도로 접도(맹지 여부)·공시지가 대비 가격 중심',
    rubricPrompt: `[대상 유형: 소규모 토지 (나대지·전·답·임야·상가주택 부지)]
- 입지·인프라(30점): 4m 이상 도로 접도(맹지 여부), 상하수도·전기 인입 용이성, 인근 생활권·IC 접근성.
- 가격·수급(30점): 국토부 토지 실거래 평당가 및 개별공시지가 대비 매입가 적정성, 지목(대지 vs 농지·임야 전용비용).
- 정책·개발(20점): 브이월드 용도지역(계획관리·주거지역 우대, 농림·보전관리·그린벨트·상수원·군사보호 엄격 감점) 및 개발행위허가 가능성.
- 심리·모멘텀(20점): 인근 개발 고시·산단/도로 개통에 따른 지가 상승 기대감 및 토지 거래량.`,
  },
  {
    id: 'factory_warehouse',
    label: '공장·지산·물류 부지',
    shortLabel: '공장·지산·물류',
    priceUnitLabel: '부지 평당가 기준',
    recommendedPriceTitle: '권장 부지 매입가(평당)',
    recommendedPriceExample: '평당 380만~650만 원',
    description: 'IC·화물동선 vs 지산 역세권·공실률(마피), 저온 NPL vs 상온 물류 디커플링',
    rubricPrompt: `[대상 유형: 공장·지식산업센터·물류창고 부지 (섹터 디커플링 엄격 반영)]
- 입지·인프라(30점): 물류는 고속도로 IC·12m 이상 트레일러 도로 접근성, 지식산업센터는 역세권·앵커 산단 배후수요, 공통으로 주거지 민원 이격 평가.
- 가격·수급(30점): 국토부 부지 실거래 평당가·공시지가 대비 매입가 적정성, 특히 수도권·지방 지식산업센터 마이너스피(미분양 30~40%) 및 저온 물류센터 NPL 적체 vs A급 상온 물류 공급절벽을 반드시 구분해 감점·가점 반영.
- 정책·개발(20점): 브이월드 용도지역(준공업·일반공업·계획관리 최우대, 주거·보전·농림·그린벨트 감점) 및 2027년 비주거 PF 자기자본비율 20% 규제 리스크.
- 심리·모멘텀(20점): 인근 첨단·일반산단 실입주 기업 수요, 고속도로/물류단지 고시 및 경매·공매 낙찰 추이.`,
  },
  {
    id: 'data_center',
    label: '데이터센터·AI 인프라 부지',
    shortLabel: '데이터센터·AI',
    priceUnitLabel: '부지 평당가 기준',
    recommendedPriceTitle: '권장 부지·개발가(평당)',
    recommendedPriceExample: '평당 1,950만~2,500만 원',
    description: '확정 수전용량(MW)·변전소·앵커 테넌트·PF 조달구조·주거/학교 민원 이격',
    rubricPrompt: `[대상 유형: 데이터센터 및 AI 연산·인프라 시설 부지 (엄격 법령·전력·PF 검증)]
- 입지·인프라(30점): 변전소·초고압 송전망(154kV/345kV) 인접성 및 확정 수전용량(MW) 확보 여부, 분산에너지 특별법 전력계통영향평가 통과 가능성, 광케이블 백본·공업용수, 주거·학교 민원 이격.
- 가격·수급(30점): 국토부 부지 실거래 평당가 적정성, AI·클라우드 앵커 테넌트 선임차(코로케이션) 수요 및 선순위·중후순위 PF 조달 금리 민감도.
- 정책·개발(20점): 국토계획법·건축법상 데이터센터(방송통신시설) 설치가 법적으로 허용되는 용도지역(공업·준공업·도시첨단산단·상업·허용 계획관리) 여부 엄격 검증. 주거·보전·농림·그린벨트·상수원·군사보호구역은 즉시 대폭 감점.
- 심리·모멘텀(20점): 지자체 AI/데이터센터 유치 인센티브 vs 지역 전자파·소음 반대 민원 리스크.`,
  },
  {
    id: 'officetel',
    label: '오피스텔 (주거·업무복합)',
    shortLabel: '오피스텔',
    priceUnitLabel: '전용 25~59㎡ 기준',
    recommendedPriceTitle: '권장 분양가(전용 29~40㎡)',
    recommendedPriceExample: '2억 2,000만~2억 8,000만 원',
    description: '역세권·직주근접 임차수요·월세 수익률·전세가율·주차여건 중심',
    rubricPrompt: `[대상 유형: 오피스텔 (주거형·수익형 복합)]
- 입지·인프라(30점): 도보 500m 이내 지하철역·오피스 업무지구·대학가 배후 임차수요, 편의시설 초근접성.
- 가격·수급(30점): 국토부 오피스텔 실거래가 및 전월세 수익률(연 4.5~6%+ 여부), 전세가율(80% 이상 위험), 인근 오피스텔·도시형생활주택 공급 과잉 여부.
- 정책·개발(20점): 준주거·상업지역 용적률 활용 및 발코니·바닥난방 완화·주택수 제외 등 세제/건축 규제 변화.
- 심리·모멘텀(20점): 1~2인 가구 임차 회전율, 오피스텔 매매·임대 거래량 및 주변 업무/산단 개발 호재.`,
  },
  {
    id: 'commercial',
    label: '상가·근린상업시설',
    shortLabel: '상가·근린상업',
    priceUnitLabel: '연면적 평당가 기준',
    recommendedPriceTitle: '권장 분양·매각가(평당)',
    recommendedPriceExample: '평당 1,400만~2,200만 원',
    description: '유동인구·배후세대(항아리상권)·상업/준주거 용도·공실률 중심',
    rubricPrompt: `[대상 유형: 상가 및 근린생활시설]
- 입지·인프라(30점): 역세권·메인 도로변 가시성 및 코너 접근성, 배후 아파트 세대수(항아리 상권 3,000~5,000세대+ 여부), 유동인구 집객력.
- 가격·수급(30점): 국토부 상업·업무용 부동산 실거래 평당가, 1층·상층부 임대료 대비 수익률(캡레이트), 권역 상가 공실률 및 상가 과잉 공급 여부.
- 정책·개발(20점): 상업·준주거·근린생활 허용 용도지역 및 지구단위계획 권장/불허 업종, 주차장 확보 기준(134㎡당 1대).
- 심리·모멘텀(20점): 신도시 입주 개시·지하철 개통·대형 앵커테넌트 유입 등 상권 활성화 모멘텀.`,
  },
];

export function getPropertyTypeMeta(type?: PropertyType): PropertyTypeMeta {
  return PROPERTY_TYPES.find((p) => p.id === type) || PROPERTY_TYPES[0];
}

export type PersonalLifestyleId =
  | 'first_home'
  | 'newlywed'
  | 'school'
  | 'commute_rent'
  | 'upgrade'
  | 'retirement';

export interface PersonalLifestyleMeta {
  id: PersonalLifestyleId;
  emoji: string;
  label: string;
  shortLabel: string;
  subtitle: string;
  mappedPropertyType: PropertyType;
  /** PersonalLifestyleCard 우선순위 프리셋 연동 */
  priorityKey: 'balanced' | 'arts_elem' | 'academic' | 'safety' | 'ai_future';
  /** 기본 대출/보증 관점 */
  loanHint: string;
}

/**
 * 일반 개인(실거주·내집마련·전월세) 전용 6대 라이프스타일 유형
 * - 시행사/개발자 분류(대단지/500세대 미만/토지)를 소비자 상황 중심으로 재편하고 백엔드 PropertyType과 1:1 매핑합니다.
 */
export const PERSONAL_LIFESTYLES: PersonalLifestyleMeta[] = [
  {
    id: 'first_home',
    emoji: '🏠',
    label: '생애최초 내집마련',
    shortLabel: '생애최초 내집',
    subtitle: '가성비·특례대출 한도·출퇴근 기본기',
    mappedPropertyType: 'apt_small',
    priorityKey: 'safety',
    loanHint: '디딤돌·보금자리론(LTV 최대 80%)',
  },
  {
    id: 'newlywed',
    emoji: '👶',
    label: '신혼·영유아 육아',
    shortLabel: '신혼·육아',
    subtitle: '어린이집·초품아·공원·신생아 특례',
    mappedPropertyType: 'apt_large',
    priorityKey: 'arts_elem',
    loanHint: '신생아 특례대출(저금리)',
  },
  {
    id: 'school',
    emoji: '🎒',
    label: '초중고 학군·입시',
    shortLabel: '학군·입시',
    subtitle: '초품아·학원가(입시/예체능/AI)·가격 방어',
    mappedPropertyType: 'apt_large',
    priorityKey: 'academic',
    loanHint: '장기 고정·주기형 주담대',
  },
  {
    id: 'commute_rent',
    emoji: '💼',
    label: '1~2인 직주근접·전월세',
    shortLabel: '직주근접·전월세',
    subtitle: '역세권·도보 생활권·깡통전세 안전 진단',
    mappedPropertyType: 'officetel',
    priorityKey: 'safety',
    loanHint: '버팀목 전세자금대출·HUG 보증',
  },
  {
    id: 'upgrade',
    emoji: '📈',
    label: '갈아타기·자산방어',
    shortLabel: '갈아타기·방어',
    subtitle: '5~10년 미래가치·환금성·공급 압박 체크',
    mappedPropertyType: 'apt_large',
    priorityKey: 'ai_future',
    loanHint: '기존 주택 처분 조건부 주담대',
  },
  {
    id: 'retirement',
    emoji: '🌿',
    label: '노후·은퇴·세컨드홈',
    shortLabel: '은퇴·여유',
    subtitle: '대형병원·공원·조용한 주거·층간소음 없음',
    mappedPropertyType: 'house',
    priorityKey: 'balanced',
    loanHint: '보수적 담보대출(LTV 50~60%)',
  },
];

export function getPersonalLifestyleMeta(
  id?: PersonalLifestyleId
): PersonalLifestyleMeta {
  return (
    PERSONAL_LIFESTYLES.find((p) => p.id === id) || PERSONAL_LIFESTYLES[0]
  );
}

export interface TransactionTypeMeta {
  id: TransactionType;
  label: string;
  commercialLabel?: string;
  shortDesc: string;
}

export const TRANSACTION_TYPES: TransactionTypeMeta[] = [
  {
    id: 'presale',
    label: '분양·청약',
    shortDesc: '신규 분양가·청약·특공·사업예고',
  },
  {
    id: 'purchase',
    label: '매매·매입',
    shortDesc: '급매·실거래·대출·수익률·등기',
  },
  {
    id: 'rent',
    label: '전월세',
    commercialLabel: '임대·월세',
    shortDesc: '보증금 안전·HUG·월세 부담',
  },
];

export interface PersonalAssetMeta {
  id: PersonalAssetType;
  emoji: string;
  label: string;
  mappedPropertyType: PropertyType;
  allowedTransactions: TransactionType[];
  subtitle: string;
  /** 유형별 4대 핵심 점수표 라벨 (30/30/20/20 매핑) */
  scoreLabels: {
    location: string;
    priceSupply: string;
    policyDev: string;
    sentiment: string;
  };
  /** 첫 화면 Hero 관심사 칩 */
  focusChips: string[];
}

export const PERSONAL_ASSETS: PersonalAssetMeta[] = [
  {
    id: 'apt',
    emoji: '🏢',
    label: '아파트',
    mappedPropertyType: 'apt_large',
    allowedTransactions: ['presale', 'purchase', 'rent'],
    subtitle: '청약·특공·학군·실거주·전세안전',
    scoreLabels: {
      location: '생활·교통·학군',
      priceSupply: '시세·분양가·입주',
      policyDev: '대출·규제·교통호재',
      sentiment: '환금성·거래활력',
    },
    focusChips: ['생애최초 내집', '신혼·육아', '초품아·학군', '역세권·직주근접'],
  },
  {
    id: 'officetel',
    emoji: '🏙️',
    label: '오피스텔',
    mappedPropertyType: 'officetel',
    allowedTransactions: ['presale', 'purchase', 'rent'],
    subtitle: '분양·매입·월세수익률·역전세 방어',
    scoreLabels: {
      location: '역세권·직주근접',
      priceSupply: '수익률·전세가율',
      policyDev: '세제(주택수)·공급',
      sentiment: '임차수요·환금성',
    },
    focusChips: ['월세수익(4.5%+)', '공실·공급과잉 체크', '초역세권 직주근접', '전세안전(HUG)'],
  },
  {
    id: 'villa',
    emoji: '🏡',
    label: '빌라·다세대',
    mappedPropertyType: 'villa',
    allowedTransactions: ['presale', 'purchase', 'rent'],
    subtitle: '분양·매입·HUG 126%·모아타운',
    scoreLabels: {
      location: '역세권·주차·생활',
      priceSupply: 'HUG 126%·실거래',
      policyDev: '정비·위반건축물',
      sentiment: '경매하방·환금성',
    },
    focusChips: ['깡통전세 방어', '신축 분양가 적정', '모아타운·재개발', '주차·엘베'],
  },
  {
    id: 'commercial',
    emoji: '🏪',
    label: '상가',
    mappedPropertyType: 'commercial',
    allowedTransactions: ['presale', 'purchase', 'rent'],
    subtitle: '상가 분양·매입·임대수익·공실위험',
    scoreLabels: {
      location: '배후세대·유동인구',
      priceSupply: '분양가·캡레이트·공실',
      policyDev: '대출(RTI)·업종제한',
      sentiment: '상권활력·경매하방',
    },
    focusChips: ['고분양가 주의', '임대수익률(5%+)', '항아리상권 배후', '공실위험 체크'],
  },
  {
    id: 'house',
    emoji: '🏠',
    label: '단독·다가구',
    mappedPropertyType: 'house',
    allowedTransactions: ['presale', 'purchase', 'rent'],
    subtitle: '매입·타운하우스 분양·다가구 선순위',
    scoreLabels: {
      location: '입지·도로접도',
      priceSupply: '대지가치·수익률',
      policyDev: '증축여력·선순위',
      sentiment: '유지보수·환금성',
    },
    focusChips: ['전원·타운하우스', '다가구 월세수익', '선순위 보증금 체크', '층간소음 없음'],
  },
  {
    id: 'land',
    emoji: '🗺️',
    label: '토지',
    mappedPropertyType: 'land',
    allowedTransactions: ['purchase'],
    subtitle: '개인 토지 매입·맹지/규제·공시지가 비교',
    scoreLabels: {
      location: '도로접도(맹지체크)',
      priceSupply: '공시지가 대비 급매',
      policyDev: '용도지역·건축가능',
      sentiment: '장기호재·환금성',
    },
    focusChips: ['맹지·도로확인', '내 집 짓기(대지)', '농지·임야 주의', '공시지가 급매'],
  },
];

export function getPersonalAssetMeta(id?: PersonalAssetType): PersonalAssetMeta {
  return PERSONAL_ASSETS.find((a) => a.id === id) || PERSONAL_ASSETS[0];
}
