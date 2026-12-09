import allKoreaDongs from '@/data/allKoreaDongs.json';

/**
 * 대한민국 전체 5,067개 읍·면·동(법정동) + 주요 사업지구 자동완성 검색
 */
export interface RegionOption {
  /** 전체 행정구역명 (예: 경기도 용인시 기흥구 구갈동) */
  fullName: string;
  /** 구분 태그 */
  type: '읍/면/동' | '사업지구';
  /** 검색 보조 키워드 */
  keywords?: string;
}

const MAJOR_DISTRICTS: RegionOption[] = [
  { fullName: '경기도 평택시 브레인시티', type: '사업지구', keywords: '평택 장안동 도일동' },
  { fullName: '경기도 평택시 고덕국제신도시', type: '사업지구', keywords: '평택 고덕면 삼성' },
  { fullName: '경기도 화성시 동탄2신도시', type: '사업지구', keywords: '화성 동탄역 청계동 오산동' },
  { fullName: '경기도 파주시 운정신도시', type: '사업지구', keywords: '파주 운정동 GTX' },
  { fullName: '인천광역시 서구 검단신도시', type: '사업지구', keywords: '인천 원당동 당하동' },
  { fullName: '인천광역시 연수구 송도국제도시', type: '사업지구', keywords: '인천 송도동' },
  { fullName: '경기도 고양시 창릉신도시', type: '사업지구', keywords: '고양 덕양구 창릉동' },
  { fullName: '경기도 남양주시 왕숙신도시', type: '사업지구', keywords: '남양주 진접 진건' },
  { fullName: '경기도 하남시 교산신도시', type: '사업지구', keywords: '하남 교산동' },
  { fullName: '충청남도 아산시 탕정2지구', type: '사업지구', keywords: '충남 아산 탕정면' },
  { fullName: '경기도 용인시 처인구 반도체국가산단', type: '사업지구', keywords: '용인 이동읍 남사읍' },
];

const ALL_OPTIONS: RegionOption[] = [
  ...MAJOR_DISTRICTS,
  ...(allKoreaDongs as string[]).map((fullName) => ({
    fullName,
    type: '읍/면/동' as const,
  })),
];

/** 시/도 약칭을 정식 명칭으로 보조 확장 */
const SIDO_ALIAS: Record<string, string> = {
  서울: '서울특별시',
  경기: '경기도',
  인천: '인천광역시',
  부산: '부산광역시',
  대구: '대구광역시',
  대전: '대전광역시',
  광주: '광주광역시',
  울산: '울산광역시',
  세종: '세종특별자치시',
  강원: '강원특별자치도',
  충북: '충청북도',
  충남: '충청남도',
  전북: '전북특별자치도',
  전남: '전라남도',
  경북: '경상북도',
  경남: '경상남도',
  제주: '제주특별자치도',
};

/**
 * 입력된 검색어로 대한민국 전체 5,067개 읍·면·동 + 주요 사업지구 자동완성 반환
 */
export function searchKoreaRegions(query: string, limit = 25): RegionOption[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [];

  const tokens = trimmed
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => (SIDO_ALIAS[t] ? SIDO_ALIAS[t].toLowerCase() : t));

  const results: RegionOption[] = [];
  for (const opt of ALL_OPTIONS) {
    const target = `${opt.fullName} ${opt.keywords || ''}`.toLowerCase();
    if (tokens.every((t) => target.includes(t))) {
      results.push(opt);
      if (results.length >= limit) break;
    }
  }
  return results;
}
