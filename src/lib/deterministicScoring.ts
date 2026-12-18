import { FutureLeadingIndicators } from '@/lib/futureIndicatorsApi';
import { evaluateHighwayIcWeights, HighwayIcPoint } from '@/lib/highwayIcScoring';
import { RegionalMarketPulse } from '@/lib/liveMarketCalibration';
import { calculateStressDsrProfile } from '@/lib/loanPrograms';
import { resolveNationalPlanContext } from '@/lib/nationalPlans';
import { OfficialPublicDataSnapshot } from '@/lib/publicDataApi';
import { clampCurrentAdjustmentTotal } from '@/lib/scoringStandards';
import { VWorldLandSnapshot } from '@/lib/vworldApi';
import { PropertyType, RegionAnalysisResult } from '@/types/analysis';

/**
 * 시·군·구별 최근 통계청·행안부 인구 순이동(3040 세대 유입) 추이 판별
 */
export function resolvePopulationTrend(region: string): {
  status: '유입' | '정체' | '유출';
  note: string;
  scoreDelta: number;
} {
  const inflowRegions = [
    '화성', '동탄', '평택', '고덕', '용인', '처인', '파주', '운정', '양주', '옥정',
    '하남', '과천', '수원', '성남', '판교', '시흥', '김포', '오산', '남양주', '왕숙',
    '인천 서구', '검단', '청라', '송도', '연수구', '세종', '아산', '탕정', '천안', '청주',
    '오송', '대전 유성', '원주', '강남', '서초', '송파', '강동', '마포', '용산',
  ];

  const outflowRegions = [
    '태백', '삼척', '영월', '정선', '보령', '서천', '청양', '부여', '정읍', '남원',
    '김제', '고흥', '보성', '장흥', '강진', '해남', '영주', '상주', '문경', '의성',
    '합천', '거창', '함양', '산청', '남해', '밀양', '통영', '거제', '동두천', '연천',
  ];

  if (inflowRegions.some((kw) => region.includes(kw))) {
    return {
      status: '유입',
      note: '산단·신도시 일자리 및 3040 실수요 순유입 지속 권역 (+1점)',
      scoreDelta: 1,
    };
  }

  if (outflowRegions.some((kw) => region.includes(kw))) {
    return {
      status: '유출',
      note: '청년·생산가능인구 순유출 및 고령화 주의 권역 (-1점)',
      scoreDelta: -1,
    };
  }

  return {
    status: '정체',
    note: '전입·전출 균형 및 기존 생활권 내 교체 수요 중심 권역 (0점)',
    scoreDelta: 0,
  };
}

/**
 * 공식 API(국토부 유형별 매매·전세 실거래가, 브이월드 공간정보) 확정 수치를 바탕으로
 * 부동산 유형별 전용 수학 공식으로 점수를 보정합니다.
 */
/**
 * 브이월드 실측 선호·기피 인프라 거리를 기반으로 입지 가감점과 근거 메모를 산출합니다.
 * 일반 검색(analyze-region)과 유망 후보지 추천(recommend-sites)에서 동일하게 사용합니다.
 */
