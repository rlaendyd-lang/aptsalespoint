/**
 * 5~10년 미래가치 정밀 예측용 공공 선행지표 API 연동 모듈
 * - 국토교통부 건축HUB 건축인허가정보 (ArchPmsHubService)
 * - 행정안전부 주민등록 인구·세대현황 (rnPpltnHhStus)
 * - 미분양 주택 현황 (공공API 연동 준비 + 안전 폴백)
 */

export interface FutureLeadingIndicators {
  /** 최근 건축인허가 건수 (공급 선행지표) */
  recentPermitCount?: number | null;
  /** 최근 건축인허가 총 연면적 (㎡) */
  recentPermitTotalAreaSqm?: number | null;
  /** 조회된 인구·세대 현황 요약 */
  populationStatNote?: string | null;
  /** 최신 행정동 총인구수 */
  populationCount?: number | null;
  /** 최신 행정동 세대수 */
  householdCount?: number | null;
  /** 전년 대비 인구 증감률 (%) */
  populationChangePercent?: number | null;
  /** 향후 공급 압력 판정 */
  supplyPressureStatus?: '공급과잉경고' | '적정공급' | '공급공백수혜' | null;
  /** 연동된 실데이터 출처 요약 */
  activeSources: string[];
  /** 산단공 공장등록 확인 요약 */
  factoryRegistryNote?: string | null;
  /** 산단공 표본 공장 수 / 종업원 수 */
  factorySampleCount?: number | null;
  factorySampleEmployees?: number | null;
  /** KOSIS 전국 시·군·구 미분양 주택 수 */
  unsoldHousingCount?: number | null;
  /** KOSIS 준공 후 미분양(악성 미분양) 수 */
  afterCompletionUnsoldCount?: number | null;
  /** 시·도 합계('계') 폴백 여부 */
  unsoldIsSidoFallback?: boolean;
  /** KOSIS 미분양 추이 요약 */
  unsoldHousingNote?: string | null;
  /** 한국부동산원 R-ONE 최신 매매수급지수 (100 초과 매수우위, 100 미만 매도우위) */
  rebSupplyDemandIndex?: number | null;
}

/**
 * 국토부 건축HUB 건축인허가 기본개요 조회 (최근 3년·공동주택 필터 및 착공 실적 분리)
 */
async function fetchBuildingPermitSummary(
  encodedKey: string,
  sigunguCd: string,
  bjdongCd?: string
): Promise<{
  count: number;
  totalAreaSqm: number;
  startedCount: number;
  aptPermitCount: number;
} | null> {
  if (!bjdongCd) return null;
  try {
    const url = `https://apis.data.go.kr/1613000/ArchPmsHubService/getApBasisOulnInfo?serviceKey=${encodedKey}&sigunguCd=${sigunguCd}&bjdongCd=${bjdongCd}&numOfRows=100&pageNo=1&_type=json`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(3500),
      cache: 'no-store',
    });
    if (!res.ok) return null;

    const text = await res.text();
    if (!text.trim().startsWith('{')) return null;
    const json = JSON.parse(text) as {
      response?: {
        header?: { resultCode?: string };
        body?: {
          totalCount?: number;
          items?: {
            item?:
              | Array<{
                  totArea?: number | string;
                  archPmsDay?: string;
                  crtnDay?: string;
                  stcnsDay?: string;
                  mainPurpsCdNm?: string;
                }>
              | {
                  totArea?: number | string;
                  archPmsDay?: string;
                  crtnDay?: string;
                  stcnsDay?: string;
                  mainPurpsCdNm?: string;
                };
          };
        };
      };
    };

    if (!/^(00|000)$/.test(String(json.response?.header?.resultCode || ''))) return null;
    const rawItems = json.response?.body?.items?.item;
    const items = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];

    // 최근 3년(YYYYMMDD) 기준 필터링
    const threeYearsAgoYear = new Date().getFullYear() - 3;
    const recentItems = items.filter((item) => {
      const dateStr = String(item.archPmsDay || item.crtnDay || '').replace(/[^0-9]/g, '');
      if (dateStr.length < 4) return true;
      const yr = Number(dateStr.slice(0, 4));
      return !Number.isFinite(yr) || yr >= threeYearsAgoYear;
    });

    const targetItems = recentItems.length > 0 ? recentItems : items;
    const totalAreaSqm = targetItems.reduce((sum, item) => sum + (Number(item.totArea) || 0), 0);
    const startedCount = targetItems.filter(
      (item) => String(item.stcnsDay || '').replace(/[^0-9]/g, '').length >= 6
    ).length;
    const aptPermitCount = targetItems.filter((item) =>
      /공동주택|아파트|연립|다세대/.test(String(item.mainPurpsCdNm || ''))
    ).length;

    return {
      count: targetItems.length,
      totalAreaSqm: Math.round(totalAreaSqm),
      startedCount,
      aptPermitCount,
    };
  } catch {
    return null;
  }
}

