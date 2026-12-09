import { BacktestCase, ScoringRubricItem } from '@/types/analysis';

/**
 * 과거 분양 사례 시계열 백테스팅 데이터 (분양 3년 전 ~ 최종 분양 시점)
 * - 입지 우수 흥행형 / 입지 열위→정책·인프라 반전형 / 고분양가·공급과잉 미분양형 / 조건부 선별 소진형
 */
export const BACKTEST_CASES: BacktestCase[] = [
  {
    id: 'tangjeong-success',
    categoryBadge: '입지 우수 · 완판 흥행형',
    categoryType: 'success',
    regionName: '충남 아산시 탕정면 (아산탕정지구)',
    projectLabel: 'KTX 천안아산역·삼성디스플레이 배후 신도시',
    finalScore: 88,
    finalGrade: '최우수',
    actualOutcome: '1순위 평균 30~80:1 이상 경쟁률 기록, 정당계약 단기간 100% 완판',
    keyTakeaway:
      '기본 입지(직주근접·철도·학군)가 탄탄한 지역에 대기업 추가 투자 보도자료와 분양가상한제 메리트가 결합되면 80점 이상 최우수 등급과 함께 압도적 청약 흥행으로 이어집니다.',
    timeline: [
      {
        stage: '3년 전',
        totalScore: 76,
        locationInfra: 24,
        priceSupply: 22,
        policyDev: 16,
        sentimentMomentum: 14,
        eventType: '기준점',
        eventDescription:
          '삼성디스플레이 캠퍼스 및 KTX·1호선 탕정역 배후 입지로 초기부터 높은 기본 점수 확보.',
      },
      {
        stage: '2년 전',
        totalScore: 80,
        locationInfra: 25,
        priceSupply: 23,
        policyDev: 17,
        sentimentMomentum: 15,
        eventType: '보도자료',
        eventDescription:
          '삼성디스플레이 차세대 패널 대규모 신규 투자 발표 보도로 배후 주거 수요 기대감 상승 (+4점).',
      },
      {
        stage: '1년 전',
        totalScore: 84,
        locationInfra: 26,
        priceSupply: 24,
        policyDev: 18,
        sentimentMomentum: 16,
        eventType: '국가공시',
        eventDescription:
          '탕정2 도시개발구역 실시계획 및 학교·상업시설 인허가 고시로 생활 인프라 완성도 상향 (+4점).',
      },
      {
        stage: '6개월 전',
        totalScore: 86,
        locationInfra: 26,
        priceSupply: 25,
        policyDev: 18,
        sentimentMomentum: 17,
        eventType: '커뮤니티',
        eventDescription:
          '호갱노노·부동산 커뮤니티 내 "분양가상한제 로또 청약" 여론 확산, 검색량 급증 (+2점).',
      },
      {
        stage: '최종 분양',
        totalScore: 88,
        locationInfra: 27,
        priceSupply: 25,
        policyDev: 18,
        sentimentMomentum: 18,
        eventType: '공급·시황',
        eventDescription:
          '주변 신축 시세 대비 1.5억 이상 안전마진 확정으로 88점(최우수) 기록 후 1순위 완판.',
      },
    ],
  },
  {
    id: 'yongin-namsa-turnaround',
    categoryBadge: '입지 열위 → 정책·인프라 반전형',
    categoryType: 'turnaround',
    regionName: '경기 용인시 처인구 남사·이동읍',
    projectLabel: '비역세권 외곽 → 반도체 국가산단 지정 수혜',
    finalScore: 78,
    finalGrade: '양호',
    actualOutcome: '기존 미분양 우려 지역에서 국가산단 발표 후 청약 흥행 및 미분양 전량 해소',
    keyTakeaway:
      '초기 입지 점수(철도·상권 부재)가 낮더라도 국가산단 지정 같은 초대형 국가 공시와 광역 교통망 확충 보도자료가 연쇄적으로 나오면 정책·심리 점수가 급등하며 분양 성적이 극적으로 반전됩니다.',
    timeline: [
      {
        stage: '3년 전',
        totalScore: 46,
        locationInfra: 13,
        priceSupply: 15,
        policyDev: 10,
        sentimentMomentum: 8,
        eventType: '기준점',
        eventDescription:
          '철도역 부재 및 도심 이격으로 입지 점수 저조. 인접 지역 공급 부담으로 고위험(46점) 평가.',
      },
      {
        stage: '2년 전',
        totalScore: 49,
        locationInfra: 14,
        priceSupply: 16,
        policyDev: 11,
        sentimentMomentum: 8,
        eventType: '공급·시황',
        eventDescription:
          '서울~세종 고속도로 공사 진척으로 도로 접근성 소폭 개선되었으나 청약 관망세 지속 (+3점).',
      },
      {
        stage: '1년 전',
        totalScore: 71,
        locationInfra: 18,
        priceSupply: 20,
        policyDev: 18,
        sentimentMomentum: 15,
        eventType: '국가공시',
        eventDescription:
          '국토부 "용인 첨단 시스템반도체 국가산단" 후보지 지정 공식 발표! 정책·개발(+7점) 및 심리(+7점) 급등 (+22점).',
      },
      {
        stage: '6개월 전',
        totalScore: 76,
        locationInfra: 20,
        priceSupply: 21,
        policyDev: 19,
        sentimentMomentum: 16,
        eventType: '보도자료',
        eventDescription:
          '경강선 연장·국도 45호선 확장 등 교통망 연계 보도자료 및 커뮤니티 매수 문의 폭증 (+5점).',
      },
      {
        stage: '최종 분양',
        totalScore: 78,
        locationInfra: 21,
        priceSupply: 21,
        policyDev: 19,
        sentimentMomentum: 17,
        eventType: '커뮤니티',
        eventDescription:
          '수도권 남부 반도체 벨트 핵심 배후지 인식으로 78점(양호) 도달, 초기 우려 딛고 조기 완판.',
      },
    ],
  },
  {
    id: 'oversupply-fail',
    categoryBadge: '고분양가 · 공급과잉 미분양형',
    categoryType: 'fail',
    regionName: '지방 광역시·수도권 외곽 공급과잉 권역',
    projectLabel: '인접 대규모 입주장 + 주변 시세 대비 고분양가',
    finalScore: 44,
    finalGrade: '고위험',
    actualOutcome: '1순위 대거 미달(0.3:1), 계약률 30%대 저조로 장기 미분양 및 할인 분양 전환',
    keyTakeaway:
      '입지가 나쁘지 않더라도 ① 향후 2년 내 대규모 입주 물량, ② 인근 미분양 누적, ③ 주변 기축·신축 대비 높은 분양가가 겹치면 커뮤니티 부정 여론이 확산되며 50점 미만 고위험(미분양)으로 직결됩니다.',
    timeline: [
      {
        stage: '3년 전',
        totalScore: 64,
        locationInfra: 21,
        priceSupply: 19,
        policyDev: 12,
        sentimentMomentum: 12,
        eventType: '기준점',
        eventDescription:
          '기존 생활권 인접으로 입지는 무난했으나 인허가 물량 증가 조짐으로 조건부(64점) 출발.',
      },
      {
        stage: '2년 전',
        totalScore: 59,
        locationInfra: 21,
        priceSupply: 15,
        policyDev: 12,
        sentimentMomentum: 11,
        eventType: '공급·시황',
        eventDescription:
          '동일 시·군 내 주택건설사업계획승인 다수 통과, 향후 입주 물량 적정 수요 2배 초과 (-5점).',
      },
      {
        stage: '1년 전',
        totalScore: 52,
        locationInfra: 21,
        priceSupply: 12,
        policyDev: 11,
        sentimentMomentum: 8,
        eventType: '보도자료',
        eventDescription:
          '국토부 미분양 통계 급증 보도 및 인접 단지 할인 분양 기사 확산으로 수요자 관망 심화 (-7점).',
      },
      {
        stage: '6개월 전',
        totalScore: 46,
        locationInfra: 21,
        priceSupply: 9,
        policyDev: 10,
        sentimentMomentum: 6,
        eventType: '커뮤니티',
        eventDescription:
          '입주자모집공고 전 예상 분양가 유출 후 커뮤니티 내 "고분양가·마이너스피 우려" 비판 여론 폭증 (-6점).',
      },
      {
        stage: '최종 분양',
        totalScore: 44,
        locationInfra: 21,
        priceSupply: 8,
        policyDev: 10,
        sentimentMomentum: 5,
        eventType: '공급·시황',
        eventDescription:
          '주변 시세 대비 12% 이상 고분양가 확정으로 44점(고위험) 기록, 1순위 미달 및 장기 미분양 발생.',
      },
    ],
  },
  {
    id: 'anseong-conditional',
    categoryBadge: '가격 민감 · 조건부 선별 소진형',
    categoryType: 'conditional',
    regionName: '경기 안성시 공도·원곡 생활권',
    projectLabel: '철도 부재 외곽 입지 + 고속도로·가격 메리트 보완',
    finalScore: 66,
    finalGrade: '양호',
    actualOutcome: '청약 경쟁률 1:1 내외 기록 후 계약금 5%·중도금 무이자 조건으로 6개월 내 완판',
    keyTakeaway:
      '입지·철도 약점이 있더라도 인접 대도시(평택) 대비 확실한 분양가 할인 폭과 금융 혜택(계약금 축소, 중도금 무이자)을 결합하면 65점대 선별적 완판이 가능합니다.',
    timeline: [
      {
        stage: '3년 전',
        totalScore: 52,
        locationInfra: 16,
        priceSupply: 16,
        policyDev: 11,
        sentimentMomentum: 9,
        eventType: '기준점',
        eventDescription:
          '철도역 부재로 입지 점수 제한적. 인접 평택 공급 물량 영향으로 조건부 하단(52점) 시작.',
      },
      {
        stage: '2년 전',
        totalScore: 55,
        locationInfra: 17,
        priceSupply: 16,
        policyDev: 13,
        sentimentMomentum: 9,
        eventType: '국가공시',
        eventDescription:
          '안성 동신 반도체 소부장 특화단지 지정 및 기반시설 정비 고시로 정책 점수 상승 (+3점).',
      },
      {
        stage: '1년 전',
        totalScore: 60,
        locationInfra: 19,
        priceSupply: 17,
        policyDev: 14,
        sentimentMomentum: 10,
        eventType: '보도자료',
        eventDescription:
          '서울~세종 고속도로 개통 및 스타필드 생활권 안착 보도로 입지 인식 개선 (+5점).',
      },
      {
        stage: '6개월 전',
        totalScore: 63,
        locationInfra: 20,
        priceSupply: 18,
        policyDev: 14,
        sentimentMomentum: 11,
        eventType: '커뮤니티',
        eventDescription:
          '평택 신축 분양가 5.5억 돌파로 커뮤니티 내 "4억대 대체 주거지" 실수요 관심 유입 (+3점).',
      },
      {
        stage: '최종 분양',
        totalScore: 66,
        locationInfra: 21,
        priceSupply: 18,
        policyDev: 15,
        sentimentMomentum: 12,
        eventType: '공급·시황',
        eventDescription:
          '합리적 분양가(4.5억대) 및 중도금 무이자 적용으로 66점 기록, 선착순 순차 완판 달성.',
      },
    ],
  },
];

