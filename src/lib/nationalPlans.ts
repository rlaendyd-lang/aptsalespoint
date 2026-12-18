import { SCORE_WEIGHT_STANDARD } from '@/lib/scoringStandards';
import { PropertyType } from '@/types/analysis';

/** 제4차 수도권정비계획(2021~2040) 권역 구분 */
export type CapitalPlanZone =
  | '과밀억제권역'
  | '성장관리권역'
  | '자연보전권역'
  | '비수도권';

export interface NationalPlanContext {
  /** 수도권정비계획법 권역 */
  capitalZone: CapitalPlanZone;
  /** 해당 지역에 매칭된 국가 계획 목록 */
  matchedPlans: string[];
  /** 현재 정책·개발 환경 점수 보정치 (-2 ~ +2) */
  policyDelta: number;
  /** 중장기(5~10년) 미래가치 점수 보정치 (-1 ~ +2) */
  futureDelta: number;
  /** 국가 전략거점·광역철도 확정 여부 (보수적 상한 검증용) */
  hasStrategicCatalyst: boolean;
  /** 자연보전권역·과밀억제권역 등 개발 규제 주의 여부 */
  hasRegulatoryCaution: boolean;
  /** UI·리포트 노출용 요약 노트 */
  summaryNotes: string[];
  /** Gemini 프롬프트 주입용 국가계획 블록 */
  promptBlock: string;
}

interface PlanRule {
  pattern: RegExp;
  planName: string;
  note: string;
  futureBoost: number;
}

// 1. 제4차 수도권정비계획(2021~2040) 및 시행령 별표1 기반 권역 판별
const NATURE_CONSERVATION_PATTERN =
  /(이천|여주|광주(?!광역시|시\s*상무|전남)|가평|양평|남양주.*(?:화도|수동|조안)|용인.*(?:포곡|모현|백암|양지|김량장|역북|삼가|유방|고림|마평)|안성.*(?:일죽|삼죽))/;

const GROWTH_MANAGEMENT_PATTERN =
  /(동두천|안산|오산|평택|파주|연천|포천|양주|김포|화성|남양주.*(?:별내|와부|진접|퇴계원|진건|오남)|용인.*(?:남사|이동|원삼|기흥|수지)|안성|시흥.*반월|인천.*(?:강화|옹진|송도|청라|영종|경제자유|남동|대곡|불로|마전|금곡|오류|왕길|당하|원당))/;

const OVERCROWDED_RESTRAINT_PATTERN =
  /(서울|수원|성남|의정부|안양|부천|광명|구리|과천|의왕|군포|하남|고양|남양주|시흥|인천)/;