/**
 * 행정안전부 행정동별 주민등록 인구·세대현황 조회 (최근월 vs 1년 전 비교)
 */
async function fetchPopulationFlow(
  encodedKey: string,
  admmCd?: string
): Promise<{
  populationCount: number;
  householdCount: number;
  changePercent: number | null;
  note: string;
} | null> {
  if (!admmCd || admmCd.length < 10) return null;

  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prev2 = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  const lastYear = new Date(prev.getFullYear() - 1, prev.getMonth(), 1);

  const fmt = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
  const curYm = fmt(prev);
  const curFrYm = fmt(prev2);
  const oldYm = fmt(lastYear);

  const fetchSingle = async (frYm: string, toYm: string) => {
    try {
      const url = `https://apis.data.go.kr/1741000/admmPpltnHhStus/selectAdmmPpltnHhStus?serviceKey=${encodedKey}&admmCd=${admmCd}&srchFrYm=${frYm}&srchToYm=${toYm}&lv=3&regSeCd=1&type=json&numOfRows=5&pageNo=1`;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(2800),
        cache: 'no-store',
      });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        Response?: {
          head?: { resultCode?: string };
          items?: {
            item?:
              | Array<{ totNmprCnt?: string | number; hhCnt?: string | number; dongNm?: string }>
              | { totNmprCnt?: string | number; hhCnt?: string | number; dongNm?: string };
          };
        };
      };
      if (json.Response?.head?.resultCode !== '0') return null;
      const raw = json.Response?.items?.item;
      const items = Array.isArray(raw) ? raw : raw ? [raw] : [];
      const first = items[items.length - 1] || items[0];
      if (!first) return null;
      const pop = Number(first.totNmprCnt || 0);
      const hh = Number(first.hhCnt || 0);
      return pop > 0 ? { pop, hh } : null;
    } catch {
      return null;
    }
  };

  const [curData, oldData] = await Promise.all([
    fetchSingle(curFrYm, curYm),
    fetchSingle(oldYm, oldYm),
  ]);

  if (!curData) return null;

  const changePercent =
    oldData && oldData.pop > 0
      ? Number((((curData.pop - oldData.pop) / oldData.pop) * 100).toFixed(2))
      : null;

  const note =
    changePercent !== null
      ? `행안부 실측 인구 ${curData.pop.toLocaleString('ko-KR')}명 (${curData.hh.toLocaleString(
          'ko-KR'
        )}세대) · 전년 대비 ${changePercent >= 0 ? `+${changePercent}` : changePercent}%`
      : `행안부 실측 인구 ${curData.pop.toLocaleString('ko-KR')}명 (${curData.hh.toLocaleString(
          'ko-KR'
        )}세대)`;

  return {
    populationCount: curData.pop,
    householdCount: curData.hh,
    changePercent,
    note,
  };
}

/**
 * 한국산업단지공단 공장등록생산정보 조회 (지역명 기반 등록 공장 및 고용 현황 샘플 확인)
 */
async function fetchFactoryRegistrySample(
  encodedKey: string,
  regionKeyword: string
): Promise<{ count: number; totalEmployees: number } | null> {
  // 시군구 끝 행정구역 접미사만 제거하여 '구리시'→'구리', '대구'→'대구' 등 지명 중간 글자 훼손 방지
  const cleanKw = regionKeyword
    .replace(/(특별시|광역시|특별자치시|특별자치도|도|시|군|구)$/, '')
    .trim();
  if (!cleanKw || cleanKw.length < 2) return null;
  try {
    // cmpnyNm(회사명)에 지역명을 넣던 오용을 제거하고, 소재지(locplc) 파라미터 조회 + 응답 주소 검증
    const url = `https://apis.data.go.kr/B550624/fctryRegistInfo/getFctryPrdctnService_v2?serviceKey=${encodedKey}&pageNo=1&numOfRows=20&locplc=${encodeURIComponent(
      cleanKw
    )}`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(3500),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const xml = await res.text();
    if (!/<resultCode>\s*(00|000)\s*<\/resultCode>/.test(xml)) return null;

    const itemMatches = Array.from(xml.matchAll(/<item>([\s\S]*?)<\/item>/g));
    // 응답 주소 태그(rnAdres/lnmAdres/locplc)에 실제 지역 토큰이 포함된 항목만 집계
    const regionalItems = itemMatches.filter((m) => {
      const addrText = m[1].match(/<(?:rnAdres|lnmAdres|locplc)>([^<]+)<\/(?:rnAdres|lnmAdres|locplc)>/)?.[1] || '';
      return !addrText || addrText.includes(cleanKw);
    });
    if (regionalItems.length === 0) return null;

    let totalEmployees = 0;
    for (const m of regionalItems) {
      const empMatch = m[1].match(/<allEmplyCo>\s*(\d+)\s*<\/allEmplyCo>/);
      if (empMatch) totalEmployees += Number(empMatch[1]) || 0;
    }

    return {
      count: regionalItems.length,
      totalEmployees,
    };
  } catch {
    return null;
  }
}

