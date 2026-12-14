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
  /** KOSIS 미분양 추이 요약 */
  unsoldHousingNote?: string | null;
}

/**
 * 국토부 건축HUB 건축인허가 기본개요 조회 (향후 2~4년 입주물량 선행지표)
 */
async function fetchBuildingPermitSummary(
  encodedKey: string,
  sigunguCd: string,
  bjdongCd?: string
): Promise<{ count: number; totalAreaSqm: number } | null> {
  if (!bjdongCd) return null;
  try {
    const url = `https://apis.data.go.kr/1613000/ArchPmsHubService/getApBasisOulnInfo?serviceKey=${encodedKey}&sigunguCd=${sigunguCd}&bjdongCd=${bjdongCd}&numOfRows=50&pageNo=1&_type=json`;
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
            item?: Array<{ totArea?: number | string }> | { totArea?: number | string };
          };
        };
      };
    };

    if (json.response?.header?.resultCode !== '00') return null;
    const totalCount = Number(json.response?.body?.totalCount || 0);
    const rawItems = json.response?.body?.items?.item;
    const items = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];
    const totalAreaSqm = items.reduce((sum, item) => sum + (Number(item.totArea) || 0), 0);

    return {
      count: totalCount > 0 ? totalCount : items.length,
      totalAreaSqm: Math.round(totalAreaSqm),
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
        signal: AbortSignal.timeout(4500),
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
    const url = `https://apis.data.go.kr/B550624/fctryRegistInfo/getFctryPrdctnService_v2?serviceKey=${encodedKey}&pageNo=1&numOfRows=20&cmpnyNm=${encodeURIComponent(
      cleanKw
    )}`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(3500),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const xml = await res.text();
    if (!xml.includes('<resultCode>00</resultCode>')) return null;

    const itemMatches = Array.from(xml.matchAll(/<item>([\s\S]*?)<\/item>/g));
    if (itemMatches.length === 0) return null;

    let totalEmployees = 0;
    for (const m of itemMatches) {
      const empMatch = m[1].match(/<allEmplyCo>\s*(\d+)\s*<\/allEmplyCo>/);
      if (empMatch) totalEmployees += Number(empMatch[1]) || 0;
    }

    return {
      count: itemMatches.length,
      totalEmployees,
    };
  } catch {
    return null;
  }
}

let kosisRowsCache: {
  fetchedAt: number;
  rows: Array<{ C1_NM?: string; C2_NM?: string; PRD_DE?: string; DT?: string }>;
} | null = null;
const KOSIS_CACHE_TTL_MS = 10 * 60 * 1000;

/**
 * KOSIS 국가통계포털 오픈API: 전국 시·군·구별 미분양 주택 현황 조회 (10분 메모리 캐시)
 */
async function fetchKosisUnsoldHousing(
  regionName?: string
): Promise<{ count: number; changePercent: number | null; note: string } | null> {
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
        signal: AbortSignal.timeout(5000),
        cache: 'no-store',
      });
      if (!res.ok) return null;

      const parsed = (await res.json()) as Array<{
        C1_NM?: string;
        C2_NM?: string;
        PRD_DE?: string;
        DT?: string;
      }>;
      if (!Array.isArray(parsed) || parsed.length === 0) return null;
      rows = parsed;
      kosisRowsCache = { fetchedAt: Date.now(), rows: parsed };
    }

    // 1순위: 시군구(C2_NM) 정확 매칭, 2순위: 시도(C1_NM)의 '계' 합계
    let matched = rows.filter((r) => {
      const c1 = r.C1_NM || '';
      const c2 = r.C2_NM || '';
      const sidoOk = !sidoShort || c1.includes(sidoShort);
      const sggOk = Boolean(sggClean && (c2 === sggRaw || c2.includes(sggClean)));
      return sidoOk && sggOk && c2 !== '계';
    });

    if (matched.length === 0 && sidoShort) {
      matched = rows.filter(
        (r) => (r.C1_NM || '').includes(sidoShort) && r.C2_NM === '계'
      );
    }

    matched.sort((a, b) => (a.PRD_DE || '').localeCompare(b.PRD_DE || ''));
    if (matched.length === 0) return null;

    const latest = matched[matched.length - 1];
    const latestVal = Number(latest.DT || 0);
    if (!Number.isFinite(latestVal)) return null;

    const prev = matched.length >= 2 ? matched[0] : null;
    const prevVal = prev ? Number(prev.DT || 0) : null;
    const changePercent =
      prevVal && prevVal > 0
        ? Number((((latestVal - prevVal) / prevVal) * 100).toFixed(1))
        : null;

    const areaName =
      latest.C2_NM && latest.C2_NM !== '계'
        ? `${latest.C1_NM} ${latest.C2_NM}`
        : latest.C1_NM || sggRaw;
    const note =
      changePercent !== null
        ? `KOSIS 미분양(${areaName}, ${latest.PRD_DE}): ${latestVal.toLocaleString(
            'ko-KR'
          )}호 (기준기간 대비 ${changePercent >= 0 ? `+${changePercent}` : changePercent}%)`
        : `KOSIS 미분양(${areaName}, ${latest.PRD_DE}): ${latestVal.toLocaleString(
            'ko-KR'
          )}호`;

    return { count: latestVal, changePercent, note };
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
  if ((!hasDataGoKr || (!lawdCd && !admmCd)) && !hasKosis) {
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
  const [permit, popFlow, factorySample, kosisUnsold] = await Promise.all([
    hasDataGoKr && lawdCd
      ? fetchBuildingPermitSummary(encodedKey, lawdCd, bjdongCd)
      : Promise.resolve(null),
    hasDataGoKr ? fetchPopulationFlow(encodedKey, admmCd) : Promise.resolve(null),
    hasDataGoKr && sigunguToken
      ? fetchFactoryRegistrySample(encodedKey, sigunguToken)
      : Promise.resolve(null),
    fetchKosisUnsoldHousing(regionName),
  ]);

  let supplyPressureStatus: FutureLeadingIndicators['supplyPressureStatus'] = null;

  if (permit) {
    activeSources.push('국토부 건축HUB 인허가 API');
    if (permit.count >= 450 || permit.totalAreaSqm >= 180000) {
      supplyPressureStatus = '공급과잉경고';
    } else if (permit.count <= 80) {
      supplyPressureStatus = '공급공백수혜';
    } else {
      supplyPressureStatus = '적정공급';
    }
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
    unsoldHousingNote: kosisUnsold?.note ?? null,
    activeSources,
  };
}
