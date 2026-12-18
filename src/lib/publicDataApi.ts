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
  /** 토지 실거래 평당 평균가 (만원, 읍면동·개발용지·절사평균 반영) */
  landAvgPerPyeongManwon?: number | null;
  /** 참고용 시군구 전체 토지 단순 평균 (임야·농지 포함, 만원) */
  landRawAvgPerPyeongManwon?: number | null;
  /** 토지 단가 필터링 기준 설명 */
  landFilterNote?: string | null;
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

interface ParsedTradeItem {
  dealAmount: number;
  area: number;
  buildYear: number | null;
  umdNm: string;
  jimok: string;
  isShareDeal: boolean;
}

/** 지역명에서 읍·면·동 이름을 추출합니다. */
function extractTargetEmd(region: string): string | null {
  const parts = region.trim().split(/\s+/).filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) {
    if (/(읍|면|동|가)$/.test(parts[i])) {
      return parts[i];
    }
  }
  return null;
}

const NON_DEVELOPABLE_JIMOK = ['도로', '하천', '구거', '제방', '묘지', '철도', '수도', '유지'];
const DEVELOPABLE_PRIORITY_JIMOK = ['대', '공장', '창고', '잡종', '주유소', '주차장', '체육'];

/**
 * 상업·업무용(상가) 평당가 계산:
 * - 토지 지목(jimok) 필터를 적용하지 않고 구분상가 소형 면적(10㎡ 이상)을 포함해
 *   지분거래 제외 · 읍면동 우선 · 하위 20% 이상치 절사 평균을 산출합니다.
 */
function computeFilteredCommercialStats(
  trades: ParsedTradeItem[],
  targetEmd: string | null
): {
  avgPerPyeong: number;
  rawAvgPerPyeong: number;
  filterNote: string;
} {
  const sized = trades.filter((t) => t.area >= 10 && t.area <= 50000);
  const baseList = sized.length > 0 ? sized : trades;
  const rawRates = baseList.map((t) => (t.dealAmount / t.area) * 3.3058);
  const rawAvgPerPyeong = Math.round(
    rawRates.reduce((a, b) => a + b, 0) / Math.max(1, rawRates.length)
  );

  const noteParts: string[] = [];
  let filtered = baseList.filter((t) => !t.isShareDeal);
  if (filtered.length < 2) filtered = baseList;

  if (targetEmd) {
    const emdPrefix = targetEmd.replace(/(읍|면|동|가)$/, '');
    const emdMatched = filtered.filter(
      (t) =>
        t.umdNm &&
        (t.umdNm.includes(targetEmd) || (emdPrefix.length >= 2 && t.umdNm.includes(emdPrefix)))
    );
    if (emdMatched.length >= 2) {
      filtered = emdMatched;
      noteParts.push(`${targetEmd} 상가 실거래`);
    } else {
      noteParts.push('시군구 상가 권역');
    }
  } else {
    noteParts.push('상업·업무용 연면적');
  }

  const sortedRates = filtered
    .map((t) => (t.dealAmount / t.area) * 3.3058)
    .sort((a, b) => a - b);

  let trimmed = sortedRates;
  if (sortedRates.length >= 5) {
    const cut = Math.floor(sortedRates.length * 0.2);
    trimmed = sortedRates.slice(cut);
    noteParts.push('하위 20% 저가 제외');
  } else if (sortedRates.length >= 3) {
    trimmed = sortedRates.slice(1);
    noteParts.push('최저가 1건 제외');
  }

  const avgPerPyeong = Math.round(
    trimmed.reduce((a, b) => a + b, 0) / Math.max(1, trimmed.length)
  );
  const filterNote = `${noteParts.join(' · ')} 기준 (전체 단순평균 평당 ${rawAvgPerPyeong.toLocaleString('ko-KR')}만 원)`;

  return { avgPerPyeong, rawAvgPerPyeong, filterNote };
}

