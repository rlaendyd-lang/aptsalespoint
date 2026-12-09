/**
 * 공공데이터(국토교통부 아파트 매매 실거래가 Open API, 브이월드 용도지역 API) 직접 연동 모듈
 * - API 키 미설정 또는 일시 장애 시에도 안전하게 null을 반환하여 폴백을 보장합니다.
 */

export interface OfficialPublicDataSnapshot {
  /** 법정동 5자리 시군구 코드 */
  lawdCd: string;
  /** 조회 기준 연월 (YYYYMM) */
  dealYmd: string;
  /** 국토부 실거래 84㎡ 환산 평균가 (만원) */
  aptTradeAvg84: number | null;
  /** 조회 기간 아파트 실거래 건수 */
  aptTradeCount: number;
  /** 데이터 출처 라벨 */
  sourceLabel: string;
  /** 브이월드 용도지역 요약 (VWORLD_API_KEY 설정 시) */
  vworldZoneNote?: string;
}

/** 주요 시/군/구 법정동 코드(LAWD_CD 5자리) 매핑 */
const LAWD_CD_MAP: Array<{ keywords: string[]; code: string; label: string }> = [
  { keywords: ['안성'], code: '41550', label: '경기도 안성시' },
  { keywords: ['평택'], code: '41220', label: '경기도 평택시' },
  { keywords: ['처인구', '이동읍', '남사읍', '원삼면'], code: '41461', label: '용인시 처인구' },
  { keywords: ['기흥구', '보정동', '구갈동'], code: '41463', label: '용인시 기흥구' },
  { keywords: ['수지구', '풍덕천'], code: '41465', label: '용인시 수지구' },
  { keywords: ['용인'], code: '41461', label: '경기도 용인시' },
  { keywords: ['화성', '동탄', '봉담', '향남'], code: '41590', label: '경기도 화성시' },
  { keywords: ['오산'], code: '41370', label: '경기도 오산시' },
  { keywords: ['장안구'], code: '41111', label: '수원시 장안구' },
  { keywords: ['권선구'], code: '41113', label: '수원시 권선구' },
  { keywords: ['팔달구'], code: '41115', label: '수원시 팔달구' },
  { keywords: ['영통구', '광교'], code: '41117', label: '수원시 영통구' },
  { keywords: ['수원'], code: '41117', label: '경기도 수원시' },
  { keywords: ['분당', '판교'], code: '41135', label: '성남시 분당구' },
  { keywords: ['수정구'], code: '41131', label: '성남시 수정구' },
  { keywords: ['중원구'], code: '41133', label: '성남시 중원구' },
  { keywords: ['이천'], code: '41500', label: '경기도 이천시' },
  { keywords: ['여주'], code: '41670', label: '경기도 여주시' },
  { keywords: ['경기 광주', '광주시'], code: '41610', label: '경기도 광주시' },
  { keywords: ['하남'], code: '41450', label: '경기도 하남시' },
  { keywords: ['남양주', '왕숙', '다산'], code: '41360', label: '경기도 남양주시' },
  { keywords: ['고양', '일산'], code: '41285', label: '경기도 고양시' },
  { keywords: ['파주', '운정'], code: '41480', label: '경기도 파주시' },
  { keywords: ['김포', '검단'], code: '41570', label: '경기도 김포시' },
  { keywords: ['인천 서구', '청라', '검단'], code: '28260', label: '인천광역시 서구' },
  { keywords: ['연수구', '송도'], code: '28185', label: '인천광역시 연수구' },
  { keywords: ['천안 서북'], code: '44133', label: '천안시 서북구' },
  { keywords: ['천안 동남'], code: '44131', label: '천안시 동남구' },
  { keywords: ['천안'], code: '44133', label: '충남 천안시' },
  { keywords: ['아산', '탕정', '배방'], code: '44200', label: '충남 아산시' },
  { keywords: ['청주 흥덕', '오송'], code: '43113', label: '청주시 흥덕구' },
  { keywords: ['청주'], code: '43113', label: '충북 청주시' },
  { keywords: ['세종'], code: '36110', label: '세종특별자치시' },
  { keywords: ['대전 유성'], code: '30200', label: '대전광역시 유성구' },
  { keywords: ['대전'], code: '30200', label: '대전광역시' },
  { keywords: ['부산 해운대'], code: '26350', label: '부산 해운대구' },
  { keywords: ['대구 수성'], code: '27260', label: '대구 수성구' },
  { keywords: ['원주'], code: '51130', label: '강원 원주시' },
  { keywords: ['춘천'], code: '51110', label: '강원 춘천시' },
];

