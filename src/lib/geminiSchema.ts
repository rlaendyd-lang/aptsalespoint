/**
 * Gemini Interactions API response_format용 Strict JSON Schema 정의
 */
export const REGION_ANALYSIS_JSON_SCHEMA = {
  type: 'object',
  required: [
    'region',
    'analyzedAt',
    'summary',
    'scores',
    'forecast5Y',
    'forecast10Y',
    'historicalEvents10Y',
    'crossBorderCompetitors',
    'schoolCapacity',
    'positiveInfraFactors',
    'nimbyFactors',
    'priceBenchmark',
    'tab1Infra',
    'tab2Market',
    'tab3Strategy',
  ],
  properties: {
    region: { type: 'string', description: '분석 대상 지역 정식 명칭' },
    analyzedAt: { type: 'string', description: 'ISO 8601 분석 일시' },
    summary: { type: 'string', description: '지역 분양성 핵심 요약 (2문장 이내)' },
    scores: {
      type: 'object',
      required: [
        'locationInfra',
        'priceSupply',
        'policyDev',
        'sentimentMomentum',
        'totalScore',
        'grade',
        'gradeDescription',
      ],
      properties: {
        locationInfra: {
          type: 'object',
          required: ['score', 'maxScore', 'rationale', 'highlights'],
          properties: {
            score: { type: 'number', description: '입지·인프라 점수 (0~30)' },
            maxScore: { type: 'number', description: '항상 30' },
            rationale: { type: 'string' },
            highlights: { type: 'array', items: { type: 'string' } },
          },
        },
        priceSupply: {
          type: 'object',
          required: ['score', 'maxScore', 'rationale', 'highlights'],
          properties: {
            score: { type: 'number', description: '가격 경쟁력·수급 점수 (0~30)' },
            maxScore: { type: 'number', description: '항상 30' },
            rationale: { type: 'string' },
            highlights: { type: 'array', items: { type: 'string' } },
          },
        },
        policyDev: {
          type: 'object',
          required: ['score', 'maxScore', 'rationale', 'highlights'],
          properties: {
            score: { type: 'number', description: '정책·개발 환경 점수 (0~20)' },
            maxScore: { type: 'number', description: '항상 20' },
            rationale: { type: 'string' },
            highlights: { type: 'array', items: { type: 'string' } },
          },
        },
        sentimentMomentum: {
          type: 'object',
          required: ['score', 'maxScore', 'rationale', 'highlights'],
          properties: {
            score: { type: 'number', description: '시장 심리·모멘텀 점수 (0~20)' },
            maxScore: { type: 'number', description: '항상 20' },
            rationale: { type: 'string' },
            highlights: { type: 'array', items: { type: 'string' } },
          },
        },
        totalScore: { type: 'number', description: '4대 항목 합계 점수 (0~100)' },
        grade: {
          type: 'string',
          enum: ['최우수', '양호', '조건부', '고위험'],
        },
        gradeDescription: { type: 'string' },
      },
    },
    forecast5Y: {
      type: 'object',
      required: ['targetScore', 'catalyst'],
      properties: {
        targetScore: {
          type: 'number',
          description: '5년 뒤(2031년) 예정된 국가산단·철도·도로·수급 개선 반영 예상 종합 점수 (0~100)',
        },
        catalyst: {
          type: 'string',
          description: '5년 뒤 점수가 상승/유지/하락하는 핵심 공시·인프라·수급 근거 1~2문장',
        },
      },
    },
    forecast10Y: {
      type: 'object',
      required: ['targetScore', 'catalyst'],
      properties: {
        targetScore: {
          type: 'number',
          description: '10년 뒤(2036년) 장기 도시기본계획·국가철도망·배후수요 성숙 반영 예상 종합 점수 (0~100)',
        },
        catalyst: {
          type: 'string',
          description: '10년 뒤 장기 도시계획·광역교통·인구구조 반영 핵심 근거 1~2문장',
        },
      },
    },
    historicalEvents10Y: {
      type: 'array',
      description: '지난 10년(2016~2026) 동안 이 지역 분양성에 큰 영향을 준 실제 고시·공고, 보도자료, 커뮤니티 여론 변곡점 4~6건',
      items: {
        type: 'object',
        required: ['year', 'eventType', 'title', 'scoreImpact'],
        properties: {
          year: { type: 'number', description: '발생 연도 (2016~2026 정수)' },
          eventType: { type: 'string', enum: ['고시·공고', '보도자료', '커뮤니티', '인프라'] },
          title: { type: 'string', description: '당시 실제 사건·고시·보도·여론 요약' },
          scoreImpact: { type: 'number', description: '당시 점수 영향 (-5 ~ +5)' },
        },
      },
    },
    positiveInfraFactors: {
      type: 'array',
      description: '상업·문화·공원·교통·학군·의료·일자리 등 가점 요인 인프라 거리 및 가점 내역 (3~5건)',
      items: {
        type: 'object',
        required: ['facilityName', 'category', 'distance', 'bonusPoints', 'reason'],
        properties: {
          facilityName: { type: 'string', description: '실제 상업·문화·교통·학교·산단 시설명' },
          category: { type: 'string', description: '교통(역·IC), 상업·쇼핑, 문화·공원, 학군·교육, 의료·병원, 일자리·산단 중 선택' },
          distance: { type: 'string', description: '대상지 기준 추정 거리 또는 이동시간 (예: 약 1.2km, 차량 10분)' },
          bonusPoints: { type: 'number', description: '가점 점수 (1~5 양수 정수)' },
          reason: { type: 'string', description: '가점 사유 1줄 설명' },
        },
      },
    },
    nimbyFactors: {
      type: 'array',
      description: '반경 2km 내 기피시설(하수처리장·소각장·변전소·물류·축사 등) 거리 및 감점 내역',
      items: {
        type: 'object',
        required: ['facilityName', 'category', 'distance', 'deductionPoints', 'reason'],
        properties: {
          facilityName: { type: 'string', description: '실제 시설명 또는 "주변 주요 기피시설 없음"' },
          category: { type: 'string', description: '하수처리장, 소각장, 변전소·송전탑, 물류·공장, 축사·묘지, 없음 중 선택' },
          distance: { type: 'string', description: '대상지 기준 추정 거리 (예: 약 850m, 약 1.5km)' },
          deductionPoints: { type: 'number', description: '감점 점수 (0 이하 정수, 예: -3, -2, -1, 0)' },
          reason: { type: 'string', description: '감점 사유 1줄 설명' },
        },
      },
    },
    priceBenchmark: {
      type: 'object',
      required: [
        'nearbyNewAvg84',
        'nearbyOldAvg84',
        'nearbyAvg59',
        'defaultTargetPrice84',
        'priceCompetitivenessNote',
      ],
      properties: {
        nearbyNewAvg84: { type: 'number', description: '인근 신축/분양 84㎡ 평균가 (만원 단위 숫자, 예: 49500)' },
        nearbyOldAvg84: { type: 'number', description: '인근 구축 84㎡ 실거래가 (만원 단위 숫자)' },
        nearbyAvg59: { type: 'number', description: '인근 59㎡ 평균가 (만원 단위 숫자)' },
        defaultTargetPrice84: { type: 'number', description: '권장 목표 분양가 84㎡ (만원 단위 숫자)' },
        priceCompetitivenessNote: { type: 'string' },
      },
    },
    tab1Infra: {
      type: 'object',
      required: ['announcements', 'infraItems'],
      properties: {
        announcements: {
          type: 'array',
          items: {
            type: 'object',
            required: ['date', 'source', 'title', 'status', 'summary', 'impact'],
            properties: {
              date: { type: 'string' },
              source: { type: 'string' },
              title: { type: 'string' },
              status: {
                type: 'string',
                enum: ['고시완료', '추진중', '검토중', '착공', '준공예정'],
              },
              summary: { type: 'string' },
              impact: { type: 'string', enum: ['긍정', '중립', '부정'] },
            },
          },
        },
        infraItems: {
          type: 'array',
          items: {
            type: 'object',
            required: ['category', 'name', 'timeline', 'description', 'progressPercent'],
            properties: {
              category: { type: 'string', enum: ['철도', '도로', '산단', '생활·학군'] },
              name: { type: 'string' },
              timeline: { type: 'string' },
              description: { type: 'string' },
              progressPercent: { type: 'number' },
            },
          },
        },
      },
    },
    tab2Market: {
      type: 'object',
      required: ['nearbyComplexes', 'unsoldStats', 'supplyForecast', 'recentCompetitionSummary'],
      properties: {
        nearbyComplexes: {
          type: 'array',
          items: {
            type: 'object',
            required: ['name', 'location', 'price84', 'price59', 'competitionRate', 'status'],
            properties: {
              name: { type: 'string' },
              location: { type: 'string' },
              price84: { type: 'number', description: '만원 단위 숫자' },
              price59: { type: 'number', description: '만원 단위 숫자' },
              competitionRate: { type: 'string' },
              status: { type: 'string' },
            },
          },
        },
        unsoldStats: {
          type: 'array',
          items: {
            type: 'object',
            required: ['period', 'count', 'note'],
            properties: {
              period: { type: 'string' },
              count: { type: 'number' },
              note: { type: 'string' },
            },
          },
        },
        supplyForecast: {
          type: 'array',
          items: {
            type: 'object',
            required: ['year', 'households', 'appropriateDemand'],
            properties: {
              year: { type: 'string' },
              households: { type: 'number' },
              appropriateDemand: { type: 'number' },
            },
          },
        },
        recentCompetitionSummary: { type: 'string' },
      },
    },
    tab3Strategy: {
      type: 'object',
      required: ['sentiment', 'keywords', 'opportunities', 'risks', 'strategy'],
      properties: {
        sentiment: {
          type: 'object',
          required: ['positive', 'neutral', 'negative'],
          properties: {
            positive: { type: 'number' },
            neutral: { type: 'number' },
            negative: { type: 'number' },
          },
        },
        keywords: {
          type: 'array',
          items: {
            type: 'object',
            required: ['text', 'tone'],
            properties: {
              text: { type: 'string' },
              tone: { type: 'string', enum: ['positive', 'neutral', 'negative'] },
            },
          },
        },
        opportunities: { type: 'array', items: { type: 'string' } },
        risks: { type: 'array', items: { type: 'string' } },
        strategy: {
          type: 'object',
          required: ['recommendedPriceBand', 'optimalTiming', 'productAndFinance'],
          properties: {
            recommendedPriceBand: { type: 'string' },
            optimalTiming: { type: 'string' },
            productAndFinance: { type: 'string' },
          },
        },
        unsoldDiscountStatus: {
          type: 'string',
          enum: ['할인없음', '일부혜택', '적극할인'],
          description: '인근 미분양 단지의 계약금 완화·중도금 무이자·잔금유예 등 할인분양 여부',
        },
        unsoldDiscountNote: {
          type: 'string',
          description: '계약금 5%, 중도금 무이자 등 실제 확인된 분양 조건 혜택 요약',
        },
        nearbyLivingComparison: {
          type: 'string',
          description: '주변 기축·신축 단지 대비 실거주 환경(교통·상권·학군) 비교',
        },
      },
    },
    crossBorderCompetitors: {
      type: 'array',
      description: '행정구역이 달라도 반경 5~10km 내 수요자가 직접 비교하는 인접 경쟁 신도시·단지 2~3곳',
      items: {
        type: 'object',
        required: ['regionName', 'complexName', 'price84', 'distanceNote', 'competitiveness'],
        properties: {
          regionName: { type: 'string' },
          complexName: { type: 'string' },
          price84: { type: 'number', description: '전용 84㎡ 기준 가격 (만원 단위 정수)' },
          distanceNote: { type: 'string' },
          competitiveness: { type: 'string' },
        },
      },
    },
    schoolCapacity: {
      type: 'object',
      description: '초·중·고 학군 수용 및 학원가 프리미엄 진단',
      required: ['status', 'note'],
      properties: {
        status: { type: 'string', enum: ['양호', '과밀·협의필요', '신설추진'] },
        note: { type: 'string' },
        secondarySchoolPremium: {
          type: 'string',
          description: '중·고교 학군 선호도 및 배정 여건 요약',
        },
        academyAccessScore: {
          type: 'number',
          description: '인근 학원가 접근성 점수 (0~10 정수)',
        },
        academicScore: {
          type: 'number',
          description: '입시·교과(국영수) 학원 밀집도 및 수준 점수 (0~100 정수)',
        },
        artsSportsScore: {
          type: 'number',
          description: '예체능(피아노·미술·태권도·수영 등) 및 초등 특기적성 학원 분포 점수 (0~100 정수)',
        },
        aiCodingScore: {
          type: 'number',
          description: '코딩·로봇·AI·미래교육 특화 학원 및 디지털 교육 인프라 점수 (0~100 정수)',
        },
        majorAcademyClusters: {
          type: 'string',
          description: '이 동네에서 학원들이 가장 많이 몰려 있는 실제 위치/상권명 (예: 대치 은마사거리, 개포동 학원가 등)',
        },
        artsSportsNote: {
          type: 'string',
          description: '예체능(음악·미술·체육) 학원이 주로 어느 역세권/단지 상가/생활권 쪽에 모여 있는지 쉬운 한국어 1문장',
        },
        futureEduPolicyOutlook: {
          type: 'string',
          description: '향후 5~10년 교육정책 변화(고교학점제·학령인구 감소·AI 교육 도입·학교 신설/통합)가 이 동네에 미칠 영향 1~2문장',
        },
        aiWorkLifeImpact: {
          type: 'string',
          description: 'AI 산업 발전과 유연근무 확산이 이 동네의 미래 5~10년 실거주·일자리 수요에 미칠 영향 1~2문장',
        },
      },
    },
    courtAuction: {
      type: 'object',
      description: '해당 지역 최근 법원 경매 낙찰가율 및 주요 진행·유찰·낙찰 사건 2~4건',
      required: ['recentCasesNote', 'items'],
      properties: {
        avgWinningRatePercent: {
          type: 'number',
          description: '최근 해당 시군구 평균 낙찰가율 (%) - 확인 불가 시 0 또는 null',
        },
        recentCasesNote: {
          type: 'string',
          description: '해당 지역 법원 경매 동향, 낙찰가율 수준, 유찰 분위기 요약',
        },
        items: {
          type: 'array',
          items: {
            type: 'object',
            required: [
              'caseNumber',
              'propertyCategory',
              'address',
              'appraisalManwon',
              'minBidManwon',
              'minBidRatePercent',
              'failedCount',
              'auctionStatus',
            ],
            properties: {
              caseNumber: { type: 'string' },
              propertyCategory: { type: 'string' },
              address: { type: 'string' },
              appraisalManwon: { type: 'number' },
              minBidManwon: { type: 'number' },
              minBidRatePercent: { type: 'number' },
              failedCount: { type: 'number' },
              auctionStatus: { type: 'string' },
              note: { type: 'string' },
              assumedRightsAmountManwon: {
                type: 'number',
                description: '선순위 임차보증금 등 추정 인수금액 (만원, 없으면 0)',
              },
              specialRightsFlags: {
                type: 'array',
                items: { type: 'string' },
                description: '유치권, 법정지상권, 선순위임차인, 지분경매 등 특수권리 목록',
              },
            },
          },
        },
      },
    },
  },
};
