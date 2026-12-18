import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import {
  findHistoricalRegionStats,
  getHistoricalScoreAdjustment,
} from '@/lib/historicalLookup';
import { getRegionalPulseForRegion } from '@/lib/liveMarketCalibration';
import { getPersonalAssetMeta } from '@/lib/propertyTypes';
import { fetchFutureLeadingIndicators } from '@/lib/futureIndicatorsApi';
import { fetchOfficialPublicData } from '@/lib/publicDataApi';
import { evaluateNearbyInfrastructureDelta } from '@/lib/deterministicScoring';
import { evaluatePlannedHighwayIcFutureDelta } from '@/lib/highwayIcScoring';
import { resolveNationalPlanContext } from '@/lib/nationalPlans';
import { calibrateRealisticFutureScores } from '@/lib/precisionScoring';
import {
  clampCurrentAdjustmentTotal,
  clampFutureAdjustmentTotal,
  SCORE_WEIGHT_STANDARD,
} from '@/lib/scoringStandards';
import { fetchVWorldLandSnapshot } from '@/lib/vworldApi';
import { getCachedRegionAnalysis, normalizeRegionKey } from '@/lib/cache';
import { PersonalAssetType, TransactionType } from '@/types/analysis';

export const preferredRegion = 'icn1';

export interface PersonalAiSearchHistoryItem {
  query: string;
  summary?: string;
}

export interface PersonalAiRecommendation {
  region: string;
  assetType: PersonalAssetType;
  transactionType: TransactionType;
  estimatedScore: number;
  futureScore5Y: number;
  priceRange: string;
  matchBadges: string[];
  dataEvidence: string[];
  verifiedCount: number;
  reason: string;
  caution: string;
}

export interface PersonalAiSearchResponse {
  answerSummary: string;
  parsedCriteria: string[];
  recommendations: PersonalAiRecommendation[];
  followUpSuggestions: string[];
}

const PERSONAL_AI_SCHEMA = {
  type: 'object',
  required: ['answerSummary', 'parsedCriteria', 'recommendations', 'followUpSuggestions'],
  properties: {
    answerSummary: {
      type: 'string',
      description: '사용자 조건을 종합해 1~2문장으로 친절하고 명확하게 답하는 한국어 요약',
    },
    parsedCriteria: {
      type: 'array',
      items: { type: 'string' },
      description:
        '현재까지 누적 반영된 핵심 조건 태그 3~6개 (예: 서울권, 5인 가족(84㎡+), 예산 8억 내외, 역세권, 초중고 도보권)',
    },
    recommendations: {
      type: 'array',
      items: {
        type: 'object',
        required: [
          'region',
          'assetType',
          'transactionType',
          'priceRange',
          'matchBadges',
          'reason',
          'caution',
        ],
        properties: {
          region: {
            type: 'string',
            description:
              '정확한 시·구·동 행정구역명 (예: 서울특별시 성북구 길음동, 서울특별시 노원구 중계동)',
          },
          assetType: {
            type: 'string',
            enum: ['apt', 'officetel', 'villa', 'commercial', 'house', 'land'],
            description: '조건에 가장 적합한 부동산 자산 유형',
          },
          transactionType: {
            type: 'string',
            enum: ['presale', 'purchase', 'rent'],
            description: '조건에 가장 적합한 거래 방식 (분양/매매/전월세)',
          },
          priceRange: {
            type: 'string',
            description: '조건 평형·유형 기준 현실 시세/전세가/분양가 범위 (예: 매매 7.8억~8.9억 · 84㎡)',
          },
          matchBadges: {
            type: 'array',
            items: { type: 'string' },
            description: '사용자 조건과 맞물리는 핵심 포인트 3개 (짧은 키워드)',
          },
          reason: {
            type: 'string',
            description: '역세권·학군·예산·가족수 등 조건에 왜 맞는지 구체적 근거 1~2문장',
          },
          caution: {
            type: 'string',
            description: '실거주·계약 전 꼭 체크할 유의점 1문장 (연식, 경사, 전세가율, 공실 등)',
          },
        },
      },
    },
    followUpSuggestions: {
      type: 'array',
      items: { type: 'string' },
      description:
        '사용자가 바로 눌러 이어서 좁혀볼 수 있는 추가 검색 질문 3개 (예: "예산 1억 낮춰서 다시 찾아줘")',
    },
  },
};