export function evaluateNearbyInfrastructureDelta(
  facilities: NonNullable<VWorldLandSnapshot['nearbyMeasuredFacilities']>,
  propertyType: PropertyType = 'apt_large',
  existingAiNimbyDeduction = 0,
  highwayICs?: HighwayIcPoint[]
): { locDelta: number; notes: string[]; hasUnmitigatedDirectNimby: boolean } {
  let locDelta = 0;
  const notes: string[] = [];
  if ((!facilities || facilities.length === 0) && (!highwayICs || highwayICs.length === 0)) {
    return { locDelta, notes, hasUnmitigatedDirectNimby: false };
  }

  const school = facilities.find((f) => f.category === '학교');
  const transit = facilities.find(
    (f) => f.category === '교통' && !/IC|나들목/i.test(f.name)
  );
  const icFacility = facilities.find(
    (f) => f.category === '교통' && /IC|나들목/i.test(f.name)
  );
  const hospital = facilities.find(
    (f) => f.category === '상업·생활' && /병원/.test(f.name)
  );
  const park = facilities.find(
    (f) => f.category === '상업·생활' && /공원/.test(f.name)
  );
  const nimbys = facilities.filter(
    (f) =>
      f.category === '기피시설' &&
      f.distanceMeters <= 2000 &&
      (propertyType !== 'data_center' || !f.name.includes('변전소'))
  );

  if (propertyType === 'data_center') {
    const substation = facilities.find((f) => f.name.includes('변전소'));
    if (substation && substation.distanceMeters <= 2000) {
      locDelta += 3;
      notes.push(
        `[데이터센터 전력] 브이월드 실측 ${substation.name} ${substation.distanceMeters}m (전력 계통 연계 유리 +3점)`
      );
    }
    if (school && school.distanceMeters <= 350) {
      locDelta -= 3;
      notes.push(
        `[데이터센터 민원] ${school.name} ${school.distanceMeters}m 초근접 (전자파·소음 민원 위험 -3점)`
      );
    }
  } else if (
    propertyType === 'apt_small' ||
    propertyType === 'villa' ||
    propertyType === 'officetel' ||
    propertyType === 'commercial'
  ) {
    if (transit && transit.distanceMeters <= 500) {
      locDelta += 2;
      notes.push(
        `브이월드 실측 ${transit.name} ${transit.distanceMeters}m (초역세권 500m 이내 +2점)`
      );
    } else if (school && school.distanceMeters <= 500) {
      locDelta += 1;
      notes.push(
        `브이월드 실측 ${school.name} ${school.distanceMeters}m (초근접 500m 이내 +1점)`
      );
    }
  } else {
    if (school && school.distanceMeters <= 800) {
      locDelta += 1;
      notes.push(
        `브이월드 실측 ${school.name} ${school.distanceMeters}m (도보권 · 입지 +1점)`
      );
    }
    if (transit && transit.distanceMeters <= 1000) {
      locDelta += 1;
      notes.push(
        `브이월드 실측 ${transit.name} ${transit.distanceMeters}m (역세권 · 입지 +1점)`
      );
    }
  }

  if (propertyType !== 'data_center' && propertyType !== 'factory_warehouse') {
    if (hospital && hospital.distanceMeters <= 2000) {
      locDelta += 1;
      notes.push(
        `브이월드 실측 ${hospital.name} ${hospital.distanceMeters}m (의료 인프라 2km 이내 +1점)`
      );
    }
    if (park && park.distanceMeters <= 600) {
      locDelta += 1;
      notes.push(
        `브이월드 실측 ${park.name} ${park.distanceMeters}m (공세권 600m 이내 +1점)`
      );
    }
  }

  let hasUnmitigatedDirectNimby = false;
  if (nimbys.length > 0) {
    // 반경 2km 내 모든 실측 기피시설을 평가(1~2km 구간 포함) 후 상한 -5점으로 합산해 AI 감점과 1회만 차감
    let rawTotalPenalty = 0;
    const nimbyLabels: string[] = [];

    for (const nf of nimbys) {
      let rawPenalty = -1; // 1km 초과 ~ 2km 영향권
      let label = '영향권 2km 이내';
      if (nf.distanceMeters <= 300) {
        rawPenalty = -4;
        label = '초근접 300m 이내';
      } else if (nf.distanceMeters <= 500) {
        rawPenalty = -3;
        label = '근접 500m 이내';
      } else if (nf.distanceMeters <= 1000) {
        rawPenalty = -2;
        label = '영향권 1km 이내';
      }

      // 지하화·옥내화·공원화 등 친환경 완화 시설은 감점 절반 감경 (1~2km 완화 시 0점)
      const mitigatedPenalty = nf.mitigated
        ? rawPenalty <= -4
          ? -2
          : rawPenalty === -3
          ? -1
          : 0
        : rawPenalty;

      if (!nf.mitigated && nf.distanceMeters <= 500) {
        hasUnmitigatedDirectNimby = true;
      }

      if (mitigatedPenalty < 0) {
        rawTotalPenalty += mitigatedPenalty;
        nimbyLabels.push(
          `${nf.name} ${nf.distanceMeters}m(${label}${nf.mitigated ? '·완화' : ''})`
        );
      }
    }

    const cappedTargetAbs = Math.min(5, Math.abs(rawTotalPenalty));
    const aiAbs = Math.abs(Math.min(0, existingAiNimbyDeduction));
    const additionalAbs = Math.max(0, cappedTargetAbs - aiAbs);
    const penalty = additionalAbs > 0 ? -additionalAbs : 0;

    locDelta += penalty;
    if (penalty < 0) {
      notes.push(
        `브이월드 실측 기피시설(${nimbyLabels.slice(0, 2).join(', ')}) 반영 (${penalty}점)`
      );
    } else if (cappedTargetAbs > 0) {
      notes.push(
        `브이월드 실측 기피시설(${nimbyLabels.slice(0, 2).join(', ')}) (기존 AI 감점 반영 완료 · 추가 감점 없음)`
      );
    }
  }

  // 전국 고속도로 IC GIS 좌표 거리별·유형별 가중치 시스템 적용 (다중 IC 실측 우선, 미조회 시 icFacility 폴백)
  const effectiveIcs: HighwayIcPoint[] =
    highwayICs && highwayICs.length > 0
      ? highwayICs
      : icFacility
      ? [
          {
            name: icFacility.name,
            lat: 0,
            lng: 0,
            distanceMeters: icFacility.distanceMeters,
          },
        ]
      : [];
  if (effectiveIcs.length > 0 || propertyType === 'factory_warehouse' || propertyType === 'land') {
    const icEval = evaluateHighwayIcWeights(effectiveIcs, propertyType);
    locDelta += icEval.locDelta;
    notes.push(...icEval.notes);
  }

  return { locDelta, notes, hasUnmitigatedDirectNimby };
}

