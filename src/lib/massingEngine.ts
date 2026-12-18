import { PropertyType } from '@/types/analysis';

export interface Point2D {
  x: number;
  y: number;
}

export interface BuildingBlock {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  floors: number;
}

export interface ZoningRuleSpec {
  zoneName: string;
  coverageLimitPercent: number;
  farLimitPercent: number;
  typicalFloors: number;
}

export interface MassingSimulationResult {
  isRealPolygon: boolean;
  zoningRule: ZoningRuleSpec;
  grossLandSqm: number;
  grossLandPyeong: number;
  usableLandSqm: number;
  usableLandPyeong: number;
  maxBuildingAreaSqm: number;
  maxTotalFloorAreaSqm: number;
  maxTotalFloorAreaPyeong: number;
  estimatedFloors: number;
  estimatedHouseholds: number;
  requiredParkingSpaces: number;
  polygon: Point2D[];
  /** 다필지 합필 시 모든 필지 경계 배열 */
  polygons: Point2D[][];
  buildings: BuildingBlock[];
}

/** 다필지 합필 시 여러 필지 폴리곤 외곽을 하나의 단일 외곽 폴리곤으로 병합(Convex Hull Union) */
export function mergePolygonsUnion(polys: Point2D[][]): Point2D[] {
  const pts = polys.flat();
  if (pts.length <= 3) return pts;

  const sorted = [...pts].sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y));
  const cross = (o: Point2D, a: Point2D, b: Point2D) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Point2D[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }

  const upper: Point2D[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }

  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/** 용도지역명 + 지자체별 도시계획조례 용적률 계수 반영 */
