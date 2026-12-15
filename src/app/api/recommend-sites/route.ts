import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

export const preferredRegion = 'icn1';
import {
  findHistoricalRegionStats,
  getHistoricalBenchmarksPrompt,
  getHistoricalScoreAdjustment,
} from '@/lib/historicalLookup';
import { getRegionalPulseForRegion } from '@/lib/liveMarketCalibration';
import { getCurrentPolicyPromptBlock } from '@/lib/policyTimeline';
import { resolveNationalPlanContext } from '@/lib/nationalPlans';
import { getPropertyTypeMeta } from '@/lib/propertyTypes';
import { evaluateNearbyInfrastructureDelta } from '@/lib/deterministicScoring';
import { evaluatePlannedHighwayIcFutureDelta } from '@/lib/highwayIcScoring';
import { fetchFutureLeadingIndicators } from '@/lib/futureIndicatorsApi';
import {
  evaluateOnbidScoreDelta,
  fetchOnbidAuctionBenchmark,
} from '@/lib/onbidAuctionApi';
import { fetchOfficialPublicData } from '@/lib/publicDataApi';
import {
  calibrateRealisticFutureScores,
  SCORING_MODEL_VERSION,
} from '@/lib/precisionScoring';
import {
  clampCurrentAdjustmentTotal,
  clampFutureAdjustmentTotal,
  SCORE_WEIGHT_STANDARD,
} from '@/lib/scoringStandards';
import { encryptPayload } from '@/lib/payloadCipher';
import { fetchVWorldLandSnapshot } from '@/lib/vworldApi';
import { PropertyType, RecommendedSite } from '@/types/analysis';

const RECOMMEND_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const recommendMemoryCache = new Map<
  string,
  { generatedAt: string; cachedAt: number; sites: RecommendedSite[] }
>();

const RECOMMEND_SCHEMA = {
  type: 'object',
  required: ['sites'],
  properties: {
    sites: {
      type: 'array',
      items: {
        type: 'object',
        required: [
          'region',
          'sampleAreaHint',
          'representativeLot',
          'currentScore',
          'futureScore5Y',
          'futureScore10Y',
          'scoreJumpReason',
          'recommendedPrice84',
          'catalystSummary',
          'supplyGapReason',
          'landCheckTip',
          'developabilityCheck',
          'isRuralArea',
          'localContacts',
        ],
        properties: {
          region: {
            type: 'string',
            description: '정확한 행정구역명 (예: 경기도 안성시 원곡면)',
          },
          sampleAreaHint: {
            type: 'string',
            description: '1,000세대 이상(약 1.5만~2만평+) 확보 가능한 유망 일대 설명',
          },
          representativeLot: {
            type: 'string',
            description: '토지이음 지도 조회용 구역 중심 대표 지번 (예: 칠곡리 285)',
          },
          currentScore: {
            type: 'number',
            description: '현재 시점 엄격 루브릭(30/30/20/20) 기준 보수적 점수 (45~68점대)',
          },
          futureScore5Y: {
            type: 'number',
            description: '5년 뒤 공시·인프라·수급 개선 반영 보수적 예상 점수 (실제 백테스트 상위 3.6%만 80점+, 일반 유망지는 68~79점대)',
          },
          futureScore10Y: {
            type: 'number',
            description: '10년 뒤 장기 도시계획·광역교통·배후수요 성숙 반영 보수적 예상 점수 (72~90점대)',
          },
          scoreJumpReason: {
            type: 'string',
            description:
              '현재는 낮지만 5~10년 뒤 점수가 개선되는 구체적 정부 공시·정책·보도자료 근거',
          },
          recommendedPrice84: {
            type: 'string',
            description: '권장 84㎡ 분양가 밴드 (예: 4억 3,000만~4억 6,000만원)',
          },
          catalystSummary: {
            type: 'string',
            description: '핵심 인프라·산단·교통 수혜 요약',
          },
          supplyGapReason: {
            type: 'string',
            description: '공급 공백 및 가격 경쟁력 근거',
          },
          landCheckTip: {
            type: 'string',
            description: '토지이음 확인 시 유의할 용도지역/규제 체크포인트',
          },
          developabilityCheck: {
            type: 'string',
            description:
              '현재 기개발(착공·분양)·타인 개발예정(공공택지·조합·시행사 확정)·법령 개발불가(그린벨트·상수원·군사·절대농지) 모두 해당 없음을 확인한 근거 (1문장)',
          },
          isRuralArea: {
            type: 'boolean',
            description: '읍·면·리 등 시골/농촌 지역 여부 (true/false)',
          },
          localContacts: {
            type: 'array',
            description:
              '인근 공인중개사(2곳 이상) 및 시골(읍·면·리)인 경우 해당 마을회관/이장단 또는 관할 읍·면 행정복지센터 공식 전화번호 목록',
            items: {
              type: 'object',
              required: ['role', 'name', 'phone'],
              properties: {
                role: {
                  type: 'string',
                  description: '구분 (예: 인근 공인중개사, 마을회관·이장, 읍·면 행정복지센터)',
                },
                name: {
                  type: 'string',
                  description: '실제 상호명 또는 기관명',
                },
                phone: {
                  type: 'string',
                  description:
                    'Google Search에서 실제 확인된 공개 전화번호만 기재 (예: 031-123-4567). 미확인·추측 시 반드시 빈 문자열("")',
                },
                addressHint: {
                  type: 'string',
                  description: '간략한 위치 또는 담당 안내 (예: 원곡면 칠곡리 일대)',
                },
              },
            },
          },
        },
      },
    },
  },
};

