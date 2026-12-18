/**
 * 한국자산관리공사(캠코) 온비드(Onbid) 차세대 공매 공식 Open API 연동 모듈
 * - 엔드포인트: https://apis.data.go.kr/B010003/OnbidRlstListSrvc2/getRlstCltrList2
 * - 감정평가사가 정식 감정한 감정평가액(apslEvlAmt), 최저입찰가(lowstBidPrcIndctCont),
 *   유찰횟수(usbdNft), 토지면적(landSqms)을 조회해 거품을 걷어낸 기준 가격과 시장 하방 지지력을 산출합니다.
 */

export type OnbidPropertyDivision = '압류재산' | '신탁·기타' | '국유재산' | '공매';

export interface OnbidAuctionSampleItem {
  name: string;
  address: string;
  categoryLabel?: string;
  manageNo?: string;
  bidMethod?: string;
  /** 재산구분 (압류재산 / 신탁·기타 / 국유재산) */
  propertyDivision?: OnbidPropertyDivision;
  appraisalManwon: number;
  minBidManwon: number;
  minBidRatePercent: number;
  failedCount: number;
  landSqm?: number | null;
  bidCloseDate?: string;
  lat?: number | null;
  lng?: number | null;
}

export interface OnbidAuctionBenchmark {
  sampleCount: number;
  /** 지분·신탁 등으로 시세 평균 산출에서 제외된 공매 건수 */
  trustOrShareCount?: number;
  avgAppraisalManwon: number;
  avgMinBidManwon: number;
  avgMinBidRatePercent: number;
  avgFailedCount: number;
  appraisalPricePerPyeong?: number | null;
  minBidPricePerPyeong?: number | null;
  sampleItems: OnbidAuctionSampleItem[];
  sourceStatus: 'live_onbid' | 'not_subscribed';
  summaryNote: string;
}

interface ParsedOnbidRawItem {
  name: string;
  address: string;
  categoryLabel: string;
  manageNo?: string;
  bidMethod?: string;
  propertyDivision?: OnbidPropertyDivision;
  appraisalWon: number;
  minBidWon: number;
  failedCount: number;
  landSqm: number | null;
  bidCloseDate?: string;
}

function getEncodedServiceKey(): string | null {
  const raw = process.env.DATA_GO_KR_API_KEY?.trim();
  if (!raw || raw.includes('your_')) return null;
  return raw.includes('%') ? raw : encodeURIComponent(raw);
}

