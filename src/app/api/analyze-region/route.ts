import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { encryptPayload } from '@/lib/payloadCipher';

export const preferredRegion = 'icn1';
import {
  getCachedRegionAnalysis,
  getRegionHistory,
  normalizeRegionKey,
  setCachedRegionAnalysis,
} from '@/lib/cache';
import { REGION_ANALYSIS_JSON_SCHEMA } from '@/lib/geminiSchema';
import {
  findHistoricalRegionStats,
  getHistoricalScoreAdjustment,
} from '@/lib/historicalLookup';
import {
  getRegionalPulseForRegion,
} from '@/lib/liveMarketCalibration';
import {
  applyDeterministicCalibration,
} from '@/lib/deterministicScoring';
import { evaluatePlannedHighwayIcFutureDelta } from '@/lib/highwayIcScoring';
import { resolveNationalPlanContext } from '@/lib/nationalPlans';
import { getCurrentPolicyPromptBlock } from '@/lib/policyTimeline';
import { getPropertyTypeMeta } from '@/lib/propertyTypes';
import { fetchFutureLeadingIndicators } from '@/lib/futureIndicatorsApi';
import { evaluateCourtAuctionEffectiveCost } from '@/lib/landValuation';
import {
  evaluateOnbidScoreDelta,
  fetchOnbidAuctionBenchmark,
} from '@/lib/onbidAuctionApi';
import { fetchOfficialPublicData } from '@/lib/publicDataApi';
import {
  calibrateRealisticFutureScores,
  recalibrateRegionAnalysis,
  SCORING_MODEL_VERSION,
} from '@/lib/precisionScoring';
import { getScoreGradeInfo } from '@/lib/scoring';
import {
  clampFutureAdjustmentTotal,
  SCORE_WEIGHT_STANDARD,
} from '@/lib/scoringStandards';
import { getRegionCacheFromDb, upsertRegionCacheToDb } from '@/lib/supabaseStore';
import { fetchVWorldLandSnapshot } from '@/lib/vworldApi';
import { GroundingSource, PropertyType, RegionAnalysisResult } from '@/types/analysis';

// 동일 지역 재조회·유형 전환 시 공공 API 중복 호출을 줄이기 위한 15분 TTL 인메모리 캐시
const PUBLIC_CACHE_TTL_MS = 15 * 60 * 1000;
const publicSnapshotCache = new Map<
  string,
  {
    expiresAt: number;
    officialData: Awaited<ReturnType<typeof fetchOfficialPublicData>>;
    vworldLandInfo: Awaited<ReturnType<typeof fetchVWorldLandSnapshot>>;
    futureIndicators: Awaited<ReturnType<typeof fetchFutureLeadingIndicators>>;
  }
>();
const onbidSnapshotCache = new Map<
  string,
  { expiresAt: number; data: Awaited<ReturnType<typeof fetchOnbidAuctionBenchmark>> }
>();

/**
 * 외부 API가 간헐적으로 지연될 때 전체 분석 속도가 늘어지지 않도록 상한 타임아웃을 보장합니다.
 */
async function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), ms);
      }),
    ]);
  } catch {
    return fallback;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Gemini Interactions 응답에서 JSON 객체 안전 파싱
 */
function parseJsonSafely<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  return JSON.parse(candidate) as T;
}

/**
 * Google Search 그라운딩 출처 추출
 */
function extractSourcesFromInteraction(interaction: unknown): GroundingSource[] {
  const sources: GroundingSource[] = [];
  const seen = new Set<string>();

  try {
    const raw = JSON.stringify(interaction);
    const urlRegex = /"url"\s*:\s*"(https?:\/\/[^"]+)"/g;
    let match: RegExpExecArray | null;
    while ((match = urlRegex.exec(raw)) !== null && sources.length < 8) {
      const url = match[1];
      if (!seen.has(url) && !url.includes('vertexaisearch.cloud.google.com')) {
        seen.add(url);
        let title = url;
        try {
          title = new URL(url).hostname.replace(/^www\./, '');
        } catch {
          title = url;
        }
        sources.push({ title, url });
      }
    }
  } catch {
    // 출처 파싱 실패 시 빈 배열 반환
  }

  return sources;
}

/**
 * AI 응답 점수 정합성 보정 (합계, 등급 자동 일치)
 */
function sanitizeAnalysisResult(
  raw: RegionAnalysisResult,
  requestedRegion: string
): RegionAnalysisResult {
  const loc = Math.min(30, Math.max(0, Math.round(raw.scores?.locationInfra?.score ?? 18)));
  const price = Math.min(30, Math.max(0, Math.round(raw.scores?.priceSupply?.score ?? 18)));
  const policy = Math.min(20, Math.max(0, Math.round(raw.scores?.policyDev?.score ?? 12)));
  const sent = Math.min(20, Math.max(0, Math.round(raw.scores?.sentimentMomentum?.score ?? 12)));

  const totalScore = loc + price + policy + sent;
  const gradeInfo = getScoreGradeInfo(totalScore);

  const normalizedPositive = Array.isArray(raw.positiveInfraFactors)
    ? raw.positiveInfraFactors.map((item) => ({
        ...item,
        bonusPoints: Math.max(0, Math.round(Math.abs(item.bonusPoints || 0))),
      }))
    : [];

  const normalizedNimby = Array.isArray(raw.nimbyFactors)
    ? raw.nimbyFactors.map((item) => ({
        ...item,
        deductionPoints:
          item.deductionPoints > 0 ? -Math.round(item.deductionPoints) : Math.round(item.deductionPoints || 0),
      }))
    : [];

  return {
    ...raw,
    region: requestedRegion,
    positiveInfraFactors: normalizedPositive,
    nimbyFactors: normalizedNimby,
    analyzedAt: new Date().toISOString(),
    scores: {
      locationInfra: {
        ...raw.scores.locationInfra,
        score: loc,
        maxScore: 30,
      },
      priceSupply: {
        ...raw.scores.priceSupply,
        score: price,
        maxScore: 30,
      },
      policyDev: {
        ...raw.scores.policyDev,
        score: policy,
        maxScore: 20,
      },
      sentimentMomentum: {
        ...raw.scores.sentimentMomentum,
        score: sent,
        maxScore: 20,
      },
      totalScore,
      grade: gradeInfo.grade,
      gradeDescription: gradeInfo.description,
    },
    isCached: false,
    isSampleData: false,
  };
}