// 2. 신규 국가산업단지 15곳 후보지 (2023 지정) + 반도체 메가클러스터
const NATIONAL_INDUSTRIAL_PLANS: PlanRule[] = [
  {
    pattern: /용인.*(이동|남사|원삼|처인)/,
    planName: '신규 국가산단(용인 첨단 시스템반도체 메가클러스터)',
    note: '국가 첨단 시스템반도체 메가클러스터 지정권역 (장기 배후 일자리·인프라 집중)',
    futureBoost: 2,
  },
  {
    pattern: /대전.*(유성|교촌|나노)|대전광역시/,
    planName: '신규 국가산단(대전 나노·반도체·항공우주) · 도심융합특구',
    note: '대전 나노·반도체 국가산단 및 대전역세권·선화 도심융합특구 지정권역',
    futureBoost: 2,
  },
  {
    pattern: /천안/,
    planName: '신규 국가산단(천안 미래모빌리티·반도체)',
    note: '천안 미래모빌리티·반도체 국가산단 후보지 권역',
    futureBoost: 1,
  },
  {
    pattern: /청주|오송/,
    planName: '신규 국가산단(청주 오송 철도클러스터)',
    note: '청주 오송 철도 국가산단 및 이차전지·바이오 첨단산단 배후권역',
    futureBoost: 2,
  },
  {
    pattern: /홍성|내포/,
    planName: '신규 국가산단(홍성 수소·미래차·이차전지)',
    note: '홍성 내포신도시 미래신산업 국가산단 후보지',
    futureBoost: 1,
  },
  {
    pattern: /광주광역시|광주\s*(광산|서구|북구|남구|동구|상무)/,
    planName: '신규 국가산단(광주 미래차) · 도심융합특구(상무)',
    note: '광주 미래차 국가산단 및 상무지구 도심융합특구 지정권역',
    futureBoost: 1,
  },
  {
    pattern: /고흥/,
    planName: '신규 국가산단(고흥 우주발사체)',
    note: '고흥 우주발사체 국가산업단지 후보지',
    futureBoost: 1,
  },
  {
    pattern: /익산/,
    planName: '신규 국가산단(익산 국가식품·푸드테크)',
    note: '익산 국가식품클러스터 2단계(푸드테크) 국가산단 후보지',
    futureBoost: 1,
  },
  {
    pattern: /완주/,
    planName: '신규 국가산단(완주 수소특화)',
    note: '완주 수소저장·활용 국가산업단지 후보지',
    futureBoost: 1,
  },
  {
    pattern: /대구/,
    planName: '신규 국가산단(대구 미래차·로봇) · 도심융합특구',
    note: '대구 미래 스마트기술 국가산단 및 도심융합특구(도청후적지·경북대·삼성창조) 지정권역',
    futureBoost: 1,
  },
  {
    pattern: /안동/,
    planName: '신규 국가산단(안동 바이오생명)',
    note: '안동 바이오의약 국가산업단지 후보지',
    futureBoost: 1,
  },
  {
    pattern: /경주/,
    planName: '신규 국가산단(경주 SMR 소형모듈원전)',
    note: '경주 SMR 국가산업단지 후보지',
    futureBoost: 1,
  },
  {
    pattern: /울진/,
    planName: '신규 국가산단(울진 원자력수소)',
    note: '울진 원자력수소 국가산업단지 후보지',
    futureBoost: 1,
  },
  {
    pattern: /창원/,
    planName: '신규 국가산단(창원 방위·원자력 융합)',
    note: '창원 방위·원자력 융합 국가산업단지(창원국가산단 2.0) 배후권역',
    futureBoost: 2,
  },
  {
    pattern: /강릉/,
    planName: '신규 국가산단(강릉 천연물·바이오)',
    note: '강릉 천연물·바이오 국가산업단지 후보지',
    futureBoost: 1,
  },
  {
    pattern: /부산.*(해운대|센텀|부산광역시)|부산광역시/,
    planName: '도심융합특구(부산 센텀2지구)',
    note: '부산 해운대 센텀2지구 도심융합특구(스마트선박·로봇) 지정권역',
    futureBoost: 1,
  },
  {
    pattern: /울산/,
    planName: '도심융합특구(KTX 울산역세권·테크노파크) · 이차전지 특화단지',
    note: '울산 도심융합특구(모빌리티·이차전지) 및 국가첨단전략산업 이차전지 특화단지 지정권역',
    futureBoost: 1,
  },
  {
    pattern: /포항/,
    planName: '국가첨단전략산업 특화단지(포항 이차전지·수소연료전지)',
    note: '포항 영일만·블루밸리 이차전지 양극재 국가첨단전략산업 특화단지 권역',
    futureBoost: 1,
  },
  {
    pattern: /구미/,
    planName: '국가첨단전략산업 특화단지(구미 반도체 소재·부품)',
    note: '구미 국가산단 반도체 핵심 소재·부품 국가첨단전략산업 특화단지 권역',
    futureBoost: 1,
  },
  {
    pattern: /(군산|김제|부안|새만금)/,
    planName: '새만금 기본계획 · 국가첨단전략산업 특화단지(이차전지)',
    note: '새만금 국가산단 이차전지 특화단지 및 새만금 신항만·국제공항 개발 축',
    futureBoost: 1,
  },
  {
    pattern: /(인천.*송도|화순|원주)/,
    planName: '국가첨단전략산업 특화단지(바이오 특화단지)',
    note: '송도·화순·원주 바이오 의약품·디지털헬스케어 국가첨단전략산업 특화단지',
    futureBoost: 1,
  },
  {
    pattern: /(천안|아산)/,
    planName: '국가첨단전략산업 특화단지(천안·아산 디스플레이)',
    note: '천안·아산 차세대 디스플레이 국가첨단전략산업 특화단지 배후권역',
    futureBoost: 1,
  },
];

