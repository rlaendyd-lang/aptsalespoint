/**
 * 공공데이터(국토교통부 아파트·연립다세대·단독다가구·토지 실거래가 Open API) 전국 250+ 시군구 직접 연동 모듈
 * - 선택된 부동산 유형(PropertyType)에 맞춰 해당 유형의 국토부 매매·전세 API를 자동 호출합니다.
 * - 최근 확정월 + 과거 10년(2016~2026) 연도별 실거래가 추이까지 병렬로 조회합니다.
 */

import { resolveLawdCodeFromAll } from '@/lib/lawdCodes';
import { PropertyType } from '@/types/analysis';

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
  /** 국토부 실거래 84㎡ 환산 평균가 (만원) - 토지 유형 시 30평 환산 기준 */
  aptTradeAvg84: number | null;
  /** 조회 기간 실거래 건수 */
  aptTradeCount: number;
  /** 국토부 전세 실거래 84㎡ 환산 평균가 (만원) */
  aptJeonseAvg84?: number | null;
  /** 토지 실거래 평당 평균가 (만원, 소규모 토지 유형 시) */
  landAvgPerPyeongManwon?: number | null;
  /** 실제 전세가율 (%) */
  jeonseRatioPercent?: number | null;
  /** 전년 동월 대비 거래량 증감률 (%) */
  tradeVolumeChangePercent?: number | null;
  /** 준공 20년 이상 노후 건물 거래 비율 (%) */
  aging20PlusRatioPercent?: number | null;
  /** 데이터 출처 라벨 */
  sourceLabel: string;
  /** 과거 10년 연도별 실거래가 추이 */
  yearlyTradeAvg84?: YearlyTradePoint[];
}

export function resolveLawdCode(region: string): { code: string; label: string } | null {
  return resolveLawdCodeFromAll(region);
}

/** XML 태그 값 목록 추출 (유형별 면적 태그 대응) */
function extractXmlItems(
  xml: string,
  propertyType: PropertyType
): Array<{ dealAmount: number; area: number; buildYear: number | null }> {
  const results: Array<{ dealAmount: number; area: number; buildYear: number | null }> = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/g;
  let m: RegExpExecArray | null;

  while ((m = itemRegex.exec(xml)) !== null) {
    const block = m[1];
    const amtMatch = block.match(/<dealAmount>\s*([^<]+?)\s*<\/dealAmount>/);
    const areaMatch =
      propertyType === 'land' ||
      propertyType === 'factory_warehouse' ||
      propertyType === 'data_center'
        ? block.match(/<dealArea>\s*([^<]+?)\s*<\/dealArea>/)
        : propertyType === 'commercial'
        ? block.match(/<buildingAr>\s*([^<]+?)\s*<\/buildingAr>/) ||
          block.match(/<plottageAr>\s*([^<]+?)\s*<\/plottageAr>/)
        : propertyType === 'house'
        ? block.match(/<totalFloorAr>\s*([^<]+?)\s*<\/totalFloorAr>/) ||
          block.match(/<plottageAr>\s*([^<]+?)\s*<\/plottageAr>/)
        : block.match(/<excluUseAr>\s*([^<]+?)\s*<\/excluUseAr>/);
    const yearMatch = block.match(/<buildYear>\s*([^<]+?)\s*<\/buildYear>/);
    if (!amtMatch || !areaMatch) continue;

    const dealAmount = Number(amtMatch[1].replace(/,/g, '').trim());
    const area = Number(areaMatch[1].trim());
    const buildYear = yearMatch ? Number(yearMatch[1].trim()) : null;
    if (Number.isFinite(dealAmount) && dealAmount > 0 && Number.isFinite(area) && area > 5) {
      results.push({
        dealAmount,
        area,
        buildYear: buildYear && Number.isFinite(buildYear) ? buildYear : null,
      });
    }
  }
  return results;
}