/**
 * 토지·공장·데이터센터 부지 평당가 계산:
 * 1) 읍·면·동 매칭 우선
 * 2) 지분거래 및 도로·하천 등 비개발 지목 제외
 * 3) 대지·공장·잡종지 등 개발 가능 지목 우선 (임야·농지 저가 왜곡 차단)
 * 4) 하위 20% 초저가(맹지·특수거래) 절사 평균
 */
function computeFilteredLandStats(
  trades: ParsedTradeItem[],
  propertyType: PropertyType,
  targetEmd: string | null
): {
  avgPerPyeong: number;
  rawAvgPerPyeong: number;
  filterNote: string;
} {
  const minArea =
    propertyType === 'data_center'
      ? 300
      : propertyType === 'factory_warehouse'
      ? 150
      : 30;

  const sized = trades.filter((t) => t.area >= minArea && t.area <= 50000);
  const baseList = sized.length > 0 ? sized : trades;
  const rawRates = baseList.map((t) => (t.dealAmount / t.area) * 3.3058);
  const rawAvgPerPyeong = Math.round(
    rawRates.reduce((a, b) => a + b, 0) / rawRates.length
  );

  const noteParts: string[] = [];

  // 1) 지분거래 & 도로·하천 등 비개발 지목 제거
  let filtered = baseList.filter(
    (t) =>
      !t.isShareDeal &&
      !NON_DEVELOPABLE_JIMOK.some((kw) => t.jimok.includes(kw))
  );
  if (filtered.length < 2) filtered = baseList;

  // 2) 읍·면·동 필터
  if (targetEmd) {
    const emdPrefix = targetEmd.replace(/(읍|면|동|가)$/, '');
    const emdMatched = filtered.filter(
      (t) =>
        t.umdNm &&
        (t.umdNm.includes(targetEmd) || (emdPrefix.length >= 2 && t.umdNm.includes(emdPrefix)))
    );
    if (emdMatched.length >= 2) {
      filtered = emdMatched;
      noteParts.push(`${targetEmd} 실거래`);
    } else {
      noteParts.push('시군구 권역');
    }
  }

  // 3) 개발 가능 지목(대·공장·창고·잡종지) 우선 필터
  const devMatched = filtered.filter((t) =>
    DEVELOPABLE_PRIORITY_JIMOK.some((kw) => t.jimok.includes(kw))
  );
  if (devMatched.length >= 2) {
    filtered = devMatched;
    noteParts.push('개발용지(대·공장·잡종지)');
  } else {
    // 임야/농지 제외 시도 (최소 2건 남을 때)
    const nonForestFarm = filtered.filter(
      (t) => t.jimok && !/^(임야|전|답)$/.test(t.jimok)
    );
    if (nonForestFarm.length >= 2) {
      filtered = nonForestFarm;
      noteParts.push('임야·농지 제외');
    }
  }

  // 4) 하위 20% 초저가(맹지·특수저가) 절사 평균
  const sortedRates = filtered
    .map((t) => (t.dealAmount / t.area) * 3.3058)
    .sort((a, b) => a - b);

  let trimmed = sortedRates;
  if (sortedRates.length >= 5) {
    const cut = Math.floor(sortedRates.length * 0.2);
    trimmed = sortedRates.slice(cut);
    noteParts.push('하위 20% 맹지·저가 제외');
  } else if (sortedRates.length >= 3) {
    trimmed = sortedRates.slice(1);
    noteParts.push('최저가 1건 제외');
  }

  const avgPerPyeong = Math.round(
    trimmed.reduce((a, b) => a + b, 0) / trimmed.length
  );

  const filterNote =
    noteParts.length > 0
      ? `${noteParts.join(' · ')} 기준 (전체 단순평균 평당 ${rawAvgPerPyeong.toLocaleString('ko-KR')}만 원)`
      : `시군구 평균 평당 ${rawAvgPerPyeong.toLocaleString('ko-KR')}만 원`;

  return { avgPerPyeong, rawAvgPerPyeong, filterNote };
}

