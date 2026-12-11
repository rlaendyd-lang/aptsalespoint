/**
 * 한국자산관리공사(캠코) 온비드(Onbid) 공매 공식 Open API 연동 모듈
 * - 감정평가사가 정식 감정한 감정평가액(APSL_ASES_AVG_AMT), 최저입찰가(MIN_BID_PRC),
 *   유찰횟수(USCBD_CNT)를 조회해 거품을 걷어낸 토지·부동산 기준 가격과 시장 하방 지지력을 산출합니다.
 */

export interface OnbidAuctionSampleItem {
  name: string;
  address: string;
  appraisalManwon: number;
  minBidManwon: number;
  minBidRatePercent: number;
  failedCount: number;
  bidCloseDate?: string;
}

export interface OnbidAuctionBenchmark {
  sampleCount: number;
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
  appraisalWon: number;
  minBidWon: number;
  failedCount: number;
  areaSqm: number | null;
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

/** 물건명 등에서 면적(㎡)을 추출합니다. */
function parseAreaSqm(text: string, explicitArea?: string | number): number | null {
  if (explicitArea !== undefined && explicitArea !== null) {
    const n = Number(String(explicitArea).replace(/,/g, ''));
    if (Number.isFinite(n) && n > 1) return n;
  }
  const m = /([\d,]+(?:\.\d+)?)\s*(?:㎡|m2|m²|제곱미터)/i.exec(text);
  if (!m) return null;
  const val = Number(m[1].replace(/,/g, ''));
  return Number.isFinite(val) && val > 1 ? val : null;
}

/** XML 또는 JSON 응답에서 온비드 물건 목록을 파싱합니다. */
function parseOnbidResponse(rawText: string): {
  items: ParsedOnbidRawItem[];
  isError: boolean;
} {
  const trimmed = rawText.trim();
  if (!trimmed) return { items: [], isError: true };

  // JSON 응답 처리
  if (trimmed.startsWith('{')) {
    try {
      const json = JSON.parse(trimmed) as {
        response?: {
          header?: { resultCode?: string };
          body?: {
            items?: {
              item?: Array<Record<string, unknown>> | Record<string, unknown>;
            };
          };
        };
      };
      const code = json.response?.header?.resultCode;
      if (code && code !== '00') {
        return { items: [], isError: true };
      }
      const rawItem = json.response?.body?.items?.item;
      const list = Array.isArray(rawItem) ? rawItem : rawItem ? [rawItem] : [];
      const items: ParsedOnbidRawItem[] = list
        .map((row) => {
          const name = String(row.CLTR_NM || row.cltrNm || '').trim();
          const address = String(
            row.LDNM_ADRS || row.ldnmAdrs || row.NMRD_ADRS || row.nmrdAdrs || ''
          ).trim();
          const appraisalWon = Number(
            String(row.APSL_ASES_AVG_AMT || row.apslAsesAvgAmt || 0).replace(/,/g, '')
          );
          const minBidWon = Number(
            String(row.MIN_BID_PRC || row.minBidPrc || 0).replace(/,/g, '')
          );
          const failedCount = Number(
            String(row.USCBD_CNT || row.uscbdCnt || 0).replace(/,/g, '')
          );
          const areaSqm = parseAreaSqm(
            name,
            (row.SQMS || row.TOT_AR || row.sqms) as string | number | undefined
          );
          const bidCloseDate = String(
            row.PBCT_CLS_DTM || row.pbctClsDtm || ''
          ).trim();
          return {
            name: name || '공매 물건',
            address,
            appraisalWon: Number.isFinite(appraisalWon) ? appraisalWon : 0,
            minBidWon: Number.isFinite(minBidWon) ? minBidWon : 0,
            failedCount: Number.isFinite(failedCount) ? failedCount : 0,
            areaSqm,
            bidCloseDate: bidCloseDate ? bidCloseDate.slice(0, 10) : undefined,
          };
        })
        .filter((item) => item.appraisalWon > 0 && item.minBidWon > 0);
      return { items, isError: false };
    } catch {
      return { items: [], isError: true };
    }
  }

  // XML 응답 처리
  const resultCode = extractXmlTag(trimmed, 'resultCode');
  if (resultCode && resultCode !== '00') {
    return { items: [], isError: true };
  }

  const itemBlocks = trimmed.match(/<item>[\s\S]*?<\/item>/gi) || [];
  const items: ParsedOnbidRawItem[] = itemBlocks
    .map((block) => {
      const name = extractXmlTag(block, 'CLTR_NM') || '공매 물건';
      const address =
        extractXmlTag(block, 'LDNM_ADRS') || extractXmlTag(block, 'NMRD_ADRS');
      const appraisalWon = Number(
        extractXmlTag(block, 'APSL_ASES_AVG_AMT').replace(/,/g, '')
      );
      const minBidWon = Number(extractXmlTag(block, 'MIN_BID_PRC').replace(/,/g, ''));
      const failedCount = Number(extractXmlTag(block, 'USCBD_CNT').replace(/,/g, ''));
      const explicitArea =
        extractXmlTag(block, 'SQMS') || extractXmlTag(block, 'TOT_AR');
      const areaSqm = parseAreaSqm(name, explicitArea);
      const bidCloseDate = extractXmlTag(block, 'PBCT_CLS_DTM').slice(0, 10);

      return {
        name,
        address,
        appraisalWon: Number.isFinite(appraisalWon) ? appraisalWon : 0,
        minBidWon: Number.isFinite(minBidWon) ? minBidWon : 0,
        failedCount: Number.isFinite(failedCount) ? failedCount : 0,
        areaSqm,
        bidCloseDate: bidCloseDate || undefined,
      };
    })
    .filter((item) => item.appraisalWon > 0 && item.minBidWon > 0);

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

/**
 * 해당 지역의 온비드 공매 물건을 조회해 감정가·최저입찰가·유찰 지표를 집계합니다.
 */
export async function fetchOnbidAuctionBenchmark(
  regionName: string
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
  const queryParams = new URLSearchParams({
    pageNo: '1',
    numOfRows: '25',
  });
  if (sido) queryParams.set('SIDO', sido);
  if (sgk) queryParams.set('SGK', sgk);
  if (emd) queryParams.set('EMD', emd);

  // 차세대 v2 및 기존 v1 엔드포인트 순차 시도
  const candidateEndpoints = [
    `https://apis.data.go.kr/B010003/OnbidRlstListSrvc2/getOnbidRlstList?serviceKey=${encodedKey}&${queryParams.toString()}`,
    `https://apis.data.go.kr/B010003/KamcoPblsalThingInquireSvc/getKamcoPblsalThingList?serviceKey=${encodedKey}&${queryParams.toString()}`,
  ];

  let collected: ParsedOnbidRawItem[] = [];
  let hadValidApiResponse = false;

  for (const url of candidateEndpoints) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(2500),
        cache: 'no-store',
      });
      if (!res.ok) continue;
      const text = await res.text();
      const parsed = parseOnbidResponse(text);
      if (!parsed.isError) {
        hadValidApiResponse = true;
        collected = parsed.items;
        if (collected.length > 0) break;
      }
    } catch {
      // 다음 엔드포인트 폴백 시도
    }
  }

  // 읍면동 단위 조회 결과가 0건이고 시군구가 있다면 시군구 단위로 한 번 더 넓혀서 조회
  if (hadValidApiResponse && collected.length === 0 && emd && sgk) {
    const sgkParams = new URLSearchParams({
      pageNo: '1',
      numOfRows: '25',
    });
    if (sido) sgkParams.set('SIDO', sido);
    sgkParams.set('SGK', sgk);
    for (const base of [
      `https://apis.data.go.kr/B010003/OnbidRlstListSrvc2/getOnbidRlstList`,
      `https://apis.data.go.kr/B010003/KamcoPblsalThingInquireSvc/getKamcoPblsalThingList`,
    ]) {
      try {
        const res = await fetch(`${base}?serviceKey=${encodedKey}&${sgkParams.toString()}`, {
          signal: AbortSignal.timeout(2200),
          cache: 'no-store',
        });
        if (!res.ok) continue;
        const parsed = parseOnbidResponse(await res.text());
        if (!parsed.isError && parsed.items.length > 0) {
          collected = parsed.items;
          break;
        }
      } catch {
        // 무시
      }
    }
  }

  if (!hadValidApiResponse) {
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

  const sampleCount = collected.length;
  const totalAppraisalManwon = collected.reduce(
    (acc, cur) => acc + cur.appraisalWon / 10000,
    0
  );
  const totalMinBidManwon = collected.reduce(
    (acc, cur) => acc + cur.minBidWon / 10000,
    0
  );
  const totalFailed = collected.reduce((acc, cur) => acc + cur.failedCount, 0);

  const avgAppraisalManwon = Math.round(totalAppraisalManwon / sampleCount);
  const avgMinBidManwon = Math.round(totalMinBidManwon / sampleCount);
  const avgMinBidRatePercent =
    totalAppraisalManwon > 0
      ? Number(((totalMinBidManwon / totalAppraisalManwon) * 100).toFixed(1))
      : 0;
  const avgFailedCount = Number((totalFailed / sampleCount).toFixed(1));

  // 면적 추출 가능한 물건들만으로 평당 감정가·최저가 산출
  const areaItems = collected.filter((i) => i.areaSqm && i.areaSqm > 5);
  let appraisalPricePerPyeong: number | null = null;
  let minBidPricePerPyeong: number | null = null;
  if (areaItems.length > 0) {
    const pyeongRates = areaItems.map((i) => {
      const pyeong = (i.areaSqm as number) / 3.305785;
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

  const sampleItems: OnbidAuctionSampleItem[] = collected.slice(0, 3).map((item) => {
    const appraisalManwon = Math.round(item.appraisalWon / 10000);
    const minBidManwon = Math.round(item.minBidWon / 10000);
    const minBidRatePercent =
      appraisalManwon > 0
        ? Number(((minBidManwon / appraisalManwon) * 100).toFixed(1))
        : 0;
    return {
      name: item.name,
      address: item.address,
      appraisalManwon,
      minBidManwon,
      minBidRatePercent,
      failedCount: item.failedCount,
      bidCloseDate: item.bidCloseDate,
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