function getTradeEndpoint(propertyType: PropertyType): { url: string; label: string } {
  switch (propertyType) {
    case 'villa':
      return {
        url: 'https://apis.data.go.kr/1613000/RTMSDataSvcRHTrade/getRTMSDataSvcRHTrade',
        label: '연립·다세대 실거래가',
      };
    case 'house':
      return {
        url: 'https://apis.data.go.kr/1613000/RTMSDataSvcSHTrade/getRTMSDataSvcSHTrade',
        label: '단독·다가구 실거래가',
      };
    case 'officetel':
      return {
        url: 'https://apis.data.go.kr/1613000/RTMSDataSvcOffiTrade/getRTMSDataSvcOffiTrade',
        label: '오피스텔 실거래가',
      };
    case 'commercial':
      return {
        url: 'https://apis.data.go.kr/1613000/RTMSDataSvcNrgTrade/getRTMSDataSvcNrgTrade',
        label: '상업·업무용(상가) 실거래가',
      };
    case 'data_center':
      return {
        url: 'https://apis.data.go.kr/1613000/RTMSDataSvcLandTrade/getRTMSDataSvcLandTrade',
        label: '데이터센터·AI 부지(토지) 실거래가',
      };
    case 'factory_warehouse':
      return {
        url: 'https://apis.data.go.kr/1613000/RTMSDataSvcLandTrade/getRTMSDataSvcLandTrade',
        label: '공장·물류 부지(토지) 실거래가',
      };
    case 'land':
      return {
        url: 'https://apis.data.go.kr/1613000/RTMSDataSvcLandTrade/getRTMSDataSvcLandTrade',
        label: '토지 매매 실거래가',
      };
    default:
      return {
        url: 'https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev',
        label: '아파트 실거래가',
      };
  }
}

function getRentEndpoint(propertyType: PropertyType): string | null {
  switch (propertyType) {
    case 'villa':
      return 'https://apis.data.go.kr/1613000/RTMSDataSvcRHRent/getRTMSDataSvcRHRent';
    case 'house':
      return 'https://apis.data.go.kr/1613000/RTMSDataSvcSHRent/getRTMSDataSvcSHRent';
    case 'officetel':
      return 'https://apis.data.go.kr/1613000/RTMSDataSvcOffiRent/getRTMSDataSvcOffiRent';
    case 'commercial':
    case 'land':
    case 'factory_warehouse':
    case 'data_center':
      return null;
    default:
      return 'https://apis.data.go.kr/1613000/RTMSDataSvcAptRent/getRTMSDataSvcAptRent';
  }
}

/** 특정 연월(YYYYMM) 국토부 유형별 매매 실거래가 조회 */
async function fetchSingleMonthTradeAvg(
  encodedKey: string,
  lawdCd: string,
  dealYmd: string,
  propertyType: PropertyType
): Promise<{
  avg84: number;
  count: number;
  aging20PlusRatioPercent: number | null;
  landPerPyeong: number | null;
} | null> {
  try {
    const endpoint = getTradeEndpoint(propertyType);
    const url = `${endpoint.url}?serviceKey=${encodedKey}&LAWD_CD=${lawdCd}&DEAL_YMD=${dealYmd}&numOfRows=60&pageNo=1`;

    const res = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(3200),
      cache: 'no-store',
    });

    if (!res.ok) return null;
    const xmlText = await res.text();
    const trades = extractXmlItems(xmlText, propertyType);
    if (trades.length === 0) return null;

    if (
      propertyType === 'land' ||
      propertyType === 'factory_warehouse' ||
      propertyType === 'data_center' ||
      propertyType === 'commercial'
    ) {
      // 토지, 공장·물류, 데이터센터 부지는 1평(3.3058㎡)당 가격(만원) 계산
      const minArea =
        propertyType === 'data_center'
          ? 300
          : propertyType === 'factory_warehouse'
          ? 150
          : 30;
      const perPyeongList = trades
        .filter((t) => t.area >= minArea && t.area <= 50000)
        .map((t) => (t.dealAmount / t.area) * 3.3058);
      const list = perPyeongList.length > 0 ? perPyeongList : trades.map((t) => (t.dealAmount / t.area) * 3.3058);
      const avgPerPyeong = Math.round(list.reduce((a, b) => a + b, 0) / list.length);
      return {
        avg84: avgPerPyeong * 30, // 30평 기준 환산값으로 시계열 변동률 비교용
        count: trades.length,
        aging20PlusRatioPercent: null,
        landPerPyeong: avgPerPyeong,
      };
    }

    const standardTrades = trades.filter((t) => t.area >= 25 && t.area <= 200);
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

    return { avg84, count: trades.length, aging20PlusRatioPercent, landPerPyeong: null };
  } catch {
    return null;
  }
}

