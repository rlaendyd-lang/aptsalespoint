import { PropertyType } from '@/types/analysis';

export interface HighwayIcPoint {
  /** 나들목/분기점 명칭 (예: 안성IC, 동탄JC) */
  name: string;
  /** 위도 */
  lat: number;
  /** 경도 */
  lng: number;
  /** 기준 좌표로부터 직선거리 (m) */
  distanceMeters: number;
  /** 거리 구간 라벨 */
  distanceTier?: '초근접' | '핵심접근권' | '유효생활권' | '원거리';
  /** 해당 IC의 거리 가중치 점수 (0~100) */
  weightScore?: number;
  /** 'open': 기존 개통 IC, 'planned': 개통 예정 IC */
  status?: 'open' | 'planned';
  /** 노선명 (예: 세종~포천 안성~세종) */
  routeName?: string;
  /** 개통 예정 시기 (예: 2027년 말 목표) */
  expectedOpenYear?: string;
}

export interface HighwayIcEvaluation {
  /** 입지 점수(30점) 가감점 (-1 ~ +3) */
  locDelta: number;
  /** 종합 IC 접근성 가중치 지수 (0~100) */
  accessibilityIndex: number;
  /** 최근접 IC 요약 */
  nearestIc: HighwayIcPoint | null;
  /** 반경 내 가중치가 반영된 IC 목록 */
  weightedIcs: HighwayIcPoint[];
  /** 채점 근거 메모 */
  notes: string[];
}

/**
 * 거리(m)에 따른 기본 접근성 가중치(0~100) 산출
 * - 1.5km 이하: 95~100점
 * - 1.5 ~ 3km: 75~94점
 * - 3 ~ 6km: 45~74점
 * - 6 ~ 10km: 20~44점
 */
export function calcIcDistanceWeight(distanceMeters: number): {
  tier: NonNullable<HighwayIcPoint['distanceTier']>;
  weightScore: number;
} {
  if (distanceMeters <= 1500) {
    return {
      tier: '초근접',
      weightScore: Math.round(100 - (distanceMeters / 1500) * 5),
    };
  }
  if (distanceMeters <= 3000) {
    return {
      tier: '핵심접근권',
      weightScore: Math.round(94 - ((distanceMeters - 1500) / 1500) * 19),
    };
  }
  if (distanceMeters <= 6000) {
    return {
      tier: '유효생활권',
      weightScore: Math.round(74 - ((distanceMeters - 3000) / 3000) * 29),
    };
  }
  return {
    tier: '원거리',
    weightScore: Math.max(10, Math.round(44 - ((distanceMeters - 6000) / 4000) * 24)),
  };
}

/**
 * GIS 실측 고속도로 IC 목록과 부동산 유형을 결합해 거리별 가중치 및 입지 가감점(-1 ~ +3점)을 산출합니다.
 */
