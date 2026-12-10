/**
 * 공공데이터(국토교통부 아파트 매매 실거래가 Open API) 전국 250+ 시군구 직접 연동 모듈
 * - 최근 확정월 + 과거 1~5년 전 연도별 실거래가 추이까지 병렬로 조회합니다.
 * - API 키 미설정 또는 일시 장애 시에도 안전하게 null을 반환하여 폴백을 보장합니다.
 */

import { resolveLawdCodeFromAll } from '@/lib/lawdCodes';

export interface YearlyTradePoint {
  year: number;
  avg84: number;
  count: number;
}

export interface OfficialPublicDataSnapshot {
  /** 법정동 5자리 시군구 코드 */
  lawdCd: string;
  /** 조회 기준 연월 (YYYYMM) */
  dealYmd: string;
  /** 국토부 실거래 84㎡ 환산 평균가 (만원) */
  aptTradeAvg84: number | null;
  /** 조회 기간 아파트 실거래 건수 */
  aptTradeCount: number;
  /** 국토부 아파트 전세 실거래 84㎡ 환산 평균가 (만원) */
  aptJeonseAvg84?: number | null;
  /** 실제 전세가율 (%) */
  jeonseRatioPercent?: number | null;
  /** 전년 동월 대비 거래량 증감률 (%) */
  tradeVolumeChangePercent?: number | null;
  /** 준공 20년 이상 노후 아파트 거래 비율 (%) */
  aging20PlusRatioPercent?: number | null;
  /** 데이터 출처 라벨 */
  sourceLabel: string;
  /** 과거 5년 연도별 실거래가 추이 */
  yearlyTradeAvg84?: YearlyTradePoint[];
}

export function resolveLawdCode(region: string): { code: string; label: string } | null {
  return resolveLawdCodeFromAll(region);
}

/** XML 태그 값 목록 추출 (거래금액, 전용면적, 건축년도) */
function extractXmlItems(
  xml: string
): Array<{ dealAmount: number; area: number; buildYear: number | null }> {
  const results: Array<{ dealAmount: number; area: number; buildYear: number | null }> = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/g;
  let m: RegExpExecArray | null;

  while ((m = itemRegex.exec(xml)) !== null) {
    const block = m[1];
    const amtMatch = block.match(/<dealAmount>\s*([^<]+?)\s*<\/dealAmount>/);
    const areaMatch = block.match(/<excluUseAr>\s*([^<]+?)\s*<\/excluUseAr>/);
    const yearMatch = block.match(/<buildYear>\s*([^<]+?)\s*<\/buildYear>/);
    if (!amtMatch || !areaMatch) continue;

    const dealAmount = Number(amtMatch[1].replace(/,/g, '').trim());
    const area = Number(areaMatch[1].trim());
    const buildYear = yearMatch ? Number(yearMatch[1].trim()) : null;
    if (Number.isFinite(dealAmount) && dealAmount > 0 && Number.isFinite(area) && area > 15) {
      results.push({
        dealAmount,
        area,
        buildYear: buildYear && Number.isFinite(buildYear) ? buildYear : null,
      });
    }
  }
  return results;
}

/** 특정 연월(YYYYMM) 국토부 아파트 매매 실거래가 84㎡ 환산 평균 및 노후도 조회 */
async function fetchSingleMonthTradeAvg(
  encodedKey: string,
  lawdCd: string,
  dealYmd: string
): Promise<{ avg84: number; count: number; aging20PlusRatioPercent: number | null } | null> {
  try {
    const url = `https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev?serviceKey=${encodedKey}&LAWD_CD=${lawdCd}&DEAL_YMD=${dealYmd}&numOfRows=60&pageNo=1`;

    const res = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(3200),
      cache: 'no-store',
    });

    if (!res.ok) return null;
    const xmlText = await res.text();
    const trades = extractXmlItems(xmlText);
    if (trades.length === 0) return null;

    const standardTrades = trades.filter((t) => t.area >= 55 && t.area <= 120);
    const targetList = standardTrades.length > 0 ? standardTrades : trades;
    const avg84 = Math.round(
      targetList.reduce((acc, t) => acc + (t.dealAmount / t.area) * 84, 0) / targetList.length
    );

    const curYear = new Date().getFullYear();
    const withYear = trades.filter((t) => t.buildYear !== null);
    const aging20PlusRatioPercent =
      withYear.length > 0
        ? Math.round(
            (withYear.filter((t) => curYear - (t.buildYear as number) >= 20).length /
              withYear.length) *
              100
          )
        : null;

    return { avg84, count: trades.length, aging20PlusRatioPercent };
  } catch {
    return null;
  }
}