/**
 * 백테스팅 검증을 통해 도출된 분양 점수 책정 방법론 및 엄격 루브릭
 */
export const SCORING_METHODOLOGY: ScoringRubricItem[] = [
  {
    category: '1. 입지·인프라',
    maxScore: 30,
    weightPercent: 30,
    coreQuestion: '실거주 수요가 지속적으로 유입될 물리적 기반(직장·교통·학군)을 갖추었는가?',
    plusFactors: [
      '핵심 일자리(국가산단·업무지구) 차량/대중교통 20분 이내 직주근접 (+6~9점)',
      '광역철도(GTX·KTX·지하철) 도보 역세권 또는 고속도로 IC 5분 이내 (+5~8점)',
      '초·중학교 도보 통학권 및 대형 상권·병원 생활권 공유 (+4~6점)',
    ],
    minusFactors: [
      '철도역 부재 및 대중교통 배차 간격 열악 (-4~7점)',
      '초등학교 원거리 통학 및 상업·의료 인프라 미성숙 (-3~5점)',
    ],
  },
  {
    category: '2. 가격 경쟁력·수급',
    maxScore: 30,
    weightPercent: 30,
    coreQuestion: '인근 시세 대비 가격 메리트가 있으며 향후 3년 공급 물량을 소화할 수 있는가?',
    plusFactors: [
      '인근 신축/분양가 대비 10% 이상 저렴한 안전마진 확보 (+6~10점)',
      '향후 3년 입주 물량이 지역 적정 수요 이하이며 미분양 감소세 (+5~8점)',
    ],
    minusFactors: [
      '인근 시세 대비 고분양가 책정 (+5% 초과 시 -4~9점 대폭 감점)',
      '시/군 미분양 1,000세대 이상 누적 또는 2년 내 대규모 입주장 겹침 (-5~10점)',
    ],
  },
  {
    category: '3. 정책·개발 환경',
    maxScore: 20,
    weightPercent: 20,
    coreQuestion: '국가 공시·지자체 인허가 등 공식적인 미래 가치 상승 동력이 작동하는가?',
    plusFactors: [
      '국가산단·특화단지·신도시 지정 등 국토부/지자체 공식 고시 완료 (+5~8점)',
      '도시개발구역 실시계획 인가 및 실제 착공 진행 (+4~6점)',
    ],
    minusFactors: [
      '단순 검토·공약 단계의 미확정 개발 호재 (-2~4점)',
      '규제 강화(투기과열·분상제 미적용 고분양가) 또는 사업 지연 공고 (-3~5점)',
    ],
  },
  {
    category: '4. 시장 심리·모멘텀',
    maxScore: 20,
    weightPercent: 20,
    coreQuestion: '최근 3개월 언론 보도와 실제 청약 대기 수요자의 커뮤니티 여론이 우호적인가?',
    plusFactors: [
      '최근 6개월 인근 청약 경쟁률 5:1 이상 유지 및 긍정 보도 우위 (+5~8점)',
      '호갱노노·부동산 커뮤니티 내 실수요 매수·청약 대기 언급 증가 (+4~6점)',
    ],
    minusFactors: [
      '언론의 "미분양 무덤·악성 미분양" 집중 보도 및 커뮤니티 고분양가 비판 (-4~8점)',
      '인근 단지 청약 미달·할인 분양 사례 다수 발생 (-4~6점)',
    ],
  },
];

/** 등급별 실제 시장 상관관계 요약 */
export const GRADE_CORRELATION_SUMMARY = [
  {
    grade: '80점 이상 (최우수)',
    rate: '1순위 청약 완판 확률 90%+',
    desc: '입지·가격·정책·심리가 모두 받쳐주는 흥행 유력 시장',
    color: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10',
  },
  {
    grade: '65 ~ 79점 (양호)',
    rate: '정당계약·단기 완판 70%+',
    desc: '핵심 강점(직주근접 또는 가격 메리트) 기반 선별적 흥행',
    color: 'text-sky-400 border-sky-500/40 bg-sky-500/10',
  },
  {
    grade: '50 ~ 64점 (조건부)',
    rate: '분양가·금융조건 의존형',
    desc: '초기 미달 가능성 존재, 계약금 완화·중도금 무이자 등 전략 필수',
    color: 'text-amber-400 border-amber-500/40 bg-amber-500/10',
  },
  {
    grade: '50점 미만 (고위험)',
    rate: '장기 미분양 위험 매우 높음',
    desc: '고분양가 + 공급과잉 중첩 구간, 분양가 인하 또는 시기 조정 권고',
    color: 'text-rose-400 border-rose-500/40 bg-rose-500/10',
  },
];