// 3. 제4·5차 국가철도망 구축계획(GTX A·B·C·D·E·F 및 2복선화) & 노후계획도시/3기 신도시
const RAIL_AND_HOUSING_PLANS: PlanRule[] = [
  {
    pattern: /(파주|운정|고양|킨텍스|강남.*삼성|강남.*수서|성남|용인|동탄|화성|평택)/,
    planName: '제4·5차 국가철도망(GTX-A · 수서~평택 2복선화)',
    note: 'GTX-A 수혜 및 수도권 남북 광역급행철도 축',
    futureBoost: 1,
  },
  {
    pattern: /(송도|인천|부천|신도림|여의도|용산|서울역|청량리|남양주|마석|별내|가평|춘천)/,
    planName: '제4·5차 국가철도망(GTX-B)',
    note: 'GTX-B 동서 광역급행철도 연결 축',
    futureBoost: 1,
  },
  {
    pattern: /(양주|덕정|의정부|창동|광운대|강남.*삼성|양재|과천|군포.*금정|수원|안산|천안|아산)/,
    planName: '제4·5차 국가철도망(GTX-C)',
    note: 'GTX-C 수도권 종단·충청권 연장 광역급행철도 축',
    futureBoost: 1,
  },
  {
    pattern: /(김포|검단|계양|부천|하남|원주|팔당|이천|여주)/,
    planName: '제5차 국가철도망(GTX-D/E/F 신규 노선 반영)',
    note: '제5차 국가철도망 GTX-D(더블Y자)·E·F 신규 광역급행철도 구상 축',
    futureBoost: 1,
  },
  {
    pattern: /(분당|일산|안양.*평촌|부천.*중동|군포.*산본)/,
    planName: '노후계획도시 특별법(1기 신도시 선도지구)',
    note: '노후계획도시 선도지구 용적률 상향·통합재건축 추진 권역 (추가분담금·공공기여·재초환 리스크 병행 확인 필수)',
    futureBoost: 1,
  },
  {
    pattern: /(인천.*(?:연수|구월|계산)|부산.*(?:해운대|화명|만덕)|대전.*(?:둔산|송촌)|수원.*영통|용인.*수지|창원.*(?:성산|의창))/,
    planName: '노후계획도시 특별법(수도권·지방 거점 기본계획)',
    note: '노후계획도시 특별법 확대 적용 대상 거점 택지(용적률 완화·기반시설 정비)',
    futureBoost: 1,
  },
  {
    pattern: /(안산.*(?:초지|고잔|중앙)|대전.*대덕|대전조차장|부산.*(?:동구|부산진)|군포|안양|구로|영등포|용산)/,
    planName: '철도 지하화 및 철도부지 통합개발 선도사업',
    note: '국토부 철도 지하화 특별법 선도사업(경부선·안산선·대전조차장 상부 복합개발)',
    futureBoost: 1,
  },
  {
    pattern: /(왕숙|교산|창릉|대장|고덕|브레인시티|과천|광명.*시흥)/,
    planName: '3기 신도시·공공택지 광역교통 패키지',
    note: '공공택지·3기 신도시 광역교통 개선대책 연동 권역',
    futureBoost: 1,
  },
  // 제5차 국가철도망 구축계획(2026~2035, 2026.12 공청회) 지방 광역철도 · 고속철도 5대 축 · 수도권 신규 노선
  {
    pattern: /(대전|서대전|세종|청주|오송|천안|아산|공주|충청)/,
    planName: '제5차 국가철도망(CTX 충청권 광역급행·세종연결선)',
    note: '충청권 광역급행철도(CTX)·서대전 연장 및 고속철도 세종연결선 수혜 축',
    futureBoost: 1,
  },
  {
    pattern: /(대구|구미|경산|영천|김천|안동|의성|군위)/,
    planName: '제5차 국가철도망(대구경북신공항 광역철도·순환철도)',
    note: '대구경북통합신공항 광역철도(안동 연장)·순환선·영천 연장 수혜 축',
    futureBoost: 1,
  },
  {
    pattern: /(부산|울산|양산|창원|진해|김해|녹산|가덕)/,
    planName: '제5차 국가철도망(동남권 광역철도·CTX진해·가덕신공항)',
    note: '가덕도신공항~울산·녹산~진해·동대구~창원 고속화 및 동남권 순환 광역철도 축',
    futureBoost: 1,
  },
  {
    pattern: /(광주광역시|광주\s*(?:광산|서구|북구|남구|동구)|화순|나주)/,
    planName: '제5차 국가철도망(광주~화순 광역철도·광주신산업선)',
    note: '광주~화순 광역철도 및 광주신산업선 거점 철도망 축',
    futureBoost: 1,
  },
  {
    pattern: /(전주|익산|완주|군산|정읍|논산)/,
    planName: '제5차 국가철도망(전북권 광역철도·호남선 고속화)',
    note: '전북권 광역철도·전주~김천선·대전~전주선·논산~익산 고속화 연계 축',
    futureBoost: 1,
  },
  {
    pattern: /(원주|춘천|태백|(?:충북|충청).*영동|삼척|강릉|감곡|음성|진천)/,
    planName: '제5차 국가철도망(원주~춘천·태백영동·중부내륙 지선)',
    note: '원주~춘천선·태백영동선 고속화·중부내륙선 감곡~혁신도시 지선 축',
    futureBoost: 1,
  },
  {
    pattern: /(잠실|판교|수지|광교|봉담|의왕|하남|일산|고양|광명|시흥)/,
    planName: '제5차 국가철도망(경기남부광역·위례과천·고양은평 연장)',
    note: '경기남부광역철도·위례과천선 의왕연장·고양은평선 일산연장 등 수도권 신규 반영 축',
    futureBoost: 1,
  },
];