/** XML 태그 값 목록 추출 (유형별 면적·읍면동·지목·지분여부 태그 대응) */
function extractXmlItems(
  xml: string,
  propertyType: PropertyType
): ParsedTradeItem[] {
  const results: ParsedTradeItem[] = [];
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
    const umdMatch = block.match(/<umdNm>\s*([^<]+?)\s*<\/umdNm>/);
    const jimokMatch = block.match(/<jimok>\s*([^<]+?)\s*<\/jimok>/);
    const shareMatch = block.match(/<shareDealingType>\s*([^<]+?)\s*<\/shareDealingType>/);
    if (!amtMatch || !areaMatch) continue;

    const dealAmount = Number(amtMatch[1].replace(/,/g, '').trim());
    const area = Number(areaMatch[1].trim());
    const buildYear = yearMatch ? Number(yearMatch[1].trim()) : null;
    const umdNm = umdMatch ? umdMatch[1].trim() : '';
    const jimok = jimokMatch ? jimokMatch[1].trim() : '';
    const shareVal = shareMatch ? shareMatch[1].trim() : '';
    const isShareDeal = Boolean(shareVal && shareVal !== 'N' && shareVal !== '-');

    if (Number.isFinite(dealAmount) && dealAmount > 0 && Number.isFinite(area) && area > 5) {
      results.push({
        dealAmount,
        area,
        buildYear: buildYear && Number.isFinite(buildYear) ? buildYear : null,
        umdNm,
        jimok,
        isShareDeal,
      });
    }
  }
  return results;
}