/** XML 태그 값을 간단히 추출합니다. */
function extractXmlTag(block: string, tag: string): string {
  const regex = new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const match = regex.exec(block);
  if (!match) return '';
  return match[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim();
}

/** 차세대 온비드 v2 XML 응답에서 공매 물건 목록을 파싱합니다. */
function parseOnbidV2Response(rawText: string): {
  items: ParsedOnbidRawItem[];
  isError: boolean;
} {
  const trimmed = rawText.trim();
  if (!trimmed) return { items: [], isError: true };

  // 공공데이터포털 게이트웨이 오류 JSON 응답(인증 미신청/서비스 오류 등) 감지
  if (trimmed.startsWith('{')) {
    return { items: [], isError: true };
  }

  const resultCode = extractXmlTag(trimmed, 'resultCode');
  if (resultCode && !/^(00|000)$/.test(resultCode)) {
    return { items: [], isError: true };
  }

  const itemBlocks = trimmed.match(/<item>[\s\S]*?<\/item>/gi) || [];
  const items: ParsedOnbidRawItem[] = itemBlocks
    .map((block) => {
      const name =
        extractXmlTag(block, 'onbidCltrNm') ||
        extractXmlTag(block, 'CLTR_NM') ||
        '공매 물건';
      const sdnm = extractXmlTag(block, 'lctnSdnm');
      const sggnm = extractXmlTag(block, 'lctnSggnm');
      const emdNm = extractXmlTag(block, 'lctnEmdNm');
      const address = [sdnm, sggnm, emdNm].filter(Boolean).join(' ');

      const mcls = extractXmlTag(block, 'cltrUsgMclsCtgrNm');
      const scls = extractXmlTag(block, 'cltrUsgSclsCtgrNm');
      const categoryLabel = [mcls, scls].filter(Boolean).join('·');

      const appraisalWon = Number(
        (extractXmlTag(block, 'apslEvlAmt') || extractXmlTag(block, 'APSL_ASES_AVG_AMT')).replace(
          /,/g,
          ''
        )
      );
      const minBidWon = Number(
        (
          extractXmlTag(block, 'lowstBidPrcIndctCont') || extractXmlTag(block, 'MIN_BID_PRC')
        ).replace(/,/g, '')
      );
      const failedCount = Number(
        (extractXmlTag(block, 'usbdNft') || extractXmlTag(block, 'USCBD_CNT') || '0').replace(
          /,/g,
          ''
        )
      );
      const landSqmRaw = Number(
        (extractXmlTag(block, 'landSqms') || extractXmlTag(block, 'SQMS') || '0').replace(
          /,/g,
          ''
        )
      );
      const landSqm = Number.isFinite(landSqmRaw) && landSqmRaw > 1 ? landSqmRaw : null;

      const rawEndDt = extractXmlTag(block, 'cltrBidEndDt');
      const bidCloseDate =
        rawEndDt.length >= 8
          ? `${rawEndDt.slice(0, 4)}-${rawEndDt.slice(4, 6)}-${rawEndDt.slice(6, 8)}`
          : undefined;
      const manageNo = extractXmlTag(block, 'cltrMnmtNo') || undefined;
      const bidMethod = extractXmlTag(block, 'bidMtdNm') || undefined;

      return {
        name,
        address,
        categoryLabel,
        manageNo,
        bidMethod,
        appraisalWon: Number.isFinite(appraisalWon) ? appraisalWon : 0,
        minBidWon: Number.isFinite(minBidWon) ? minBidWon : 0,
        failedCount: Number.isFinite(failedCount) ? failedCount : 0,
        landSqm,
        bidCloseDate,
      };
    })
    .filter((item) => {
      if (item.appraisalWon <= 0 || item.minBidWon <= 0) return false;
      // 임대·대부 물건이 매각 최저가율 통계를 오염시키지 않도록 제외
      const metaText = `${item.name} ${item.categoryLabel} ${item.bidMethod || ''}`;
      if (/(대부|임대|사용수익)/.test(metaText)) return false;
      return true;
    });

  return { items, isError: false };
}

/** 지역명에서 시/도, 시/군/구, 읍/면/동 토큰을 분리합니다. */
function splitRegionTokens(regionName: string): {
  sido: string;
  sgk: string;
  emd: string;
} {
  const parts = regionName.trim().split(/\s+/).filter(Boolean);
  let sido = '';
  let sgk = '';
  let emd = '';

  for (const p of parts) {
    if (/(특별시|광역시|특별자치시|특별자치도|도)$/.test(p)) {
      sido = p;
    } else if (/(시|군|구)$/.test(p)) {
      sgk = sgk ? `${sgk} ${p}` : p;
    } else if (/(읍|면|동|가)$/.test(p)) {
      emd = p;
    }
  }

  return { sido, sgk, emd };
}

async function queryOnbidV2(
  encodedKey: string,
  sido: string,
  sgk: string,
  emd: string,
  prptDivCd = '0007,0005,0010',
  propertyDivision?: OnbidPropertyDivision
): Promise<{ items: ParsedOnbidRawItem[]; hadValidResponse: boolean }> {
  const params = new URLSearchParams({
    pageNo: '1',
    numOfRows: '25',
    prptDivCd,
    pvctTrgtYn: 'N',
  });
  if (sido) params.set('lctnSdnm', sido);
  if (sgk) params.set('lctnSggnm', sgk);
  if (emd) params.set('lctnEmdNm', emd);

  const url = `https://apis.data.go.kr/B010003/OnbidRlstListSrvc2/getRlstCltrList2?serviceKey=${encodedKey}&${params.toString()}`;
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(3000),
      cache: 'no-store',
    });
    if (!res.ok) return { items: [], hadValidResponse: false };
    const parsed = parseOnbidV2Response(await res.text());
    const tagged = propertyDivision
      ? parsed.items.map((it) => ({ ...it, propertyDivision }))
      : parsed.items;
    return { items: tagged, hadValidResponse: !parsed.isError };
  } catch {
    return { items: [], hadValidResponse: false };
  }
}