export function resolveZoningRule(
  landUseZones: string[],
  propertyType: PropertyType = 'apt_large',
  regionName = '',
  donationRatePercent = 0
): ZoningRuleSpec {
  void donationRatePercent;
  const isSeoul = /서울/.test(regionName);
  const isGyeonggiIncheon = /경기|인천/.test(regionName);

  const applyOrdinanceFar = (baseSpec: ZoningRuleSpec, seoulFar: number, gyeonggiFar: number): ZoningRuleSpec => {
    if (isSeoul) {
      return {
        ...baseSpec,
        zoneName: `${baseSpec.zoneName}(서울조례)`,
        farLimitPercent: seoulFar,
      };
    }
    if (isGyeonggiIncheon) {
      return {
        ...baseSpec,
        zoneName: `${baseSpec.zoneName}(수도권조례)`,
        farLimitPercent: gyeonggiFar,
      };
    }
    return baseSpec;
  };

  const joined = landUseZones.join(' ');
  if (joined.includes('제1종전용주거')) {
    return { zoneName: '제1종전용주거지역', coverageLimitPercent: 50, farLimitPercent: 100, typicalFloors: 2 };
  }
  if (joined.includes('제2종전용주거')) {
    return { zoneName: '제2종전용주거지역', coverageLimitPercent: 50, farLimitPercent: 150, typicalFloors: 4 };
  }
  if (joined.includes('제1종일반주거')) {
    return applyOrdinanceFar(
      { zoneName: '제1종일반주거지역', coverageLimitPercent: 60, farLimitPercent: 200, typicalFloors: 4 },
      150,
      180
    );
  }
  if (joined.includes('제2종일반주거')) {
    return applyOrdinanceFar(
      { zoneName: '제2종일반주거지역', coverageLimitPercent: 60, farLimitPercent: 250, typicalFloors: 20 },
      200,
      230
    );
  }
  if (joined.includes('제3종일반주거')) {
    return applyOrdinanceFar(
      { zoneName: '제3종일반주거지역', coverageLimitPercent: 50, farLimitPercent: 300, typicalFloors: 29 },
      250,
      280
    );
  }
  if (joined.includes('준주거')) {
    return applyOrdinanceFar(
      { zoneName: '준주거지역', coverageLimitPercent: 70, farLimitPercent: 400, typicalFloors: 35 },
      400,
      400
    );
  }
  if (joined.includes('일반상업') || joined.includes('중심상업')) {
    return { zoneName: '상업지역', coverageLimitPercent: 80, farLimitPercent: 800, typicalFloors: 40 };
  }
  if (joined.includes('근린상업')) {
    return { zoneName: '근린상업지역', coverageLimitPercent: 70, farLimitPercent: 500, typicalFloors: 10 };
  }
  if (joined.includes('유통상업')) {
    return { zoneName: '유통상업지역', coverageLimitPercent: 80, farLimitPercent: 600, typicalFloors: 10 };
  }
  if (joined.includes('준공업')) {
    return { zoneName: '준공업지역', coverageLimitPercent: 60, farLimitPercent: 400, typicalFloors: 25 };
  }
  if (joined.includes('일반공업') || joined.includes('전용공업')) {
    return { zoneName: '공업지역', coverageLimitPercent: 70, farLimitPercent: 350, typicalFloors: 8 };
  }
  if (joined.includes('계획관리')) {
    return { zoneName: '계획관리지역', coverageLimitPercent: 40, farLimitPercent: 100, typicalFloors: 4 };
  }
  if (joined.includes('생산관리') || joined.includes('보전관리')) {
    return { zoneName: '생산·보전관리지역', coverageLimitPercent: 20, farLimitPercent: 80, typicalFloors: 3 };
  }
  if (joined.includes('자연녹지')) {
    return { zoneName: '자연녹지지역', coverageLimitPercent: 20, farLimitPercent: 100, typicalFloors: 4 };
  }
  if (joined.includes('생산녹지') || joined.includes('보전녹지')) {
    return { zoneName: '생산·보전녹지지역', coverageLimitPercent: 20, farLimitPercent: 80, typicalFloors: 3 };
  }
  if (joined.includes('농림') || joined.includes('자연환경')) {
    return { zoneName: '농림·자연환경보전', coverageLimitPercent: 20, farLimitPercent: 80, typicalFloors: 3 };
  }

  // 용도지역 미조회 시 유형별 표준 가정
  switch (propertyType) {
    case 'villa':
      return { zoneName: '제2종일반주거(표준가정)', coverageLimitPercent: 60, farLimitPercent: 200, typicalFloors: 5 };
    case 'house':
      return { zoneName: '제1종일반주거(표준가정)', coverageLimitPercent: 60, farLimitPercent: 150, typicalFloors: 3 };
    case 'factory_warehouse':
      return { zoneName: '계획관리/공업(표준가정)', coverageLimitPercent: 40, farLimitPercent: 100, typicalFloors: 3 };
    case 'data_center':
      return { zoneName: '준공업/상업(표준가정)', coverageLimitPercent: 60, farLimitPercent: 400, typicalFloors: 10 };
    case 'officetel':
      return { zoneName: '준주거/상업(표준가정)', coverageLimitPercent: 60, farLimitPercent: 400, typicalFloors: 15 };
    case 'commercial':
      return { zoneName: '근린상업/준주거(표준가정)', coverageLimitPercent: 70, farLimitPercent: 350, typicalFloors: 5 };
    case 'land':
      return { zoneName: '계획관리(표준가정)', coverageLimitPercent: 40, farLimitPercent: 100, typicalFloors: 4 };
    default:
      return { zoneName: '제2종일반주거(표준가정)', coverageLimitPercent: 60, farLimitPercent: 230, typicalFloors: 22 };
  }
}

export function getDefaultLandPyeongByType(propertyType: PropertyType = 'apt_large'): number {
  switch (propertyType) {
    case 'apt_large':
      return 20000;
    case 'apt_small':
      return 5000;
    case 'villa':
      return 200;
    case 'house':
      return 90;
    case 'land':
      return 300;
    case 'factory_warehouse':
      return 3000;
    case 'data_center':
      return 4500;
    case 'officetel':
      return 600;
    case 'commercial':
      return 400;
    default:
      return 5000;
  }
}