// 4. 제2차 고속도로 건설계획(국토교통부 고시 제2022-60호) 지하고속도로 · 신설 간선망
const HIGHWAY_EXPANSION_PLANS: PlanRule[] = [
  {
    pattern: /(화성|동탄|기흥|수지|판교|성남|서초|양재|강남)/,
    planName: '제2차 고속도로 건설계획(화성~서울 경부 지하고속도로)',
    note: '경부고속도로(기흥~양재) 지하화 중점사업 수혜 및 상부공간 복합화 기대 축',
    futureBoost: 1,
  },
  {
    pattern: /(인천|서인천|청라|부평|계양|부천|신월|양천|강서)/,
    planName: '제2차 고속도로 건설계획(인천~서울 경인 지하고속도로)',
    note: '경인고속도로(남청라~서인천~신월) 지하화 중점사업 교통 병목 해소 축',
    futureBoost: 1,
  },
  {
    pattern: /(퇴계원|남양주|구리|하남|강동|송파|판교|신갈|과천|의왕|안양)/,
    planName: '제2차 고속도로 건설계획(퇴계원~판교·신갈~과천 지하고속도로)',
    note: '수도권제1순환(퇴계원~판교)·신갈~과천 지하고속도로 신설 수혜 축',
    futureBoost: 1,
  },
  {
    pattern: /(영월|정선|태백|삼척|동해|진천|(?:충북|충청).*영동|포천|세종|안성)/,
    planName: '제2차 고속도로 건설계획(동서6축 영월~삼척·영동~진천·세종~포천)',
    note: '국가 간선도로망 단절구간 신설(영월~삼척·영동~진천·세종~포천) 광역 접근성 개선 축',
    futureBoost: 1,
  },
];