/** 특정 연월(YYYYMM) 국토부 유형별 전세 실거래가 84㎡ 환산 평균 조회 */
async function fetchSingleMonthJeonseAvg(
  encodedKey: string,
  lawdCd: string,
  dealYmd: string,
  propertyType: PropertyType
): Promise<number | null> {
  const rentBase = getRentEndpoint(propertyType);
  if (!rentBase) return null;

  try {
    const url = `${rentBase}?serviceKey=${encodedKey}&LAWD_CD=${lawdCd}&DEAL_YMD=${dealYmd}&numOfRows=60&pageNo=1`;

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
      const areaMatch =
        propertyType === 'house'
          ? block.match(/<contractArea>\s*([^<]+?)\s*<\/contractArea>/) ||
            block.match(/<totalFloorAr>\s*([^<]+?)\s*<\/totalFloorAr>/)
          : block.match(/<excluUseAr>\s*([^<]+?)\s*<\/excluUseAr>/);
      if (!depMatch || !areaMatch) continue;

      const monthlyRent = rentMatch ? Number(rentMatch[1].replace(/,/g, '').trim()) : 0;
      if (monthlyRent > 0) continue;

      const deposit = Number(depMatch[1].replace(/,/g, '').trim());
      const area = Number(areaMatch[1].trim());
      if (Number.isFinite(deposit) && deposit > 0 && Number.isFinite(area) && area >= 15) {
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
 * 국토교통부 유형별 매매·전세 실거래가 Open API 조회 (최근 확정월 + 과거 10년 추이)
 */
export async function fetchOfficialPublicData(
  region: string,
  includeTenYearHistory = true,
  propertyType: PropertyType = 'apt_large'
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
  const monthStr = String(prevMonth.getMonth() + 1).padStart(2, '0');
  const dealYmd = `${baseYear}${monthStr}`;
  const endpointInfo = getTradeEndpoint(propertyType);

  if (!includeTenYearHistory) {
    const latest = await fetchSingleMonthTradeAvg(encodedKey, lawd.code, dealYmd, propertyType);
    if (!latest) return null;
    return {
      lawdCd: lawd.code,
      dealYmd,
      aptTradeAvg84: latest.avg84,
      aptTradeCount: latest.count,
      landAvgPerPyeongManwon: latest.landPerPyeong,
      aging20PlusRatioPercent: latest.aging20PlusRatioPercent,
      sourceLabel: `국토교통부 ${endpointInfo.label} API (${lawd.label} · ${dealYmd})`,
    };
  }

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
        const stat = await fetchSingleMonthTradeAvg(encodedKey, lawd.code, ym, propertyType);
        return stat
          ? {
              year: yr,
              avg84: stat.avg84,
              count: stat.count,
              aging20PlusRatioPercent: stat.aging20PlusRatioPercent,
              landPerPyeong: stat.landPerPyeong,
            }
          : null;
      })
    ),
    fetchSingleMonthJeonseAvg(encodedKey, lawd.code, dealYmd, propertyType),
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
        landPerPyeong: number | null;
      } => r !== null
    )
    .map(({ year, avg84, count }) => ({ year, avg84, count }))
    .sort((a, b) => a.year - b.year);

  const tradeAvg84 = latest?.avg84 ?? yearlyTradeAvg84[yearlyTradeAvg84.length - 1]?.avg84 ?? null;
  if (!tradeAvg84 && yearlyTradeAvg84.length === 0) return null;

  const jeonseRatioPercent =
    propertyType !== 'land' &&
    propertyType !== 'factory_warehouse' &&
    propertyType !== 'data_center' &&
    propertyType !== 'commercial' &&
    tradeAvg84 &&
    jeonseAvg84 &&
    tradeAvg84 > 0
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
    landAvgPerPyeongManwon: latest?.landPerPyeong ?? null,
    jeonseRatioPercent,
    tradeVolumeChangePercent,
    aging20PlusRatioPercent: latest?.aging20PlusRatioPercent ?? null,
    sourceLabel: `국토교통부 ${endpointInfo.label} API (${lawd.label} · ${dealYmd})`,
    yearlyTradeAvg84,
  };
}
