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
  const cleanKw = regionKeyword.replace(/특별시|광역시|특별자치시|특별자치도|도|시|군|구/g, '').trim();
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
  if (!serviceKey || serviceKey === 'your_data_go_kr_key_here' || (!lawdCd && !admmCd)) {
    return null;
  }

  const encodedKey = serviceKey.includes('%') ? serviceKey : encodeURIComponent(serviceKey);
  const activeSources: string[] = [];

  const sigunguToken = (regionName || '').split(/\s+/)[1] || (regionName || '').split(/\s+/)[0] || '';
  const [permit, popFlow, factorySample] = await Promise.all([
    lawdCd ? fetchBuildingPermitSummary(encodedKey, lawdCd, bjdongCd) : Promise.resolve(null),
    fetchPopulationFlow(encodedKey, admmCd),
    sigunguToken ? fetchFactoryRegistrySample(encodedKey, sigunguToken) : Promise.resolve(null),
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
    activeSources,
  };
}