// 4-1. 공간혁신구역(화이트존) 선도사업 & 제3차 항만재개발 기본계획
const SPATIAL_INNOVATION_AND_PORT_PLANS: PlanRule[] = [
  {
    pattern: /(서초.*양재|강서.*(?:김포공항|방화)|동대문.*청량리|수원.*팔달|수원역|부산.*(?:영도|금정)|대전.*동구)/,
    planName: '공간혁신구역(한국판 화이트존) 선도사업',
    note: '국토부 공간혁신구역(용도·용적률 규제 특례) 복합개발 거점 후보지',
    futureBoost: 1,
  },
  {
    pattern: /(부산.*(?:북항|동구|중구)|인천.*중구|여수|광양|평택.*포승)/,
    planName: '제3차 항만재개발 기본계획(항만·수변 복합거점)',
    note: '해양수산부 항만재개발 기본계획(부산 북항·인천 내항·광양항·평택당진항) 수변·물류 복합화',
    futureBoost: 1,
  },
];

// 5. 기회발전특구 통합고시(산업통상부 고시 제2026-010호 · 1·2차 및 2025 추가지정)
const OPPORTUNITY_ZONES_PATTERN =
  /(부산|대구|대전|울산|세종|광주광역시|제주|포항|구미|안동|상주|영주|김천|경주|여수|순천|광양|목포|해남|나주|전주|익산|완주|남원|군산|창원|진주|사천|(?:경남|경상남도)\s*고성|밀양|하동|창녕|천안|아산|서산|보령|예산|청주|충주|제천|음성|진천|춘천|원주|강릉|동해|삼척|홍천)/;

// 6. 교육발전특구 시범지역(1·2·3차 지정 · 정주/학군 지원)
const EDUCATION_ZONES_PATTERN =
  /(부산|대구|광주광역시|대전|울산|제주|세종|고양|양주|동두천|파주|김포|포천|연천|강화|춘천|원주|강릉|동해|태백|삼척|평창|영월|정선|화천|충주|제천|옥천|진천|음성|괴산|보은|서산|아산|공주|금산|포항|구미|상주|칠곡|울진|봉화|안동|예천|김천|영주|영천|경산|창원|진주|사천|김해|양산|거제|밀양|창녕|거창|함양|남해|(?:경남|경상남도)\s*고성|전주|군산|익산|완주|남원|정읍|김제|무주|부안|순천|광양|여수|나주|목포|무안|화순|고흥|보성|해남|강진|영암)/;

const METRO_CITY_FALLBACK_PATTERN =
  /(수원|성남|용인|화성|평택|안성|이천|여주|파주|김포|고양|남양주|하남|과천|광명|부천|안양|시흥|안산|의정부|양주|포천|동두천|구리|의왕|군포|오산|가평|양평|연천)/;

function resolveCapitalPlanZone(region: string): CapitalPlanZone {
  const isMetro =
    /(서울|경기|인천)/.test(region) ||
    METRO_CITY_FALLBACK_PATTERN.test(region) ||
    NATURE_CONSERVATION_PATTERN.test(region);
  if (!isMetro) return '비수도권';
  if (NATURE_CONSERVATION_PATTERN.test(region)) return '자연보전권역';
  if (GROWTH_MANAGEMENT_PATTERN.test(region)) return '성장관리권역';
  if (OVERCROWDED_RESTRAINT_PATTERN.test(region)) return '과밀억제권역';
  return '성장관리권역';
}

/**
 * 입력 지역과 부동산 유형에 해당하는 대한민국 상위 국가계획(제5차 국토종합계획·제4차 수도권정비계획·
 * 제4/5차 국가철도망·신규 국가산단 15곳·도심융합특구·노후계획도시)을 종합 판별합니다.
 */