export async function GET(request: NextRequest) {
  const region = request.nextUrl.searchParams.get('region');
  if (!region) {
    return NextResponse.json({ error: '지역명을 입력해 주세요.' }, { status: 400 });
  }

  const normalized = normalizeRegionKey(region);
  const rawCached = getCachedRegionAnalysis(normalized);
  const cached = rawCached ? recalibrateRegionAnalysis(rawCached) : null;
  const history = getRegionHistory(normalized);

  return NextResponse.json(
    encryptPayload({
      cached,
      history,
    })
  );
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      region?: string;
      lotAddress?: string;
      targetPrice84?: number;
      forceRefresh?: boolean;
      propertyType?: PropertyType;
    };

    const rawRegion = body.region?.trim();
    if (!rawRegion) {
      return NextResponse.json(
        { error: '분석할 지역명(예: 경기도 안성시 원곡면)을 입력해 주세요.' },
        { status: 400 }
      );
    }

    const propertyType: PropertyType = body.propertyType || 'apt_large';
    const propMeta = getPropertyTypeMeta(propertyType);
    const region = normalizeRegionKey(rawRegion);
    const lotAddress = body.lotAddress?.trim() || '';
    const baseKey = lotAddress ? `${region} (${lotAddress})` : region;
    const cacheKey = propertyType === 'apt_large' ? baseKey : `${propertyType}::${baseKey}`;
    const forceRefresh = Boolean(body.forceRefresh);

    // 1. 24시간 캐시 확인 (메모리//tmp -> Supabase DB 순차 조회)
    if (!forceRefresh) {
      const enrichVworldIfMissing = async (
        item: NonNullable<ReturnType<typeof getCachedRegionAnalysis>>
      ) => {
        if (!item.officialData?.vworldLandInfo?.lat) {
          const vw = await fetchVWorldLandSnapshot(region, lotAddress || undefined).catch(() => null);
          if (vw) {
            const updated: typeof item = {
              ...item,
              officialData: {
                ...(item.officialData || {
                  lawdCd: '',
                  dealYmd: '',
                  aptTradeAvg84: null,
                  aptTradeCount: 0,
                  sourceLabel: '브이월드 지적·공간정보',
                  recentTrades: [],
                }),
                vworldLandInfo: vw,
              },
            };
            setCachedRegionAnalysis(cacheKey, updated);
            return updated;
          }
        }
        return item;
      };

      const cached = getCachedRegionAnalysis(cacheKey);
      if (cached && cached.scoringVersion === SCORING_MODEL_VERSION) {
        const enriched = await enrichVworldIfMissing(cached);
        const history = getRegionHistory(region);
        return NextResponse.json(
          encryptPayload({
            result: enriched,
            history,
          })
        );
      }

      const dbCached = await getRegionCacheFromDb(cacheKey);
      if (dbCached && dbCached.data?.scoringVersion === SCORING_MODEL_VERSION) {
        const enriched = await enrichVworldIfMissing(dbCached.data);
        setCachedRegionAnalysis(cacheKey, enriched);
        return NextResponse.json(
          encryptPayload({
            result: enriched,
            history: dbCached.history,
          })
        );
      }
    }

    // 2. API 키 확인
    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    if (!apiKey || apiKey === 'your_gemini_api_key_here') {
      return NextResponse.json(
        {
          error:
            'GEMINI_API_KEY 환경변수가 설정되지 않았습니다. 프로젝트 루트의 .env.local 파일에 Gemini API 키를 등록한 뒤 서버를 재시작해 주세요.',
          code: 'MISSING_API_KEY',
        },
        { status: 503 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });
    const targetPriceNote = body.targetPrice84
      ? `사용자가 입력한 목표 분양가(전용 84㎡ 기준)는 ${body.targetPrice84.toLocaleString('ko-KR')}만 원입니다. 인근 시세 대비 가격 경쟁력을 엄격히 평가하세요.`
      : '목표 분양가가 별도 지정되지 않았으므로 인근 신축·분양가 평균을 기준으로 합리적 목표 분양가(defaultTargetPrice84)를 제안하고 평가하세요.';

    const lotInstruction = lotAddress
      ? `상세 지번/위치: "${region} ${lotAddress}"
이 정확한 지번을 기준으로 반경 500m~2km 내 환경기초·기피시설(하수종말처리시설, 쓰레기소각장, 변전소, 대형 물류창고, 축사, 묘지 등)과의 이격 거리, 그리고 초등학교·역세권·고속도로 IC 접근성을 정밀 검색하여 입지 점수(30점)에 직접 가감 반영하세요.`
      : `상세 지번이 입력되지 않았습니다. "${region}" 읍·면·동 전체 평균 기준으로 평가하되, 하수종말처리시설·변전소 등 기피시설이나 역세권 이격 거리에 따라 실제 단지별 입지 점수 편차가 발생할 수 있음을 근거 텍스트(rationale)에 1줄 안내하세요.`;

    // 권역별 최신 청약홈 실데이터 온도 + 시/군/구 과거 실제 청약 이력 + 국토부·브이월드·선행지표 병렬 조회 (최대 3.2초 상한 + 15분 캐시)
    const snapshotKey = `${propertyType}::${region}::${lotAddress}`;
    const nowMs = Date.now();
    const cachedSnapshot = publicSnapshotCache.get(snapshotKey);

    let officialData: Awaited<ReturnType<typeof fetchOfficialPublicData>> = null;
    let vworldLandInfo: Awaited<ReturnType<typeof fetchVWorldLandSnapshot>> = null;
    let futureIndicators: Awaited<ReturnType<typeof fetchFutureLeadingIndicators>> = null;

    if (cachedSnapshot && cachedSnapshot.expiresAt > nowMs) {
      officialData = cachedSnapshot.officialData;
      vworldLandInfo = cachedSnapshot.vworldLandInfo;
      futureIndicators = cachedSnapshot.futureIndicators;
    } else {
      const [fetchedOfficial, fetchedVworld] = await Promise.all([
        withTimeout(fetchOfficialPublicData(region, true, propertyType), 4200, null),
        withTimeout(fetchVWorldLandSnapshot(region, lotAddress || undefined), 3500, null),
      ]);
      officialData = fetchedOfficial;
      vworldLandInfo = fetchedVworld;
      futureIndicators = await withTimeout(
        fetchFutureLeadingIndicators(
          officialData?.lawdCd,
          vworldLandInfo?.bjdongCd,
          vworldLandInfo?.admmCd,
          region
        ),
        3500,
        null
      );
      if (publicSnapshotCache.size >= 50) {
        const oldestKey = publicSnapshotCache.keys().next().value;
        if (oldestKey) publicSnapshotCache.delete(oldestKey);
      }
      publicSnapshotCache.set(snapshotKey, {
        expiresAt: nowMs + PUBLIC_CACHE_TTL_MS,
        officialData,
        vworldLandInfo,
        futureIndicators,
      });
    }

    // 온비드 공매 데이터는 AI 프롬프트에 필요하지 않으므로 AI 호출과 완전 병렬 실행
    const cachedOnbid = onbidSnapshotCache.get(region);
    const onbidPromise =
      cachedOnbid && cachedOnbid.expiresAt > nowMs
        ? Promise.resolve(cachedOnbid.data)
        : withTimeout(
            fetchOnbidAuctionBenchmark(region, { splitPropertyDivisions: true }),
            3500,
            undefined
          ).then((res) => {
            if (res) {
              if (onbidSnapshotCache.size >= 50) {
                const oldestKey = onbidSnapshotCache.keys().next().value;
                if (oldestKey) onbidSnapshotCache.delete(oldestKey);
              }
              onbidSnapshotCache.set(region, {
                expiresAt: Date.now() + PUBLIC_CACHE_TTL_MS,
                data: res,
              });
            }
            return res;
          });
    const regionalPulse = getRegionalPulseForRegion(region);
    const histRecord = findHistoricalRegionStats(region);
    const histAdj = histRecord ? getHistoricalScoreAdjustment(histRecord) : null;

    const officialPromptBlock = officialData?.landAvgPerPyeongManwon
      ? `[국토부 토지·부지 실거래가 정밀 집계치 (${officialData.dealYmd})]\n- 개발용지 평당 기준가: ${officialData.landAvgPerPyeongManwon.toLocaleString('ko-KR')}만 원/평 (${officialData.landFilterNote || '읍면동·개발용지 우선'})\n- 참고: 삼성·하이닉스 국가산단 등 대형 개발호재 및 토지거래허가구역 지역은 실거래 신고 시차와 임야·농지 혼입으로 인해 실제 현장 중개 호가가 국토부 과거 평균보다 20~50% 이상 높게 형성될 수 있습니다. 반드시 Google Search로 최근 3개월 현장 매물·평당 호가를 확인해 실제 호가 수준을 defaultTargetPrice84 및 nearbyNewAvg84에 반영하고 실거래 평균과의 괴리를 설명하세요.`
      : officialData?.aptTradeAvg84
      ? `[국토부 아파트 매매·전세 실거래가 Open API 직접 조회 확정치 (${officialData.dealYmd})]\n최근 실거래 ${officialData.aptTradeCount}건 기준 전용 84㎡ 환산 평균 매매 실거래가는 ${officialData.aptTradeAvg84.toLocaleString('ko-KR')}만 원${
          officialData.aptJeonseAvg84
            ? `, 전세 평균 ${officialData.aptJeonseAvg84.toLocaleString('ko-KR')}만 원 (실제 전세가율 ${officialData.jeonseRatioPercent}%)`
            : ''
        }입니다. 인근 시세와 가격 경쟁력 판단 시 이 확정 실거래가를 핵심 기준으로 삼으세요.`
      : '';
    const vworldPromptBlock = vworldLandInfo
      ? `[브이월드 국토부 공간정보 API 직접 실측 데이터]\n- 기준 주소/좌표: ${vworldLandInfo.address} (${vworldLandInfo.lat}, ${vworldLandInfo.lng})\n- 확인된 용도지역: ${
          vworldLandInfo.landUseZones.length > 0
            ? vworldLandInfo.landUseZones.join(', ')
            : '미확인'
        }\n- 인허가 규제구역: ${
          vworldLandInfo.regulatoryAlerts.length > 0
            ? vworldLandInfo.regulatoryAlerts.join(', ')
            : '주요 제한구역(그린벨트·상수원·군사) 미검출'
        }\n- GPS 직선거리(m) 실측 시설: ${
          vworldLandInfo.nearbyMeasuredFacilities.length > 0
            ? vworldLandInfo.nearbyMeasuredFacilities
                .map((f) => `${f.name}(${f.category}, ${f.distanceMeters}m)`)
                .join(', ')
            : '반경 내 검색 결과 없음'
        }${
          vworldLandInfo.urbanPlanSummary
            ? `\n- 국토부 도시계획 도면 공식 고시(반경 700m): ${vworldLandInfo.urbanPlanSummary.highlights.join(', ')}`
            : ''
        }\n위 실측 거리(m)와 용도지역·규제구역·도시계획 고시 내역을 positiveInfraFactors, nimbyFactors 및 입지·정책·미래예측 점수에 정확히 반영하세요.`
      : '';
    const futureIndicatorsPrompt = futureIndicators
      ? `[공공 선행지표 API 실측 (${futureIndicators.activeSources.join(', ')})]\n${
          futureIndicators.recentPermitCount != null
            ? `- 최근 건축인허가 ${futureIndicators.recentPermitCount}건 (연면적 ${(
                futureIndicators.recentPermitTotalAreaSqm ?? 0
              ).toLocaleString('ko-KR')}㎡), 공급 압력: ${
                futureIndicators.supplyPressureStatus || '보통'
              }\n`
            : ''
        }${futureIndicators.populationStatNote ? `- ${futureIndicators.populationStatNote}\n` : ''}${
          futureIndicators.factoryRegistryNote ? `- ${futureIndicators.factoryRegistryNote}\n` : ''
        }${futureIndicators.unsoldHousingNote ? `- ${futureIndicators.unsoldHousingNote}` : ''}`
      : '';
    const pulsePromptBlock = regionalPulse
      ? `[최신 청약홈 실데이터 권역 온도 (${regionalPulse.sido})]\n최근 ${regionalPulse.sampleCount}개 주택형 기준 1순위 마감률 ${regionalPulse.rank1CloseRate}%, 평균 경쟁률 ${regionalPulse.avgCompetitionRate}:1입니다.`
      : '';
    const histPromptBlock = histAdj
      ? `[시/군/구 과거 5년+ 실제 청약홈 이력]\n${histAdj.summaryText}. 이 과거 실제 데이터 추이를 가격·수급 및 시장 심리 점수에 반영하세요.`
      : '';

    const researchPrompt = `당신은 대한민국 부동산 개발·투자·분양성 전문 애널리스트입니다.
대상 지역: "${region}"
${propMeta.rubricPrompt}
${lotInstruction}
${targetPriceNote}

${getCurrentPolicyPromptBlock(region, propertyType)}
${officialPromptBlock}
${vworldPromptBlock}
${futureIndicatorsPrompt}
${pulsePromptBlock}
${histPromptBlock}

반드시 Google Search 도구를 사용하여 최신 공공·시장·뉴스 데이터를 실시간으로 검색한 뒤, 아래 4단계 파이프라인을 수행하세요:

[Step 1: 정책/공고] 국토교통부, 광역·기초지자체 고시/공고 및 보도자료 (도시개발구역 고시, 주택건설사업계획승인, 특화단지 지정 등)
[Step 2: 시장/수급] 한국부동산원 청약홈 최근 경쟁률, 국토부 시/군/구 미분양 통계, 호갱노노/부동산R114 기준 인근 분양가(84㎡/59㎡)·구축 실거래가·향후 3년 입주 물량
[Step 3: 인프라] 철도(GTX, 국가철도망), 고속도로, 산업단지, 대학·병원·대형상권 등 핵심 앵커 시설 착공/준공 일정
[Step 4: 언론 보도자료 & 커뮤니티 여론] 최근 3개월 부동산 뉴스·지자체 보도자료(긍정/부정 논조) 및 수요자 커뮤니티(호갱노노, 네이버 부동산 카페, 아실 등) 핵심 이슈·고분양가 비판/흥행 기대 여론 추출

[지난 10년(2016~2026) 지역 핵심 고시·보도자료·커뮤니티 변곡점(historicalEvents10Y) 필수 검색]
- Google Search로 "${region}"의 지난 10년(2016년~2026년) 동안 분양성에 실제 영향을 주었던 주요 사건 4~6건(예: 2018~2020년 택지·도시개발 고시, 2021~2022년 고분양가/미분양 커뮤니티 반발, 2023~2025년 국가산단·철도 보도자료 등)을 연도별로 찾아 historicalEvents10Y 배열에 작성하세요.

[5년 뒤(2031년) 및 10년 뒤(2036년) 예상 점수(forecast5Y, forecast10Y) 필수 산출]
- 현재 시점 점수(scores.totalScore)와 별개로, 이 지역에 확정·추진 중인 국가산단·철도·고속도로 개통, 도시개발 완공 및 향후 입주 물량 소화를 반영한 **5년 뒤 예상 점수(forecast5Y.targetScore)**와 **핵심 근거(forecast5Y.catalyst)**를 현실적으로 산출하세요.
- 또한 2035/2040 도시기본계획, 제5차 국가철도망, 노후계획도시·신도시 2단계 성숙 및 장기 배후수요 변화를 반영한 **10년 뒤(2036년) 장기 예상 점수(forecast10Y.targetScore)**와 **핵심 근거(forecast10Y.catalyst)**도 함께 산출하세요.
- 예: 현재 비역세권·미성숙으로 55~62점이라도 용인 반도체 국가산단이나 GTX/철도·신도시 착공이 확정된 지역이라면 5년 뒤 82~88점, 10년 뒤 88~93점으로 성숙할 수 있습니다. 반대로 추가 호재가 없으면 +2~+5점 수준으로 유지됩니다.

[행정구역 경계 밖 실질 경쟁 생활권 비교(crossBorderCompetitors) 필수 작성]
- 수요자는 행정구역이 아니라 생활권으로 움직입니다. "${region}" 반경 5~10km 내에 행정구역(타 시/군/구)이 다르더라도 실제로 수요가 겹쳐 경쟁하는 신도시·택지·신축 단지 2~3곳(예: 안성 원곡면 -> 평택 브레인시티·고덕, 용인 이동읍 -> 화성 동탄2 등)의 84㎡ 가격과 거리, 경쟁력 우위/열위를 작성하고 priceSupply 점수에 반영하세요.

[초등학교 신설·배정 및 중·고교 학군·학원가·미래교육/AI 진단(schoolCapacity) 필수 작성]
- 대상지 인근 초등학교 배정 여건, 과밀 학급 여부, 학교용지 확보 가능성을 status('양호' | '과밀·협의필요' | '신설추진')와 note에 작성하세요.
- 또한 중·고교 학군 프리미엄·특목/자사고 진학 여건(secondarySchoolPremium)과 인근 학원가 접근성 점수(academyAccessScore, 0~10 정수)를 평가하세요.
- 개인 실거주·학부모가 기존 부동산 앱에서 볼 수 없는 세밀한 정보로 아래 항목을 Google Search로 확인해 반드시 작성하세요:
  * academicScore(0~100): 입시·국영수 학원 밀집도와 수준 점수
  * artsSportsScore(0~100): 피아노·미술·태권도·수영 등 예체능 및 초등 특기적성 학원 분포 점수
  * aiCodingScore(0~100): 코딩·로봇·AI·SW 미래교육 학원 및 디지털 교육 인프라 점수
  * majorAcademyClusters: 실제 이 동네에서 학원들이 많이 모여 있는 대표 거리/상권명
  * artsSportsNote: 예체능·초등 학원이 주로 어느 역/단지 상가/생활권 쪽에 몰려 있는지 쉬운 한국어 1문장
  * futureEduPolicyOutlook: 향후 5~10년 교육정책(고교학점제·학령인구 변화·AI 교육 도입 등)이 이 동네 매력도에 미칠 영향 1~2문장
  * aiWorkLifeImpact: AI 발전·유연근무·첨단산업 배후가 이 동네의 미래 5~10년 주거 수요에 미칠 영향 1~2문장

[미분양 할인분양 및 주변 신축 실거주 비교(tab3Strategy) 필수 작성]
- 인근 미분양 단지의 계약금 완화·중도금 무이자·잔금유예 등 할인분양 여부(unsoldDiscountStatus: '할인없음' | '일부혜택' | '적극할인', unsoldDiscountNote)와 주변 기축·신축 대비 실거주 환경 비교(nearbyLivingComparison)를 작성하세요.

[가점 인프라 거리별 내역(positiveInfraFactors) 필수 작성]
- 대상지(${lotAddress ? `${region} ${lotAddress}` : `${region} 중심권`}) 주변의 핵심 상업·쇼핑(백화점·스타필드·대형마트), 문화·공원(호수공원·도서관·문화센터), 교통(철도역·고속도로 IC), 학군(초·중·고), 의료(종합병원), 일자리·산단 중 실제 존재하는 상위 3~5곳을 Google Search로 확인해 positiveInfraFactors 배열에 작성하세요.
- 각 시설의 추정 거리/이동시간(예: 도보 400m, 차량 8분(3.5km))과 가점 점수(+1~+5점), 가점 사유를 구체적으로 적으세요.

[기피시설 거리별 감점 내역(nimbyFactors) 필수 작성]
- 대상지(${lotAddress ? `${region} ${lotAddress}` : `${region} 중심권`}) 반경 2km 내 실제 존재하는 기피시설(하수종말처리시설, 쓰레기소각장, 변전소·고압송전탑, 대형 물류창고·공단, 대규모 축사, 공동묘지·화장장 등)을 Google Search로 확인해 nimbyFactors 배열에 작성하세요.
- 거리별 감점 기준: 반경 500m 이내(-3~-4점), 500m~1km(-2점), 1km~2km(-1점). 반경 2km 내 주요 기피시설이 없으면 deductionPoints: 0으로 "주변 주요 기피시설 없음" 1건을 작성하세요.
- 위 감점은 입지·인프라 점수(locationInfra.score)에 이미 반영된 내역임을 명시하세요.

[지역 법원 경매 동향 및 주요 사건(courtAuction) 검색]
- Google Search로 "${region}"(또는 소속 시·군·구) 및 "${propMeta.label}" 관련 최근 법원 경매 평균 낙찰가율(avgWinningRatePercent), 경매 시장 분위기(recentCasesNote), 실제 검색 확인된 주요 진행·유찰·낙찰 경매 사건 2~4건(사건번호, 물건종류, 소재지, 감정가/최저가 만원 단위, 최저가율, 유찰 횟수, 진행 상태, 선순위 추정 인수금액 assumedRightsAmountManwon, 특수권리 플래그 specialRightsFlags, 특이사항)을 찾아 courtAuction에 작성하세요.
- 사건번호나 금액이 불명확하면 억지로 지어내지 말고 확인된 사건만 수록하고, 검색된 사건이 없으면 items를 빈 배열([])로 두세요.

[13,728건 실데이터 검증 기반 스코어링 루브릭 (총 100점)]
1. 입지·인프라 (30점): 직주근접성, 광역교통망(철도/고속도로), 학군, 기존 생활권 연계성. (비역세권·생활인프라 미성숙·기피시설 인접 시 엄격 감점)
2. 가격 경쟁력·수급 (30점): 인근 신축/기축 시세 대비 가격 메리트, 시/군 미분양 적체 수준, 향후 2~3년 입주 물량 부담. (미분양 급증, 대규모 입주장, 고분양가 시 대폭 감점)
3. 정책·개발 환경 (20점): 현행 국토부 부동산 정책(DSR/규제/지원책), 도시개발/택지 인허가 속도, 국가산단·철도망 등 공식 고시 수혜 여부.
4. 시장 심리·모멘텀 (20점): 최근 3개월 언론 보도자료 논조와 커뮤니티 실수요자 반응(긍정 우위 시 +3~5점 가점, 고분양가/미분양 비판 여론 우위 시 -3~5점 감점) 및 청약 경쟁률 추이. sentimentMomentum의 rationale에 반드시 보도자료와 커뮤니티 반응이 점수에 미친 구체적 영향을 명시하세요.

가격 단위(nearbyNewAvg84, nearbyOldAvg84, nearbyAvg59, defaultTargetPrice84, price84, price59)는 반드시 "만원 단위 정수"로 작성하세요 (예: 4억 8,500만원 -> 48500).
모든 텍스트는 자연스러운 한국어로 작성하고, 근거가 불확실한 수치는 추정치임을 명시하되 최신 검색 결과를 최대한 반영하세요.`;

    let parsedResult: RegionAnalysisResult | null = null;
    let sources: GroundingSource[] = [];

    // AI 리서치 + 구조화와 온비드 공매 조회를 동시에 병렬 실행해 대기 시간 단축
    const runAiAnalysis = async () => {
      // 1차 시도: 초고속 모델(gemini-3.5-flash-lite)로 Google Search + Strict JSON Schema 단일 호출
      try {
        const interaction = await ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: researchPrompt,
          tools: [{ type: 'google_search' }],
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: REGION_ANALYSIS_JSON_SCHEMA,
          },
          store: false,
        });

        sources = extractSourcesFromInteraction(interaction);
        if (interaction.output_text) {
          parsedResult = parseJsonSafely<RegionAnalysisResult>(interaction.output_text);
        }
      } catch {
        // 동시 사용이 제한된 경우 2단계 체이닝으로 폴백
        const researchInteraction = await ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: `${researchPrompt}\n\n위 4단계 검색 결과를 핵심 수치, 단지명, 공고 날짜, 미분양 통계, 입주 물량 위주로 간결하게 정리해 주세요.`,
          tools: [{ type: 'google_search' }],
          store: false,
        });

        sources = extractSourcesFromInteraction(researchInteraction);
        const researchText = researchInteraction.output_text || '';

        const structuredInteraction = await ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: `다음 "${region}" 리서치 결과를 JSON 스키마에 맞춰 변환하세요. 모든 가격은 만원 단위 정수입니다.\n\n${researchText}`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: REGION_ANALYSIS_JSON_SCHEMA,
          },
          store: false,
        });

        if (structuredInteraction.output_text) {
          parsedResult = parseJsonSafely<RegionAnalysisResult>(structuredInteraction.output_text);
        }
      }
    };

    const [, onbidAuction] = await Promise.all([runAiAnalysis(), onbidPromise]);

    if (!parsedResult) {
      throw new Error('AI 분석 결과를 생성하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    }

    const sanitized = sanitizeAnalysisResult(parsedResult, region);

    const isAptType = propertyType === 'apt_large' || propertyType === 'apt_small';

    // 1) 과거 2020~2026 시군구 실제 청약홈 이력 점수 합산 (아파트 유형에만 적용)
    if (isAptType && histAdj) {
      const nextPrice = Math.min(
        30,
        Math.max(0, sanitized.scores.priceSupply.score + histAdj.priceSupplyDelta)
      );
      const nextSent = Math.min(
        20,
        Math.max(0, sanitized.scores.sentimentMomentum.score + histAdj.sentimentDelta)
      );
      sanitized.scores.priceSupply.score = nextPrice;
      sanitized.scores.sentimentMomentum.score = nextSent;
      sanitized.scores.priceSupply.highlights = [
        histAdj.summaryText,
        ...(sanitized.scores.priceSupply.highlights || []),
      ];
    }

    // 2) 매일 새벽 갱신되는 권역별 청약홈 실데이터 동적 보정치 반영 (-2 ~ +2점, 아파트 유형에만 적용)
    if (isAptType && regionalPulse && regionalPulse.scoreAdjustment !== 0) {
      const adj = regionalPulse.scoreAdjustment;
      const adjustedSent = Math.min(20, Math.max(0, sanitized.scores.sentimentMomentum.score + adj));
      const actualDelta = adjustedSent - sanitized.scores.sentimentMomentum.score;
      sanitized.scores.sentimentMomentum.score = adjustedSent;
      sanitized.scores.sentimentMomentum.highlights = [
        `청약홈 최신 데이터(${regionalPulse.sido}): 1순위 마감률 ${regionalPulse.rank1CloseRate}% (보정 ${actualDelta >= 0 ? `+${actualDelta}` : actualDelta}점)`,
        ...(sanitized.scores.sentimentMomentum.highlights || []),
      ];
    }

    sanitized.lotAddress = lotAddress || undefined;
    sanitized.precisionLevel = lotAddress ? 'lot' : 'dong';
    sanitized.propertyType = propertyType;

    // 3) 공식 API 수치 기반 유형별 고정 수학 공식 채점 보정
    const deterministic = applyDeterministicCalibration(
      sanitized,
      officialData,
      vworldLandInfo,
      regionalPulse,
      propertyType,
      futureIndicators
    );

    // 4) 브이월드 도시계획 고시 + 건축HUB 공급 + 행안부 인구 순유입 기반 5년·10년 미래가치 정량 보정 (단일 가중치 기준표)
    const std = SCORE_WEIGHT_STANDARD;
    let futureDelta = 0;
    let confirmedPositiveCount = 0;
    let hasNegativeWarning = false;
    const futureNotes: string[] = [];
    if (vworldLandInfo?.urbanPlanSummary?.districtUnitPlanCount && vworldLandInfo.urbanPlanSummary.districtUnitPlanCount > 0) {
      futureDelta += std.tier3.districtUnitPlanDelta;
      confirmedPositiveCount += 1;
      futureNotes.push(
        `지구단위계획 공식고시(${vworldLandInfo.urbanPlanSummary.districtUnitPlanCount}건)`
      );
    }
    if (futureIndicators?.supplyPressureStatus === '공급공백수혜') {
      futureDelta += std.tier2.supplyGapDelta;
      confirmedPositiveCount += 1;
      futureNotes.push('건축HUB 인허가 공급공백 수혜');
    } else if (futureIndicators?.supplyPressureStatus === '공급과잉경고') {
      futureDelta += std.tier2.supplyExcessDelta;
      hasNegativeWarning = true;
      futureNotes.push('건축HUB 인허가 공급과잉 주의');
    }
    if (futureIndicators?.populationChangePercent != null) {
      if (futureIndicators.populationChangePercent >= std.tier2.populationInflowPercent) {
        futureDelta += std.tier2.populationInflowDelta;
        confirmedPositiveCount += 1;
        futureNotes.push(`행안부 인구순유입(+${futureIndicators.populationChangePercent}%)`);
      } else if (futureIndicators.populationChangePercent <= std.tier2.populationOutflowPercent) {
        futureDelta += std.tier2.populationOutflowDelta;
        hasNegativeWarning = true;
        futureNotes.push(`행안부 인구감소(${futureIndicators.populationChangePercent}%)`);
      }
    }
    let sentPostHocDeduction = 0;
    const applySentPostHocDeduction = (pts: number) => {
      if (pts <= 0 || sentPostHocDeduction >= 3) return 0;
      const allowed = Math.min(pts, 3 - sentPostHocDeduction);
      sanitized.scores.sentimentMomentum.score = Math.max(
        0,
        sanitized.scores.sentimentMomentum.score - allowed
      );
      sentPostHocDeduction += allowed;
      return allowed;
    };

    if (futureIndicators?.unsoldHousingCount != null) {
      if (!futureIndicators.unsoldIsSidoFallback) {
        if (futureIndicators.unsoldHousingCount >= std.tier2.unsoldHighCount) {
          futureDelta += std.tier2.unsoldHighDelta;
          hasNegativeWarning = true;
          // 미분양 적체는 현재 가격·심리 점수에도 보수적으로 반영 (이중 감점 방지를 위해 -1점 한도)
          sanitized.scores.priceSupply.score = Math.max(0, sanitized.scores.priceSupply.score - 1);
          futureNotes.push(
            `KOSIS 미분양 누적(${futureIndicators.unsoldHousingCount.toLocaleString('ko-KR')}호)`
          );
        } else if (futureIndicators.unsoldHousingCount <= std.tier2.unsoldLowCount) {
          futureDelta += std.tier2.unsoldLowDelta;
          confirmedPositiveCount += 1;
          futureNotes.push('KOSIS 미분양 희소');
        }
      } else if (futureIndicators.unsoldHousingCount >= 3000) {
        // 시/도 폴백이라도 광역 미분양 적체가 심각하면 보수적으로 참고 경고 및 -1점 한도 반영
        hasNegativeWarning = true;
        sanitized.scores.priceSupply.score = Math.max(0, sanitized.scores.priceSupply.score - 1);
        futureNotes.push(
          `광역 시·도 미분양 참고(${futureIndicators.unsoldHousingCount.toLocaleString('ko-KR')}호 · 시군구 미매칭)`
        );
      }
    }
    if (
      futureIndicators?.afterCompletionUnsoldCount != null &&
      futureIndicators.afterCompletionUnsoldCount >= std.tier2.afterCompletionUnsoldHighCount
    ) {
      if (!futureIndicators.unsoldIsSidoFallback) {
        futureDelta += std.tier2.afterCompletionUnsoldDelta;
        hasNegativeWarning = true;
        applySentPostHocDeduction(1);
        futureNotes.push(
          `준공 후 악성 미분양(${futureIndicators.afterCompletionUnsoldCount.toLocaleString('ko-KR')}호) 주의`
        );
      } else {
        hasNegativeWarning = true;
        futureNotes.push(
          `광역 준공 후 악성 미분양(${futureIndicators.afterCompletionUnsoldCount.toLocaleString('ko-KR')}호 · 시군구 미매칭 참고)`
        );
      }
    }
    // 인구감소 + 시군구 미분양 + 공급과잉 동시 충족 시 복합위기 1회 교차 경고
    if (
      futureIndicators?.populationChangePercent != null &&
      futureIndicators.populationChangePercent <= -1.0 &&
      futureIndicators?.unsoldHousingCount != null &&
      !futureIndicators.unsoldIsSidoFallback &&
      futureIndicators.unsoldHousingCount >= 1500 &&
      futureIndicators?.supplyPressureStatus === '공급과잉경고'
    ) {
      futureDelta -= 2;
      hasNegativeWarning = true;
      futureNotes.push('복합위기(인구감소·미분양·공급과잉 동시 발생) 경보');
    }
    if (futureIndicators?.rebSupplyDemandIndex != null) {
      if (futureIndicators.rebSupplyDemandIndex >= std.tier3.rebIndexHigh) {
        futureDelta += std.tier3.rebIndexHighDelta;
        confirmedPositiveCount += 1;
        futureNotes.push(
          `한국부동산원 매매수급지수 우위(${futureIndicators.rebSupplyDemandIndex.toFixed(1)})`
        );
      } else if (futureIndicators.rebSupplyDemandIndex < std.tier3.rebIndexLow) {
        futureDelta += std.tier3.rebIndexLowDelta;
        hasNegativeWarning = true;
        futureNotes.push(
          `한국부동산원 매매수급지수 위축(${futureIndicators.rebSupplyDemandIndex.toFixed(1)})`
        );
      }
    }
    // 학군 과밀·협의필요, 학원가 접근성, 미분양 할인 여부 및 부정 여론 압도 시 현재 점수 정합성 교차 검증
    if (sanitized.schoolCapacity?.status === '과밀·협의필요') {
      hasNegativeWarning = true;
      sanitized.scores.locationInfra.score = Math.max(0, sanitized.scores.locationInfra.score - 1);
      deterministic.notes.push(
        `[학군·학교 수용력 주의] ${sanitized.schoolCapacity.note || '인근 학교 과밀·신설 협의 필요'} (입지 -1점)`
      );
    } else if (
      (propertyType === 'apt_large' || propertyType === 'apt_small' || propertyType === 'villa') &&
      typeof sanitized.schoolCapacity?.academyAccessScore === 'number' &&
      sanitized.schoolCapacity.academyAccessScore >= 8
    ) {
      sanitized.scores.locationInfra.score = Math.min(30, sanitized.scores.locationInfra.score + 1);
      deterministic.notes.push(
        `[중·고교 학군·학원가 우수] 학원가 접근성 ${sanitized.schoolCapacity.academyAccessScore}/10점 반영 (입지 +1점)`
      );
    }
    if (sanitized.tab3Strategy?.unsoldDiscountStatus === '적극할인') {
      hasNegativeWarning = true;
      const deducted = applySentPostHocDeduction(1);
      if (deducted > 0) {
        deterministic.notes.push(
          '[미분양 할인 분양 포착] 계약금 완화·중도금 무이자 등 적극 할인 조건 확인으로 심리 -1점 보수 조정'
        );
      }
    }
    const negSent = sanitized.tab3Strategy?.sentiment?.negative;
    const posSent = sanitized.tab3Strategy?.sentiment?.positive ?? 0;
    if (typeof negSent === 'number') {
      if (negSent >= 65) {
        applySentPostHocDeduction(2);
        if (sanitized.scores.sentimentMomentum.score > 10) {
          sanitized.scores.sentimentMomentum.score = 10;
        }
        deterministic.notes.push(
          `[여론 정합성 교정] 부정 여론 ${negSent}% 압도 반영으로 심리 상한(10점) 제한`
        );
      } else if (negSent >= 50 && negSent > posSent) {
        applySentPostHocDeduction(1);
        if (sanitized.scores.sentimentMomentum.score > 13) {
          sanitized.scores.sentimentMomentum.score = 13;
        }
        deterministic.notes.push(
          `[여론 정합성 교정] 부정 여론(${negSent}%) 과반 우세 반영으로 심리 상한(13점) 제한`
        );
      }
      // 시군구 직접 실측 미분양과 낙관 여론 간 괴리 경보
      if (
        posSent >= 55 &&
        futureIndicators?.unsoldHousingCount != null &&
        !futureIndicators.unsoldIsSidoFallback &&
        futureIndicators.unsoldHousingCount >= 2000
      ) {
        if (sanitized.scores.sentimentMomentum.score > 13) {
          sanitized.scores.sentimentMomentum.score = 13;
        }
        deterministic.notes.push(
          '[여론-실데이터 괴리 경보] 낙관 여론 대비 시군구 미분양 적체가 커 심리 상한(13점) 보수 제한'
        );
      }
    }
    if (futureIndicators?.populationStatNote) {
      deterministic.populationTrend = {
        status:
          futureIndicators.populationChangePercent != null &&
          futureIndicators.populationChangePercent >= 0.5
            ? '유입'
            : futureIndicators.populationChangePercent != null &&
              futureIndicators.populationChangePercent <= -1.0
            ? '유출'
            : '정체',
        note: futureIndicators.populationStatNote,
      };
    }

    // 4-1) 대한민국 상위 국가계획(제5차 국토종합·제4차 수도권정비·국가철도망·국가산단·도심융합특구) 반영
    const nationalPlanCtx = resolveNationalPlanContext(region, propertyType);
    if (nationalPlanCtx.futureDelta !== 0) {
      futureDelta += nationalPlanCtx.futureDelta;
    }
    if (nationalPlanCtx.hasStrategicCatalyst) {
      confirmedPositiveCount += 1;
      futureNotes.push(nationalPlanCtx.matchedPlans[nationalPlanCtx.matchedPlans.length - 1]);
    }
    if (nationalPlanCtx.hasRegulatoryCaution) {
      hasNegativeWarning = true;
    }
    // 4-2) 개통 예정 고속도로 IC(다른 색 핀) 미래가치 가산점 반영
    const plannedIcEval = evaluatePlannedHighwayIcFutureDelta(
      vworldLandInfo?.highwayICs,
      propertyType
    );
    if (plannedIcEval.futureDelta > 0) {
      futureDelta += plannedIcEval.futureDelta;
      confirmedPositiveCount += 1;
    }
    if (plannedIcEval.notes.length > 0) {
      futureNotes.push(plannedIcEval.notes[0]);
      deterministic.notes.push(plannedIcEval.notes[0]);
    }
    if (futureNotes.length > 0 && sanitized.forecast5Y) {
      sanitized.forecast5Y.catalyst = `${sanitized.forecast5Y.catalyst} [${futureNotes.join(' · ')}]`;
    }
    if (futureNotes.length > 0 && sanitized.forecast10Y) {
      sanitized.forecast10Y.catalyst = `${sanitized.forecast10Y.catalyst} [${futureNotes.join(' · ')}]`;
    }
    if (deterministic.infraEval.hasUnmitigatedDirectNimby) {
      hasNegativeWarning = true;
    }

    // 캠코 온비드 공매 감정평가·유찰률 실측 보정 (현재 점수 + 5·10년 미래 예측 동시 반영)
    const onbidEval = evaluateOnbidScoreDelta(onbidAuction);
    if (onbidEval.delta < 0) {
      hasNegativeWarning = true;
      applySentPostHocDeduction(Math.abs(onbidEval.delta));
    } else if (onbidEval.delta > 0) {
      confirmedPositiveCount += 1;
      sanitized.scores.priceSupply.score = Math.min(
        30,
        sanitized.scores.priceSupply.score + onbidEval.delta
      );
    }
    if (onbidEval.note) {
      deterministic.notes.push(onbidEval.note);
    }
    if (onbidEval.delta !== 0 && onbidAuction) {
      if (sanitized.forecast5Y) {
        sanitized.forecast5Y.catalyst = `${sanitized.forecast5Y.catalyst} [공매 최저가율 ${onbidAuction.avgMinBidRatePercent}% 반영]`;
      }
      if (sanitized.forecast10Y) {
        sanitized.forecast10Y.catalyst = `${sanitized.forecast10Y.catalyst} [공매 최저가율 ${onbidAuction.avgMinBidRatePercent}% 반영]`;
      }
    }

    sanitized.scores.totalScore =
      sanitized.scores.locationInfra.score +
      sanitized.scores.priceSupply.score +
      sanitized.scores.policyDev.score +
      sanitized.scores.sentimentMomentum.score;
    const finalGradeInfo = getScoreGradeInfo(sanitized.scores.totalScore);
    sanitized.scores.grade = finalGradeInfo.grade;
    sanitized.scores.gradeDescription = finalGradeInfo.description;

    // AI 웹 검색 기반 법원 경매 동향 및 주요 사건 정제 (미래 점수 보정 이전에 실행해 경고 반영)
    const rawCourt = (parsedResult as unknown as {
      courtAuction?: {
        avgWinningRatePercent?: number | null;
        recentCasesNote?: string;
        items?: Array<{
          caseNumber?: string;
          propertyCategory?: string;
          address?: string;
          appraisalManwon?: number;
          minBidManwon?: number;
          minBidRatePercent?: number;
          failedCount?: number;
          auctionStatus?: string;
          note?: string;
          assumedRightsAmountManwon?: number;
          specialRightsFlags?: string[];
        }>;
      };
    })?.courtAuction;

    const courtAuction = rawCourt
      ? {
          avgWinningRatePercent:
            typeof rawCourt.avgWinningRatePercent === 'number' &&
            rawCourt.avgWinningRatePercent > 0 &&
            rawCourt.avgWinningRatePercent <= 200
              ? Number(rawCourt.avgWinningRatePercent.toFixed(1))
              : null,
          recentCasesNote:
            rawCourt.recentCasesNote?.trim() ||
            `${region} 법원 경매 최근 동향 요약 정보입니다.`,
          items: Array.isArray(rawCourt.items)
            ? rawCourt.items
                .filter((it) => it && it.caseNumber && (it.appraisalManwon || 0) > 0)
                .slice(0, 5)
                .map((it) => {
                  const app = Math.round(Number(it.appraisalManwon) || 0);
                  const minB = Math.round(Number(it.minBidManwon) || app);
                  const failed = Math.max(0, Math.round(Number(it.failedCount) || 0));
                  const assumed = Math.max(
                    0,
                    Math.round(Number(it.assumedRightsAmountManwon) || 0)
                  );
                  const flags = Array.isArray(it.specialRightsFlags)
                    ? it.specialRightsFlags.map((f) => String(f).trim()).filter(Boolean)
                    : [];
                  const rate =
                    typeof it.minBidRatePercent === 'number' && it.minBidRatePercent > 0
                      ? Number(it.minBidRatePercent.toFixed(1))
                      : app > 0
                      ? Number(((minB / app) * 100).toFixed(1))
                      : 0;
                  const effectiveEval = evaluateCourtAuctionEffectiveCost({
                    appraisalManwon: app,
                    minBidManwon: minB,
                    failedCount: failed,
                    assumedRightsAmountManwon: assumed,
                    specialRightsFlags: flags,
                  });
                  return {
                    caseNumber: String(it.caseNumber).trim(),
                    propertyCategory: String(it.propertyCategory || propMeta.label).trim(),
                    address: String(it.address || region).trim(),
                    appraisalManwon: app,
                    minBidManwon: minB,
                    minBidRatePercent: rate,
                    failedCount: failed,
                    auctionStatus: String(it.auctionStatus || '진행중').trim(),
                    note: it.note ? String(it.note).trim() : undefined,
                    assumedRightsAmountManwon: assumed,
                    specialRightsFlags: flags,
                    effectiveCostRatePercent: effectiveEval.effectiveCostRatePercent,
                  };
                })
            : [],
        }
      : undefined;

    if (courtAuction?.avgWinningRatePercent != null) {
      // 권역 × 유형별 차등 하방 경고 임계치 적용 (낙관적 가점 문구 제거, 보수 경고 전용)
      const isMetroRegion = /서울|경기|인천/.test(region);
      const warnThreshold =
        propertyType === 'villa' || propertyType === 'officetel'
          ? 75
          : isMetroRegion
          ? 80
          : 68;
      if (courtAuction.avgWinningRatePercent < warnThreshold) {
        hasNegativeWarning = true;
        deterministic.notes.push(
          `[법원 경매 리서치] 평균 낙찰가율 ${courtAuction.avgWinningRatePercent}% (기준 ${warnThreshold}% 미만 · 하방 압력 주의)`
        );
      } else {
        deterministic.notes.push(
          `[법원 경매 리서치] 평균 낙찰가율 ${courtAuction.avgWinningRatePercent}% (권역·유형 기준 하방 경고 없음)`
        );
      }
      const hasOverCostAuctionItem = courtAuction.items?.some(
        (item) => typeof item.effectiveCostRatePercent === 'number' && item.effectiveCostRatePercent >= 100
      );
      if (hasOverCostAuctionItem) {
        hasNegativeWarning = true;
        deterministic.notes.push(
          '[경매 실질부담률 경고] 선순위 인수금액·명도비용 포함 실질부담률 100% 이상 물건 포함 (미래 전망 보수 제한)'
        );
      }
    }

    // 과거 10년 실데이터 백테스트 통계 기반 초정밀 보수적 5년·10년 미래 점수 교정 (단일 상·하한 캡 적용)
    if (sanitized.forecast5Y || sanitized.forecast10Y) {
      const cappedFutureDelta = clampFutureAdjustmentTotal(futureDelta);
      const calibratedFuture = calibrateRealisticFutureScores({
        currentScore: sanitized.scores.totalScore,
        rawFuture5Y: sanitized.forecast5Y?.targetScore ?? sanitized.scores.totalScore,
        rawFuture10Y:
          sanitized.forecast10Y?.targetScore ??
          (sanitized.forecast5Y?.targetScore ?? sanitized.scores.totalScore),
        confirmedPositiveCount,
        hasNegativeWarning,
        netMeasuredDelta: cappedFutureDelta + onbidEval.delta,
      });
      if (sanitized.forecast5Y) {
        sanitized.forecast5Y = {
          targetScore: calibratedFuture.score5Y,
          catalyst: sanitized.forecast5Y.catalyst,
        };
      }
      if (sanitized.forecast10Y) {
        sanitized.forecast10Y = {
          targetScore: calibratedFuture.score10Y,
          catalyst: sanitized.forecast10Y.catalyst,
        };
      }
    }

    sanitized.lotAddress = lotAddress || undefined;
    sanitized.precisionLevel = lotAddress ? 'lot' : 'dong';
    sanitized.scoringVersion = SCORING_MODEL_VERSION;
    sanitized.officialData = {
      lawdCd: officialData?.lawdCd || '',
      dealYmd: officialData?.dealYmd || '',
      aptTradeAvg84: officialData?.aptTradeAvg84 ?? null,
      aptTradeCount: officialData?.aptTradeCount ?? 0,
      aptJeonseAvg84: officialData?.aptJeonseAvg84 ?? null,
      landAvgPerPyeongManwon: officialData?.landAvgPerPyeongManwon ?? null,
      landRawAvgPerPyeongManwon: officialData?.landRawAvgPerPyeongManwon ?? null,
      landFilterNote: officialData?.landFilterNote ?? null,
      jeonseRatioPercent: officialData?.jeonseRatioPercent ?? null,
      tradeVolumeChangePercent: officialData?.tradeVolumeChangePercent ?? null,
      aging20PlusRatioPercent: officialData?.aging20PlusRatioPercent ?? null,
      sourceLabel: officialData?.sourceLabel || (vworldLandInfo ? '브이월드 공간정보 API' : '공식 지표 고정 채점'),
      yearlyTradeAvg84: officialData?.yearlyTradeAvg84,
      vworldLandInfo: vworldLandInfo || undefined,
      deterministicNotes: deterministic.notes,
      populationTrend: deterministic.populationTrend,
      futureIndicators: futureIndicators || undefined,
      onbidAuction,
      courtAuction,
      nationalPlanContext: {
        capitalZone: nationalPlanCtx.capitalZone,
        matchedPlans: nationalPlanCtx.matchedPlans,
        summaryNotes: nationalPlanCtx.summaryNotes,
      },
    };
    if (sanitized.forecast5Y) {
      sanitized.forecast5Y = {
        targetScore: Math.min(89, Math.max(25, Math.round(sanitized.forecast5Y.targetScore))),
        catalyst: sanitized.forecast5Y.catalyst,
      };
    }
    if (sanitized.forecast10Y) {
      sanitized.forecast10Y = {
        targetScore: Math.min(92, Math.max(25, Math.round(sanitized.forecast10Y.targetScore))),
        catalyst: sanitized.forecast10Y.catalyst,
      };
    }
    sanitized.sources = sources.length > 0 ? sources : sanitized.sources;

    // 3. 24시간 캐시 및 시계열 히스토리 저장 (로컬 + Supabase 영구 DB)
    setCachedRegionAnalysis(cacheKey, sanitized);
    const history =
      cacheKey === region
        ? getRegionHistory(region)
        : setCachedRegionAnalysis(region, sanitized);
    await upsertRegionCacheToDb(cacheKey, region, sanitized, history);

    return NextResponse.json(
      encryptPayload({
        result: sanitized,
        history,
      })
    );
  } catch (error) {
    console.error('[analyze-region] error:', error);
    const message =
      error instanceof Error
        ? error.message
        : '지역 분석 중 예기치 않은 오류가 발생했습니다.';

    return NextResponse.json(
      {
        error: message,
        code: 'ANALYSIS_FAILED',
      },
      { status: 500 }
    );
  }
}