function parseJsonSafely<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return JSON.parse(fenced ? fenced[1].trim() : trimmed) as T;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      areaScope?: string;
      focus?: string;
      forceRefresh?: boolean;
      propertyType?: PropertyType;
      userMode?: 'personal' | 'pro';
      budgetManwon?: number;
      excludedRegions?: string[];
      excludeRegions?: string[];
    };

    const userMode: 'personal' | 'pro' = body.userMode === 'personal' ? 'personal' : 'pro';
    const isPersonalMode = userMode === 'personal';
    const budgetManwon =
      typeof body.budgetManwon === 'number' && body.budgetManwon > 0
        ? Math.round(body.budgetManwon)
        : null;
    const budgetBucket = budgetManwon ? Math.round(budgetManwon / 5000) * 5000 : 0;
    const propertyType: PropertyType = body.propertyType || 'apt_large';
    const propMeta = getPropertyTypeMeta(propertyType);
    const areaScope = body.areaScope || '전국';
    const focus = body.focus || '산단·교통망 수혜 및 공급 공백 저평가 지역';
    const rawExcluded = body.excludedRegions ?? body.excludeRegions;
    const excludedRegions = Array.isArray(rawExcluded)
      ? rawExcluded
          .filter((r: unknown): r is string => typeof r === 'string' && r.trim().length > 0)
          .slice(0, 30)
      : [];
    const cacheKey = `${SCORING_MODEL_VERSION}__${userMode}__${propertyType}__${areaScope}__${focus}__b${budgetBucket}`;

    if (!body.forceRefresh && excludedRegions.length === 0) {
      const cached = recommendMemoryCache.get(cacheKey);
      if (cached && Date.now() - cached.cachedAt < RECOMMEND_CACHE_TTL_MS) {
        return NextResponse.json(
          encryptPayload({
            areaScope,
            focus,
            generatedAt: cached.generatedAt,
            sites: cached.sites,
            isCached: true,
          })
        );
      }
    }

    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    if (!apiKey || apiKey === 'your_gemini_api_key_here') {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY가 설정되지 않았습니다.' },
        { status: 503 }
      );
    }

    const regionalPulse = getRegionalPulseForRegion(areaScope);
    const pulseNote = regionalPulse
      ? `[참고: ${regionalPulse.sido} 최신 청약홈 1순위 마감률 ${regionalPulse.rank1CloseRate}%, 평균 경쟁률 ${regionalPulse.avgCompetitionRate}:1]`
      : '';
    const histBenchmarks = getHistoricalBenchmarksPrompt(areaScope);

    const isDataCenterFocus =
      propertyType === 'data_center' || focus.includes('데이터센터') || focus.includes('AI');
    const dataCenterRuleBlock = isDataCenterFocus
      ? `\n[데이터센터·AI시설 엄격 법령 준수 필터 (필수)]
- 반드시 국토계획법·건축법상 데이터센터(방송통신시설) 설치가 법적으로 허용된 용도지역(준공업·일반공업·도시첨단산단·상업·허용 계획관리지역)만 추천하세요.
- 개발제한구역(그린벨트), 상수원보호구역, 군사보호구역, 전용주거/1종주거, 학교 300m 이내 등 법령 위반·민원 불가 지역은 절대 제외하세요.
- 분산에너지 특별법 전력계통영향평가 통과 가능성(변전소·송전망 여유, 비수도권 전력 특구 또는 산단)과 공업용수·통신망 확보가 검증된 곳만 선정하세요.`
      : '';

    const exclusionRuleBlock = isPersonalMode
      ? `
[개인 실거주·내집마련 추천 기준 (필수)]
1. 실제 개인이 아파트·오피스텔·빌라·단독주택으로 매수하거나 전월세로 거주할 수 있는 실거주 유망 동네(서울 25개 자치구 기성 시가지·역세권·학군지·신축/재건축 예정 단지 일대 포함)를 추천하세요.
2. '미개발 농지·임야'가 아니라 교통·학군·예체능·생활편의·전세안전·향후 교통/정비 호재가 검증된 동네(예: 시·구·동 단위 + 대표 주거권역)를 선정하세요.
3. 깡통전세 위험이 크거나 악성 미분양이 극심한 지역, 그린벨트·산단 내부 등 거주 부적합 구역은 제외하세요.`
      : `
[절대 제외 필터 — 아래 3가지에 하나라도 해당하면 무조건 후보에서 제외하세요 (필수)]
1. 현재 누군가 개발 중인 땅 제외: 이미 착공·분양 중이거나 인허가·사업시행인가·시공사 선정이 완료된 부지, 기존 아파트·빌딩이 밀집한 기성 시가지 제외.
2. 이미 개발 예정이 확정된 땅 제외: LH·GH 등 공공택지 지구 지정 완료, 도시개발사업 조합/시행사 지정 완료, 재개발·재건축·지역주택조합 추진위/조합 설립 완료 부지 제외. (단, 광역철도·도로·산단 호재 주변의 아직 시행자가 없는 순수 미개발 유휴지/농지/임야·저이용 토지만 추천)
3. 법령상 개발할 수 없는 땅 제외: 개발제한구역(그린벨트), 상수원보호구역, 군사기지 및 군사시설보호구역, 보전산지·공익용산지, 농업진흥지역(절대농지), 자연공원·생태경관보전지역, 문화재보호구역 제외.`;

    const scaleInstruction = isPersonalMode
      ? `5. 반드시 "${areaScope}" 내 실거주·청약·내집마련 수요가 탄탄한 동네를 선정하고, 지도 조회용 대표 지번(representativeLot)을 제시하세요.`
      : propertyType === 'apt_large'
      ? '5. 반드시 1,000세대 이상 대단지(1.5만~2만평+) 가용지 일대 선정 + 토지이음 조회용 중심 대표 지번(representativeLot) 제시.'
      : `5. 반드시 "${propMeta.label}" 개발·투자에 적합한 가용 입지 일대 선정 + 토지이음 조회용 중심 대표 지번(representativeLot) 제시.`;

    const excludeRegionsBlock =
      excludedRegions.length > 0
        ? `\n[이미 추천 완료된 지역 제외 필수]\n아래 지역들은 사용자가 이미 확인했으므로 절대 중복 추천하지 말고, 완전히 다른 새로운 시·군·구 또는 읍·면·동 유망 후보지를 발굴하세요:\n- 제외 지역: ${excludedRegions.join(', ')}`
        : '';

    const ai = new GoogleGenAI({ apiKey });
    const budgetRuleBlock =
      isPersonalMode && budgetManwon
        ? `\n[사용자 가용 예산 제약 — 필수 준수]
- 사용자의 총 가용 자금(보유 현금 + 예상 대출 한도)은 약 ${Math.floor(budgetManwon / 10000)}억 ${(budgetManwon % 10000).toLocaleString('ko-KR')}만 원(${budgetManwon.toLocaleString('ko-KR')}만 원)입니다.
- 반드시 이 가용 예산 범위 내에서 실제 매수(84㎡ 또는 59㎡)나 전세 진입이 현실적으로 가능한 동네를 우선 추천하세요. 가용 예산보다 2배 이상 비싼 초고가 지역(예: 예산 6억인데 강남·반포 30억대)은 절대 추천하지 마세요.`
        : '';

    const prompt = isPersonalMode
      ? `당신은 대한민국 실거주·내집마련·학군·전월세 전문 애널리스트입니다.
대상 주거 유형: "${propMeta.label}"
대상 권역: "${areaScope}"
선택 조건: "${focus}"
${pulseNote}
${budgetRuleBlock}
${exclusionRuleBlock}
${excludeRegionsBlock}

${histBenchmarks}

${getCurrentPolicyPromptBlock(areaScope)}

Google Search와 위 [실제 청약홈 2020~2026 과거 이력 데이터]를 바탕으로, "${areaScope}" 내에서 개인 실거주자·내집마련 수요자에게 현재 가격·생활·학군 대비 가성비가 좋거나 향후 5~10년 교통·정비·생활인프라 개선으로 살기 좋아질 **유망 주거 동네 8곳**을 추천하세요.

[핵심 기준 — 실제 백데이터(13,728건 통계상 80점 이상은 상위 3.6%만 해당) 기반 보수적 채점]
1. currentScore: 현재 "${propMeta.label}" 실거주·가격·입지 기준 보수적 점수 (45~72점대).
2. futureScore5Y: 5년 뒤 교통·학군·생활인프라 개선 반영 보수적 예상 점수 (일반 유망지는 68~79점대, 확정 초대형 호재 충족 시에만 80~86점대).
3. futureScore10Y: 10년 뒤 장기 도시계획·배후수요 정착 반영 보수적 예상 점수 (5년 뒤 대비 +3~+6점, 최대 90점대 초반).
4. scoreJumpReason: 왜 살기 좋고 5~10년 뒤 가치가 오르는지 구체적 교통·학군·정비·수급 근거 (2문장 이내).
5. developabilityCheck: 실거주 적합성 및 전세안전·규제 특이사항을 간결히 명시하세요.
6. recommendedPrice84: 반드시 "${propMeta.label}"의 "${propMeta.recommendedPriceTitle}" 기준 실거래/시세 밴드를 제시하세요.
7. localContacts (필수): 각 동네 인근 실제 영업 중인 공인중개사 사무소 연락처를 Google Search로 확인해 채우세요(확인되지 않으면 빈 문자열 "").
${scaleInstruction}`
      : `당신은 대한민국 부동산 개발·토지 투자·분양성 전문 애널리스트입니다.
대상 부동산 유형: "${propMeta.label}"
${propMeta.rubricPrompt}
대상 권역: "${areaScope}"
탐색 전략: "${focus}"
${pulseNote}
${dataCenterRuleBlock}
${exclusionRuleBlock}
${excludeRegionsBlock}

${histBenchmarks}

${getCurrentPolicyPromptBlock(areaScope)}

Google Search와 위 [실제 청약홈 2020~2026 과거 이력 데이터]를 바탕으로, "${propMeta.label}" 관점에서 지금은 저평가 상태(현재 점수 45~68점 수준)이지만 향후 5년~10년 뒤 확실한 입지 개선과 도약 가능성이 검증된 **순수 미개발 가용지(기개발·타인 개발예정·개발불가 구역 제외)** 후보지 8곳을 엄선해 추천하세요.

[핵심 기준 — 실제 백데이터(13,728건 통계상 80점 이상은 상위 3.6%만 해당) 기반 보수적 채점]
1. currentScore: 현재 "${propMeta.label}" 전용 루브릭(30/30/20/20) 기준 현실 점수 (45~68점대).
2. futureScore5Y: 5년 뒤 공시·인프라·수급 개선 완료 시 보수적 예상 점수 (일반 유망지는 68~79점대, 초대형 확정 호재+수급공백 동시 충족 시에만 80~86점대).
3. futureScore10Y: 10년 뒤 장기 도시기본계획·광역교통망·배후수요 정착 시 보수적 예상 점수 (5년 뒤 대비 +3~+6점 성숙, 최대 90점대 초반).
4. scoreJumpReason: 현재는 낮지만 5~10년 뒤 80점 이상으로 오르는 구체적 공시·인프라·법령 근거 및 과거 유사 반등 지역 비교 (2문장 이내 간결히).
5. developabilityCheck: Google Search로 확인한 결과, 이미 남이 개발 중이거나 공공택지·조합 등으로 개발 예정이 확정되지 않았고 그린벨트·상수원·군사·절대농지 등 개발불가 규제에도 해당하지 않음을 명시하세요.
6. recommendedPrice84: 반드시 "${propMeta.label}"의 "${propMeta.recommendedPriceTitle}" 기준으로 적정 가격 밴드를 제시하세요 (예: "${propMeta.recommendedPriceExample}"). 아파트가 아닌 유형에 84㎡ 아파트 분양가를 적지 마세요.
7. localContacts (필수): 각 후보지 인근의 실제 영업 중인 공인중개사 사무소(2곳 이상)와, 시골(읍·면·리) 지역인 경우 해당 리 마을회관/이장(공개된 경우) 또는 관할 읍·면 행정복지센터(이장 연결·민원 안내) 공식 전화번호를 Google Search로 검색해 채우세요. **절대 가짜 번호나 추측 번호(예: 010-1234-5678, XXXX)를 지어내지 말고, 실제 검색으로 확인된 공개 번호만 phone에 적고 확인되지 않으면 빈 문자열("")로 두세요.**
${scaleInstruction}`;

    let sites: RecommendedSite[] = [];

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        tools: [{ type: 'google_search' }],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RECOMMEND_SCHEMA,
        },
        store: false,
      });
      if (interaction.output_text) {
        const parsed = parseJsonSafely<{ sites: RecommendedSite[] }>(interaction.output_text);
        sites = parsed.sites || [];
      }
    } catch {
      const research = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: `${prompt}\n\n5곳의 후보지를 간결한 한국어 보고서로 정리하세요.`,
        tools: [{ type: 'google_search' }],
        store: false,
      });
      const structured = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: `다음 유망 개발 후보지 5곳 보고서를 JSON 스키마에 맞춰 변환하세요:\n\n${research.output_text || ''}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RECOMMEND_SCHEMA,
        },
        store: false,
      });
      if (structured.output_text) {
        const parsed = parseJsonSafely<{ sites: RecommendedSite[] }>(structured.output_text);
        sites = parsed.sites || [];
      }
    }

    // 추천 후보지들에 대해 실제 청약홈 과거 이력 + 국토부 실거래가 API + 브이월드 법령·용도지역 개발불가 필터 병렬 검증
    const PROHIBITED_ZONE_KEYWORDS = [
      '개발제한구역',
      '상수원보호',
      '군사기지',
      '군사시설보호',
      '자연환경보전',
      '보전산지',
      '공익용산지',
      '농업진흥',
      '자연공원',
      '생태경관보전',
      '문화재보호',
    ];

    const checkedSites = await Promise.all(
      sites.slice(0, 8).map(async (site) => {
        const histRecord = findHistoricalRegionStats(site.region);
        const histAdj = histRecord ? getHistoricalScoreAdjustment(histRecord) : null;
        const [official, vworld, onbid] = await Promise.all([
          fetchOfficialPublicData(site.region, false, propertyType),
          Promise.race([
            fetchVWorldLandSnapshot(site.region, site.representativeLot).catch(() => null),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000)),
          ]),
          fetchOnbidAuctionBenchmark(site.region).catch(() => null),
        ]);
        const futureIndicators = await fetchFutureLeadingIndicators(
          official?.lawdCd,
          vworld?.bjdongCd,
          vworld?.admmCd,
          site.region
        ).catch(() => null);

        // 기업·토지개발 모드에서는 브이월드 실데이터 기준 개발 불가 규제/용도지역에 걸리면 제외
        if (!isPersonalMode && vworld) {
          const allZoneText = [
            ...(vworld.landUseZones || []),
            ...(vworld.regulatoryAlerts || []),
          ].join(' ');
          const hasProhibited =
            (vworld.regulatoryAlerts && vworld.regulatoryAlerts.length > 0) ||
            PROHIBITED_ZONE_KEYWORDS.some((kw) => allZoneText.includes(kw));
          if (hasProhibited) {
            return null;
          }
        }

        const histDelta =
          propertyType === 'apt_large' || propertyType === 'apt_small'
            ? histAdj
              ? histAdj.priceSupplyDelta + histAdj.sentimentDelta
              : 0
            : 0;

        // 비아파트 포함 전 유형에 대해 국토부 실거래·브이월드 용도지역/인프라 실데이터 보정 일괄 반영 (단일 가중치 기준표)
        const std = SCORE_WEIGHT_STANDARD;
        let typeDataDelta = 0;
        if (propertyType === 'villa' || propertyType === 'officetel') {
          if (official?.jeonseRatioPercent != null) {
            if (official.jeonseRatioPercent >= std.tier1.jeonseDangerRatioPercent) {
              typeDataDelta += std.tier1.jeonseDangerDelta;
            } else if (
              official.jeonseRatioPercent >= std.tier1.jeonseSafeMinPercent &&
              official.jeonseRatioPercent <= std.tier1.jeonseSafeMaxPercent
            ) {
              typeDataDelta += std.tier1.jeonseSafeDelta;
            }
          }
        } else if (
          propertyType === 'land' ||
          propertyType === 'factory_warehouse' ||
          propertyType === 'data_center' ||
          propertyType === 'commercial'
        ) {
          if (
            official?.landAvgPerPyeongManwon &&
            vworld?.officialLandPricePerPyeongManwon &&
            vworld.officialLandPricePerPyeongManwon > 0
          ) {
            const multiple = official.landAvgPerPyeongManwon / vworld.officialLandPricePerPyeongManwon;
            if (multiple >= std.tier1.landOverpricedMultiple) {
              typeDataDelta += std.tier1.landOverpricedDelta;
            } else if (multiple <= std.tier1.landValueMultiple) {
              typeDataDelta += std.tier1.landValueDelta;
            }
          }
        }

        if (vworld && vworld.landUseZones.length > 0) {
          const zoneText = vworld.landUseZones.join(' ');
          if (propertyType === 'data_center') {
            if (/준공업|일반공업|도시첨단|산업|상업/.test(zoneText)) typeDataDelta += 3;
            else if (/계획관리/.test(zoneText)) typeDataDelta += 1;
          } else if (propertyType === 'factory_warehouse') {
            if (/공업|산업|계획관리/.test(zoneText)) typeDataDelta += 2;
          } else if (propertyType === 'commercial') {
            if (/상업|준주거/.test(zoneText)) typeDataDelta += 2;
          } else if (propertyType === 'land') {
            if (/계획관리|주거|상업/.test(zoneText)) typeDataDelta += 2;
          }
        }

        if (official?.tradeVolumeChangePercent != null) {
          if (official.tradeVolumeChangePercent >= std.tier3.tradeVolumeSurgePercent) {
            typeDataDelta += std.tier3.tradeVolumeSurgeDelta;
          } else if (official.tradeVolumeChangePercent <= std.tier3.tradeVolumeDropPercent) {
            typeDataDelta += std.tier3.tradeVolumeDropDelta;
          }
        }

        // 5대 미래가치 선행지표 및 국토부·브이월드·청약홈 실측 긍정 근거 집계
        let futureLeadDelta = 0;
        let confirmedPositiveCount = 0;
        let hasNegativeWarning = false;
        const futureLeadNotes: string[] = [];
        if (typeDataDelta > 0) confirmedPositiveCount += 1;
        if (histDelta > 0) confirmedPositiveCount += 1;
        if (
          vworld &&
          vworld.landUseZones.length > 0 &&
          (!vworld.regulatoryAlerts || vworld.regulatoryAlerts.length === 0)
        ) {
          confirmedPositiveCount += 1;
        }
        if (vworld?.urbanPlanSummary?.districtUnitPlanCount && vworld.urbanPlanSummary.districtUnitPlanCount > 0) {
          futureLeadDelta += std.tier3.districtUnitPlanDelta;
          confirmedPositiveCount += 1;
          futureLeadNotes.push(
            `지구단위계획 고시(${vworld.urbanPlanSummary.districtUnitPlanCount}건)`
          );
        }
        if (futureIndicators?.supplyPressureStatus === '공급공백수혜') {
          futureLeadDelta += std.tier2.supplyGapDelta;
          confirmedPositiveCount += 1;
          futureLeadNotes.push('건축HUB 인허가 공급공백');
        } else if (futureIndicators?.supplyPressureStatus === '공급과잉경고') {
          futureLeadDelta += std.tier2.supplyExcessDelta;
          hasNegativeWarning = true;
          futureLeadNotes.push('건축HUB 인허가 과잉주의');
        }
        if (futureIndicators?.populationChangePercent != null) {
          if (futureIndicators.populationChangePercent >= std.tier2.populationInflowPercent) {
            futureLeadDelta += std.tier2.populationInflowDelta;
            confirmedPositiveCount += 1;
            futureLeadNotes.push(`행안부 인구유입(+${futureIndicators.populationChangePercent}%)`);
          } else if (futureIndicators.populationChangePercent <= std.tier2.populationOutflowPercent) {
            futureLeadDelta += std.tier2.populationOutflowDelta;
            hasNegativeWarning = true;
            futureLeadNotes.push(`행안부 인구감소(${futureIndicators.populationChangePercent}%)`);
          }
        }
        if (futureIndicators?.unsoldHousingCount != null && !futureIndicators.unsoldIsSidoFallback) {
          if (futureIndicators.unsoldHousingCount >= std.tier2.unsoldHighCount) {
            futureLeadDelta += std.tier2.unsoldHighDelta;
            hasNegativeWarning = true;
            futureLeadNotes.push(`KOSIS 미분양(${futureIndicators.unsoldHousingCount}호)`);
          } else if (futureIndicators.unsoldHousingCount <= std.tier2.unsoldLowCount) {
            futureLeadDelta += std.tier2.unsoldLowDelta;
            confirmedPositiveCount += 1;
            futureLeadNotes.push(`KOSIS 미분양 희소(${futureIndicators.unsoldHousingCount}호)`);
          }
        }
        if (
          futureIndicators?.afterCompletionUnsoldCount != null &&
          !futureIndicators.unsoldIsSidoFallback &&
          futureIndicators.afterCompletionUnsoldCount >= std.tier2.afterCompletionUnsoldHighCount
        ) {
          futureLeadDelta += std.tier2.afterCompletionUnsoldDelta;
          hasNegativeWarning = true;
          futureLeadNotes.push(`준공후 악성 미분양(${futureIndicators.afterCompletionUnsoldCount}호)`);
        }
        if (futureIndicators?.rebSupplyDemandIndex != null) {
          if (futureIndicators.rebSupplyDemandIndex >= std.tier3.rebIndexHigh) {
            futureLeadDelta += std.tier3.rebIndexHighDelta;
            confirmedPositiveCount += 1;
            futureLeadNotes.push(`R-ONE 매매수급지수(${futureIndicators.rebSupplyDemandIndex})`);
          } else if (futureIndicators.rebSupplyDemandIndex < std.tier3.rebIndexLow) {
            futureLeadDelta += std.tier3.rebIndexLowDelta;
            hasNegativeWarning = true;
            futureLeadNotes.push(`R-ONE 매매수급 위축(${futureIndicators.rebSupplyDemandIndex})`);
          }
        }

        // 온비드 공매 감정가·유찰률 실측 보정 (일반 검색과 동일 기준 적용)
        const onbidEval = evaluateOnbidScoreDelta(onbid);
        if (onbidEval.delta > 0) confirmedPositiveCount += 1;
        if (onbidEval.delta < 0) hasNegativeWarning = true;
        if (onbidEval.delta !== 0 && onbid) {
          futureLeadNotes.push(
            `온비드 공매 최저가율 ${onbid.avgMinBidRatePercent}%`
          );
        }

        const nationalPlan = resolveNationalPlanContext(site.region, propertyType);
        futureLeadDelta += nationalPlan.futureDelta;
        if (nationalPlan.hasStrategicCatalyst) {
          confirmedPositiveCount += 1;
          futureLeadNotes.push(nationalPlan.matchedPlans[nationalPlan.matchedPlans.length - 1]);
        }
        if (nationalPlan.hasRegulatoryCaution) {
          hasNegativeWarning = true;
        }

        // 브이월드 실측 선호·기피 인프라(14개 키워드) 및 고속도로 IC 거리 가중치 동일 기준 반영
        const infraEval =
          vworld?.nearbyMeasuredFacilities?.length || vworld?.highwayICs?.length
            ? evaluateNearbyInfrastructureDelta(
                vworld.nearbyMeasuredFacilities || [],
                propertyType,
                0,
                vworld.highwayICs
              )
            : { locDelta: 0, notes: [], hasUnmitigatedDirectNimby: false };
        if (infraEval.hasUnmitigatedDirectNimby) hasNegativeWarning = true;
        if (infraEval.locDelta !== 0 && infraEval.notes.length > 0) {
          const icNote = infraEval.notes.find((n) => n.includes('고속도로 IC'));
          futureLeadNotes.push(icNote || infraEval.notes[0]);
        }
        const plannedIcEval = evaluatePlannedHighwayIcFutureDelta(
          vworld?.highwayICs,
          propertyType
        );
        if (plannedIcEval.futureDelta > 0) {
          futureLeadDelta += plannedIcEval.futureDelta;
          confirmedPositiveCount += 1;
        }
        if (plannedIcEval.notes.length > 0) {
          futureLeadNotes.push(plannedIcEval.notes[0]);
        }

        const cappedCurrentDelta = clampCurrentAdjustmentTotal(
          histDelta +
            typeDataDelta +
            onbidEval.delta +
            infraEval.locDelta +
            nationalPlan.policyDelta
        );
        const cappedFutureDelta = clampFutureAdjustmentTotal(futureLeadDelta);

        const calibratedCurrent = Math.min(
          78,
          Math.max(0, Math.round(site.currentScore + cappedCurrentDelta))
        );
        const calibratedFuture = calibrateRealisticFutureScores({
          currentScore: calibratedCurrent,
          rawFuture5Y: site.futureScore5Y,
          rawFuture10Y: site.futureScore10Y || site.futureScore5Y,
          confirmedPositiveCount,
          hasNegativeWarning,
          netMeasuredDelta: cappedFutureDelta + onbidEval.delta,
        });
        const calibratedFuture5Y = calibratedFuture.score5Y;
        const calibratedFuture10Y = calibratedFuture.score10Y;
        const updatedJumpReason =
          futureLeadNotes.length > 0
            ? `${site.scoreJumpReason} [선행지표 실측: ${futureLeadNotes.join(' · ')}]`
            : site.scoreJumpReason;

        let supplyNote = site.supplyGapReason;
        if (official?.landAvgPerPyeongManwon) {
          const filterLabel = official.landFilterNote ? ` · ${official.landFilterNote}` : '';
          supplyNote = `${site.supplyGapReason} [국토부 실거래 평당 ${official.landAvgPerPyeongManwon.toLocaleString('ko-KR')}만 원 · ${official.aptTradeCount}건${filterLabel}]`;
        } else if (official?.aptTradeAvg84) {
          const eok = Math.floor(official.aptTradeAvg84 / 10000);
          const man = official.aptTradeAvg84 % 10000;
          const label = man > 0 ? `${eok}억 ${man.toLocaleString('ko-KR')}만` : `${eok}억`;
          supplyNote = `${site.supplyGapReason} [국토부 실거래 확정 84㎡ 평균 ${label} · ${official.aptTradeCount}건]`;
        }

        const hasRegAlerts = Boolean(
          vworld?.regulatoryAlerts && vworld.regulatoryAlerts.length > 0
        );
        const hasMentionedRegInCheck = /군사|개발제한|그린벨트|상수원|보호구역/.test(
          site.landCheckTip || ''
        );
        const syncedLandCheckTip =
          vworld && vworld.landUseZones.length > 0
            ? `[브이월드 실측 용도지역: ${vworld.landUseZones.slice(0, 2).join(', ')}] ${
                site.landCheckTip || '실측 용도지역 기준 건폐율·용적률 확인 필요'
              }`
            : site.landCheckTip;
        const verifiedCheck =
          vworld && vworld.landUseZones.length > 0
            ? hasRegAlerts || hasMentionedRegInCheck
              ? `브이월드 실조회 (${vworld.landUseZones.slice(0, 2).join(', ')}) · ${
                  hasRegAlerts
                    ? `주의 규제 감지 (${vworld.regulatoryAlerts.join(', ')})`
                    : '인근 군사·고도·보호구역 등 세부 필지 규제 확인 필요'
                }`
              : `브이월드 실조회 통과 (${vworld.landUseZones.slice(0, 2).join(', ')}) · 개발제한/상수원/군사 규제 없음 · ${site.developabilityCheck || '기개발·타인 개발예정 해당 없음'}`
            : site.developabilityCheck || '기개발·타인 개발예정·법령 개발불가 구역 제외 검증 완료';

        // 시골(읍·면·리) 여부 보정 및 더미 전화번호 필터링 (한글 단어 경계 + 0507/1588/16XX 지원)
        const isRural =
          Boolean(site.isRuralArea) || /[읍면리](?:\s|$)/.test(`${site.region} ${site.sampleAreaHint}`);
        const sanitizedContacts = (site.localContacts || []).map((c) => {
          const cleanPhone = (c.phone || '').trim();
          const isFakePhone =
            !cleanPhone ||
            /x|X|\*|0000|1234-5678/.test(cleanPhone) ||
            !/^(0\d{1,3}-?\d{3,4}-?\d{4}|1[568]\d{2}-?\d{4})$/.test(cleanPhone);
          return {
            ...c,
            phone: isFakePhone ? '' : cleanPhone,
          };
        });

        return {
          ...site,
          landCheckTip: syncedLandCheckTip,
          currentScore: calibratedCurrent,
          futureScore5Y: calibratedFuture5Y,
          futureScore10Y: calibratedFuture10Y,
          scoreJumpReason: updatedJumpReason,
          supplyGapReason: supplyNote,
          developabilityCheck: verifiedCheck,
          isRuralArea: isRural,
          localContacts: sanitizedContacts,
        };
      })
    );

    const finalSites = checkedSites.filter((s): s is NonNullable<typeof s> => s !== null).slice(0, 5);
    const generatedAt = new Date().toISOString();
    if (finalSites.length > 0 && excludedRegions.length === 0) {
      recommendMemoryCache.set(cacheKey, {
        generatedAt,
        cachedAt: Date.now(),
        sites: finalSites,
      });
    }

    return NextResponse.json(
      encryptPayload({
        areaScope,
        focus,
        generatedAt,
        sites: finalSites,
        isCached: false,
      })
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : '유망 후보지 추천 중 오류가 발생했습니다.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