export function applyDeterministicCalibration(
  result: RegionAnalysisResult,
  officialData: OfficialPublicDataSnapshot | null,
  vworldInfo: VWorldLandSnapshot | null,
  regionalPulse?: RegionalMarketPulse | null,
  propertyType: PropertyType = 'apt_large',
  futureIndicators?: FutureLeadingIndicators | null
): {
  notes: string[];
  populationTrend: { status: '유입' | '정체' | '유출'; note: string };
  infraEval: { locDelta: number; hasUnmitigatedDirectNimby: boolean };
} {
  const notes: string[] = [];

  let locDelta = 0;
  let priceDelta = 0;
  let policyDelta = 0;
  let sentDelta = 0;
  // 원천 법령 부적격·규제 감점은 일반 수급/입지 보정(-6 ~ +6)과 별도 트랙(최대 -10점)으로 분리
  let regulatoryPenalty = 0;
  let infraEvalSummary = { locDelta: 0, hasUnmitigatedDirectNimby: false };

  // 1. 유형별 전세가율 / 토지·상가 공시지가 배수 채점
  if (propertyType === 'villa' || propertyType === 'officetel') {
    const label = propertyType === 'officetel' ? '[오피스텔]' : '[빌라]';
    if (officialData?.jeonseRatioPercent != null) {
      const ratio = officialData.jeonseRatioPercent;
      if (ratio >= 80) {
        priceDelta -= 3;
        notes.push(
          `${label} 전세가율 ${ratio}% (80% 이상 · 보증한도/역전세 위험 -3점)`
        );
      } else if (ratio >= 55 && ratio <= 72) {
        priceDelta += 2;
        notes.push(`${label} 전세가율 ${ratio}% (보증보험 안전 구간 · 가격·수급 +2점)`);
      } else {
        notes.push(`${label} 전세가율 ${ratio}% (보통 수준 · 0점)`);
      }
    }
  } else if (
    propertyType === 'land' ||
    propertyType === 'factory_warehouse' ||
    propertyType === 'data_center' ||
    propertyType === 'commercial'
  ) {
    const tag =
      propertyType === 'data_center'
        ? '[데이터센터·AI]'
        : propertyType === 'factory_warehouse'
        ? '[공장·물류]'
        : propertyType === 'commercial'
        ? '[상가·근린상업]'
        : '[토지]';
    if (
      officialData?.landAvgPerPyeongManwon &&
      vworldInfo?.officialLandPricePerPyeongManwon &&
      vworldInfo.officialLandPricePerPyeongManwon > 0
    ) {
      const multiple = Number(
        (
          officialData.landAvgPerPyeongManwon /
          vworldInfo.officialLandPricePerPyeongManwon
        ).toFixed(1)
      );
      if (multiple >= 5.0) {
        priceDelta -= 2;
        notes.push(
          `${tag} 공시지가 대비 실거래가 ${multiple}배 (고평가 경계 · -2점)`
        );
      } else if (multiple <= 3.0) {
        priceDelta += 2;
        notes.push(
          `${tag} 공시지가 대비 실거래가 ${multiple}배 (적정 매입 구간 · +2점)`
        );
      } else {
        notes.push(`${tag} 공시지가 대비 실거래가 ${multiple}배 (보통 · 0점)`);
      }
    }
  } else if (officialData?.jeonseRatioPercent != null) {
    const ratio = officialData.jeonseRatioPercent;
    if (ratio >= 70) {
      priceDelta += 2;
      notes.push(`국토부 전세가율 ${ratio}% (70% 이상 우수 · 가격·수급 +2점)`);
    } else if (ratio >= 60) {
      priceDelta += 1;
      notes.push(`국토부 전세가율 ${ratio}% (60% 이상 안정 · 가격·수급 +1점)`);
    } else if (ratio < 45) {
      priceDelta -= 2;
      notes.push(`국토부 전세가율 ${ratio}% (45% 미만 저조 · 가격·수급 -2점)`);
    } else {
      notes.push(`국토부 전세가율 ${ratio}% (보통 수준 · 0점)`);
    }
  }

  // 2. 유형별 거래 회전율(환금성) 및 브이월드 실측 거리 보정
  if (propertyType === 'apt_small' && officialData) {
    if (officialData.aptTradeCount >= 20) {
      priceDelta += 2;
      notes.push(`[소규모 아파트] 최근 거래 ${officialData.aptTradeCount}건 (환금성 양호 +2점)`);
    } else if (officialData.aptTradeCount > 0 && officialData.aptTradeCount < 5) {
      priceDelta -= 2;
      notes.push(`[소규모 아파트] 최근 거래 ${officialData.aptTradeCount}건 (거래 희소·환금성 주의 -2점)`);
    }
  }

  if (vworldInfo) {
    const existingAiNimby = (result.nimbyFactors || []).reduce(
      (sum, f) => sum + (f.deductionPoints < 0 ? f.deductionPoints : 0),
      0
    );
    const infraEval = evaluateNearbyInfrastructureDelta(
      vworldInfo.nearbyMeasuredFacilities,
      propertyType,
      existingAiNimby,
      vworldInfo.highwayICs
    );
    infraEvalSummary = {
      locDelta: infraEval.locDelta,
      hasUnmitigatedDirectNimby: infraEval.hasUnmitigatedDirectNimby,
    };
    locDelta += infraEval.locDelta;
    notes.push(...infraEval.notes);

    // 3. 브이월드 용도지역 & 인허가 규제지역 채점
    if (propertyType === 'data_center') {
      const zoneText = vworldInfo.landUseZones.join(' ');
      if (/공업|상업|유통|계획관리/.test(zoneText)) {
        policyDelta += 3;
        notes.push(`[데이터센터 법령 적합] 용도지역(${zoneText}) 방송통신시설 설치 허용 (+3점)`);
      } else if (/주거|보전|농림|자연녹지|자연환경/.test(zoneText)) {
        policyDelta -= 8;
        notes.push(
          `[법령 부적격 경고] 용도지역(${zoneText}) 데이터센터 인허가 불가/엄격 제한 (-8점)`
        );
      }
    } else if (propertyType === 'factory_warehouse') {
      const zoneText = vworldInfo.landUseZones.join(' ');
      if (/공업|계획관리|유통/.test(zoneText)) {
        policyDelta += 3;
        notes.push(`[공장·물류 최적] 용도지역(${zoneText}) 인허가 유리 (+3점)`);
      } else if (/전용주거|제1종일반주거|보전|농림|자연환경/.test(zoneText)) {
        policyDelta -= 4;
        notes.push(`[공장·물류 제한] 용도지역(${zoneText}) 입지 불가/매우 엄격 (-4점)`);
      }
    } else if (propertyType === 'land' || propertyType === 'house') {
      const zoneText = vworldInfo.landUseZones.join(' ');
      if (/주거|상업|계획관리/.test(zoneText)) {
        policyDelta += 2;
        notes.push(`[개발여력] 용도지역(${zoneText}) 건축·활용 우수 (+2점)`);
      } else if (/자연녹지|보전|농림/.test(zoneText)) {
        policyDelta -= 2;
        notes.push(`[개발제한] 용도지역(${zoneText}) 건폐율·개발행위 엄격 (-2점)`);
      }
    }

    if (vworldInfo.regulatoryAlerts && vworldInfo.regulatoryAlerts.length > 0) {
      const penalty =
        propertyType === 'data_center'
          ? 8
          : propertyType === 'land' || propertyType === 'factory_warehouse'
          ? 4
          : 2;
      regulatoryPenalty = Math.max(-10, regulatoryPenalty - penalty);
      notes.push(
        `브이월드 규제지역(${vworldInfo.regulatoryAlerts.join(', ')}) 확인 · ${
          propertyType === 'data_center' ? '법령상 설치 불가/부적격 위험' : '인허가 주의'
        } (법령규제 별도트랙 -${penalty}점)`
      );
    }

    // 3-1. 지구단위계획구역 공식 고시 실측 가산 (단순 미집행 도시계획시설은 일몰·장기미집행 리스크 감안해 참고만 표기)
    const urban = vworldInfo.urbanPlanSummary;
    if (urban && urban.highlights.length > 0) {
      if (urban.districtUnitPlanCount > 0) {
        policyDelta += 1;
        notes.push(
          `국토부 지구단위계획구역 공식 고시 확인 (${urban.highlights.join(', ')}) (정책·개발 +1점)`
        );
      } else {
        notes.push(
          `도시계획시설(미집행·고시확인 필요) 감지 (${urban.highlights.slice(0, 2).join(', ')}) · 집행여부 확인 권장`
        );
      }
    }
  }

  // 4. 국토부 거래량 전년 동기 대비 증감률(선행 모멘텀) 채점
  if (officialData?.tradeVolumeChangePercent != null) {
    const volChg = officialData.tradeVolumeChangePercent;
    if (volChg >= 20) {
      sentDelta += 2;
      notes.push(`국토부 실거래량 전년 대비 +${volChg}% 급증 (선행 모멘텀 +2점)`);
    } else if (volChg <= -25) {
      sentDelta -= 1;
      notes.push(`국토부 실거래량 전년 대비 ${volChg}% 감소 (거래 위축 -1점)`);
    } else {
      notes.push(`국토부 실거래량 전년 대비 ${volChg >= 0 ? `+${volChg}` : volChg}% (보합)`);
    }
  }

  // 5. 준공 20년 이상 노후 비율 (단, 인구 유출 권역은 노후 빈집·수요 위축 위험으로 자동 호재 가점 차단)
  const pop = resolvePopulationTrend(result.region);
  const isOutflowArea =
    pop.status === '유출' ||
    (futureIndicators?.populationChangePercent != null &&
      futureIndicators.populationChangePercent <= -1.0);
  if (
    officialData?.aging20PlusRatioPercent != null &&
    propertyType !== 'land' &&
    propertyType !== 'factory_warehouse' &&
    propertyType !== 'data_center' &&
    propertyType !== 'commercial'
  ) {
    const aging = officialData.aging20PlusRatioPercent;
    if (propertyType === 'villa') {
      if (aging >= 60 && !isOutflowArea) {
        policyDelta += 2;
        notes.push(`[빌라] 준공 20년+ 노후 비율 ${aging}% (모아타운·재개발 기대감 +2점)`);
      }
    } else if (aging >= 55) {
      if (isOutflowArea) {
        notes.push(`준공 20년+ 노후 단지 비율 ${aging}% (인구 유출 권역으로 교체수요 가점 보류)`);
      } else {
        priceDelta += 2;
        notes.push(`준공 20년+ 노후 단지 비율 ${aging}% (강력한 갈아타기 수요 · 수급 +2점)`);
      }
    } else if (aging >= 40 && !isOutflowArea) {
      priceDelta += 1;
      notes.push(`준공 20년+ 노후 단지 비율 ${aging}% (교체 수요 양호 · 수급 +1점)`);
    }
  }

  // 6. 지역 구매력 부담률 + 스트레스 DSR 3단계 통합 단일 트랙 (이중 감점 방지를 위해 최대 -4점 상한)
  if (
    (propertyType === 'apt_large' || propertyType === 'apt_small') &&
    officialData?.aptTradeAvg84 &&
    result.priceBenchmark?.defaultTargetPrice84
  ) {
    const trade84 = officialData.aptTradeAvg84;
    const target84 = result.priceBenchmark.defaultTargetPrice84;
    const premiumPct = Math.round(((target84 - trade84) / trade84) * 100);
    const dsrProfile = calculateStressDsrProfile({
      region: result.region,
      rateType: 'variable',
      nominalRatePercent: 4.3,
      propertyPriceManwon: target84,
    });

    let burdenDelta = 0;
    if (premiumPct >= 25) {
      burdenDelta -= 2;
    } else if (premiumPct <= 5 && dsrProfile.regionTier === 'non_capital_deferred') {
      burdenDelta += 1;
    }

    // 수도권·규제지역 스트레스 DSR 3단계 상향 또는 고가 주담대 한도 제약 시 보수적 추가 감점 (-1 ~ -2점)
    if (
      dsrProfile.regionTier === 'capital_regulated' &&
      (premiumPct >= 15 || dsrProfile.hasCapitalLoanCapRisk)
    ) {
      burdenDelta -= dsrProfile.hasCapitalLoanCapRisk && premiumPct >= 20 ? 2 : 1;
    }

    burdenDelta = Math.max(-4, Math.min(1, burdenDelta));
    if (burdenDelta !== 0) {
      priceDelta += burdenDelta;
    }
    if (burdenDelta < 0) {
      notes.push(
        `지역 실거래(${Math.round(trade84 / 1000) / 10}억) 대비 분양가 ${
          premiumPct >= 0 ? `+${premiumPct}` : premiumPct
        }% · ${dsrProfile.summaryNote} (${burdenDelta}점)`
      );
    } else if (burdenDelta > 0) {
      notes.push(
        `지역 실거래 대비 분양가 격차 ${premiumPct >= 0 ? `+${premiumPct}` : premiumPct}% · ${dsrProfile.summaryNote} (구매력 적합 +1점)`
      );
    }
  }

  // 7. 청약홈 무순위(줍줍) 잔여세대 출회 빈도 참고 기록 (scoreAdjustment에서 이미 -1점 반영되므로 중복 감점 방지)
  if (
    (propertyType === 'apt_large' || propertyType === 'apt_small') &&
    regionalPulse?.remndrCount != null &&
    regionalPulse.remndrCount >= 5
  ) {
    notes.push(
      `${regionalPulse.sido} 최근 무순위(줍줍) 공고 ${regionalPulse.remndrCount}건 (허수 청약 경계 반영)`
    );
  }

  // 8. 인구 순이동(3040 유입) 추이 반영 (행안부 실측 증감률 확보 시 정적 키워드 가감점 중복 방지)
  if (futureIndicators?.populationChangePercent == null && pop.scoreDelta !== 0) {
    priceDelta += pop.scoreDelta;
  }
  if (futureIndicators?.populationChangePercent == null) {
    notes.push(`인구 순이동(${pop.status}): ${pop.note}`);
  }

  // 9. 제4차 수도권정비계획(권역 규제) 및 국가계획 정량 보정 (-2 ~ +2점)
  const nationalPlan = resolveNationalPlanContext(result.region, propertyType);
  if (nationalPlan.policyDelta !== 0) {
    policyDelta += nationalPlan.policyDelta;
  }
  if (nationalPlan.summaryNotes.length > 0) {
    notes.push(...nationalPlan.summaryNotes.slice(0, 2));
  }

  // 일반 수급·입지 보정 트랙 합계에 단일 상하한 캡(-6 ~ +6점) 적용 후 원천 규제 트랙을 별도 차감
  const rawNormalSum = locDelta + priceDelta + policyDelta + sentDelta;
  const clampedNormalSum = clampCurrentAdjustmentTotal(rawNormalSum);
  if (rawNormalSum !== 0 && clampedNormalSum !== rawNormalSum) {
    const scale = clampedNormalSum / rawNormalSum;
    locDelta = Math.round(locDelta * scale);
    priceDelta = Math.round(priceDelta * scale);
    policyDelta = Math.round(policyDelta * scale);
    sentDelta = clampedNormalSum - locDelta - priceDelta - policyDelta;
  }

  result.scores.locationInfra.score = Math.min(
    30,
    Math.max(0, result.scores.locationInfra.score + locDelta)
  );
  result.scores.priceSupply.score = Math.min(
    30,
    Math.max(0, result.scores.priceSupply.score + priceDelta)
  );
  result.scores.policyDev.score = Math.min(
    20,
    Math.max(0, result.scores.policyDev.score + policyDelta + regulatoryPenalty)
  );
  result.scores.sentimentMomentum.score = Math.min(
    20,
    Math.max(0, result.scores.sentimentMomentum.score + sentDelta)
  );

  return {
    notes,
    populationTrend: { status: pop.status, note: pop.note },
    infraEval: infraEvalSummary,
  };
}