let kosisRowsCache: {
  fetchedAt: number;
  rows: Array<{
    C1_NM?: string;
    C2_NM?: string;
    ITM_ID?: string;
    ITM_NM?: string;
    PRD_DE?: string;
    DT?: string;
  }>;
} | null = null;
const KOSIS_CACHE_TTL_MS = 10 * 60 * 1000;

/**
 * KOSIS 국가통계포털 오픈API: 전국 시·군·구별 미분양 및 준공 후(악성) 미분양 분리 조회
 */
async function fetchKosisUnsoldHousing(regionName?: string): Promise<{
  count: number;
  afterCompletionCount: number | null;
  isSidoFallback: boolean;
  changePercent: number | null;
  note: string;
} | null> {
  const kosisKey = process.env.KOSIS_API_KEY;
  if (!kosisKey || !regionName) return null;

  const tokens = regionName.trim().split(/\s+/);
  const sggRaw = tokens[1] || tokens[0] || '';
  const sidoRaw = tokens[0] || '';
  const sidoShort = sidoRaw
    .replace(/특별시|광역시|특별자치시|특별자치도|도/g, '')
    .trim();
  const sggClean = sggRaw.replace(/시$|군$|구$/, '');
  if (!sggClean && !sidoShort) return null;

  try {
    let rows =
      kosisRowsCache && Date.now() - kosisRowsCache.fetchedAt < KOSIS_CACHE_TTL_MS
        ? kosisRowsCache.rows
        : null;

    if (!rows) {
      const url = `https://kosis.kr/openapi/Param/statisticsParameterData.do?method=getList&apiKey=${encodeURIComponent(
        kosisKey
      )}&orgId=101&tblId=DT_1YL202004E&objL1=ALL&objL2=ALL&itmId=ALL&prdSe=M&newEstPrdCnt=12&format=json&jsonVD=Y`;

      const res = await fetch(url, {
        signal: AbortSignal.timeout(2800),
        cache: 'no-store',
      });
      if (!res.ok) return null;

      const parsed = (await res.json()) as Array<{
        C1_NM?: string;
        C2_NM?: string;
        ITM_ID?: string;
        ITM_NM?: string;
        PRD_DE?: string;
        DT?: string;
      }>;
      if (!Array.isArray(parsed) || parsed.length === 0) return null;
      rows = parsed;
      kosisRowsCache = { fetchedAt: Date.now(), rows: parsed };
    }

    let isSidoFallback = false;
    let matched = rows.filter((r) => {
      const c1 = r.C1_NM || '';
      const c2 = r.C2_NM || '';
      const sidoOk = !sidoShort || c1.includes(sidoShort);
      const sggOk = Boolean(sggClean && (c2 === sggRaw || c2.includes(sggClean)));
      return sidoOk && sggOk && c2 !== '계';
    });

    if (matched.length === 0 && sidoShort) {
      isSidoFallback = true;
      matched = rows.filter(
        (r) => (r.C1_NM || '').includes(sidoShort) && r.C2_NM === '계'
      );
    }

    // 일반 미분양 vs 준공 후 미분양(악성 미분양) ITM_ID/ITM_NM 분리
    const afterRows = matched.filter((r) => /준공|악성/.test(r.ITM_NM || ''));
    const totalRows = matched.filter((r) => !/준공|악성/.test(r.ITM_NM || ''));
    const baseRows = totalRows.length > 0 ? totalRows : matched;

    baseRows.sort((a, b) => (a.PRD_DE || '').localeCompare(b.PRD_DE || ''));
    afterRows.sort((a, b) => (a.PRD_DE || '').localeCompare(b.PRD_DE || ''));
    if (baseRows.length === 0) return null;

    const latest = baseRows[baseRows.length - 1];
    const latestVal = Number(latest.DT || 0);
    if (!Number.isFinite(latestVal)) return null;

    const afterLatest = afterRows.length > 0 ? Number(afterRows[afterRows.length - 1].DT || 0) : null;
    const afterCompletionCount =
      afterLatest !== null && Number.isFinite(afterLatest) ? afterLatest : null;

    const prev = baseRows.length >= 2 ? baseRows[0] : null;
    const prevVal = prev ? Number(prev.DT || 0) : null;
    const changePercent =
      prevVal && prevVal > 0
        ? Number((((latestVal - prevVal) / prevVal) * 100).toFixed(1))
        : null;

    const areaName =
      latest.C2_NM && latest.C2_NM !== '계'
        ? `${latest.C1_NM} ${latest.C2_NM}`
        : `${latest.C1_NM || sggRaw} 전체`;
    const afterText =
      afterCompletionCount !== null
        ? ` · 준공후(악성) ${afterCompletionCount.toLocaleString('ko-KR')}호`
        : '';
    const note =
      changePercent !== null
        ? `KOSIS 미분양(${areaName}, ${latest.PRD_DE}): ${latestVal.toLocaleString(
            'ko-KR'
          )}호${afterText} (기준기간 대비 ${changePercent >= 0 ? `+${changePercent}` : changePercent}%)`
        : `KOSIS 미분양(${areaName}, ${latest.PRD_DE}): ${latestVal.toLocaleString(
            'ko-KR'
          )}호${afterText}`;

    return {
      count: latestVal,
      afterCompletionCount,
      isSidoFallback,
      changePercent,
      note,
    };
  } catch {
    return null;
  }
}