/** 특정 연월(YYYYMM) 국토부 아파트 전세 실거래가 84㎡ 환산 평균 조회 (월세 0원 순수 전세만) */
async function fetchSingleMonthJeonseAvg(
  encodedKey: string,
  lawdCd: string,
  dealYmd: string
): Promise<number | null> {
  try {
    const url = `https://apis.data.go.kr/1613000/RTMSDataSvcAptRent/getRTMSDataSvcAptRent?serviceKey=${encodedKey}&LAWD_CD=${lawdCd}&DEAL_YMD=${dealYmd}&numOfRows=60&pageNo=1`;

    const res = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(3000),
      cache: 'no-store',
    });

    if (!res.ok) return null;
    const xmlText = await res.text();
    const itemRegex = /<item>([\s\S]*?)<\/item>/g;
    let m: RegExpExecArray | null;
    const jeonseList: Array<{ deposit: number; area: number }> = [];

    while ((m = itemRegex.exec(xmlText)) !== null) {
      const block = m[1];
      const depMatch = block.match(/<deposit>\s*([^<]+?)\s*<\/deposit>/);
      const rentMatch = block.match(/<monthlyRent>\s*([^<]+?)\s*<\/monthlyRent>/);
      const areaMatch = block.match(/<excluUseAr>\s*([^<]+?)\s*<\/excluUseAr>/);
      if (!depMatch || !areaMatch) continue;

      const monthlyRent = rentMatch ? Number(rentMatch[1].replace(/,/g, '').trim()) : 0;
      if (monthlyRent > 0) continue; // 반전세/월세 제외

      const deposit = Number(depMatch[1].replace(/,/g, '').trim());
      const area = Number(areaMatch[1].trim());
      if (Number.isFinite(deposit) && deposit > 0 && Number.isFinite(area) && area >= 40) {
        jeonseList.push({ deposit, area });
      }
    }

    if (jeonseList.length === 0) return null;
    return Math.round(
      jeonseList.reduce((acc, j) => acc + (j.deposit / j.area) * 84, 0) / jeonseList.length
    );
  } catch {
    return null;
  }
}

/**
 * 국토교통부 아파트 매매 실거래가 Open API 조회 (최근 확정월 + 선택적 과거 5년 연도별 추이)
 */
export async function fetchOfficialPublicData(
  region: string,
  includeFiveYearHistory = true
): Promise<OfficialPublicDataSnapshot | null> {
  const lawd = resolveLawdCode(region);
  const serviceKey = process.env.DATA_GO_KR_API_KEY;
  if (!lawd || !serviceKey || serviceKey === 'your_data_go_kr_key_here') {
    return null;
  }

  const encodedKey = serviceKey.includes('%')
    ? serviceKey
    : encodeURIComponent(serviceKey);

  const now = new Date();
  const prevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const baseYear = prevMonth.getFullYear();
  const baseMonthNum = prevMonth.getMonth() + 1;
  const monthStr = String(baseMonthNum).padStart(2, '0');
  const dealYmd = `${baseYear}${monthStr}`;

  if (!includeFiveYearHistory) {
    const latest = await fetchSingleMonthTradeAvg(encodedKey, lawd.code, dealYmd);
    if (!latest) return null;
    return {
      lawdCd: lawd.code,
      dealYmd,
      aptTradeAvg84: latest.avg84,
      aptTradeCount: latest.count,
      sourceLabel: `국토교통부 아파트 실거래가 API (${lawd.label} · ${dealYmd})`,
    };
  }

  // 최근 확정월 매매 + 전세 + 과거 1~10년 동월 매매(총 11개 연도) 병렬 조회
  const targetYears = [
    baseYear,
    baseYear - 1,
    baseYear - 2,
    baseYear - 3,
    baseYear - 4,
    baseYear - 5,
    baseYear - 6,
    baseYear - 7,
    baseYear - 8,
    baseYear - 9,
    baseYear - 10,
  ];
  const [results, jeonseAvg84] = await Promise.all([
    Promise.all(
      targetYears.map(async (yr) => {
        const ym = `${yr}${monthStr}`;
        const stat = await fetchSingleMonthTradeAvg(encodedKey, lawd.code, ym);
        return stat
          ? {
              year: yr,
              avg84: stat.avg84,
              count: stat.count,
              aging20PlusRatioPercent: stat.aging20PlusRatioPercent,
            }
          : null;
      })
    ),
    fetchSingleMonthJeonseAvg(encodedKey, lawd.code, dealYmd),
  ]);

  const latest = results[0];
  const prevYearStat = results[1];
  const yearlyTradeAvg84 = results
    .filter(
      (
        r
      ): r is {
        year: number;
        avg84: number;
        count: number;
        aging20PlusRatioPercent: number | null;
      } => r !== null
    )
    .map(({ year, avg84, count }) => ({ year, avg84, count }))
    .sort((a, b) => a.year - b.year);

  const tradeAvg84 = latest?.avg84 ?? yearlyTradeAvg84[yearlyTradeAvg84.length - 1]?.avg84 ?? null;
  if (!tradeAvg84 && yearlyTradeAvg84.length === 0) return null;

  const jeonseRatioPercent =
    tradeAvg84 && jeonseAvg84 && tradeAvg84 > 0
      ? Number(((jeonseAvg84 / tradeAvg84) * 100).toFixed(1))
      : null;

  const tradeVolumeChangePercent =
    latest && prevYearStat && prevYearStat.count > 0
      ? Number((((latest.count - prevYearStat.count) / prevYearStat.count) * 100).toFixed(1))
      : null;

  return {
    lawdCd: lawd.code,
    dealYmd,
    aptTradeAvg84: tradeAvg84,
    aptTradeCount: latest?.count ?? 0,
    aptJeonseAvg84: jeonseAvg84,
    jeonseRatioPercent,
    tradeVolumeChangePercent,
    aging20PlusRatioPercent: latest?.aging20PlusRatioPercent ?? null,
    sourceLabel: `국토교통부 아파트 매매·전세 실거래가 API (${lawd.label} · ${dealYmd})`,
    yearlyTradeAvg84,
  };
}