/** Ray-casting 알고리즘으로 점이 다각형 내부에 있는지 판별 */
function isPointInPolygon(px: number, py: number, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;

    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** 사각형의 4개 모서리와 중심이 합필된 필지 목록 내부에 걸쳐 있는지 검사 (다필지 경계 관통 배치 허용) */
function isRectInsideMergedParcels(
  x: number,
  y: number,
  w: number,
  h: number,
  polygons: Point2D[][]
): boolean {
  const margin = 1.5;
  const checkPts: Array<[number, number]> = [
    [x + margin, y + margin],
    [x + w - margin, y + margin],
    [x + margin, y + h - margin],
    [x + w - margin, y + h - margin],
    [x + w / 2, y + h / 2],
  ];
  return checkPts.every(([px, py]) =>
    polygons.some((poly) => isPointInPolygon(px, py, poly))
  );
}

/**
 * 실제 지적도 폴리곤(또는 표준 대지) 위에 법정 건폐율·용적률 기반 건물 블록 자동 배치
 */
export type UnitMixPreset = 'balanced' | 'small_heavy' | 'large_heavy';

export interface AutoParkingSpec {
  /** 주거: 세대당 대수(소수점 2자리), 비주거: 1대당 ㎡ */
  value: number;
  /** 산출 근거 요약 (예: "법정 0.99 × 경기 남부 조례·교평(+19%)") */
  formulaLabel: string;
}

/**
 * 지역별 지자체 주차장 조례·교통영향평가(심의) 계수 + 단지 평형 구성 기반
 * 사업계획승인 수준의 자동 주차 기준 산출
 */
export function calculateAutoParkingSpec(
  region: string,
  propertyType: PropertyType = 'apt_large',
  unitMix: UnitMixPreset = 'balanced'
): AutoParkingSpec {
  const r = region || '';
  const isSeoul = r.includes('서울');
  const isCoreGyeonggi = /성남|수원|용인|화성|평택|과천|하남|안양|광명|부천|고양|남양주/.test(r);
  const isOuterMetro = /경기|인천|부산|대구|대전|광주|울산|세종/.test(r);

  if (
    propertyType === 'factory_warehouse' ||
    propertyType === 'data_center' ||
    propertyType === 'commercial' ||
    propertyType === 'land'
  ) {
    // 비주거: 지자체 조례 및 교평 심의 시 1대당 면적(㎡) 강화 반영
    if (propertyType === 'factory_warehouse') {
      const sqm = isCoreGyeonggi || isSeoul ? 350 : isOuterMetro ? 375 : 400;
      return {
        value: sqm,
        formulaLabel: `공장350·창고400 법정 × 지역 교평심의(${sqm}㎡/대)`,
      };
    }
    if (propertyType === 'data_center') {
      const sqm = isSeoul || isCoreGyeonggi ? 150 : 200;
      return {
        value: sqm,
        formulaLabel: `방송통신 법정 150㎡ × 지자체 심의(${sqm}㎡/대)`,
      };
    }
    // 상가·근린생활·소규모 토지
    const sqm = isSeoul || isCoreGyeonggi ? 120 : 134;
    return {
      value: sqm,
      formulaLabel: `근생 법정 134㎡ × 지역 조례·교평(${sqm}㎡/대)`,
    };
  }

  // 주거(아파트·오피스텔·빌라·단독): 단지 전용면적 구성별 국가 법정 가중 평균
  let baseLegal = 1.0;
  let mixDesc = '84㎡ 중심';
  if (propertyType === 'officetel') {
    baseLegal = unitMix === 'large_heavy' ? 0.92 : unitMix === 'small_heavy' ? 0.72 : 0.82;
    mixDesc = unitMix === 'large_heavy' ? '중형 59㎡↑ 위주' : unitMix === 'small_heavy' ? '원룸/1.5룸 위주' : '소·중형 혼합';
  } else if (propertyType === 'villa') {
    baseLegal = unitMix === 'large_heavy' ? 1.0 : unitMix === 'small_heavy' ? 0.85 : 0.92;
    mixDesc = '투·쓰리룸 혼합';
  } else if (propertyType === 'house') {
    baseLegal = 1.0;
    mixDesc = '단독·다가구';
  } else {
    // 아파트 (59㎡ 0.7대, 84㎡ 1.0대, 101㎡+ 1.3대 국가 법정 가중)
    if (unitMix === 'small_heavy') {
      baseLegal = 0.7 * 0.6 + 1.0 * 0.4; // 0.82대
      mixDesc = '59㎡ 60% · 84㎡ 40%';
    } else if (unitMix === 'large_heavy') {
      baseLegal = 0.7 * 0.1 + 1.0 * 0.55 + 1.3 * 0.35; // 1.075대
      mixDesc = '84㎡ 55% · 101㎡+ 35%';
    } else {
      baseLegal = 0.7 * 0.25 + 1.0 * 0.6 + 1.3 * 0.15; // 0.97대
      mixDesc = '59㎡ 25% · 84㎡ 60% · 101㎡+ 15%';
    }
  }

  // 지자체 주차장 조례 + 교통영향평가(심의) 가산율
  const ordinanceMultiplier = isCoreGyeonggi
    ? 1.24 // 경기 남·북부 주요 시 교평 심의 (+24%)
    : isSeoul
    ? 1.18 // 서울 조례·교평 (+18%)
    : isOuterMetro
    ? 1.22 // 경기 외곽(안성 등)·인천·광역시 (+22% -> 0.97 * 1.22 ≈ 1.18대)
    : 1.12; // 지방 중소도시 (+12%)

  const finalRatio = Math.max(
    0.7,
    Number((baseLegal * ordinanceMultiplier).toFixed(2))
  );
  const regionTag = isCoreGyeonggi
    ? '수도권 핵심 교평'
    : isSeoul
    ? '서울 조례·교평'
    : isOuterMetro
    ? '광역·도 조례·교평'
    : '지방 조례';

  return {
    value: finalRatio,
    formulaLabel: `법정(${baseLegal.toFixed(2)}) × ${regionTag}(+${Math.round(
      (ordinanceMultiplier - 1) * 100
    )}%) [${mixDesc}]`,
  };
}

export function getDefaultParkingParamByType(propertyType: PropertyType = 'apt_large'): number {
  switch (propertyType) {
    case 'factory_warehouse':
      return 375; // 공장 350·창고 400㎡당 1대
    case 'data_center':
      return 150; // 방송통신시설 150㎡당 1대
    case 'commercial':
      return 134; // 근린생활·판매시설 134㎡당 1대
    case 'land':
      return 134; // 근린생활시설 134㎡당 1대
    default:
      return 1.0; // 주거(아파트·빌라·단독) 법정 최소 세대당 1.0대
  }
}

export function buildMassingSimulation(params: {
  propertyType?: PropertyType;
  regionName?: string;
  landUseZones?: string[];
  realPolygon?: Point2D[];
  realPolygons?: Point2D[][];
  realAreaSqm?: number | null;
  customAreaPyeong?: number | null;
  donationRatePercent?: number;
  /** 주거: 세대당 주차대수(기본 1.0대), 비주거: 1대당 연면적 ㎡ */
  parkingParamOverride?: number;
}): MassingSimulationResult {
  const propertyType = params.propertyType || 'apt_large';
  const zoningRuleRaw = resolveZoningRule(
    params.landUseZones || [],
    propertyType,
    params.regionName || '',
    params.donationRatePercent ?? 0
  );
  const isSpatialInnovation = /도시혁신|복합용도|입지규제최소/.test(
    (params.landUseZones || []).join(' ')
  );
  const donationBonus =
    (params.donationRatePercent ?? 0) > 10
      ? Math.min(
          Math.round(zoningRuleRaw.farLimitPercent * 0.2),
          Math.round(((params.donationRatePercent ?? 0) - 10) * 1.5)
        )
      : 0;
  const zoningRule: ZoningRuleSpec =
    isSpatialInnovation || donationBonus > 0
      ? {
          ...zoningRuleRaw,
          zoneName: isSpatialInnovation
            ? `${zoningRuleRaw.zoneName}·복합용도특례`
            : `${zoningRuleRaw.zoneName}(기부채납 인센티브)`,
          farLimitPercent:
            zoningRuleRaw.farLimitPercent +
            donationBonus +
            (isSpatialInnovation ? Math.round(zoningRuleRaw.farLimitPercent * 0.25) : 0),
        }
      : zoningRuleRaw;

  const rawPolygons =
    Array.isArray(params.realPolygons) && params.realPolygons.length > 0
      ? params.realPolygons.filter((p) => p.length >= 3)
      : params.realPolygon && params.realPolygon.length >= 3
      ? [params.realPolygon]
      : [];

  const hasRealPolygon =
    rawPolygons.length > 0 && Boolean(params.realAreaSqm && params.realAreaSqm > 20);

  let polygons: Point2D[][];
  let polygon: Point2D[];
  let grossLandSqm: number;

  if (hasRealPolygon && params.realAreaSqm) {
    polygons = rawPolygons;
    polygon = rawPolygons.length > 1 ? mergePolygonsUnion(rawPolygons) : rawPolygons[0];
    grossLandSqm = params.realAreaSqm;
  } else {
    const pyeong =
      params.customAreaPyeong && params.customAreaPyeong > 10
        ? params.customAreaPyeong
        : getDefaultLandPyeongByType(propertyType);
    grossLandSqm = Math.round(pyeong * 3.3058);
    // 표준 직사각형 필지(약 1.4 : 1 비율) 생성
    const w = Math.round(Math.sqrt(grossLandSqm * 1.4));
    const h = Math.round(grossLandSqm / w);
    const stdPoly = [
      { x: -w / 2, y: -h / 2 },
      { x: w / 2, y: -h / 2 },
      { x: w / 2, y: h / 2 },
      { x: -w / 2, y: h / 2 },
    ];
    polygons = [stdPoly];
    polygon = stdPoly;
  }

  const donationRate = Math.min(40, Math.max(0, params.donationRatePercent ?? 15));
  const usableLandSqm = Math.round(grossLandSqm * ((100 - donationRate) / 100));
  const grossLandPyeong = Math.round(grossLandSqm / 3.3058);
  const usableLandPyeong = Math.round(usableLandSqm / 3.3058);

  const maxBuildingAreaSqm = Math.round(
    usableLandSqm * (zoningRule.coverageLimitPercent / 100)
  );
  const maxTotalFloorAreaSqm = Math.round(
    usableLandSqm * (zoningRule.farLimitPercent / 100)
  );
  const maxTotalFloorAreaPyeong = Math.round(maxTotalFloorAreaSqm / 3.3058);

  // 예상 층수: 아파트는 동간거리·조경으로 실질 건폐율 약 30% 수준만 활용하므로 이에 맞춰 산출
  const isApartment = propertyType === 'apt_large' || propertyType === 'apt_small';
  const effectiveCoverage = isApartment
    ? Math.max(14, zoningRule.coverageLimitPercent * 0.3)
    : Math.max(20, zoningRule.coverageLimitPercent * 0.7);
  const impliedFloors = Math.max(
    1,
    Math.round(zoningRule.farLimitPercent / effectiveCoverage)
  );
  const estimatedFloors = Math.min(zoningRule.typicalFloors, Math.max(2, impliedFloors));

  // 예상 세대수: 지상 용적률 적용 연면적(전용+주거공용) 기준 부대공용 6% 제외 후 산출
  const unitSupplySqm =
    propertyType === 'villa'
      ? 72
      : propertyType === 'officetel'
      ? 52
      : propertyType === 'house'
      ? 130
      : 112;
  const netSaleEfficiency = propertyType === 'villa' || propertyType === 'officetel' ? 0.95 : 0.94;
  const estimatedHouseholds =
    propertyType === 'land' ||
    propertyType === 'factory_warehouse' ||
    propertyType === 'data_center' ||
    propertyType === 'commercial'
      ? 0
      : propertyType === 'house'
      ? Math.min(4, Math.max(1, Math.round(maxTotalFloorAreaSqm / unitSupplySqm)))
      : Math.max(1, Math.round((maxTotalFloorAreaSqm * netSaleEfficiency) / unitSupplySqm));

  // 주차장법 시행령 [별표 1] 및 주택건설기준 법정 최소 주차 기준 (사용자 변수 우선 반영)
  const parkingParam =
    params.parkingParamOverride && params.parkingParamOverride > 0
      ? params.parkingParamOverride
      : getDefaultParkingParamByType(propertyType);

  let requiredParkingSpaces: number;
  if (estimatedHouseholds > 0) {
    requiredParkingSpaces = Math.max(1, Math.round(estimatedHouseholds * parkingParam));
  } else {
    requiredParkingSpaces = Math.max(2, Math.round(maxTotalFloorAreaSqm / parkingParam));
  }

  // 폴리곤 경계 박스 계산
  const xs = polygon.map((p) => p.x);
  const ys = polygon.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = maxX - minX;
  const spanY = maxY - minY;

  // 유형별 건물 블록 크기(m) 결정
  let blockW = Math.max(12, Math.min(38, spanX * 0.24));
  let blockH = Math.max(10, Math.min(18, spanY * 0.14));
  let gapX = Math.max(6, blockW * 0.35);
  let gapY = Math.max(10, blockH * 0.9); // 일조권 동간거리 반영

  if (propertyType === 'factory_warehouse' || propertyType === 'data_center') {
    blockW = Math.max(18, spanX * 0.48);
    blockH = Math.max(16, spanY * 0.38);
    gapX = Math.max(8, spanX * 0.08);
    gapY = Math.max(8, spanY * 0.1);
  } else if (
    propertyType === 'villa' ||
    propertyType === 'house' ||
    propertyType === 'land' ||
    propertyType === 'officetel' ||
    propertyType === 'commercial'
  ) {
    blockW = Math.max(8, spanX * 0.45);
    blockH = Math.max(7, spanY * 0.38);
    gapX = 4;
    gapY = 5;
  }

  const buildings: BuildingBlock[] = [];
  const maxBuildings =
    propertyType === 'apt_large'
      ? 14
      : propertyType === 'apt_small'
      ? 6
      : propertyType === 'factory_warehouse' || propertyType === 'data_center'
      ? 3
      : 2;

  // 2026.11 시행 정북방향 일조 이격 (주거지역 한정: 10m 이하 1.5m, 10~17m 5m, 17m 초과 H/2)
  const isResidentialZone = !['commercial', 'factory_warehouse', 'data_center'].includes(
    propertyType
  );
  const buildHeightM = estimatedFloors * 2.9;
  const northSetbackM = !isResidentialZone
    ? 0
    : buildHeightM <= 10
    ? 1.5
    : buildHeightM <= 17
    ? 5.0
    : buildHeightM * 0.5;
  // 소형 필지 0개동 방지 가드: 북측 이격 후 최소 남북 여유폭이 확보되도록 남측 축소 보정
  const effectiveMaxY = Math.max(
    minY + blockH + gapY * 0.5,
    maxY - Math.min(northSetbackM, spanY * 0.35)
  );

  let dongIdx = 1;
  for (let y = minY + gapY * 0.4; y + blockH <= effectiveMaxY; y += blockH + gapY) {
    for (let x = minX + gapX * 0.4; x + blockW <= maxX - gapX * 0.2; x += blockW + gapX) {
      if (buildings.length >= maxBuildings) break;
      if (isRectInsideMergedParcels(x, y, blockW, blockH, polygons)) {
        const prefix =
          propertyType === 'factory_warehouse'
            ? '창고/공장'
            : propertyType === 'data_center'
            ? '서버동'
            : propertyType === 'officetel'
            ? '오피스텔'
            : propertyType === 'commercial'
            ? '상가동'
            : propertyType === 'house' || propertyType === 'land'
            ? '건축물'
            : `${100 + dongIdx}동`;
        buildings.push({
          id: `b_${dongIdx}`,
          label:
            propertyType === 'factory_warehouse' ||
            propertyType === 'data_center' ||
            propertyType === 'officetel' ||
            propertyType === 'commercial'
              ? `${prefix} ${dongIdx}`
              : prefix,
          x: Number(x.toFixed(1)),
          y: Number(y.toFixed(1)),
          width: Number(blockW.toFixed(1)),
          height: Number(blockH.toFixed(1)),
          floors: estimatedFloors,
        });
        dongIdx++;
      }
    }
    if (buildings.length >= maxBuildings) break;
  }

  // 폴리곤이 매우 좁거나 특수 형태여서 0개가 배치된 경우 중심에 1개 축소 배치
  if (buildings.length === 0) {
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const w = Math.max(6, spanX * 0.35);
    const h = Math.max(6, spanY * 0.35);
    buildings.push({
      id: 'b_1',
      label: propertyType === 'data_center' ? '서버동 1' : '계획동 1',
      x: Number((cx - w / 2).toFixed(1)),
      y: Number((cy - h / 2).toFixed(1)),
      width: Number(w.toFixed(1)),
      height: Number(h.toFixed(1)),
      floors: estimatedFloors,
    });
  }

  // 배치된 건물 블록 면적 합이 법정 건폐율 상한(maxBuildingAreaSqm)을 넘지 않도록 비례 스케일 보정
  const totalBlockArea = buildings.reduce((acc, b) => acc + b.width * b.height, 0);
  if (totalBlockArea > maxBuildingAreaSqm && totalBlockArea > 0) {
    const scale = Math.max(0.35, Math.sqrt(maxBuildingAreaSqm / totalBlockArea));
    for (const b of buildings) {
      const cx = b.x + b.width / 2;
      const cy = b.y + b.height / 2;
      b.width = Number((b.width * scale).toFixed(1));
      b.height = Number((b.height * scale).toFixed(1));
      b.x = Number((cx - b.width / 2).toFixed(1));
      b.y = Number((cy - b.height / 2).toFixed(1));
    }
  }

  return {
    isRealPolygon: Boolean(hasRealPolygon),
    zoningRule,
    grossLandSqm,
    grossLandPyeong,
    usableLandSqm,
    usableLandPyeong,
    maxBuildingAreaSqm,
    maxTotalFloorAreaSqm,
    maxTotalFloorAreaPyeong,
    estimatedFloors,
    estimatedHouseholds,
    requiredParkingSpaces,
    polygon,
    polygons,
    buildings,
  };
}

/** 점 P에서 선분 AB까지의 최단 거리(m) */
function pointToSegmentDistSq(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number }
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    const px = p.x - a.x;
    const py = p.y - a.y;
    return px * px + py * py;
  }
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  const rx = p.x - projX;
  const ry = p.y - projY;
  return rx * rx + ry * ry;
}