/** 온비드 물건명/주소 문자열을 브이월드 지오코더로 위·경도 변환합니다. */
async function geocodeSingleAddress(
  vwKey: string,
  addr: string,
  type: 'PARCEL' | 'ROAD'
): Promise<{ lat: number; lng: number } | null> {
  if (!addr.trim()) return null;
  const params = new URLSearchParams({
    service: 'address',
    request: 'getCoord',
    version: '2.0',
    crs: 'epsg:4326',
    address: addr.trim(),
    refine: 'true',
    simple: 'false',
    format: 'json',
    type,
    key: vwKey,
  });

  try {
    const res = await fetch(`https://api.vworld.kr/req/address?${params.toString()}`, {
      signal: AbortSignal.timeout(1800),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      response?: {
        status?: string;
        result?: { point?: { x?: string; y?: string } };
      };
    };
    if (json.response?.status !== 'OK') return null;
    const x = Number(json.response.result?.point?.x);
    const y = Number(json.response.result?.point?.y);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      return { lat: y, lng: x };
    }
    return null;
  } catch {
    return null;
  }
}

async function geocodeOnbidParcel(
  query: string,
  fallbackAddress?: string
): Promise<{ lat: number; lng: number } | null> {
  const vwKey = process.env.VWORLD_API_KEY?.trim();
  if (!vwKey || vwKey.includes('your_')) return null;

  // 물건명에서 대괄호·소괄호·면적·지목·필지 수 등 불필요 문구를 제거하고 지번 주소까지만 정제
  const stripped = query
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/외\s*\d+필지.*$/g, ' ')
    .replace(/\d+(?:,\d+)*(?:\.\d+)?\s*(?:㎡|m2|평|세대|호|층)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const addrMatch = stripped.match(
    /^([가-힣0-9\s]+?(?:동|읍|면|리|가|로|길)\s*(?:산\s*)?\d+(?:-\d+)?)/
  );
  const cleanAddr = (addrMatch ? addrMatch[1] : stripped).trim();

  if (cleanAddr) {
    const parcelCoord = await geocodeSingleAddress(vwKey, cleanAddr, 'PARCEL');
    if (parcelCoord) return parcelCoord;
    const roadCoord = await geocodeSingleAddress(vwKey, cleanAddr, 'ROAD');
    if (roadCoord) return roadCoord;
  }

  if (fallbackAddress && fallbackAddress.trim() && fallbackAddress.trim() !== cleanAddr) {
    return await geocodeSingleAddress(vwKey, fallbackAddress.trim(), 'PARCEL');
  }
  return null;
}

/**
 * 해당 지역의 온비드 공매 물건을 조회해 감정가·최저입찰가·유찰 지표를 집계합니다.
 * splitPropertyDivisions=true 시 압류(0007)·신탁/기타(0005)·국유(0010)를 분리 조회해 재산구분을 태깅합니다.
 */