function getTradeEndpoint(propertyType: PropertyType): {
  url: string;
  fallbackUrl?: string;
  label: string;
} {
  switch (propertyType) {
    case 'villa':
      return {
        url: 'https://apis.data.go.kr/1613000/RTMSDataSvcRHTrade2/getRTMSDataSvcRHTrade2',
        fallbackUrl: 'https://apis.data.go.kr/1613000/RTMSDataSvcRHTrade/getRTMSDataSvcRHTrade',
        label: '연립·다세대 실거래가',
      };
    case 'house':
      return {
        url: 'https://apis.data.go.kr/1613000/RTMSDataSvcSHTrade2/getRTMSDataSvcSHTrade2',
        fallbackUrl: 'https://apis.data.go.kr/1613000/RTMSDataSvcSHTrade/getRTMSDataSvcSHTrade',
        label: '단독·다가구 실거래가',
      };
    case 'officetel':
      return {
        url: 'https://apis.data.go.kr/1613000/RTMSDataSvcOffiTrade2/getRTMSDataSvcOffiTrade2',
        fallbackUrl: 'https://apis.data.go.kr/1613000/RTMSDataSvcOffiTrade/getRTMSDataSvcOffiTrade',
        label: '오피스텔 실거래가',
      };
    case 'commercial':
      return {
        url: 'https://apis.data.go.kr/1613000/RTMSDataSvcNrgTrade2/getRTMSDataSvcNrgTrade2',
        fallbackUrl: 'https://apis.data.go.kr/1613000/RTMSDataSvcNrgTrade/getRTMSDataSvcNrgTrade',
        label: '상업·업무용(상가) 실거래가',
      };
    case 'data_center':
      return {
        url: 'https://apis.data.go.kr/1613000/RTMSDataSvcLandTrade2/getRTMSDataSvcLandTrade2',
        fallbackUrl: 'https://apis.data.go.kr/1613000/RTMSDataSvcLandTrade/getRTMSDataSvcLandTrade',
        label: '데이터센터·AI 부지(토지) 실거래가',
      };
    case 'factory_warehouse':
      return {
        url: 'https://apis.data.go.kr/1613000/RTMSDataSvcLandTrade2/getRTMSDataSvcLandTrade2',
        fallbackUrl: 'https://apis.data.go.kr/1613000/RTMSDataSvcLandTrade/getRTMSDataSvcLandTrade',
        label: '공장·물류 부지(토지) 실거래가',
      };
    case 'land':
      return {
        url: 'https://apis.data.go.kr/1613000/RTMSDataSvcLandTrade2/getRTMSDataSvcLandTrade2',
        fallbackUrl: 'https://apis.data.go.kr/1613000/RTMSDataSvcLandTrade/getRTMSDataSvcLandTrade',
        label: '토지 매매 실거래가',
      };
    default:
      return {
        url: 'https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev',
        fallbackUrl: 'https://apis.data.go.kr/1613000/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade',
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

/** 공공데이터포털 XML 게이트웨이 및 국토부 백엔드 오류 코드(12 등) 감지 ('00'과 '000' 모두 정상 허용) */
function isPublicApiXmlError(xmlText: string): boolean {
  const reasonMatch = /<returnReasonCode>\s*([^<\s]+)\s*<\/returnReasonCode>/i.exec(xmlText);
  if (reasonMatch && reasonMatch[1]) return true;
  const codeMatch = /<resultCode>\s*([^<\s]+)\s*<\/resultCode>/i.exec(xmlText);
  if (codeMatch && codeMatch[1] && !/^(00|000)$/.test(codeMatch[1])) return true;
  return false;
}

/** 특정 연월(YYYYMM) 국토부 유형별 매매 실거래가 조회 */
async function fetchSingleMonthTradeAvg(
  encodedKey: string,
  lawdCd: string,
  dealYmd: string,
  propertyType: PropertyType,
  targetEmd: string | null = null,
  numOfRows = 80,
  timeoutMs = 2600
): Promise<{
  avg84: number;
  count: number;
  aging20PlusRatioPercent: number | null;
  landPerPyeong: number | null;
  landRawPerPyeong?: number | null;
  landFilterNote?: string | null;
} | null> {
  try {
    const endpoint = getTradeEndpoint(propertyType);

    const fetchPageXml = async (baseUrl: string, pageNo: number): Promise<string | null> => {
      const url = `${baseUrl}?serviceKey=${encodedKey}&LAWD_CD=${lawdCd}&DEAL_YMD=${dealYmd}&numOfRows=${numOfRows}&pageNo=${pageNo}`;
      const res = await fetch(url, {
        method: 'GET',
        signal: AbortSignal.timeout(timeoutMs),
        cache: 'no-store',
      });
      if (!res.ok) return null;
      const text = await res.text();
      if (isPublicApiXmlError(text)) return null;
      return text;
    };

    // 1) 신규 개편 엔드포인트 우선 호출, 실패 시 구 엔드포인트 폴백
    let activeBaseUrl = endpoint.url;
    let xmlText = await fetchPageXml(activeBaseUrl, 1);
    if (!xmlText && endpoint.fallbackUrl) {
      activeBaseUrl = endpoint.fallbackUrl;
      xmlText = await fetchPageXml(activeBaseUrl, 1);
    }
    if (!xmlText) return null;

    let trades = extractXmlItems(xmlText, propertyType);
    if (trades.length === 0) return null;

    // 2) 대도시 거래량 상위 지역을 위해 totalCount > numOfRows 시 2~3페이지 추가 병렬 조회
    const totalCountMatch = /<totalCount>(\d+)<\/totalCount>/i.exec(xmlText);
    const parsedTotalCount = totalCountMatch ? Number(totalCountMatch[1]) : 0;
    const totalCount =
      Number.isFinite(parsedTotalCount) && parsedTotalCount >= trades.length
        ? parsedTotalCount
        : trades.length;

    if (totalCount > numOfRows) {
      const extraPages = Math.min(3, Math.ceil(totalCount / numOfRows));
      const pagePromises: Array<Promise<string | null>> = [];
      for (let p = 2; p <= extraPages; p++) {
        pagePromises.push(fetchPageXml(activeBaseUrl, p).catch(() => null));
      }
      const extraXmls = await Promise.all(pagePromises);
      for (const extraXml of extraXmls) {
        if (extraXml) {
          trades = trades.concat(extractXmlItems(extraXml, propertyType));
        }
      }
    }

    if (propertyType === 'commercial') {
      const commercialStats = computeFilteredCommercialStats(trades, targetEmd);
      return {
        avg84: Math.round(commercialStats.avgPerPyeong * (84 / 3.3058)),
        count: totalCount,
        aging20PlusRatioPercent: null,
        landPerPyeong: commercialStats.avgPerPyeong,
        landRawPerPyeong: commercialStats.rawAvgPerPyeong,
        landFilterNote: commercialStats.filterNote,
      };
    }

    if (
      propertyType === 'land' ||
      propertyType === 'factory_warehouse' ||
      propertyType === 'data_center'
    ) {
      const landStats = computeFilteredLandStats(trades, propertyType, targetEmd);
      return {
        avg84: landStats.avgPerPyeong * 30, // 30평 기준 환산값으로 시계열 변동률 비교용
        count: totalCount,
        aging20PlusRatioPercent: null,
        landPerPyeong: landStats.avgPerPyeong,
        landRawPerPyeong: landStats.rawAvgPerPyeong,
        landFilterNote: landStats.filterNote,
      };
    }

    const standardTrades = trades.filter((t) => t.area >= 25 && t.area <= 200);
    const basePool = standardTrades.length > 0 ? standardTrades : trades;

    // 읍·면·동(targetEmd) 매칭 건수가 5건 이상이면 동 단위 평균 우선 산출, 미만이면 시군구 전체로 폴백
    let targetList = basePool;
    let scopeNote: string | null = null;
    if (targetEmd) {
      const emdPrefix = targetEmd.replace(/(읍|면|동|가)$/, '');
      const emdMatched = basePool.filter(
        (t) =>
          t.umdNm &&
          (t.umdNm.includes(targetEmd) ||
            (emdPrefix.length >= 2 && t.umdNm.includes(emdPrefix)))
      );
      if (emdMatched.length >= 5) {
        targetList = emdMatched;
        scopeNote = `${targetEmd} 동 단위 실거래 (${emdMatched.length}건)`;
      } else {
        scopeNote = `시군구 전체 평균 (${targetEmd} ${emdMatched.length}건 · 표본 부족 폴백)`;
      }
    }

    const avg84 = Math.round(
      targetList.reduce((acc, t) => acc + (t.dealAmount / t.area) * 84, 0) / targetList.length
    );

    const curYear = new Date().getFullYear();
    const withYear = targetList.filter((t) => t.buildYear !== null);
    const aging20PlusRatioPercent =
      withYear.length > 0
        ? Math.round(
            (withYear.filter((t) => curYear - (t.buildYear as number) >= 20).length /
              withYear.length) *
              100
          )
        : null;

    return {
      avg84,
      count: totalCount,
      aging20PlusRatioPercent,
      landPerPyeong: null,
      landFilterNote: scopeNote,
    };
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

  const fetchMonthJeonse = async (targetYm: string, timeoutMs: number): Promise<number | null> => {
    try {
      const url = `${rentBase}?serviceKey=${encodedKey}&LAWD_CD=${lawdCd}&DEAL_YMD=${targetYm}&numOfRows=180&pageNo=1`;

      const res = await fetch(url, {
        method: 'GET',
        signal: AbortSignal.timeout(timeoutMs),
        cache: 'no-store',
      });

      if (!res.ok) return null;
      const xmlText = await res.text();
      if (isPublicApiXmlError(xmlText)) return null;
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
  };

  const primary = await fetchMonthJeonse(dealYmd, 2400);
  if (primary !== null) return primary;

  // 전월 전세 표본 0건 시 전전월(M-2) 1회 조건부 폴백
  const y = Number(dealYmd.slice(0, 4));
  const m = Number(dealYmd.slice(4, 6));
  if (!Number.isFinite(y) || !Number.isFinite(m)) return null;
  const prev2 = new Date(y, m - 2, 1);
  const prev2Ymd = `${prev2.getFullYear()}${String(prev2.getMonth() + 1).padStart(2, '0')}`;
  return await fetchMonthJeonse(prev2Ymd, 1600);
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
  const targetEmd = extractTargetEmd(region);

  if (!includeTenYearHistory) {
    const prevYearYmd = `${baseYear - 1}${monthStr}`;
    const [latestInitial, prevYearStat, jeonseAvg84] = await Promise.all([
      fetchSingleMonthTradeAvg(
        encodedKey,
        lawd.code,
        dealYmd,
        propertyType,
        targetEmd,
        120,
        2400
      ),
      fetchSingleMonthTradeAvg(
        encodedKey,
        lawd.code,
        prevYearYmd,
        propertyType,
        targetEmd,
        120,
        2200
      ).catch(() => null),
      fetchSingleMonthJeonseAvg(encodedKey, lawd.code, dealYmd, propertyType).catch(
        () => null
      ),
    ]);

    let usedDealYmd = dealYmd;
    let latest = latestInitial;
    if (!latest) {
      const prev2Month = new Date(now.getFullYear(), now.getMonth() - 2, 1);
      const fallbackYmd = `${prev2Month.getFullYear()}${String(
        prev2Month.getMonth() + 1
      ).padStart(2, '0')}`;
      latest = await fetchSingleMonthTradeAvg(
        encodedKey,
        lawd.code,
        fallbackYmd,
        propertyType,
        targetEmd,
        120,
        2200
      );
      if (latest) usedDealYmd = fallbackYmd;
    }
    if (!latest) return null;

    const jeonseRatioPercent =
      propertyType !== 'land' &&
      propertyType !== 'factory_warehouse' &&
      propertyType !== 'data_center' &&
      propertyType !== 'commercial' &&
      latest.avg84 &&
      jeonseAvg84 &&
      latest.avg84 > 0
        ? Number(((jeonseAvg84 / latest.avg84) * 100).toFixed(1))
        : null;

    const tradeVolumeChangePercent =
      prevYearStat && prevYearStat.count > 0
        ? Number((((latest.count - prevYearStat.count) / prevYearStat.count) * 100).toFixed(1))
        : null;

    return {
      lawdCd: lawd.code,
      dealYmd: usedDealYmd,
      aptTradeAvg84: latest.avg84,
      aptTradeCount: latest.count,
      aptJeonseAvg84: jeonseAvg84,
      landAvgPerPyeongManwon: latest.landPerPyeong,
      landRawAvgPerPyeongManwon: latest.landRawPerPyeong ?? null,
      landFilterNote: latest.landFilterNote ?? null,
      jeonseRatioPercent,
      tradeVolumeChangePercent,
      aging20PlusRatioPercent: latest.aging20PlusRatioPercent,
      sourceLabel: `국토교통부 ${endpointInfo.label} API (${lawd.label} · ${usedDealYmd})`,
    };
  }

  // 최신월(전월 + 전전월 폴백) · 전세 조회와 과거 10년 추이 타임아웃을 분리해 과거 연도 지연이 최신 시세를 날리지 않도록 방어
  const pastYears = [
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

  const fetchLatestWithFallback = async () => {
    let usedYmd = dealYmd;
    let stat = await fetchSingleMonthTradeAvg(
      encodedKey,
      lawd.code,
      dealYmd,
      propertyType,
      targetEmd,
      120,
      2400
    );
    if (!stat) {
      const prev2Month = new Date(now.getFullYear(), now.getMonth() - 2, 1);
      const fallbackYmd = `${prev2Month.getFullYear()}${String(
        prev2Month.getMonth() + 1
      ).padStart(2, '0')}`;
      stat = await fetchSingleMonthTradeAvg(
        encodedKey,
        lawd.code,
        fallbackYmd,
        propertyType,
        targetEmd,
        120,
        2200
      );
      if (stat) usedYmd = fallbackYmd;
    }
    return { usedYmd, stat };
  };

  type YearlyRow = {
    year: number;
    avg84: number;
    count: number;
    aging20PlusRatioPercent: number | null;
    landPerPyeong: number | null;
    landRawPerPyeong: number | null;
    landFilterNote: string | null;
  };

  const fetchPastYearsSafe = async (): Promise<Array<YearlyRow | null>> => {
    const settled = await Promise.race([
      Promise.allSettled(
        pastYears.map(async (yr, idx) => {
          const ym = `${yr}${monthStr}`;
          const stat = await fetchSingleMonthTradeAvg(
            encodedKey,
            lawd.code,
            ym,
            propertyType,
            targetEmd,
            idx === 0 ? 120 : 60,
            2300
          );
          return stat
            ? {
                year: yr,
                avg84: stat.avg84,
                count: stat.count,
                aging20PlusRatioPercent: stat.aging20PlusRatioPercent,
                landPerPyeong: stat.landPerPyeong,
                landRawPerPyeong: stat.landRawPerPyeong ?? null,
                landFilterNote: stat.landFilterNote ?? null,
              }
            : null;
        })
      ),
      new Promise<PromiseSettledResult<YearlyRow | null>[]>((resolve) =>
        setTimeout(() => resolve([]), 2600)
      ),
    ]);
    return settled.map((r) => (r.status === 'fulfilled' ? r.value : null));
  };

  const [latestPack, pastResults, jeonseAvg84] = await Promise.all([
    fetchLatestWithFallback(),
    fetchPastYearsSafe(),
    fetchSingleMonthJeonseAvg(encodedKey, lawd.code, dealYmd, propertyType),
  ]);

  const latest = latestPack.stat
    ? {
        year: baseYear,
        avg84: latestPack.stat.avg84,
        count: latestPack.stat.count,
        aging20PlusRatioPercent: latestPack.stat.aging20PlusRatioPercent,
        landPerPyeong: latestPack.stat.landPerPyeong,
        landRawPerPyeong: latestPack.stat.landRawPerPyeong ?? null,
        landFilterNote: latestPack.stat.landFilterNote ?? null,
      }
    : null;
  const usedDealYmd = latestPack.usedYmd;
  const results = [latest, ...pastResults];
  const prevYearStat = pastResults[0] ?? null;
  const yearlyTradeAvg84 = results
    .filter((r): r is YearlyRow => r !== null)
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

  const latestLandFallback = results.find((r) => r?.landPerPyeong != null);

  return {
    lawdCd: lawd.code,
    dealYmd: usedDealYmd,
    aptTradeAvg84: tradeAvg84,
    aptTradeCount: latest?.count ?? 0,
    aptJeonseAvg84: jeonseAvg84,
    landAvgPerPyeongManwon: latest?.landPerPyeong ?? latestLandFallback?.landPerPyeong ?? null,
    landRawAvgPerPyeongManwon:
      latest?.landRawPerPyeong ?? latestLandFallback?.landRawPerPyeong ?? null,
    landFilterNote: latest?.landFilterNote ?? latestLandFallback?.landFilterNote ?? null,
    jeonseRatioPercent,
    tradeVolumeChangePercent,
    aging20PlusRatioPercent: latest?.aging20PlusRatioPercent ?? null,
    sourceLabel: `국토교통부 ${endpointInfo.label} API (${lawd.label} · ${usedDealYmd})`,
    yearlyTradeAvg84,
  };
}