export function resolveLawdCode(region: string): { code: string; label: string } | null {
  const clean = region.trim();
  for (const item of LAWD_CD_MAP) {
    if (item.keywords.some((kw) => clean.includes(kw))) {
      return { code: item.code, label: item.label };
    }
  }
  return null;
}

/** XML 태그 값 목록 추출 */
function extractXmlItems(xml: string): Array<{ dealAmount: number; area: number }> {
  const results: Array<{ dealAmount: number; area: number }> = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/g;
  let m: RegExpExecArray | null;

  while ((m = itemRegex.exec(xml)) !== null) {
    const block = m[1];
    const amtMatch = block.match(/<dealAmount>\s*([^<]+?)\s*<\/dealAmount>/);
    const areaMatch = block.match(/<excluUseAr>\s*([^<]+?)\s*<\/excluUseAr>/);
    if (!amtMatch || !areaMatch) continue;

    const dealAmount = Number(amtMatch[1].replace(/,/g, '').trim());
    const area = Number(areaMatch[1].trim());
    if (Number.isFinite(dealAmount) && dealAmount > 0 && Number.isFinite(area) && area > 15) {
      results.push({ dealAmount, area });
    }
  }
  return results;
}

/**
 * 국토교통부 아파트 매매 실거래가 Open API 조회 (최근 확정월 기준)
 */
export async function fetchOfficialPublicData(
  region: string
): Promise<OfficialPublicDataSnapshot | null> {
  const lawd = resolveLawdCode(region);
  const serviceKey = process.env.DATA_GO_KR_API_KEY;
  if (!lawd || !serviceKey || serviceKey === 'your_data_go_kr_key_here') {
    return null;
  }

  // 최근 1~2개월 전 확정 실거래월 조회
  const now = new Date();
  const prevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const dealYmd = `${prevMonth.getFullYear()}${String(prevMonth.getMonth() + 1).padStart(2, '0')}`;

  try {
    const encodedKey = serviceKey.includes('%')
      ? serviceKey
      : encodeURIComponent(serviceKey);
    const url = `https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev?serviceKey=${encodedKey}&LAWD_CD=${lawd.code}&DEAL_YMD=${dealYmd}&numOfRows=80&pageNo=1`;

    const res = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(3500),
      cache: 'no-store',
    });

    if (!res.ok) return null;
    const xmlText = await res.text();
    const trades = extractXmlItems(xmlText);
    if (trades.length === 0) return null;

    // 전용 59~114㎡ 위주 84㎡ 환산 평균가 산출
    const standardTrades = trades.filter((t) => t.area >= 55 && t.area <= 120);
    const targetList = standardTrades.length > 0 ? standardTrades : trades;
    const avg84 = Math.round(
      targetList.reduce((acc, t) => acc + (t.dealAmount / t.area) * 84, 0) / targetList.length
    );

    return {
      lawdCd: lawd.code,
      dealYmd,
      aptTradeAvg84: avg84,
      aptTradeCount: trades.length,
      sourceLabel: `국토교통부 아파트 실거래가 API (${lawd.label} · ${dealYmd})`,
    };
  } catch {
    return null;
  }
}