export async function fetchOnbidAuctionBenchmark(
  regionName: string,
  options?: { splitPropertyDivisions?: boolean }
): Promise<OnbidAuctionBenchmark> {
  const encodedKey = getEncodedServiceKey();
  if (!encodedKey) {
    return {
      sampleCount: 0,
      avgAppraisalManwon: 0,
      avgMinBidManwon: 0,
      avgMinBidRatePercent: 0,
      avgFailedCount: 0,
      appraisalPricePerPyeong: null,
      minBidPricePerPyeong: null,
      sampleItems: [],
      sourceStatus: 'not_subscribed',
      summaryNote: '공공데이터포털 인증키(DATA_GO_KR_API_KEY)가 설정되지 않았습니다.',
    };
  }

  const { sido, sgk, emd } = splitRegionTokens(regionName);

  // 시·도/시·군·구/읍·면·동 토큰이 하나도 없으면 전국 무작위 물건 오염을 막기 위해 조회 중단
  if (!sido && !sgk && !emd) {
    return {
      sampleCount: 0,
      avgAppraisalManwon: 0,
      avgMinBidManwon: 0,
      avgMinBidRatePercent: 0,
      avgFailedCount: 0,
      appraisalPricePerPyeong: null,
      minBidPricePerPyeong: null,
      sampleItems: [],
      sourceStatus: 'live_onbid',
      summaryNote: `${regionName} 행정구역 단위 매칭이 부족해 공매 비교를 생략했습니다.`,
    };
  }

  const fetchByLocation = async (targetEmd: string) => {
    if (!options?.splitPropertyDivisions) {
      return await queryOnbidV2(encodedKey, sido, sgk, targetEmd);
    }
    const [seized, trustEtc, stateOwned] = await Promise.all([
      queryOnbidV2(encodedKey, sido, sgk, targetEmd, '0007', '압류재산'),
      queryOnbidV2(encodedKey, sido, sgk, targetEmd, '0005', '신탁·기타'),
      queryOnbidV2(encodedKey, sido, sgk, targetEmd, '0010', '국유재산'),
    ]);
    const hadValidResponse =
      seized.hadValidResponse || trustEtc.hadValidResponse || stateOwned.hadValidResponse;
    const dedupMap = new Map<string, ParsedOnbidRawItem>();
    for (const item of [...seized.items, ...trustEtc.items, ...stateOwned.items]) {
      const dedupKey = item.manageNo || `${item.name}:${item.minBidWon}`;
      if (!dedupMap.has(dedupKey)) dedupMap.set(dedupKey, item);
    }
    return { items: Array.from(dedupMap.values()), hadValidResponse };
  };

  // 1차: 읍면동 포함 정밀 조회
  let res = await fetchByLocation(emd);

  // 2차: 읍면동에 물건이 없고 시군구가 있으면 시군구 단위로 확장 조회
  if (res.hadValidResponse && res.items.length === 0 && emd && sgk) {
    res = await fetchByLocation('');
  }

  if (!res.hadValidResponse) {
    return {
      sampleCount: 0,
      avgAppraisalManwon: 0,
      avgMinBidManwon: 0,
      avgMinBidRatePercent: 0,
      avgFailedCount: 0,
      appraisalPricePerPyeong: null,
      minBidPricePerPyeong: null,
      sampleItems: [],
      sourceStatus: 'not_subscribed',
      summaryNote:
        "공공데이터포털에서 '온비드 부동산 물건목록 조회서비스' 활용신청 후 즉시 실측 연동됩니다.",
    };
  }

  const collected = res.items;
  if (collected.length === 0) {
    return {
      sampleCount: 0,
      avgAppraisalManwon: 0,
      avgMinBidManwon: 0,
      avgMinBidRatePercent: 0,
      avgFailedCount: 0,
      appraisalPricePerPyeong: null,
      minBidPricePerPyeong: null,
      sampleItems: [],
      sourceStatus: 'live_onbid',
      summaryNote: `${regionName} 일대에 현재 진행 중인 온비드 공매 물건이 없습니다.`,
    };
  }

  // 공유지분·신탁 물건이 일반 매각 물건과 섞여 평균을 왜곡하지 않도록 일반(비지분·비신탁) 표본만 집계
  const normalItems = collected.filter(
    (i) => !/지분/.test(i.name) && i.propertyDivision !== '신탁·기타'
  );
  const trustOrShareCount = collected.length - normalItems.length;
  if (normalItems.length === 0) {
    return {
      sampleCount: 0,
      trustOrShareCount,
      avgAppraisalManwon: 0,
      avgMinBidManwon: 0,
      avgMinBidRatePercent: 0,
      avgFailedCount: 0,
      appraisalPricePerPyeong: null,
      minBidPricePerPyeong: null,
      sampleItems: [],
      sourceStatus: 'live_onbid',
      summaryNote: `${regionName} 공매 ${collected.length}건이 모두 지분·신탁 물건이므로 시세 평균 산출에서 제외했습니다.`,
    };
  }
  const metricPool = normalItems;
  const sampleCount = normalItems.length;
  const metricCount = metricPool.length;
  const totalAppraisalManwon = metricPool.reduce(
    (acc, cur) => acc + cur.appraisalWon / 10000,
    0
  );
  const totalMinBidManwon = metricPool.reduce(
    (acc, cur) => acc + cur.minBidWon / 10000,
    0
  );
  const totalFailed = metricPool.reduce((acc, cur) => acc + cur.failedCount, 0);

  const avgAppraisalManwon = Math.round(totalAppraisalManwon / metricCount);
  const avgMinBidManwon = Math.round(totalMinBidManwon / metricCount);
  const avgMinBidRatePercent =
    totalAppraisalManwon > 0
      ? Number(((totalMinBidManwon / totalAppraisalManwon) * 100).toFixed(1))
      : 0;
  const avgFailedCount = Number((totalFailed / metricCount).toFixed(1));

  // 토지 면적(landSqms)이 있는 일반 물건들로만 평당 감정가·평당 최저가 산출 (지분·신탁 제외)
  const landItems = normalItems.filter((i) => i.landSqm && i.landSqm > 5);
  let appraisalPricePerPyeong: number | null = null;
  let minBidPricePerPyeong: number | null = null;
  if (landItems.length > 0) {
    const pyeongRates = landItems.map((i) => {
      const pyeong = (i.landSqm as number) / 3.305785;
      return {
        appPerPyeong: i.appraisalWon / 10000 / pyeong,
        minPerPyeong: i.minBidWon / 10000 / pyeong,
      };
    });
    appraisalPricePerPyeong = Math.round(
      pyeongRates.reduce((a, b) => a + b.appPerPyeong, 0) / pyeongRates.length
    );
    minBidPricePerPyeong = Math.round(
      pyeongRates.reduce((a, b) => a + b.minPerPyeong, 0) / pyeongRates.length
    );
  }

  // 유찰 횟수 내림차순, 최저가율 오름차순으로 정렬해 최대 12건 추출
  const sorted = [...collected].sort((a, b) => {
    if (b.failedCount !== a.failedCount) return b.failedCount - a.failedCount;
    const rateA = a.appraisalWon > 0 ? a.minBidWon / a.appraisalWon : 1;
    const rateB = b.appraisalWon > 0 ? b.minBidWon / b.appraisalWon : 1;
    return rateA - rateB;
  });
  const topItems = sorted.slice(0, 12);
  const coords = await Promise.all(
    topItems.map((item) => geocodeOnbidParcel(item.name || item.address, item.address))
  );

  const sampleItems: OnbidAuctionSampleItem[] = topItems.map((item, idx) => {
    const appraisalManwon = Math.round(item.appraisalWon / 10000);
    const minBidManwon = Math.round(item.minBidWon / 10000);
    const minBidRatePercent =
      appraisalManwon > 0
        ? Number(((minBidManwon / appraisalManwon) * 100).toFixed(1))
        : 0;
    return {
      name: item.name,
      address: item.address,
      categoryLabel: item.categoryLabel,
      manageNo: item.manageNo,
      bidMethod: item.bidMethod,
      propertyDivision: item.propertyDivision || '공매',
      appraisalManwon,
      minBidManwon,
      minBidRatePercent,
      failedCount: item.failedCount,
      landSqm: item.landSqm,
      bidCloseDate: item.bidCloseDate,
      lat: coords[idx]?.lat ?? null,
      lng: coords[idx]?.lng ?? null,
    };
  });

  return {
    sampleCount,
    avgAppraisalManwon,
    avgMinBidManwon,
    avgMinBidRatePercent,
    avgFailedCount,
    appraisalPricePerPyeong,
    minBidPricePerPyeong,
    sampleItems,
    sourceStatus: 'live_onbid',
    summaryNote: `온비드 공매 ${sampleCount}건 실측: 감정가 대비 최저입찰가율 ${avgMinBidRatePercent}% · 평균 유찰 ${avgFailedCount}회`,
  };
}

