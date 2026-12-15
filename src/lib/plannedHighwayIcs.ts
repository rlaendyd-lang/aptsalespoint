import { calcIcDistanceWeight, HighwayIcPoint } from '@/lib/highwayIcScoring';

export interface PlannedHighwayIcSeed {
  /** 개통 예정 나들목/분기점 명칭 */
  name: string;
  /** 고속도로 노선명 */
  routeName: string;
  /** 개통 예정 시기 */
  expectedOpenYear: string;
  /** 브이월드 지오코딩용 대표 행정구역 주소 */
  addressHint: string;
  /** 1차 반경 필터 및 폴백용 위도 */
  approxLat: number;
  /** 1차 반경 필터 및 폴백용 경도 */
  approxLng: number;
}

/**
 * 국토교통부 제2차 고속도로 건설계획 및 착공·추진 노선 기반 전국 주요 개통 예정 IC 목록
 * (2026년 12월 기준 공사·추진 중인 핵심 나들목·분기점)
 */
export const PLANNED_HIGHWAY_ICS: PlannedHighwayIcSeed[] = [
  // 1. 세종~포천 고속도로 (안성~세종 구간, 2027년 말 목표)
  {
    name: '서운입장IC(예정)',
    routeName: '세종~포천(안성~세종)',
    expectedOpenYear: '2027년 말',
    addressHint: '경기도 안성시 서운면',
    approxLat: 36.935,
    approxLng: 127.222,
  },
  {
    name: '금광하이패스IC(예정)',
    routeName: '세종~포천(안성~세종)',
    expectedOpenYear: '2027년 말',
    addressHint: '경기도 안성시 금광면 장죽리',
    approxLat: 36.982,
    approxLng: 127.322,
  },
  {
    name: '동천안하이패스IC(예정)',
    routeName: '세종~포천(안성~세종)',
    expectedOpenYear: '2027년 말',
    addressHint: '충청남도 천안시 동남구 북면 오곡리',
    approxLat: 36.824,
    approxLng: 127.274,
  },
  {
    name: '세종IC(예정)',
    routeName: '세종~포천(안성~세종)',
    expectedOpenYear: '2027년 말',
    addressHint: '세종특별자치시 장군면 태산리',
    approxLat: 36.506,
    approxLng: 127.211,
  },
  {
    name: '연기IC(예정)',
    routeName: '세종~포천(안성~세종)',
    expectedOpenYear: '2027년 말',
    addressHint: '세종특별자치시 연서면',
    approxLat: 36.565,
    approxLng: 127.275,
  },

  // 2. 수도권제2순환고속도로 (양평~이천 구간, 2026년 하반기 목표)
  {
    name: '산북IC(예정)',
    routeName: '수도권제2순환(양평~이천)',
    expectedOpenYear: '2026년 말',
    addressHint: '경기도 여주시 산북면',
    approxLat: 37.412,
    approxLng: 127.441,
  },
  {
    name: '도척IC(예정)',
    routeName: '수도권제2순환(양평~이천)',
    expectedOpenYear: '2026년 말',
    addressHint: '경기도 광주시 도척면',
    approxLat: 37.335,
    approxLng: 127.333,
  },
  {
    name: '강상JC(예정)',
    routeName: '수도권제2순환(양평~이천)',
    expectedOpenYear: '2026년 말',
    addressHint: '경기도 양평군 강상면',
    approxLat: 37.474,
    approxLng: 127.486,
  },

  // 3. 수도권제2순환고속도로 (김포~파주 구간, 2027년 12월 목표)
  {
    name: '서김포통진IC(예정)',
    routeName: '수도권제2순환(김포~파주)',
    expectedOpenYear: '2027년 말',
    addressHint: '경기도 김포시 통진읍',
    approxLat: 37.693,
    approxLng: 126.592,
  },
  {
    name: '하성IC(예정)',
    routeName: '수도권제2순환(김포~파주)',
    expectedOpenYear: '2027년 말',
    addressHint: '경기도 김포시 하성면',
    approxLat: 37.716,
    approxLng: 126.643,
  },
  {
    name: '송촌IC(예정)',
    routeName: '수도권제2순환(김포~파주)',
    expectedOpenYear: '2027년 말',
    addressHint: '경기도 파주시 교하동',
    approxLat: 37.724,
    approxLng: 126.712,
  },
  {
    name: '탄현운정IC(예정)',
    routeName: '수도권제2순환(김포~파주)',
    expectedOpenYear: '2027년 말',
    addressHint: '경기도 파주시 탄현면',
    approxLat: 37.781,
    approxLng: 126.722,
  },
  {
    name: '파주JC(예정)',
    routeName: '수도권제2순환(김포~파주)',
    expectedOpenYear: '2027년 말',
    addressHint: '경기도 파주시 월롱면',
    approxLat: 37.792,
    approxLng: 126.783,
  },

  // 4. 수도권제2순환고속도로 (인천~안산 구간, 2029년 이후 목표)
  {
    name: '시화나래IC(예정)',
    routeName: '수도권제2순환(인천~안산)',
    expectedOpenYear: '2029년+',
    addressHint: '경기도 시흥시 정왕동',
    approxLat: 37.318,
    approxLng: 126.612,
  },
  {
    name: '남송도IC(예정)',
    routeName: '수도권제2순환(인천~안산)',
    expectedOpenYear: '2029년+',
    addressHint: '인천광역시 연수구 송도동',
    approxLat: 37.372,
    approxLng: 126.644,
  },

  // 5. 계양~강화 고속도로 (2032년 목표)
  {
    name: '풍무IC(예정)',
    routeName: '계양~강화 고속도로',
    expectedOpenYear: '2032년',
    addressHint: '경기도 김포시 풍무동',
    approxLat: 37.603,
    approxLng: 126.723,
  },
  {
    name: '양촌IC(예정)',
    routeName: '계양~강화 고속도로',
    expectedOpenYear: '2032년',
    addressHint: '경기도 김포시 양촌읍',
    approxLat: 37.652,
    approxLng: 126.633,
  },
  {
    name: '강화IC(예정)',
    routeName: '계양~강화 고속도로',
    expectedOpenYear: '2032년',
    addressHint: '인천광역시 강화군 강화읍',
    approxLat: 37.746,
    approxLng: 126.488,
  },

  // 6. 동서6축(제천~영월~삼척) · 공주~천안 민자
  {
    name: '영월IC(예정)',
    routeName: '동서6축(제천~영월~삼척)',
    expectedOpenYear: '2032년',
    addressHint: '강원특별자치도 영월군 영월읍',
    approxLat: 37.183,
    approxLng: 128.462,
  },
  {
    name: '성환IC(예정)',
    routeName: '공주~천안 고속도로',
    expectedOpenYear: '2033년',
    addressHint: '충청남도 천안시 서북구 성환읍',
    approxLat: 36.915,
    approxLng: 127.131,
  },
];

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/**
 * 기준 좌표 반경 약 12km 내 개통 예정 고속도로 IC를 탐색하고 정밀 좌표를 산출합니다.
 */