function parseJsonSafely<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      query?: string;
      history?: PersonalAiSearchHistoryItem[];
      currentAssetType?: PersonalAssetType;
      currentTransactionType?: TransactionType;
      annualIncomeManwon?: number;
      cashManwon?: number;
    };

    const query = (body.query || '').trim();
    if (!query) {
      return NextResponse.json({ error: '검색 조건을 입력하거나 말씀해 주세요.' }, { status: 400 });
    }

    const history = Array.isArray(body.history) ? body.history.slice(-6) : [];
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY가 설정되지 않아 AI 자연어 검색을 실행할 수 없습니다.' },
        { status: 500 }
      );
    }

    const historyBlock =
      history.length > 0
        ? `[이전 대화 누적 조건 — 반드시 모두 유지하면서 새 조건을 반영·수정하세요]\n${history
            .map((h, i) => `${i + 1}. 사용자: "${h.query}"${h.summary ? ` → 해석: ${h.summary}` : ''}`)
            .join('\n')}`
        : '[첫 번째 검색 요청입니다]';

    const userContextBlock = [
      body.currentAssetType ? `현재 선택 자산유형 참고: ${body.currentAssetType}` : '',
      body.currentTransactionType ? `현재 선택 거래유형 참고: ${body.currentTransactionType}` : '',
      body.annualIncomeManwon ? `참고 연소득: ${body.annualIncomeManwon.toLocaleString('ko-KR')}만원` : '',
      body.cashManwon ? `참고 보유현금: ${body.cashManwon.toLocaleString('ko-KR')}만원` : '',
    ]
      .filter(Boolean)
      .join(' / ');

    const prompt = `당신은 대한민국 실수요자·일반 개인의 조건 키워드를 추출해 적합한 행정구역(동네)만 찾아주는 검색 도우미입니다.
${historyBlock}

[이번 사용자 요청]
"${query}"

${userContextBlock ? `[사용자 기본 참고 정보] ${userContextBlock}` : ''}

위 발화에서 조건 키워드(예: 가족 구성원, 예산, 희망 지역, 역세권, 초중고 도보권, 학원가, 아파트/빌라/오피스텔/상가/단독/토지, 매매/전월세/분양)만 추출하여 **조건에 가장 잘 맞는 대한민국 실제 행정구역(시·구·동 단위) 4곳**을 찾아주세요. (점수는 우리 DB 채점 엔진이 별도로 실측 계산하므로 점수 추론은 하지 마세요.)

[필수 준수 사항]
1. parsedCriteria에는 영문 코드(apt, purchase 등)를 절대 쓰지 말고 순수 한글 키워드만 담으세요.
2. 이전 대화 히스토리가 있다면 앞선 조건을 유지하면서 이번 요청 조건을 더해 좁혀주세요.
3. 사용자가 특정 유형을 말하지 않았다면 주거 조건일 경우 'apt' 또는 예산에 따라 'villa', 상가·창업이면 'commercial', 수익형 원룸·투룸이면 'officetel'을 고르세요.
4. 거래 방식(presale/purchase/rent)도 발화에 맞게 선택하세요.
5. region은 반드시 "서울특별시 노원구 중계동"처럼 시/도 + 시/군/구 + 읍/면/동의 정확한 행정구역명으로 적으세요.
6. 모든 설명은 초보자도 바로 이해할 수 있는 쉬운 한국어 존댓말로 간결하게 작성하세요.`;

    const ai = new GoogleGenAI({ apiKey });
    let rawResult: PersonalAiSearchResponse | null = null;

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        tools: [{ type: 'google_search' }],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: PERSONAL_AI_SCHEMA,
        },
        store: false,
      });

      if (interaction.output_text) {
        rawResult = parseJsonSafely<PersonalAiSearchResponse>(interaction.output_text);
      }
    } catch {
      const research = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: `${prompt}\n\n조건에 맞는 4곳의 동네와 가격대, 추천 이유, 유의점을 정리하세요.`,
        tools: [{ type: 'google_search' }],
        store: false,
      });
      const structured = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: `다음 부동산 맞춤 추천 결과를 JSON 스키마에 맞춰 변환하세요:\n\n${research.output_text || ''}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: PERSONAL_AI_SCHEMA,
        },
        store: false,
      });
      if (structured.output_text) {
        rawResult = parseJsonSafely<PersonalAiSearchResponse>(structured.output_text);
      }
    }

    if (!rawResult || !Array.isArray(rawResult.recommendations)) {
      return NextResponse.json(
        { error: 'AI 추천 결과를 생성하지 못했습니다. 조건을 조금 다르게 입력해 주세요.' },
        { status: 502 }
      );
    }

    // 후보 동네들에 대해 실제 공적 데이터(과거 청약홈 이력·국토부 실거래가·브이월드·미래 선행지표·시장 펄스) 병렬 실측 검증
    const verifiedRecommendations: PersonalAiRecommendation[] = await Promise.all(
      rawResult.recommendations.slice(0, 4).map(async (rawItem) => {
        const item = {
          ...rawItem,
          transactionType: rawItem.assetType === 'land' ? ('purchase' as const) : rawItem.transactionType,
        };
        const mappedPropertyType = getPersonalAssetMeta(item.assetType).mappedPropertyType;
        const normalizedKey = normalizeRegionKey(item.region);
        const cacheKey =
          mappedPropertyType === 'apt_large'
            ? normalizedKey
            : `${mappedPropertyType}::${normalizedKey}`;
        const cachedAnalysis = getCachedRegionAnalysis(cacheKey);
        const histRecord = findHistoricalRegionStats(item.region);
        const histAdj = histRecord ? getHistoricalScoreAdjustment(histRecord) : null;
        const pulse = getRegionalPulseForRegion(item.region);

        const [official, vworld] = await Promise.all([
          fetchOfficialPublicData(item.region, false, mappedPropertyType).catch(() => null),
          fetchVWorldLandSnapshot(item.region).catch(() => null),
        ]);

        const futureIndicators = await fetchFutureLeadingIndicators(
          official?.lawdCd,
          vworld?.bjdongCd,
          vworld?.admmCd,
          item.region
        ).catch(() => null);

        const std = SCORE_WEIGHT_STANDARD;
        const dataEvidence: string[] = [];
        let verifiedCount = 0;
        let dataDelta = 0;
        let futureDelta = 0;
        let confirmedPositiveCount = 0;
        let hasNegativeWarning = false;

        // 1. 국토부 실거래가·전세가율·거래량 실측 (단일 가중치 기준표 적용)
        if (official && (official.aptTradeAvg84 || official.landAvgPerPyeongManwon || official.jeonseRatioPercent)) {
          verifiedCount += 1;
          if (official.aptTradeAvg84) {
            const tradeEok = (official.aptTradeAvg84 / 10000).toFixed(1);
            dataEvidence.push(`국토부 실거래 84㎡ 평균 ${tradeEok}억 (${official.aptTradeCount}건)`);
          } else if (official.landAvgPerPyeongManwon) {
            dataEvidence.push(`실거래 토지 평당 ${official.landAvgPerPyeongManwon.toLocaleString('ko-KR')}만`);
          }
          if (typeof official.jeonseRatioPercent === 'number' && official.jeonseRatioPercent > 0) {
            dataEvidence.push(`전세가율 ${official.jeonseRatioPercent}%`);
            if (official.jeonseRatioPercent >= std.tier1.jeonseDangerRatioPercent) {
              dataDelta += std.tier1.jeonseDangerDelta;
              hasNegativeWarning = true;
            } else if (
              official.jeonseRatioPercent >= std.tier1.jeonseSafeMinPercent &&
              official.jeonseRatioPercent <= std.tier1.jeonseSafeMaxPercent
            ) {
              dataDelta += std.tier1.jeonseSafeDelta;
              confirmedPositiveCount += 1;
            }
          }
          if (typeof official.tradeVolumeChangePercent === 'number') {
            if (official.tradeVolumeChangePercent >= std.tier3.tradeVolumeSurgePercent) {
              dataDelta += std.tier3.tradeVolumeSurgeDelta;
              confirmedPositiveCount += 1;
            } else if (official.tradeVolumeChangePercent <= std.tier3.tradeVolumeDropPercent) {
              dataDelta += std.tier3.tradeVolumeDropDelta;
            }
          }
        }

        // 2. 과거 청약홈 2020~2026 DB 이력 & 실시간 시장 펄스
        if (histRecord && histAdj) {
          verifiedCount += 1;
          dataEvidence.push(
            `과거 청약 ${histRecord.totalComplexes}개 단지 평균 ${histRecord.overallAvgComp.toFixed(1)}:1`
          );
          dataDelta += histAdj.priceSupplyDelta + histAdj.sentimentDelta;
          if (histAdj.priceSupplyDelta + histAdj.sentimentDelta > 0) {
            confirmedPositiveCount += 1;
          }
        } else if (pulse) {
          dataEvidence.push(`최근 청약 펄스 ${pulse.avgCompetitionRate.toFixed(1)}:1`);
        }

        // 3. 브이월드 용도지역·공시지가·규제·인프라·고속도로 IC 실측
        if (vworld && (vworld.landUseZones.length > 0 || vworld.officialLandPricePerPyeongManwon || vworld.highwayICs?.length)) {
          verifiedCount += 1;
          if (vworld.landUseZones.length > 0) {
            dataEvidence.push(`용도지역: ${vworld.landUseZones[0]}`);
          }
          if (vworld.regulatoryAlerts && vworld.regulatoryAlerts.length > 0) {
            dataDelta += std.tier1.regulatoryAlertDelta;
            hasNegativeWarning = true;
          } else {
            confirmedPositiveCount += 1;
          }
          if (
            vworld.urbanPlanSummary &&
            vworld.urbanPlanSummary.districtUnitPlanCount > 0
          ) {
            futureDelta += std.tier3.districtUnitPlanDelta;
            confirmedPositiveCount += 1;
          }
          const infraEval =
            vworld.nearbyMeasuredFacilities?.length || vworld.highwayICs?.length
              ? evaluateNearbyInfrastructureDelta(
                  vworld.nearbyMeasuredFacilities || [],
                  mappedPropertyType,
                  0,
                  vworld.highwayICs
                )
              : { locDelta: 0, notes: [], hasUnmitigatedDirectNimby: false };
          if (infraEval.locDelta !== 0) {
            dataDelta += infraEval.locDelta;
            if (infraEval.locDelta > 0) confirmedPositiveCount += 1;
            const icNote = infraEval.notes.find((n) => n.includes('고속도로 IC'));
            if (icNote) dataEvidence.push(icNote);
          }
          if (infraEval.hasUnmitigatedDirectNimby) {
            hasNegativeWarning = true;
          }
          const plannedIcEval = evaluatePlannedHighwayIcFutureDelta(
            vworld.highwayICs,
            mappedPropertyType
          );
          if (plannedIcEval.futureDelta > 0) {
            futureDelta += plannedIcEval.futureDelta;
            confirmedPositiveCount += 1;
          }
          if (plannedIcEval.notes.length > 0) {
            dataEvidence.push(plannedIcEval.notes[0]);
          }
        }

        // 3-1. 대한민국 상위 국가계획(제4차 수도권정비·국가산단·GTX 철도망) 보정
        const nationalPlan = resolveNationalPlanContext(item.region, mappedPropertyType);
        if (nationalPlan.policyDelta !== 0) {
          dataDelta += nationalPlan.policyDelta;
        }
        if (nationalPlan.futureDelta !== 0) {
          futureDelta += nationalPlan.futureDelta;
        }
        if (nationalPlan.hasStrategicCatalyst) {
          confirmedPositiveCount += 1;
          dataEvidence.push(nationalPlan.matchedPlans[nationalPlan.matchedPlans.length - 1]);
        }
        if (nationalPlan.hasRegulatoryCaution) {
          hasNegativeWarning = true;
        }

        // 4. 미래 선행지표 (건축HUB 인허가/착공·미분양·인구증감·매매수급지수 — 단일 가중치 기준표 적용)
        if (futureIndicators) {
          verifiedCount += 1;
          if (futureIndicators.supplyPressureStatus === '공급공백수혜') {
            futureDelta += std.tier2.supplyGapDelta;
            confirmedPositiveCount += 1;
            dataEvidence.push('건축HUB 향후 공급부족(방어 유리)');
          } else if (futureIndicators.supplyPressureStatus === '공급과잉경고') {
            futureDelta += std.tier2.supplyExcessDelta;
            hasNegativeWarning = true;
            dataEvidence.push('건축HUB 공급물량 증가 주의');
          }
          if (
            typeof futureIndicators.unsoldHousingCount === 'number' &&
            !futureIndicators.unsoldIsSidoFallback
          ) {
            if (futureIndicators.unsoldHousingCount >= std.tier2.unsoldHighCount) {
              futureDelta += std.tier2.unsoldHighDelta;
              hasNegativeWarning = true;
              dataEvidence.push(`미분양 ${futureIndicators.unsoldHousingCount.toLocaleString('ko-KR')}호`);
            } else if (futureIndicators.unsoldHousingCount <= std.tier2.unsoldLowCount) {
              futureDelta += std.tier2.unsoldLowDelta;
              confirmedPositiveCount += 1;
            }
          }
          if (
            typeof futureIndicators.afterCompletionUnsoldCount === 'number' &&
            !futureIndicators.unsoldIsSidoFallback &&
            futureIndicators.afterCompletionUnsoldCount >= std.tier2.afterCompletionUnsoldHighCount
          ) {
            futureDelta += std.tier2.afterCompletionUnsoldDelta;
            hasNegativeWarning = true;
          }
          if (typeof futureIndicators.populationChangePercent === 'number') {
            if (futureIndicators.populationChangePercent >= std.tier2.populationInflowPercent) {
              futureDelta += std.tier2.populationInflowDelta;
              confirmedPositiveCount += 1;
            } else if (futureIndicators.populationChangePercent <= std.tier2.populationOutflowPercent) {
              futureDelta += std.tier2.populationOutflowDelta;
              hasNegativeWarning = true;
            }
          }
          if (typeof futureIndicators.rebSupplyDemandIndex === 'number') {
            if (futureIndicators.rebSupplyDemandIndex >= std.tier3.rebIndexHigh) {
              futureDelta += std.tier3.rebIndexHighDelta;
              confirmedPositiveCount += 1;
            } else if (futureIndicators.rebSupplyDemandIndex < std.tier3.rebIndexLow) {
              futureDelta += std.tier3.rebIndexLowDelta;
              hasNegativeWarning = true;
            }
          }
        }

        const cappedCurrentDelta = clampCurrentAdjustmentTotal(dataDelta);
        const cappedFutureDelta = clampFutureAdjustmentTotal(futureDelta);

        // AI 점수 추론 배제: 본 분석 캐시가 있으면 동일 점수 그대로 사용, 없으면 중립 기준(72점) + DB 실측 가감만 반영
        const calibratedCurrent = cachedAnalysis
          ? cachedAnalysis.scores.totalScore
          : Math.max(45, Math.min(92, Math.round(72 + cappedCurrentDelta)));
        const calibratedFutures = cachedAnalysis
          ? {
              score5Y: cachedAnalysis.forecast5Y?.targetScore ?? calibratedCurrent,
              score10Y: cachedAnalysis.forecast10Y?.targetScore ?? calibratedCurrent,
            }
          : calibrateRealisticFutureScores({
              currentScore: calibratedCurrent,
              rawFuture5Y: calibratedCurrent,
              rawFuture10Y: calibratedCurrent,
              confirmedPositiveCount,
              hasNegativeWarning,
              netMeasuredDelta: cappedFutureDelta,
            });

        // 국토부 실거래 시세가 있으면 참고 문구에 병기 (아파트 84㎡ + 비아파트 토지/상가 평당가)
        let refinedPriceRange = item.priceRange;
        if (
          official?.aptTradeAvg84 &&
          item.assetType === 'apt' &&
          !/국토부/.test(item.priceRange)
        ) {
          const est84Eok = (official.aptTradeAvg84 / 10000).toFixed(1);
          refinedPriceRange = `${item.priceRange} (국토부 84㎡ 평균 약 ${est84Eok}억)`;
        } else if (
          official?.landAvgPerPyeongManwon &&
          (item.assetType === 'land' || item.assetType === 'commercial') &&
          !/실거래/.test(item.priceRange)
        ) {
          refinedPriceRange = `${item.priceRange} (실거래 평당 ${official.landAvgPerPyeongManwon.toLocaleString(
            'ko-KR'
          )}만)`;
        }

        // 서버 후처리 강제 경고 배지 및 Soft Ranking 패널티 (토지거래허가·전세위험·공매위험)
        const warningBadges: string[] = [];
        let softPenalty = 0;
        if (/강남|서초|송파|용산|목동|여의도|성수|잠실/.test(item.region)) {
          warningBadges.push('토허제·실거주의무 확인');
          softPenalty += 2;
        }
        if ((official?.jeonseRatioPercent ?? 0) >= 80) {
          warningBadges.push(`전세가율 고위험(${official?.jeonseRatioPercent}%)`);
          softPenalty += 5;
        }
        if ((vworld?.regulatoryAlerts?.length ?? 0) > 0) {
          warningBadges.push(`규제주의(${vworld?.regulatoryAlerts?.[0]})`);
          softPenalty += 3;
        }

        return {
          ...item,
          estimatedScore: calibratedCurrent,
          futureScore5Y: calibratedFutures.score5Y,
          priceRange: refinedPriceRange,
          warningBadges,
          _softRankScore: calibratedCurrent - softPenalty,
          dataEvidence:
            dataEvidence.length > 0
              ? [
                  ...dataEvidence,
                  ...warningBadges.map((b) => `⚠️ ${b}`),
                ]
              : ['공공데이터 미연동 (AI 검색 기반 참고 점수)'],
          verifiedCount,
        } as typeof item & { warningBadges: string[]; _softRankScore: number };
      })
    );

    // 4곳 추천(0건 방지)은 유지하되, 토허제·전세위험 지역은 후순위로 Soft Ranking 정렬
    const rankedRecommendations = [...verifiedRecommendations]
      .sort((a, b) => (b as { _softRankScore?: number })._softRankScore! - (a as { _softRankScore?: number })._softRankScore!)
      .map((rec) => {
        const copy = { ...rec } as Record<string, unknown>;
        delete copy._softRankScore;
        return copy;
      });

    return NextResponse.json({
      ...rawResult,
      recommendations: rankedRecommendations,
    });
  } catch (err) {
    console.error('personal-ai-search error:', err);
    return NextResponse.json(
      { error: 'AI 맞춤 검색 처리 중 일시적인 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}