/** 두 선분 AB, CD가 교차하는지 검사 */
function segmentsIntersect(
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number },
  d: { x: number; y: number }
): boolean {
  const ccw = (
    p1: { x: number; y: number },
    p2: { x: number; y: number },
    p3: { x: number; y: number }
  ) => (p3.y - p1.y) * (p2.x - p1.x) > (p2.y - p1.y) * (p3.x - p1.x);
  return ccw(a, c, d) !== ccw(b, c, d) && ccw(a, b, c) !== ccw(a, b, d);
}

function getPolygonBBox(poly: Array<{ x: number; y: number }>) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of poly) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }
  return { minX, maxX, minY, maxY };
}

/**
 * 두 필지 폴리곤이 실제로 경계를 맞대고(연접) 있는지 판별
 * - 연속지적도 좌표 미세 오차를 고려해 기본 임계값 1.8m 이내면 연접으로 간주
 * - 도로(통상 4m 이상)나 하천·타 필지로 떨어져 있으면 false 반환
 */
export function arePolygonsAdjacent(
  polyA: Array<{ x: number; y: number }>,
  polyB: Array<{ x: number; y: number }>,
  thresholdMeters = 1.8
): boolean {
  if (polyA.length < 3 || polyB.length < 3) return false;

  const boxA = getPolygonBBox(polyA);
  const boxB = getPolygonBBox(polyB);
  if (
    boxA.maxX + thresholdMeters < boxB.minX ||
    boxB.maxX + thresholdMeters < boxA.minX ||
    boxA.maxY + thresholdMeters < boxB.minY ||
    boxB.maxY + thresholdMeters < boxA.minY
  ) {
    return false;
  }

  const thresholdSq = thresholdMeters * thresholdMeters;
  for (let i = 0; i < polyA.length; i++) {
    const a1 = polyA[i];
    const a2 = polyA[(i + 1) % polyA.length];
    for (let j = 0; j < polyB.length; j++) {
      const b1 = polyB[j];
      const b2 = polyB[(j + 1) % polyB.length];
      if (segmentsIntersect(a1, a2, b1, b2)) return true;
      if (
        pointToSegmentDistSq(a1, b1, b2) <= thresholdSq ||
        pointToSegmentDistSq(a2, b1, b2) <= thresholdSq ||
        pointToSegmentDistSq(b1, a1, a2) <= thresholdSq ||
        pointToSegmentDistSq(b2, a1, a2) <= thresholdSq
      ) {
        return true;
      }
    }
  }
  return false;
}

/**
 * 선택된 여러 필지 폴리곤이 모두 하나의 연접 덩어리(Connected Component)로 붙어 있는지 검사
 */
export function areParcelsConnected(
  polygons: Array<Array<{ x: number; y: number }>>,
  thresholdMeters = 1.8
): boolean {
  if (polygons.length <= 1) return true;
  const visited = new Set<number>([0]);
  const queue: number[] = [0];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (let next = 0; next < polygons.length; next++) {
      if (visited.has(next)) continue;
      if (arePolygonsAdjacent(polygons[curr], polygons[next], thresholdMeters)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return visited.size === polygons.length;
}
