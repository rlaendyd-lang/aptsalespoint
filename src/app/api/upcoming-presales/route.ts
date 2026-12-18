import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { findHistoricalRegionStats } from '@/lib/historicalLookup';
import { getRegionalPulseForRegion } from '@/lib/liveMarketCalibration';
import { encryptPayload } from '@/lib/payloadCipher';

export const maxDuration = 45;

export interface PresaleNoticeItem {
  id: string;
  /** 'upcoming' (분양 예정·사업 예고) | 'additional' (무순위·잔여세대 추가모집 줍줍) */
  category: 'upcoming' | 'additional';
  /** 단지명 또는 사업명 */
  complexName: string;
  /** 위치 (시·구·동) */
  location: string;
  /** 공급 예정/모집 시기 (예: 2027년 2월 예정, 2026년 12월 추가모집) */
  scheduleLabel: string;
  /** 예상 또는 확정 분양가 84㎡/주요평형 (만원 단위 숫자, 미정 시 null) */
  estimatedPriceManwon: number | null;
  /** 사용자 표시용 분양가 텍스트 */
  priceLabel: string;
  /** 총 세대수 또는 모집 세대수 안내 */
  scaleLabel: string;
  /** 분양가 상한제/공공분양/민영/무순위 등 성격 */
  supplyNature: string;
  /** 청약홈 실공고 데이터 여부 */
  isOfficialApplyhome: boolean;
  /** 출처 URL (청약홈 등) */
  sourceUrl?: string;
  /** 핵심 입지·사업 특징 */
  highlight: string;
  /** 내 조건 맞춤 추천 전형 (예: 다자녀 특공, 신생아 우선, 무순위 추첨) */
  recommendedTrack: string;
  /** 내 가점/특공/예산 기준 전략 요약 */
  personalStrategy: string;
}

interface RawApplyhomeRow {
  HOUSE_MANAGE_NO?: string;
  HOUSE_NM?: string;
  HSSPLY_ADRES?: string;
  SUBSCRPT_AREA_CODE_NM?: string;
  RCRIT_PBLANC_DE?: string;
  RCEPT_BGNDE?: string;
  RCEPT_ENDDE?: string;
  SUBSCRPT_RCEPT_BGNDE?: string;
  SUBSCRPT_RCEPT_ENDDE?: string;
  TOT_SUPLY_HSHLDCO?: number;
  HOUSE_SECD_NM?: string;
  PBLANC_URL?: string;
}

const PRESALE_CACHE_TTL_MS = 60 * 60 * 1000; // 1시간 캐시
const presaleCache = new Map<
  string,
  { cachedAt: number; items: Omit<PresaleNoticeItem, 'recommendedTrack' | 'personalStrategy'>[] }
>();

function formatManwon(manwon: number): string {
  const eok = Math.floor(manwon / 10000);
  const rem = manwon % 10000;
  if (eok > 0 && rem > 0) return `${eok}억 ${rem.toLocaleString('ko-KR')}만`;
  if (eok > 0) return `${eok}억`;
  return `${rem.toLocaleString('ko-KR')}만`;
}

function normalizeAreaKeywords(areaScope: string): string[] {
  const keywords: string[] = [];
  if (areaScope.includes('서울')) keywords.push('서울');
  if (areaScope.includes('인천')) keywords.push('인천');
  if (areaScope.includes('경기') || areaScope.includes('수도권 남부') || areaScope.includes('수도권 북부')) {
    keywords.push('경기');
  }
  if (areaScope.includes('충청') || areaScope.includes('세종') || areaScope.includes('대전')) {
    keywords.push('충남', '충북', '대전', '세종');
  }
  if (areaScope.includes('부산') || areaScope.includes('울산') || areaScope.includes('경남')) {
    keywords.push('부산', '울산', '경남');
  }
  if (areaScope.includes('대구') || areaScope.includes('경북')) {
    keywords.push('대구', '경북');
  }
  return keywords;
}