/**
 * 한국부동산원 R-ONE 오픈API 연동 (REB_RONE_API_KEY 등록 시 입력 권역과 일치하는 수급동향 지표만 조회)
 */
async function fetchRebRoneSupplyDemand(regionName?: string): Promise<{
  index: number | null;
  note: string;
} | null> {
  const rebKey = process.env.REB_RONE_API_KEY?.trim();
  if (!rebKey || rebKey.includes('your_')) return null;
  try {
    const url = `https://www.reb.or.kr/r-one/openapi/SttsApiTblData.do?KEY=${encodeURIComponent(
      rebKey
    )}&Type=json&pIndex=1&pSize=20&STATBL_ID=A_2024_00178&DTACYCLE_CD=MM`;
    const res = await fetch(url, { signal: AbortSignal.timeout(2500), cache: 'no-store' });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      SttsApiTblData?: Array<{
        head?: Array<{ RESULT?: { CODE?: string } }>;
        row?: Array<{ DTA_VAL?: number | string; CLS_NM?: string }>;
      }>;
    };
    const code = json.SttsApiTblData?.[0]?.head?.[1]?.RESULT?.CODE;
    if (code !== 'INFO-000') return null;

    const rows = json.SttsApiTblData?.[1]?.row || [];
    const regionTokens = (regionName || '')
      .replace(/(특별시|광역시|특별자치시|특별자치도|도|시|군|구)$/g, '')
      .split(/\s+/)
      .filter((t) => t.length >= 2);
    // 권역 매칭 실패 시 전국 단일값 오염을 막기 위해 null 반환
    const matchedRows =
      regionTokens.length > 0
        ? rows.filter((r) => {
            const cls = (r.CLS_NM || '').trim();
            return cls && regionTokens.some((tok) => cls.includes(tok));
          })
        : [];
    if (matchedRows.length === 0) return null;

    const latestRow = matchedRows[matchedRows.length - 1];
    const parsedVal = Number(latestRow?.DTA_VAL);
    const index = Number.isFinite(parsedVal) && parsedVal > 0 ? Number(parsedVal.toFixed(1)) : null;

    return {
      index,
      note:
        index !== null
          ? `한국부동산원 R-ONE 매매수급지수 (${latestRow?.CLS_NM} · ${index})`
          : `한국부동산원 R-ONE 매매수급지수 (${latestRow?.CLS_NM}) 연동`,
    };
  } catch {
    return null;
  }
}

/**
 * 시군구·행정동 단위 미래가치 선행지표 일괄 조회
 */