/**
 * 온비드 공매 실측 지표를 기반으로 현재/미래 점수 보정치(±2점)와 근거 메모를 산출합니다.
 * 일반 지역 분석과 유망 후보지 추천에서 동일한 기준을 공유합니다.
 */
export function evaluateOnbidScoreDelta(
  benchmark: OnbidAuctionBenchmark | null | undefined
): { delta: number; note: string | null } {
  if (
    !benchmark ||
    benchmark.sourceStatus !== 'live_onbid' ||
    benchmark.sampleCount === 0 ||
    benchmark.avgMinBidRatePercent <= 0
  ) {
    return { delta: 0, note: null };
  }

  if (benchmark.avgMinBidRatePercent < 70 || benchmark.avgFailedCount >= 3) {
    return {
      delta: -2,
      note: `[온비드 공매 실측] ${benchmark.sampleCount}건 평균 최저가율 ${benchmark.avgMinBidRatePercent}% · 평균 유찰 ${benchmark.avgFailedCount}회 → 시장 소화력 보수 보정(-2점)`,
    };
  }

  // 1회차 신규 공고(유찰 0회, 100% 출발)로 인한 허위 가점(+2점) 인플레 차단을 위해 보수적으로 0점 유지
  if (benchmark.avgMinBidRatePercent >= 88 && benchmark.avgFailedCount <= 1) {
    return {
      delta: 0,
      note: `[온비드 공매 실측] ${benchmark.sampleCount}건 평균 최저가율 ${benchmark.avgMinBidRatePercent}% · 평균 유찰 ${benchmark.avgFailedCount}회 (신규·초기 물건 포함 참고 지표 · 보수 0점)`,
    };
  }

  return {
    delta: 0,
    note: `[온비드 공매 실측] ${benchmark.summaryNote}`,
  };
}