export function evaluateHighwayIcWeights(
  ics: HighwayIcPoint[] | undefined,
  propertyType: PropertyType = 'apt_large'
): HighwayIcEvaluation {
  // 현재 입지 점수는 이미 개통된 IC만 반영 (개통 예정 IC는 미래 점수 전용으로 분리)
  const openIcs = (ics || []).filter((ic) => ic.status !== 'planned');
  if (openIcs.length === 0) {
    // 물류·공장·토지는 반경 10km 내 개통 IC 미검출 시 광역도로 열위 보수 감점
    const isLogisticsOrLand =
      propertyType === 'factory_warehouse' || propertyType === 'land';
    return {
      locDelta: isLogisticsOrLand ? -1 : 0,
      accessibilityIndex: 0,
      nearestIc: null,
      weightedIcs: [],
      notes: isLogisticsOrLand
        ? ['[GIS 고속도로 IC] 반경 10km 내 기존 개통 나들목 미검출 (광역 물류 접근성 열위 -1점)']
        : [],
    };
  }

  const weightedIcs = [...openIcs]
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .map((ic) => {
      const { tier, weightScore } = calcIcDistanceWeight(ic.distanceMeters);
      return {
        ...ic,
        distanceTier: tier,
        weightScore,
      };
    });

  const nearest = weightedIcs[0];
  const d = nearest.distanceMeters;
  const isResidential =
    propertyType === 'apt_large' ||
    propertyType === 'apt_small' ||
    propertyType === 'villa' ||
    propertyType === 'house';
  const isLogisticsHeavy =
    propertyType === 'factory_warehouse' ||
    propertyType === 'land' ||
    propertyType === 'commercial';

  let locDelta = 0;
  const notes: string[] = [];
  const distText = d >= 1000 ? `${(d / 1000).toFixed(2)}km` : `${d}m`;

  if (isLogisticsHeavy) {
    if (d <= 1500) {
      locDelta = 3;
      notes.push(
        `[GIS 고속도로 IC] ${nearest.name} ${distText} (초근접 가중치 ${nearest.weightScore}점 · 물류/차량 직결 +3점)`
      );
    } else if (d <= 3000) {
      locDelta = 2;
      notes.push(
        `[GIS 고속도로 IC] ${nearest.name} ${distText} (핵심접근권 가중치 ${nearest.weightScore}점 · 접근 우수 +2점)`
      );
    } else if (d <= 6000) {
      locDelta = 1;
      notes.push(
        `[GIS 고속도로 IC] ${nearest.name} ${distText} (유효생활권 가중치 ${nearest.weightScore}점 · 양호 +1점)`
      );
    } else {
      locDelta = -1;
      notes.push(
        `[GIS 고속도로 IC] 최근접 ${nearest.name} ${distText} (원거리 가중치 ${nearest.weightScore}점 · 물류 접근성 저하 -1점)`
      );
    }
  } else if (isResidential) {
    // 주거형은 300m 이내 초인접 시 소음·분진 우려로 가점을 낮추고, 300m~1.5km를 최적 구간으로 평가
    if (d <= 300) {
      locDelta = 1;
      notes.push(
        `[GIS 고속도로 IC] ${nearest.name} ${distText} (초인접 교통 편리 +1점 · 고속도로 소음·분진 차폐 확인 필요)`
      );
    } else if (d <= 1500) {
      locDelta = 2;
      notes.push(
        `[GIS 고속도로 IC] ${nearest.name} ${distText} (최적 광역도로 접근 가중치 ${nearest.weightScore}점 +2점)`
      );
    } else if (d <= 3000) {
      locDelta = 1;
      notes.push(
        `[GIS 고속도로 IC] ${nearest.name} ${distText} (핵심접근권 가중치 ${nearest.weightScore}점 +1점)`
      );
    } else if (d <= 6000) {
      notes.push(
        `[GIS 고속도로 IC] ${nearest.name} ${distText} (유효생활권 가중치 ${nearest.weightScore}점 · 보통)`
      );
    }
  } else {
    // 오피스텔·데이터센터
    if (d <= 3000) {
      locDelta = 1;
      notes.push(
        `[GIS 고속도로 IC] ${nearest.name} ${distText} (핵심접근권 가중치 ${nearest.weightScore}점 +1점)`
      );
    }
  }

  // 복수 IC 인접(3km 이내 2개 이상) 및 분기점(JC) 광역 교차 허브 가중치 소폭 가산 (최대 100점)
  const within3kmCount = weightedIcs.filter((ic) => ic.distanceMeters <= 3000).length;
  const hasJunctionHub = weightedIcs.some(
    (ic) => ic.distanceMeters <= 6000 && /(JC|분기점)/i.test(ic.name)
  );
  const multiIcBonus = (within3kmCount >= 2 ? 5 : 0) + (hasJunctionHub ? 3 : 0);
  const accessibilityIndex = Math.min(
    100,
    (nearest.weightScore ?? 0) + multiIcBonus
  );
  if (hasJunctionHub) {
    notes.push(
      '[GIS 고속도로 분기점] 반경 6km 내 광역 분기점(JC) 인접 · 다축 간선도로 연계 유리'
    );
  }

  return {
    locDelta,
    accessibilityIndex,
    nearestIc: nearest,
    weightedIcs,
    notes,
  };
}

/**
 * 개통 예정 고속도로 IC(status === 'planned')의 거리별 미래가치 가산점(0~2점)을 산출합니다.
 * - 아직 개통 전이므로 현재 점수에는 넣지 않고, 5년·10년 미래 점수 및 촉매에만 반영합니다.
 */
export function evaluatePlannedHighwayIcFutureDelta(
  ics: HighwayIcPoint[] | undefined,
  propertyType: PropertyType = 'apt_large'
): {
  futureDelta: number;
  nearestPlanned: HighwayIcPoint | null;
  notes: string[];
} {
  const planned = (ics || [])
    .filter((ic) => ic.status === 'planned')
    .sort((a, b) => a.distanceMeters - b.distanceMeters);

  if (planned.length === 0) {
    return { futureDelta: 0, nearestPlanned: null, notes: [] };
  }

  const nearest = planned[0];
  const d = nearest.distanceMeters;
  const distText = d >= 1000 ? `${(d / 1000).toFixed(2)}km` : `${d}m`;
  const openTag = nearest.expectedOpenYear ? ` · ${nearest.expectedOpenYear} 개통예정` : ' · 개통예정';
  const isLogisticsHeavy =
    propertyType === 'factory_warehouse' ||
    propertyType === 'land' ||
    propertyType === 'commercial';

  let futureDelta = 0;
  const notes: string[] = [];

  if (d <= 1500) {
    futureDelta = 2;
    notes.push(
      `[개통예정 IC] ${nearest.name} ${distText}${openTag} (미래 초근접 수혜 +2점)`
    );
  } else if (d <= 3000) {
    futureDelta = isLogisticsHeavy ? 2 : 1;
    notes.push(
      `[개통예정 IC] ${nearest.name} ${distText}${openTag} (미래 핵심접근권 +${futureDelta}점)`
    );
  } else if (d <= 6000) {
    futureDelta = isLogisticsHeavy ? 1 : 0;
    notes.push(
      `[개통예정 IC] ${nearest.name} ${distText}${openTag} (${
        futureDelta > 0 ? `미래 물류 접근 개선 +${futureDelta}점` : '미래 광역교통 개선 기대'
      })`
    );
  }

  return {
    futureDelta,
    nearestPlanned: nearest,
    notes,
  };
}