export async function findNearbyPlannedHighwayICs(
  lat: number,
  lng: number,
  geocodeFn?: (addressHint: string) => Promise<{ lat: number; lng: number } | null>
): Promise<HighwayIcPoint[]> {
  // 1차 필터: 대략 반경 20km 내 후보만 추려 불필요한 지오코딩 방지
  const candidates = PLANNED_HIGHWAY_ICS.filter(
    (seed) => haversineMeters(lat, lng, seed.approxLat, seed.approxLng) <= 20000
  );
  if (candidates.length === 0) return [];

  const resolved = await Promise.all(
    candidates.map(async (seed) => {
      const geo = geocodeFn ? await geocodeFn(seed.addressHint).catch(() => null) : null;
      // 지오코딩 결과가 기준 추정 좌표에서 5km 이상 벗어나면 오탐으로 간주하고 안전 좌표 사용
      const isValidGeo =
        geo && haversineMeters(geo.lat, geo.lng, seed.approxLat, seed.approxLng) <= 5000;
      const finalLat = isValidGeo ? geo.lat : seed.approxLat;
      const finalLng = isValidGeo ? geo.lng : seed.approxLng;
      const distanceMeters = haversineMeters(lat, lng, finalLat, finalLng);
      if (distanceMeters > 12000) return null;
      const { tier, weightScore } = calcIcDistanceWeight(distanceMeters);
      return {
        name: seed.name,
        lat: Number(finalLat.toFixed(6)),
        lng: Number(finalLng.toFixed(6)),
        distanceMeters,
        distanceTier: tier,
        weightScore,
        status: 'planned' as const,
        routeName: seed.routeName,
        expectedOpenYear: seed.expectedOpenYear,
      } as HighwayIcPoint;
    })
  );

  return resolved
    .filter((x): x is HighwayIcPoint => x !== null)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, 6);
}