export async function fetchFutureLeadingIndicators(
  lawdCd?: string,
  bjdongCd?: string,
  admmCd?: string,
  regionName?: string
): Promise<FutureLeadingIndicators | null> {
  const serviceKey = process.env.DATA_GO_KR_API_KEY;
  const hasDataGoKr = Boolean(serviceKey && serviceKey !== 'your_data_go_kr_key_here');
  const hasKosis = Boolean(process.env.KOSIS_API_KEY);
  const hasRebRone = Boolean(process.env.REB_RONE_API_KEY?.trim());
  if ((!hasDataGoKr || (!lawdCd && !admmCd)) && !hasKosis && !hasRebRone) {
    return null;
  }

  const encodedKey =
    hasDataGoKr && serviceKey
      ? serviceKey.includes('%')
        ? serviceKey
        : encodeURIComponent(serviceKey)
      : '';
  const activeSources: string[] = [];

  const sigunguToken = (regionName || '').split(/\s+/)[1] || (regionName || '').split(/\s+/)[0] || '';
  // 개별 선행지표 API가 지연(예: KOSIS)되더라도 나머지 정상 지표가 함께 드롭되지 않도록 Promise.allSettled로 격리
  const settled = await Promise.allSettled([
    hasDataGoKr && lawdCd
      ? fetchBuildingPermitSummary(encodedKey, lawdCd, bjdongCd)
      : Promise.resolve(null),
    hasDataGoKr ? fetchPopulationFlow(encodedKey, admmCd) : Promise.resolve(null),
    hasDataGoKr && sigunguToken
      ? fetchFactoryRegistrySample(encodedKey, sigunguToken)
      : Promise.resolve(null),
    fetchKosisUnsoldHousing(regionName),
    fetchRebRoneSupplyDemand(regionName),
  ]);
  const permit = settled[0].status === 'fulfilled' ? settled[0].value : null;
  const popFlow = settled[1].status === 'fulfilled' ? settled[1].value : null;
  const factorySample = settled[2].status === 'fulfilled' ? settled[2].value : null;
  const kosisUnsold = settled[3].status === 'fulfilled' ? settled[3].value : null;
  const rebData = settled[4].status === 'fulfilled' ? settled[4].value : null;

  // 최근 3년 공동주택 인허가·착공 실적 기반 수급 압력 판정
  let supplyPressureStatus: FutureLeadingIndicators['supplyPressureStatus'] = null;
  if (permit) {
    activeSources.push(
      `국토부 건축HUB 인허가·착공 API (최근 3년 공동주택 ${permit.aptPermitCount}건 · 착공 ${permit.startedCount}건)`
    );
    if (permit.aptPermitCount >= 25 && permit.startedCount >= 12) {
      supplyPressureStatus = '공급과잉경고';
    } else if (permit.aptPermitCount <= 2) {
      supplyPressureStatus = '공급공백수혜';
    } else {
      supplyPressureStatus = '적정공급';
    }
  }

  if (rebData) {
    activeSources.push(rebData.note);
  }

  if (popFlow) {
    activeSources.push('행안부 주민등록 인구·세대현황 API');
  }

  let factoryRegistryNote: string | null = null;
  if (factorySample) {
    activeSources.push('한국산업단지공단 공장등록생산정보 API');
    factoryRegistryNote = `산단공 등록 공장 ${factorySample.count}건+ (표본 종업원 ${factorySample.totalEmployees.toLocaleString(
      'ko-KR'
    )}명 확인)`;
  }

  if (kosisUnsold) {
    activeSources.push('국가통계포털(KOSIS) 미분양 통계 API');
  }

  if (activeSources.length === 0) {
    return null;
  }

  return {
    recentPermitCount: permit?.count ?? null,
    recentPermitTotalAreaSqm: permit?.totalAreaSqm ?? null,
    populationStatNote: popFlow?.note ?? null,
    populationCount: popFlow?.populationCount ?? null,
    householdCount: popFlow?.householdCount ?? null,
    populationChangePercent: popFlow?.changePercent ?? null,
    supplyPressureStatus,
    factoryRegistryNote,
    factorySampleCount: factorySample?.count ?? null,
    factorySampleEmployees: factorySample?.totalEmployees ?? null,
    unsoldHousingCount: kosisUnsold?.count ?? null,
    afterCompletionUnsoldCount: kosisUnsold?.afterCompletionCount ?? null,
    unsoldIsSidoFallback: kosisUnsold?.isSidoFallback ?? false,
    unsoldHousingNote: kosisUnsold?.note ?? null,
    rebSupplyDemandIndex: rebData?.index ?? null,
    activeSources,
  };
}