/** 청약홈 주택형별 분양가격 API(getAPTLttotPblancMdl)로 대표 공급가(만 원) 실측 조회 */
async function fetchApplyhomeModelPriceManwon(
  apiKey: string,
  houseManageNo?: string
): Promise<number | null> {
  if (!houseManageNo) return null;
  try {
    const url = `https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getAPTLttotPblancMdl?page=1&perPage=10&cond%5BHOUSE_MANAGE_NO%3A%3AEQ%5D=${encodeURIComponent(
      houseManageNo
    )}&serviceKey=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: Array<{ LTTOT_TOP_AMOUNT?: string | number; SUPLY_AR?: string | number }>;
    };
    const rows = Array.isArray(json.data) ? json.data : [];
    const prices = rows
      .map((r) => Number(String(r.LTTOT_TOP_AMOUNT ?? '').replace(/[^0-9]/g, '')))
      .filter((n) => Number.isFinite(n) && n >= 5000);
    if (prices.length === 0) return null;
    // 중간값에 가까운 대표 분양가(만 원) 반환
    prices.sort((a, b) => a - b);
    return prices[Math.floor(prices.length / 2)];
  } catch {
    return null;
  }
}

async function fetchApplyhomeLiveItems(
  areaScope: string
): Promise<Array<Omit<PresaleNoticeItem, 'recommendedTrack' | 'personalStrategy'>>> {
  const apiKey = process.env.DATA_GO_KR_API_KEY;
  if (!apiKey || apiKey === 'your_data_go_kr_api_key_here') return [];

  const areaKeywords = normalizeAreaKeywords(areaScope);
  const results: Array<Omit<PresaleNoticeItem, 'recommendedTrack' | 'personalStrategy'>> = [];

  const endpoints = [
    {
      url: `https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getAPTLttotPblancDetail?page=1&perPage=20&serviceKey=${encodeURIComponent(
        apiKey
      )}`,
      category: 'upcoming' as const,
      naturePrefix: '청약홈 본청약 공고',
    },
    {
      url: `https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getRemndrLttotPblancDetail?page=1&perPage=20&serviceKey=${encodeURIComponent(
        apiKey
      )}`,
      category: 'additional' as const,
      naturePrefix: '청약홈 무순위·추가모집(줍줍)',
    },
  ];

  await Promise.all(
    endpoints.map(async (ep) => {
      try {
        const res = await fetch(ep.url, { signal: AbortSignal.timeout(4500) });
        if (!res.ok) return;
        const json = (await res.json()) as { data?: RawApplyhomeRow[] };
        const rows = Array.isArray(json.data) ? json.data : [];

        for (const row of rows) {
          const addr = row.HSSPLY_ADRES || row.SUBSCRPT_AREA_CODE_NM || '';
          if (
            areaKeywords.length > 0 &&
            !areaKeywords.some((kw) => addr.includes(kw))
          ) {
            continue;
          }
          const name = row.HOUSE_NM || '';
          if (!name) continue;
          const bgn = row.SUBSCRPT_RCEPT_BGNDE || row.RCEPT_BGNDE || row.RCRIT_PBLANC_DE || '';
          const end = row.SUBSCRPT_RCEPT_ENDDE || row.RCEPT_ENDDE || '';
          const scheduleLabel =
            bgn && end
              ? `${bgn} ~ ${end}`
              : bgn
              ? `${bgn} 공고`
              : ep.category === 'additional'
              ? '추가모집 진행'
              : '모집공고 확인';

          results.push({
            id: `applyhome-${ep.category}-${row.HOUSE_MANAGE_NO || name}`,
            category: ep.category,
            complexName: name,
            location: addr || areaScope,
            scheduleLabel,
            estimatedPriceManwon: null,
            priceLabel: '모집공고문 확인 (청약홈)',
            scaleLabel: row.TOT_SUPLY_HSHLDCO
              ? `공급 ${row.TOT_SUPLY_HSHLDCO.toLocaleString('ko-KR')}세대`
              : '청약홈 공고 세대수 참고',
            supplyNature: `${ep.naturePrefix}${row.HOUSE_SECD_NM ? ` (${row.HOUSE_SECD_NM})` : ''}`,
            isOfficialApplyhome: true,
            sourceUrl: row.PBLANC_URL || 'https://www.applyhome.co.kr',
            highlight:
              ep.category === 'additional'
                ? '청약통장 가점과 무관한 무순위·잔여세대 추가모집(줍줍) 실공고입니다.'
                : '청약홈에 정식 등록된 아파트 분양 공고입니다.',
          });
        }
      } catch {
        // 개별 엔드포인트 실패 시 무시하고 Gemini 보강으로 폴백
      }
    })
  );

  const topResults = results.slice(0, 6);
  // 청약홈 공고 상위 건에 대해 주택형별 분양가격 API(getAPTLttotPblancMdl) 병렬 실측 연동
  await Promise.all(
    topResults.map(async (item) => {
      if (item.category !== 'upcoming') return;
      const parts = item.id.split('-');
      const manageNo = parts.length >= 3 ? parts.slice(2).join('-') : '';
      const realPrice = await fetchApplyhomeModelPriceManwon(apiKey, manageNo);
      if (realPrice) {
        item.estimatedPriceManwon = realPrice;
        item.priceLabel = `공고 대표 분양가 약 ${formatManwon(realPrice)}원`;
      }
    })
  );

  return topResults;
}

async function fetchGeminiUpcomingAndAdditional(
  areaScope: string,
  regionHint: string
): Promise<Array<Omit<PresaleNoticeItem, 'recommendedTrack' | 'personalStrategy'>>> {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey || apiKey === 'your_gemini_api_key_here') return [];

  const ai = new GoogleGenAI({ apiKey });
  const now = new Date();
  const ymLabel = `${now.getFullYear()}년 ${now.getMonth() + 1}월`;

  const prompt = `현재 시점은 ${ymLabel}입니다.
대상 권역: "${areaScope}" ${regionHint ? `(현재 관심 동네: ${regionHint})` : ''}

Google Search를 사용해 아래 두 가지 실제 분양 정보를 정확히 찾아 JSON 배열로 반환하세요:
1. **분양 예정 및 사업 예고 단지 (category: "upcoming") 4곳**: 앞으로 몇 월(예: 2027년 1월, 2027년 상반기 등)에 분양 예정이거나 재건축·재개발·공공분양(뉴:홈)·신도시 사업이 예고된 실제 단지명, 위치(시·구·동), 예상 세대수, 예상 분양가(84㎡ 또는 대표 평형 만원 단위 숫자 + 텍스트), 분상제/민영/공공 여부.
2. **최근·진행 중 추가모집(무순위·임의공급·줍줍) 단지 (category: "additional") 2~3곳**: 무순위 청약, 잔여세대 추가모집, 선착순 동호지정 등이 진행 중이거나 최근 공고된 실제 단지명, 위치, 분양가, 특징.

반드시 아래 JSON 스키마만 출력하세요 (설명문 금지):
{
  "items": [
    {
      "category": "upcoming" | "additional",
      "complexName": "단지명",
      "location": "시 구 동",
      "scheduleLabel": "예: 2027년 2월 분양 예정 / 12월 무순위 추가모집",
      "estimatedPriceManwon": 125000,
      "priceLabel": "예: 84㎡ 예상 12억 5,000만 원",
      "scaleLabel": "예: 총 1,420세대 (일반 480세대)",
      "supplyNature": "예: 분양가상한제 / 민간분양 / 공공분양(뉴:홈) / 무순위(줍줍)",
      "highlight": "입지·학군·교통·분양가 메리트 1줄 요약"
    }
  ]
}`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: prompt,
      tools: [{ type: 'google_search' }],
      store: false,
    });
    const rawText = interaction.output_text || '';
    const fenced = rawText.trim().match(/```(?:json)?\s*([\s\S]*?)```/i);
    const parsed = JSON.parse(fenced ? fenced[1].trim() : rawText.trim()) as {
      items?: Array<{
        category?: string;
        complexName?: string;
        location?: string;
        scheduleLabel?: string;
        estimatedPriceManwon?: number | null;
        priceLabel?: string;
        scaleLabel?: string;
        supplyNature?: string;
        highlight?: string;
      }>;
    };

    return (parsed.items || [])
      .filter((it) => it.complexName && it.location)
      .map((it, idx) => ({
        id: `gemini-${it.category === 'additional' ? 'additional' : 'upcoming'}-${idx}-${it.complexName}`,
        category: it.category === 'additional' ? ('additional' as const) : ('upcoming' as const),
        complexName: String(it.complexName),
        location: String(it.location),
        scheduleLabel: String(it.scheduleLabel || '일정 추후 확정'),
        estimatedPriceManwon:
          typeof it.estimatedPriceManwon === 'number' && it.estimatedPriceManwon > 0
            ? Math.round(it.estimatedPriceManwon)
            : null,
        priceLabel: String(it.priceLabel || '예상 분양가 추후 확정'),
        scaleLabel: String(it.scaleLabel || '세대수 공고 확인'),
        supplyNature: String(it.supplyNature || '분양 예정'),
        isOfficialApplyhome: false,
        sourceUrl: 'https://www.applyhome.co.kr',
        highlight: String(it.highlight || '실수요 관심 단지'),
      }));
  } catch {
    return [];
  }
}

function attachPersonalStrategy(
  item: Omit<PresaleNoticeItem, 'recommendedTrack' | 'personalStrategy'>,
  params: {
    generalScore: number;
    multiChildScore: number;
    hasMultiChild: boolean;
    hasNewborn: boolean;
    isNewlywed: boolean;
    isFirstLife: boolean;
    budgetManwon: number;
  }
): PresaleNoticeItem {
  const {
    generalScore,
    multiChildScore,
    hasMultiChild,
    hasNewborn,
    isNewlywed,
    isFirstLife,
    budgetManwon,
  } = params;

  const hist = findHistoricalRegionStats(item.location);
  const pulse = getRegionalPulseForRegion(item.location);
  const recent2Y = hist?.yearlyStats ? [...hist.yearlyStats].sort((a, b) => a.year - b.year).slice(-2) : [];
  const recentModels = recent2Y.reduce((s, y) => s + y.models, 0);
  const recentCloseRate =
    recentModels > 0
      ? recent2Y.reduce((s, y) => s + y.closeRate * y.models, 0) / recentModels
      : hist?.overallCloseRate ?? null;
  const effectiveCloseRate = pulse?.rank1CloseRate ?? recentCloseRate;
  const isHotMarket = effectiveCloseRate !== null && effectiveCloseRate >= 85;
  const isSlowMarket =
    (effectiveCloseRate !== null && effectiveCloseRate < 45) ||
    (pulse?.remndrCount != null && pulse.remndrCount >= 5 && (effectiveCloseRate ?? 100) < 60);

  let recommendedTrack = '일반공급 · 추첨제';
  let strategyText = '';

  if (item.category === 'additional') {
    if (isHotMarket) {
      recommendedTrack = '초고경쟁 로또 무순위 (추첨)';
      strategyText =
        '인기 권역 추가모집으로 수백~수천 대 1 경쟁이 예상됩니다. 가점보다 무주택·거주요건 및 잔금 현금 조달 가능 여부를 최우선으로 확인하세요.';
    } else if (isSlowMarket) {
      recommendedTrack = '미분양·잔여세대 선별 (할인 확인)';
      strategyText =
        '최근 권역 1순위 마감률이 낮아 미분양·선착순 물량 가능성이 있습니다. 계약금 완화·중도금 무이자·주변 악성 미분양을 비교한 뒤 보수적으로 접근하세요.';
    } else {
      recommendedTrack = '무순위·추가모집 (가점 무관)';
      strategyText =
        '청약통장 가점이나 다자녀 점수가 낮아도 추첨으로 당첨을 노릴 수 있는 추가모집입니다. 거주요건·유주택 허용 여부만 공고문에서 확인하세요.';
    }
  } else if (hasNewborn) {
    recommendedTrack = '신생아 특공 · 우선공급';
    strategyText =
      '만 2세 이하 자녀/태아 가구로 공공 신생아 특공 또는 민영 특공 우선공급(20%) 물량을 최우선으로 넣으세요.';
  } else if (hasMultiChild && multiChildScore >= 55) {
    recommendedTrack = `다자녀 특공 (${multiChildScore}점)`;
    strategyText = `다자녀 배점 ${multiChildScore}점으로 2자녀 완화 물량 공략이 유리합니다. 일반공급(${generalScore}점)과 중복 청약 전략도 검토하세요.`;
  } else if (isNewlywed) {
    recommendedTrack = '신혼부부 특공';
    strategyText =
      '신혼부부 특공(우선·일반·추첨)을 먼저 넣고, 85㎡ 초과 타입이 있다면 일반 추첨제도 함께 노려보세요.';
  } else if (isFirstLife) {
    recommendedTrack = '생애최초 특공 (추첨제)';
    strategyText = `일반가점(${generalScore}점)과 무관한 생애최초 추첨제 물량을 노리기에 적합합니다.`;
  } else if (generalScore >= 60) {
    recommendedTrack = `일반공급 가점제 (${generalScore}점)`;
    strategyText = `가점 ${generalScore}점으로 중소형(59·84㎡) 가점제 당첨을 직접 노려볼 만한 구간입니다.`;
  } else {
    recommendedTrack = '중대형 추첨제 · 추가모집';
    strategyText = `가점(${generalScore}점) 경쟁이 높은 인기 단지는 85㎡ 초과 추첨제 비중이 높은 타입으로 공략하세요.`;
  }

  if (item.estimatedPriceManwon && budgetManwon > 0) {
    const gap = budgetManwon - item.estimatedPriceManwon;
    if (gap >= 0) {
      strategyText += ` (내 예상 자금 대비 약 ${formatManwon(gap)}원 여유)`;
    } else {
      strategyText += ` (84㎡ 기준 약 ${formatManwon(Math.abs(gap))}원 부족 → 59㎡ 소형 타입 검토)`;
    }
  }

  if (/상한제|분상제|공공/.test(item.supplyNature)) {
    strategyText += ' (전매제한·실거주의무 기간 및 자금 계획 필수 확인)';
  }

  return {
    ...item,
    recommendedTrack,
    personalStrategy: strategyText,
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      areaScope?: string;
      regionHint?: string;
      housingTrack?: 'private' | 'public';
      savingsTotalManwon?: number;
      incomePercentTier?: number;
      generalScore?: number;
      multiChildScore?: number;
      hasMultiChild?: boolean;
      hasNewborn?: boolean;
      isNewlywed?: boolean;
      isFirstLife?: boolean;
      budgetManwon?: number;
      forceRefresh?: boolean;
    };

    const areaScope = body.areaScope || '서울 전체 (25개 자치구)';
    const regionHint = body.regionHint || '';
    const cacheKey = `${areaScope}__${regionHint}`;

    let rawItems =
      !body.forceRefresh &&
      presaleCache.get(cacheKey) &&
      Date.now() - (presaleCache.get(cacheKey)?.cachedAt ?? 0) < PRESALE_CACHE_TTL_MS
        ? presaleCache.get(cacheKey)!.items
        : null;

    if (!rawItems) {
      const [officialItems, geminiItems] = await Promise.all([
        fetchApplyhomeLiveItems(areaScope),
        fetchGeminiUpcomingAndAdditional(areaScope, regionHint),
      ]);
      // 청약홈 실공고 + Gemini 실시간 검색 결과 병합 (중복 단지명 제거)
      const seen = new Set<string>();
      const merged: Array<Omit<PresaleNoticeItem, 'recommendedTrack' | 'personalStrategy'>> = [];
      for (const it of [...officialItems, ...geminiItems]) {
        const key = it.complexName.replace(/\s+/g, '');
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(it);
      }
      rawItems = merged.slice(0, 8);
      if (rawItems.length > 0) {
        presaleCache.set(cacheKey, { cachedAt: Date.now(), items: rawItems });
      }
    }

    const items = rawItems.map((it) =>
      attachPersonalStrategy(it, {
        generalScore: body.generalScore ?? 45,
        multiChildScore: body.multiChildScore ?? 50,
        hasMultiChild: Boolean(body.hasMultiChild),
        hasNewborn: Boolean(body.hasNewborn),
        isNewlywed: Boolean(body.isNewlywed),
        isFirstLife: Boolean(body.isFirstLife),
        budgetManwon: body.budgetManwon ?? 0,
      })
    );

    return NextResponse.json(
      encryptPayload({
        areaScope,
        generatedAt: new Date().toISOString(),
        items,
      })
    );
  } catch (error) {
    console.error('[upcoming-presales API Error]:', error);
    return NextResponse.json(
      { error: '분양 예정 및 추가모집 정보 조회 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}
