/**
 * 대한민국 행정구역(시/도 -> 시/군/구 -> 읍/면/동) 및 주요 사업지구 자동완성 데이터셋
 * 동명이인 지역(예: 고성군, 중앙동, 송정동, 신정동 등) 구분 선택 지원
 */
export interface RegionOption {
  /** 전체 행정구역명 (예: 경기도 안성시 원곡면) */
  fullName: string;
  /** 구분 태그 (예: 읍/면/동, 사업지구, 시/군/구) */
  type: '읍/면/동' | '사업지구' | '시/군/구';
  /** 검색 키워드 보조 */
  keywords?: string;
}

export const KOREA_REGION_OPTIONS: RegionOption[] = [
  // 경기도 남부 · 반도체/개발 핵심지
  { fullName: '경기도 안성시 원곡면', type: '읍/면/동', keywords: '원곡 물류단지 칠곡리 반제리' },
  { fullName: '경기도 안성시 공도읍', type: '읍/면/동', keywords: '공도 스타필드 진사리' },
  { fullName: '경기도 안성시 대덕면', type: '읍/면/동', keywords: '내리' },
  { fullName: '경기도 안성시 보개면', type: '읍/면/동', keywords: '동신 소부장' },
  { fullName: '경기도 안성시 옥산동', type: '읍/면/동', keywords: '당왕지구 아양지구' },
  { fullName: '경기도 평택시 고덕면', type: '읍/면/동', keywords: '고덕국제신도시 삼성' },
  { fullName: '경기도 평택시 장안동', type: '읍/면/동', keywords: '브레인시티' },
  { fullName: '경기도 평택시 브레인시티', type: '사업지구', keywords: '평택 도일동 장안동' },
  { fullName: '경기도 평택시 지제동', type: '읍/면/동', keywords: '지제역 세교' },
  { fullName: '경기도 평택시 현덕면', type: '읍/면/동', keywords: '화양지구' },
  { fullName: '경기도 평택시 청북읍', type: '읍/면/동' },
  { fullName: '경기도 용인시 처인구 이동읍', type: '읍/면/동', keywords: '반도체 국가산단' },
  { fullName: '경기도 용인시 처인구 남사읍', type: '읍/면/동', keywords: '한숲시티 반도체' },
  { fullName: '경기도 용인시 처인구 원삼면', type: '읍/면/동', keywords: 'SK하이닉스 클러스터' },
  { fullName: '경기도 용인시 처인구 역북동', type: '읍/면/동' },
  { fullName: '경기도 용인시 수지구 풍덕천동', type: '읍/면/동' },
  { fullName: '경기도 용인시 기흥구 보정동', type: '읍/면/동', keywords: '플랫폼시티' },
  { fullName: '경기도 화성시 동탄동', type: '읍/면/동', keywords: '동탄2신도시 동탄역' },
  { fullName: '경기도 화성시 봉담읍', type: '읍/면/동' },
  { fullName: '경기도 화성시 향남읍', type: '읍/면/동' },
  { fullName: '경기도 화성시 송산면', type: '읍/면/동', keywords: '송산그린시티' },
  { fullName: '경기도 수원시 장안구 정자동', type: '읍/면/동', keywords: '이목지구' },
  { fullName: '경기도 수원시 영통구 이의동', type: '읍/면/동', keywords: '광교신도시' },
  { fullName: '경기도 수원시 권선구 호매실동', type: '읍/면/동' },
  { fullName: '경기도 성남시 분당구 판교동', type: '읍/면/동' },
  { fullName: '경기도 성남시 수정구 창곡동', type: '읍/면/동', keywords: '위례' },
  { fullName: '경기도 오산시 세교동', type: '읍/면/동', keywords: '세교2지구 세교3지구' },
  { fullName: '경기도 이천시 부발읍', type: '읍/면/동', keywords: '하이닉스 부발역' },
  { fullName: '경기도 이천시 중리동', type: '읍/면/동', keywords: '중리택지지구' },

  // 경기도 북부 · 서부 & 인천
  { fullName: '경기도 파주시 운정동', type: '읍/면/동', keywords: '운정신도시 GTX-A' },
  { fullName: '경기도 고양시 덕양구 창릉동', type: '읍/면/동', keywords: '창릉신도시' },
  { fullName: '경기도 고양시 일산서구 대화동', type: '읍/면/동', keywords: '킨텍스' },
  { fullName: '경기도 김포시 걸포동', type: '읍/면/동' },
  { fullName: '경기도 김포시 사우동', type: '읍/면/동' },
  { fullName: '경기도 양주시 옥정동', type: '읍/면/동', keywords: '옥정신도시 회천' },
  { fullName: '경기도 남양주시 다산동', type: '읍/면/동', keywords: '왕숙신도시' },
  { fullName: '경기도 하남시 망월동', type: '읍/면/동', keywords: '미사강변 교산' },
  { fullName: '경기도 광명시 광명동', type: '읍/면/동', keywords: '광명뉴타운' },
  { fullName: '경기도 과천시 별양동', type: '읍/면/동', keywords: '과천지식정보타운' },
  { fullName: '경기도 광주시 탄벌동', type: '읍/면/동', keywords: '경기광주역' },
  { fullName: '인천광역시 서구 원당동', type: '읍/면/동', keywords: '검단신도시' },
  { fullName: '인천광역시 서구 청라동', type: '읍/면/동', keywords: '청라국제도시' },
  { fullName: '인천광역시 연수구 송도동', type: '읍/면/동', keywords: '송도국제도시' },

  // 서울특별시 주요 권역
  { fullName: '서울특별시 강남구 삼성동', type: '읍/면/동', keywords: 'GBC 잠실' },
  { fullName: '서울특별시 서초구 반포동', type: '읍/면/동' },
  { fullName: '서울특별시 송파구 잠실동', type: '읍/면/동' },
  { fullName: '서울특별시 강동구 둔촌동', type: '읍/면/동' },
  { fullName: '서울특별시 마포구 아현동', type: '읍/면/동' },
  { fullName: '서울특별시 용산구 한강로동', type: '읍/면/동' },
  { fullName: '서울특별시 성동구 성수동', type: '읍/면/동' },
  { fullName: '서울특별시 동대문구 이문동', type: '읍/면/동', keywords: '이문휘경뉴타운' },
  { fullName: '서울특별시 은평구 대조동', type: '읍/면/동', keywords: '연신내 GTX' },
  { fullName: '서울특별시 영등포구 여의도동', type: '읍/면/동' },

  // 충청권 (아산, 천안, 대전, 세종, 청주)
  { fullName: '충남 아산시 탕정면', type: '읍/면/동', keywords: '탕정지구 탕정2 삼성' },
  { fullName: '충남 아산시 배방읍', type: '읍/면/동', keywords: '천안아산역' },
  { fullName: '충남 아산시 음봉면', type: '읍/면/동' },
  { fullName: '충남 천안시 서북구 불당동', type: '읍/면/동' },
  { fullName: '충남 천안시 서북구 성성동', type: '읍/면/동', keywords: '성성호수' },
  { fullName: '충남 천안시 동남구 청당동', type: '읍/면/동' },
  { fullName: '충북 청주시 흥덕구 오송읍', type: '읍/면/동', keywords: '오송역' },
  { fullName: '충북 청주시 흥덕구 송절동', type: '읍/면/동', keywords: '테크노폴리스' },
  { fullName: '대전광역시 유성구 도안동', type: '읍/면/동', keywords: '도안신도시' },
  { fullName: '대전광역시 서구 둔산동', type: '읍/면/동' },
  { fullName: '세종특별자치시 나성동', type: '읍/면/동' },

  // 동명이인 대표 지역 (검색 시 구분 선택 중요 사례)
  { fullName: '강원특별자치도 고성군 토성면', type: '읍/면/동', keywords: '고성 동명이인' },
  { fullName: '경상남도 고성군 고성읍', type: '읍/면/동', keywords: '고성 동명이인' },
  { fullName: '서울특별시 양천구 신정동', type: '읍/면/동', keywords: '신정동 목동' },
  { fullName: '울산광역시 남구 신정동', type: '읍/면/동', keywords: '신정동 울산' },
  { fullName: '서울특별시 송파구 송정동', type: '읍/면/동' },
  { fullName: '부산광역시 해운대구 송정동', type: '읍/면/동', keywords: '송정동 해운대' },
  { fullName: '광주광역시 광산구 송정동', type: '읍/면/동', keywords: '광주송정역' },
  { fullName: '경기도 안산시 단원구 중앙동', type: '읍/면/동', keywords: '중앙동 안산' },
  { fullName: '부산광역시 중구 중앙동', type: '읍/면/동', keywords: '중앙동 부산' },
  { fullName: '경기도 성남시 중원구 중앙동', type: '읍/면/동', keywords: '중앙동 성남' },
  { fullName: '서울특별시 중구 신당동', type: '읍/면/동' },
  { fullName: '대구광역시 달서구 신당동', type: '읍/면/동' },

  // 영남 · 호남 · 강원 주요 지역
  { fullName: '부산광역시 해운대구 우동', type: '읍/면/동', keywords: '센텀시티' },
  { fullName: '부산광역시 강서구 명지동', type: '읍/면/동', keywords: '명지국제신도시' },
  { fullName: '대구광역시 수성구 범어동', type: '읍/면/동' },
  { fullName: '대구광역시 달성군 유가읍', type: '읍/면/동', keywords: '대구테크노폴리스' },
  { fullName: '경상북도 구미시 산동읍', type: '읍/면/동', keywords: '구미확장단지' },
  { fullName: '경상남도 창원시 의창구 중동', type: '읍/면/동' },
  { fullName: '광주광역시 북구 운암동', type: '읍/면/동' },
  { fullName: '전북특별자치도 전주시 덕진구 송천동', type: '읍/면/동', keywords: '에코시티' },
  { fullName: '강원특별자치도 원주시 반곡동', type: '읍/면/동', keywords: '원주혁신도시' },
  { fullName: '강원특별자치도 춘천시 온의동', type: '읍/면/동' },
];

/**
 * 입력된 검색어로 대한민국 행정구역 자동완성 목록 반환
 */
export function searchKoreaRegions(query: string, limit = 8): RegionOption[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [];

  const tokens = trimmed.split(/\s+/).filter(Boolean);

  return KOREA_REGION_OPTIONS.filter((opt) => {
    const target = `${opt.fullName} ${opt.keywords || ''}`.toLowerCase();
    return tokens.every((t) => target.includes(t));
  }).slice(0, limit);
}