export function resolveNationalPlanContext(
  region: string,
  propertyType: PropertyType = 'apt_large'
): NationalPlanContext {
  const clean = (region || '').trim();
  const capitalZone = resolveCapitalPlanZone(clean);
  const matchedPlans: string[] = [];
  const summaryNotes: string[] = [];

  let policyDelta = 0;
  let futureDelta = 0;
  let hasStrategicCatalyst = false;
  let hasRegulatoryCaution = false;

  // 1. 제4차 수도권정비계획 권역별 규제·수용력 반영
  if (capitalZone === '자연보전권역') {
    matchedPlans.push('제4차 수도권정비계획(자연보전권역)');
    if (
      propertyType === 'factory_warehouse' ||
      propertyType === 'data_center' ||
      propertyType === 'apt_large' ||
      propertyType === 'land'
    ) {
      policyDelta -= 2;
      hasRegulatoryCaution = true;
      summaryNotes.push(
        '[제4차 수도권정비계획 · 자연보전권역] 한강 수계 수질·총량 규제로 대규모 택지·공장 인허가 제한 주의 (-2점)'
      );
    } else {
      summaryNotes.push(
        '[제4차 수도권정비계획 · 자연보전권역] 환경보전 규제 구역 (소규모·친환경 개발 위주 허용)'
      );
    }
  } else if (capitalZone === '과밀억제권역') {
    matchedPlans.push('제4차 수도권정비계획(과밀억제권역)');
    if (propertyType === 'factory_warehouse' || propertyType === 'data_center') {
      policyDelta -= 2;
      hasRegulatoryCaution = true;
      summaryNotes.push(
        '[제4차 수도권정비계획 · 과밀억제권역] 공업지역 총량 제한 및 법인·취득세 중과 대상 주의 (-2점)'
      );
    } else {
      summaryNotes.push(
        '[제4차 수도권정비계획 · 과밀억제권역] 인구·인프라 고밀 집중 권역 (정비·노후계획도시 중심)'
      );
    }
  } else if (capitalZone === '성장관리권역') {
    matchedPlans.push('제4차 수도권정비계획(성장관리권역)');
    if (
      propertyType === 'factory_warehouse' ||
      propertyType === 'data_center' ||
      propertyType === 'land'
    ) {
      policyDelta += 1;
      futureDelta += 1;
      summaryNotes.push(
        '[제4차 수도권정비계획 · 성장관리권역] 산업·도시개발 유치 계획권역으로 인허가 수용력 양호 (+1점)'
      );
    } else {
      summaryNotes.push(
        '[제4차 수도권정비계획 · 성장관리권역] 수도권 계획적 인구·산업 분산 수용 권역'
      );
    }
  } else {
    matchedPlans.push('제5차 국토종합계획(비수도권 균형·거점 연계)');
  }

  // 2. 국가첨단산업단지 15곳 · 도심융합특구 · 기회발전특구 매칭
  for (const rule of NATIONAL_INDUSTRIAL_PLANS) {
    if (rule.pattern.test(clean)) {
      matchedPlans.push(rule.planName);
      summaryNotes.push(`[국가 전략거점] ${rule.note}`);
      futureDelta += rule.futureBoost;
      hasStrategicCatalyst = true;
    }
  }

  // 3. 제4·5차 국가철도망(GTX + 지방 광역·고속철도) · 노후계획도시 · 3기 신도시 매칭
  for (const rule of RAIL_AND_HOUSING_PLANS) {
    if (rule.pattern.test(clean)) {
      matchedPlans.push(rule.planName);
      summaryNotes.push(`[광역교통·정비] ${rule.note}`);
      futureDelta += rule.futureBoost;
      hasStrategicCatalyst = true;
    }
  }

  // 4. 제2차 고속도로 건설계획(지하화·신설 간선망) 매칭
  for (const rule of HIGHWAY_EXPANSION_PLANS) {
    if (rule.pattern.test(clean)) {
      matchedPlans.push(rule.planName);
      summaryNotes.push(`[고속도로 신설·지하화] ${rule.note}`);
      futureDelta += rule.futureBoost;
      hasStrategicCatalyst = true;
    }
  }

  // 4-1. 공간혁신구역(화이트존) 및 제3차 항만재개발 기본계획 매칭
  for (const rule of SPATIAL_INNOVATION_AND_PORT_PLANS) {
    if (rule.pattern.test(clean)) {
      matchedPlans.push(rule.planName);
      summaryNotes.push(`[공간혁신·항만재개발] ${rule.note}`);
      futureDelta += rule.futureBoost;
      hasStrategicCatalyst = true;
      if (
        propertyType === 'commercial' ||
        propertyType === 'officetel' ||
        propertyType === 'data_center' ||
        propertyType === 'factory_warehouse'
      ) {
        policyDelta += 1;
      }
    }
  }

  // 5. 기회발전특구 통합고시(비수도권 투자 세제·규제 특례 · 단독 매칭만으로 미래 상한 해제 금지)
  if (capitalZone === '비수도권' && OPPORTUNITY_ZONES_PATTERN.test(clean)) {
    matchedPlans.push('기회발전특구 통합고시(산업통상부 고시 제2026-010호)');
    if (propertyType === 'factory_warehouse') {
      policyDelta += 1;
      summaryNotes.push(
        '[기회발전특구 · 산업/물류] 비수도권 세제·규제 특례 권역 (+1점 · 지식산업센터 공실률 및 저온/상온 물류 수급 구분 확인 필수)'
      );
    } else if (propertyType === 'data_center') {
      policyDelta += 1;
      summaryNotes.push(
        '[기회발전특구 · 데이터센터] 분산에너지법 전력계통영향평가 및 변전소·송전망 전력 여유 용량 확보 여부가 핵심 (+1점)'
      );
    } else if (propertyType === 'land' || propertyType === 'commercial') {
      policyDelta += 1;
      summaryNotes.push(
        '[기회발전특구] 비수도권 세제·규제 특례 및 기업투자 유치 권역 (산업 인허가 우대 +1점)'
      );
    } else {
      summaryNotes.push(
        '[기회발전특구] 지방 기업투자·일자리 유입 특구 권역 (실제 착공·고용 유입 여부 교차 확인 권장)'
      );
    }
  }

  // 6. 교육발전특구 시범지역(1·2·3차 지정 · 정주/학군 지원 참고 지표, 단독 미래가산 차단)
  if (EDUCATION_ZONES_PATTERN.test(clean)) {
    matchedPlans.push('교육발전특구 시범지역(교육부·지방시대위원회)');
    const isResidential =
      propertyType === 'apt_large' ||
      propertyType === 'apt_small' ||
      propertyType === 'villa' ||
      propertyType === 'house';
    if (isResidential) {
      summaryNotes.push(
        '[교육발전특구] 공교육·지역인재 정주 지원 특구 지정 (인구순유입·미분양 지표와 함께 확인)'
      );
    }
  }

  // 이중 가감 방지를 위해 단일 기준표 상·하한 캡 적용
  policyDelta = Math.max(
    SCORE_WEIGHT_STANDARD.caps.nationalPolicyMin,
    Math.min(SCORE_WEIGHT_STANDARD.caps.nationalPolicyMax, policyDelta)
  );
  futureDelta = Math.max(
    SCORE_WEIGHT_STANDARD.caps.nationalFutureMin,
    Math.min(SCORE_WEIGHT_STANDARD.caps.nationalFutureMax, futureDelta)
  );

  const promptBlock = `[대한민국 상위 국가계획 매핑 (${capitalZone})]
- 적용 계획: ${matchedPlans.join(', ')}
- 핵심 체크: ${summaryNotes.join(' / ') || '제5차 국토종합계획 균형발전·스마트국토 기조 적용'}`;

  return {
    capitalZone,
    matchedPlans: Array.from(new Set(matchedPlans)),
    policyDelta,
    futureDelta,
    hasStrategicCatalyst,
    hasRegulatoryCaution,
    summaryNotes,
    promptBlock,
  };
}
