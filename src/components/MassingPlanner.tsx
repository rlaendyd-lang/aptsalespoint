'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calculator,
  Compass,
  ExternalLink,
  Landmark,
  Layers,
  MousePointerClick,
  RotateCcw,
  Ruler,
  X,
} from 'lucide-react';
import { NearbyParcelItem } from '@/app/api/nearby-parcels/route';
import { parseEncryptedResponse } from '@/lib/payloadCipher';
import { fetchNearbyParcelsJsonp, fetchParcelAtPointJsonp, geocodeVWorldJsonp } from '@/lib/vworldClientJsonp';
import {
  calculateProjectFeasibility,
  getDefaultBuildCostPerPyeong,
} from '@/lib/feasibilityEngine';
import { calculateMaxLandPrice } from '@/lib/landValuation';
import {
  areParcelsConnected,
  arePolygonsAdjacent,
  buildMassingSimulation,
  calculateAutoParkingSpec,
  getDefaultLandPyeongByType,
  getDefaultParkingParamByType,
  UnitMixPreset,
} from '@/lib/massingEngine';
import {
  estimateLoanRate,
  getLoanProgramsForPropertyType,
  getPublicFundsForPropertyType,
} from '@/lib/loanPrograms';
import { RegionAnalysisResult } from '@/types/analysis';
import WebGLMassingViewer from '@/components/WebGLMassingViewer';

interface MassingPlannerProps {
  data: RegionAnalysisResult;
}

interface RecommendedParcelBundle {
  rank: 1 | 2 | 3;
  keyword: string;
  summary: string;
  pnuList: string[];
  totalPyeong: number;
}

function getPolygonCenter(poly: Array<{ x: number; y: number }>): { x: number; y: number } {
  if (poly.length === 0) return { x: 0, y: 0 };
  const sum = poly.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
  return { x: sum.x / poly.length, y: sum.y / poly.length };
}

function getAutoAssembleTargetPyeong(propertyType: string): number {
  switch (propertyType) {
    case 'apt_large':
      return 20000; // 1,000세대+ 대단지 최소 2만평
    case 'data_center':
      return 5000;
    case 'factory_warehouse':
      return 4000;
    case 'apt_small':
      return 5000; // 500세대 미만 단지 최소 5,000평
    case 'officetel':
      return 600;
    case 'commercial':
    case 'land':
      return 400;
    case 'villa':
      return 250;
    case 'house':
      return 150;
    default:
      return 20000;
  }
}

/**
 * 기준 필지 풀에서 실제로 경계가 맞닿은(연접) 필지만을 확장해
 * 서로 다른 입지·장점을 가진 최대 3개의 추천 합필 조합(추천 1, 2, 3) 생성
 */
function buildRecommendedBundles(
  parcels: NearbyParcelItem[],
  propertyType: string
): RecommendedParcelBundle[] {
  if (parcels.length === 0) return [];

  const developablePool = parcels.filter((p) => p.isDevelopable !== false);
  const pool = developablePool.length > 0 ? developablePool : parcels;

  const targetSqm = getAutoAssembleTargetPyeong(propertyType) * 3.3058;
  const items = pool.map((p, idx) => ({
    idx,
    parcel: p,
    center: getPolygonCenter(p.polygonMeters),
  }));

  // 개발 가능 필지 간 실제 경계 연접 그래프 사전 구축 (도로·타 필지 건너뛴 비연접 차단)
  const adj: number[][] = Array.from({ length: items.length }, () => []);
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (arePolygonsAdjacent(items[i].parcel.polygonMeters, items[j].parcel.polygonMeters)) {
        adj[i].push(j);
        adj[j].push(i);
      }
    }
  }

  const assembleFromSeed = (seedIdx: number) => {
    const seed = items[seedIdx];
    const pickedIndices: number[] = [seedIdx];
    const pickedSet = new Set<number>([seedIdx]);
    let accSqm = seed.parcel.areaSqm;

    while (accSqm < targetSqm) {
      // 현재 합필된 덩어리와 경계가 맞닿아 있는 미선택 필지(frontier)만 후보로 허용
      const frontierSet = new Set<number>();
      for (const pIdx of pickedIndices) {
        for (const nb of adj[pIdx]) {
          if (!pickedSet.has(nb)) frontierSet.add(nb);
        }
      }
      if (frontierSet.size === 0) break;

      let bestNext = -1;
      let bestDistSq = Infinity;
      for (const candIdx of frontierSet) {
        const c = items[candIdx].center;
        const dSq = (c.x - seed.center.x) ** 2 + (c.y - seed.center.y) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestNext = candIdx;
        }
      }

      if (bestNext === -1) break;
      pickedIndices.push(bestNext);
      pickedSet.add(bestNext);
      accSqm += items[bestNext].parcel.areaSqm;
    }

    const picked = pickedIndices.map((idx) => items[idx].parcel);
    return {
      pnuList: picked.map((p) => p.pnu),
      totalPyeong: Math.round(accSqm / 3.3058),
      picked,
    };
  };

  const bundles: RecommendedParcelBundle[] = [];
  const usedSignatures = new Set<string>();
  const toSignature = (pnuList: string[]) => [...pnuList].sort().join(',');

  // 추천 1: 대표 지번 최인접 핵심 구역 (연접 필지만 확장)
  const byOrigin = [...items].sort(
    (a, b) =>
      a.center.x * a.center.x +
      a.center.y * a.center.y -
      (b.center.x * b.center.x + b.center.y * b.center.y)
  );
  const seed1 = byOrigin[0];
  const res1 = assembleFromSeed(seed1.idx);
  usedSignatures.add(toSignature(res1.pnuList));
  bundles.push({
    rank: 1,
    keyword: '핵심 중심지',
    summary: '대표 지번 기준 연접 필지 합필 · 도로·생활권 접근성 최우수',
    pnuList: res1.pnuList,
    totalPyeong: res1.totalPyeong,
  });

  const nonSeed1 = items.filter((w) => w.parcel.pnu !== seed1.parcel.pnu);

  // 추천 2: 토지비 절감(저지가 우선) 또는 외곽 대안 연접 블록
  if (nonSeed1.length > 0) {
    const withPrice = nonSeed1.filter(
      (w) => w.parcel.officialPricePerPyeongManwon != null && w.parcel.officialPricePerPyeongManwon > 0
    );
    const seed2Candidates =
      withPrice.length > 0
        ? [...withPrice].sort(
            (a, b) =>
              (a.parcel.officialPricePerPyeongManwon || 999999) -
              (b.parcel.officialPricePerPyeongManwon || 999999)
          )
        : [...nonSeed1].sort((a, b) => {
            const da = (a.center.x - seed1.center.x) ** 2 + (a.center.y - seed1.center.y) ** 2;
            const db = (b.center.x - seed1.center.x) ** 2 + (b.center.y - seed1.center.y) ** 2;
            return db - da;
          });

    for (const cand of seed2Candidates) {
      const res2 = assembleFromSeed(cand.idx);
      const sig = toSignature(res2.pnuList);
      if (!usedSignatures.has(sig)) {
        usedSignatures.add(sig);
        const hasPriceAdvantage = withPrice.length > 0;
        bundles.push({
          rank: 2,
          keyword: hasPriceAdvantage ? '토지비 절감' : '대안 블록',
          summary: hasPriceAdvantage
            ? '주변 대비 낮은 공시지가 연접 블록 · 초기 매입비 절감 우수'
            : '1안과 분리된 인접 연접 블록 · 매입 협상 대안 확보',
          pnuList: res2.pnuList,
          totalPyeong: res2.totalPyeong,
        });
        break;
      }
    }
  }

  // 추천 3: 대필지 위주 연접 블록 (필지 수·지주 수 최소화)
  if (nonSeed1.length > 0) {
    const byLargest = [...nonSeed1].sort((a, b) => b.parcel.areaSqm - a.parcel.areaSqm);
    for (const cand of byLargest) {
      const res3 = assembleFromSeed(cand.idx);
      const sig = toSignature(res3.pnuList);
      if (!usedSignatures.has(sig)) {
        usedSignatures.add(sig);
        const nextRank = (bundles.length + 1) as 2 | 3;
        bundles.push({
          rank: nextRank,
          keyword: '대필지·매입수월',
          summary: '대형 연접 필지 위주 구성 · 소유주·필지 수 최소화로 토지 작업 유리',
          pnuList: res3.pnuList,
          totalPyeong: res3.totalPyeong,
        });
        break;
      }
    }
  }

  return bundles;
}

/**
 * 브이월드 지적도 터치 합필 + AI 자동 가설계 도면 + 예상 사업수지 패널
 */
export default function MassingPlanner({ data }: MassingPlannerProps) {
  const vworld = data.officialData?.vworldLandInfo;
  const propertyType = data.propertyType || 'apt_large';

  const getDefaultDonationRate = (pt: string) =>
    pt === 'apt_large' || pt === 'apt_small'
      ? 15
      : pt === 'factory_warehouse' || pt === 'data_center'
      ? 5
      : 0;

  const [donationRate, setDonationRate] = useState<number>(() =>
    getDefaultDonationRate(propertyType)
  );
  const [unitMix, setUnitMix] = useState<UnitMixPreset>('balanced');
  const autoParkingSpec = useMemo(
    () => calculateAutoParkingSpec(data.region, propertyType, unitMix),
    [data.region, propertyType, unitMix]
  );

  const [customPyeong, setCustomPyeong] = useState<number>(() =>
    getDefaultLandPyeongByType(propertyType)
  );
  const [parkingParam, setParkingParam] = useState<number>(
    () => calculateAutoParkingSpec(data.region, propertyType, 'balanced').value
  );
  const [isManualParking, setIsManualParking] = useState<boolean>(false);

  // 주변 인접 필지 목록 & 터치 합필 선택 상태
  const [nearbyParcels, setNearbyParcels] = useState<NearbyParcelItem[]>([]);
  const [selectedPnus, setSelectedPnus] = useState<string[]>([]);
  const [activeBundleRank, setActiveBundleRank] = useState<number | null>(null);
  const [isLoadingNearby, setIsLoadingNearby] = useState<boolean>(false);
  const [massingViewMode, setMassingViewMode] = useState<'2d' | '3d'>('2d');
  const [isStressDetailOpen, setIsStressDetailOpen] = useState<boolean>(false);
  const [fallbackZones, setFallbackZones] = useState<string[]>([]);
  const [isManualLandPrice, setIsManualLandPrice] = useState<boolean>(false);
  const [copiedJibun, setCopiedJibun] = useState<boolean>(false);

  // 사업수지 계산기 입력값 (유형별·시세별 현실 단가 자동 매핑, 더미 350만/평 제거)
  const aptSalePerPyeong = Math.max(
    800,
    Math.round((data.priceBenchmark?.defaultTargetPrice84 || 45000) / 34)
  );
  const defaultLandPerPyeong =
    data.officialData?.landAvgPerPyeongManwon ||
    (vworld?.officialLandPricePerPyeongManwon
      ? Math.round(vworld.officialLandPricePerPyeongManwon * 1.35)
      : Math.max(400, Math.round(aptSalePerPyeong * 0.42)));
  const defaultSalePerPyeong =
    propertyType === 'factory_warehouse'
      ? Math.max(680, Math.round(defaultLandPerPyeong * 0.45 + 620))
      : propertyType === 'data_center'
      ? Math.max(1950, Math.round(defaultLandPerPyeong * 0.5 + 1850))
      : propertyType === 'land'
      ? Math.max(400, Math.round(defaultLandPerPyeong * 1.45))
      : propertyType === 'commercial'
      ? Math.max(1250, Math.round(defaultLandPerPyeong * 0.6 + 1150))
      : propertyType === 'officetel'
      ? Math.max(950, Math.round(aptSalePerPyeong * 0.92))
      : propertyType === 'villa'
      ? Math.max(700, Math.round(aptSalePerPyeong * 0.85))
      : aptSalePerPyeong;

  const [landPerPyeong, setLandPerPyeong] = useState<number>(defaultLandPerPyeong);
  const [salePerPyeong, setSalePerPyeong] = useState<number>(defaultSalePerPyeong);
  const [buildCostPerPyeong, setBuildCostPerPyeong] = useState<number>(() =>
    getDefaultBuildCostPerPyeong(propertyType)
  );

  // 부동산 유형별 실전 대출 프로그램(브릿지론·본 PF·정책자금·장기 담보대출) 연동 상태
  const loanPrograms = useMemo(
    () => getLoanProgramsForPropertyType(propertyType),
    [propertyType]
  );
  const [selectedProgramId, setSelectedProgramId] = useState<string>(
    () => getLoanProgramsForPropertyType(propertyType)[0]?.id ?? 'bridge_plus_pf'
  );
  const activeProgram = useMemo(
    () => loanPrograms.find((p) => p.id === selectedProgramId) ?? loanPrograms[0],
    [loanPrograms, selectedProgramId]
  );

  // 내 예산 · 예상 대출 · 고정/변동 금리 시뮬레이터 상태
  const [myBudgetEok, setMyBudgetEok] = useState<number>(15);
  const [ltvPercent, setLtvPercent] = useState<number>(
    () => getLoanProgramsForPropertyType(propertyType)[0]?.defaultLtvPercent ?? 70
  );
  const [rateType, setRateType] = useState<'fixed' | 'variable'>('fixed');
  const target84Estimate =
    data.priceBenchmark?.defaultTargetPrice84 || Math.round(salePerPyeong * 25.4);
  const rateEstimate = useMemo(
    () =>
      estimateLoanRate(activeProgram, rateType, data.scores.totalScore, {
        region: data.region,
        propertyPriceManwon: target84Estimate,
      }),
    [activeProgram, rateType, data.scores.totalScore, data.region, target84Estimate]
  );
  const [annualRatePercent, setAnnualRatePercent] = useState<number>(
    () =>
      estimateLoanRate(
        getLoanProgramsForPropertyType(propertyType)[0],
        'fixed',
        data.scores.totalScore,
        {
          region: data.region,
          propertyPriceManwon: data.priceBenchmark?.defaultTargetPrice84 || 45000,
        }
      ).estimatedRatePercent
  );
  const [loanMonths, setLoanMonths] = useState<number>(
    () => getLoanProgramsForPropertyType(propertyType)[0]?.defaultMonths ?? 36
  );

  // 지역 또는 부동산 유형이 바뀌면 해당 유형의 대표 대출 상품·기간·금리로 자동 전환
  useEffect(() => {
    const firstProgram = loanPrograms[0];
    if (!firstProgram) return;
    setSelectedProgramId(firstProgram.id);
    setLtvPercent(firstProgram.defaultLtvPercent);
    setLoanMonths(firstProgram.defaultMonths);
    setAnnualRatePercent(
      estimateLoanRate(firstProgram, rateType, data.scores.totalScore, {
        region: data.region,
        propertyPriceManwon: data.priceBenchmark?.defaultTargetPrice84 || 45000,
      }).estimatedRatePercent
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propertyType, data.region, data.lotAddress, data.scores.totalScore]);

  const handleSelectLoanProgram = (programId: string) => {
    const nextProgram = loanPrograms.find((p) => p.id === programId);
    if (!nextProgram) return;
    setSelectedProgramId(nextProgram.id);
    setLtvPercent(nextProgram.defaultLtvPercent);
    setLoanMonths(nextProgram.defaultMonths);
    setAnnualRatePercent(
      estimateLoanRate(nextProgram, rateType, data.scores.totalScore, {
        region: data.region,
        propertyPriceManwon: target84Estimate,
      }).estimatedRatePercent
    );
  };

  // 지역 또는 부동산 유형이 바뀔 때 입력값 리셋
  useEffect(() => {
    setDonationRate(
      propertyType === 'apt_large' || propertyType === 'apt_small'
        ? 15
        : propertyType === 'factory_warehouse' || propertyType === 'data_center'
        ? 5
        : 0
    );
    setCustomPyeong(getDefaultLandPyeongByType(propertyType));
    setUnitMix('balanced');
    setIsManualParking(false);
    setParkingParam(calculateAutoParkingSpec(data.region, propertyType, 'balanced').value);
    setLandPerPyeong(defaultLandPerPyeong);
    setIsManualLandPrice(false);
    setFallbackZones([]);
    setSalePerPyeong(defaultSalePerPyeong);
    setBuildCostPerPyeong(getDefaultBuildCostPerPyeong(propertyType));
  }, [data.region, data.lotAddress, propertyType, defaultLandPerPyeong, defaultSalePerPyeong]);

  // 브이월드 기준 좌표 주변 인접 필지 일괄 불러오기 (서버 실패 시 한국 브라우저 JSONP 직통 조회로 보완)
  useEffect(() => {
    if (!vworld?.lat && !vworld?.lng && !data.region) {
      setNearbyParcels([]);
      setSelectedPnus([]);
      return;
    }

    const needWide =
      propertyType === 'apt_large' ||
      propertyType === 'apt_small' ||
      propertyType === 'factory_warehouse' ||
      propertyType === 'data_center';

    let cancelled = false;
    setIsLoadingNearby(true);

    (async () => {
      try {
        const query =
          vworld?.lat && vworld?.lng
            ? `/api/nearby-parcels?lat=${vworld.lat}&lng=${vworld.lng}${needWide ? '&wide=1' : ''}`
            : `/api/nearby-parcels${needWide ? '?wide=1' : ''}`;

        const res = await fetch(query);
        const json = res.ok
          ? await parseEncryptedResponse<{ parcels?: NearbyParcelItem[]; fallbackKey?: string }>(res)
          : { parcels: [] as NearbyParcelItem[], fallbackKey: undefined };

        let list = json.parcels || [];

        let targetLat = vworld?.lat;
        let targetLng = vworld?.lng;

        // 서버(해외 리전 등)에서 브이월드 호출에 실패한 경우 브라우저 JSONP로 직접 조회
        if (list.length === 0 && json.fallbackKey) {
          if (!targetLat || !targetLng) {
            const geo = await geocodeVWorldJsonp(json.fallbackKey, data.region, data.lotAddress);
            if (geo) {
              targetLat = geo.lat;
              targetLng = geo.lng;
            }
          }
          if (targetLat && targetLng) {
            list = await fetchNearbyParcelsJsonp(json.fallbackKey, targetLat, targetLng, needWide);
          }
        }

        // 서버에서 용도지역을 못 받아온 경우 브라우저 JSONP로 실제 용도지역 보완
        if (
          (!vworld?.landUseZones || vworld.landUseZones.length === 0) &&
          json.fallbackKey &&
          targetLat &&
          targetLng
        ) {
          const pointRes = await fetchParcelAtPointJsonp(
            json.fallbackKey,
            targetLat,
            targetLng,
            targetLat,
            targetLng
          ).catch(() => null);
          if (!cancelled && pointRes?.landUseZones?.length) {
            setFallbackZones(pointRes.landUseZones);
          }
        }

        if (cancelled) return;
        setNearbyParcels(list);

        if (list.length > 0) {
          if (data.isRecommendedAutoAssemble) {
            const bundles = buildRecommendedBundles(list, propertyType);
            if (bundles.length > 0) {
              setSelectedPnus(bundles[0].pnuList);
              setActiveBundleRank(bundles[0].rank);
            }
          } else {
            const sortedByDist = [...list].sort((a, b) => {
              const ca = getPolygonCenter(a.polygonMeters);
              const cb = getPolygonCenter(b.polygonMeters);
              return ca.x * ca.x + ca.y * ca.y - (cb.x * cb.x + cb.y * cb.y);
            });
            setSelectedPnus([sortedByDist[0].pnu]);
            setActiveBundleRank(null);
          }
        }
      } catch {
        if (!cancelled) setNearbyParcels([]);
      } finally {
        if (!cancelled) setIsLoadingNearby(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [vworld?.lat, vworld?.lng, vworld?.landUseZones, data.region, data.lotAddress, propertyType, data.isRecommendedAutoAssemble]);

  const recommendedBundles = useMemo(
    () => buildRecommendedBundles(nearbyParcels, propertyType),
    [nearbyParcels, propertyType]
  );

  const selectedParcelObjects = useMemo(
    () => nearbyParcels.filter((p) => selectedPnus.includes(p.pnu)),
    [nearbyParcels, selectedPnus]
  );

  // 선택된 필지들의 평균 공시지가가 확보되면 사용자가 직접 수정하지 않은 경우 현실 토지비(공시지가×1.35)로 자동 동기화
  useEffect(() => {
    if (isManualLandPrice) return;
    const priced = selectedParcelObjects.filter(
      (p) => typeof p.officialPricePerPyeongManwon === 'number' && p.officialPricePerPyeongManwon > 0
    );
    if (priced.length === 0) return;
    const totalArea = priced.reduce((acc, p) => acc + p.areaSqm, 0);
    const weightedAvg =
      totalArea > 0
        ? priced.reduce((acc, p) => acc + (p.officialPricePerPyeongManwon || 0) * p.areaSqm, 0) /
          totalArea
        : priced.reduce((acc, p) => acc + (p.officialPricePerPyeongManwon || 0), 0) /
          priced.length;
    if (weightedAvg > 0) {
      setLandPerPyeong(Math.round(weightedAvg * 1.35));
    }
  }, [selectedParcelObjects, isManualLandPrice]);

  // 선택된 다필지가 모두 실제로 경계가 맞닿은 단일 연접 덩어리인지 검사
  const isSelectionConnected = useMemo(
    () => areParcelsConnected(selectedParcelObjects.map((p) => p.polygonMeters)),
    [selectedParcelObjects]
  );

  // 선택된 필지들이 있으면 합산 면적·폴리곤 사용, 없으면 기본 브이월드 폴리곤 사용
  const buildableSelectedParcels = useMemo(
    () => selectedParcelObjects.filter((p) => p.isDevelopable !== false),
    [selectedParcelObjects]
  );

  const isAllNonBuildableSelection =
    selectedParcelObjects.length > 0 && buildableSelectedParcels.length === 0;

  const [svgZoom, setSvgZoom] = useState<number>(1);
  const [nonBuildableNotice, setNonBuildableNotice] = useState<string | null>(null);

  const effectivePolygons = useMemo(() => {
    if (buildableSelectedParcels.length > 0) {
      return buildableSelectedParcels.map((p) => p.polygonMeters);
    }
    if (selectedParcelObjects.length > 0) {
      return selectedParcelObjects.map((p) => p.polygonMeters);
    }
    return vworld?.parcelPolygonsMeters;
  }, [buildableSelectedParcels, selectedParcelObjects, vworld?.parcelPolygonsMeters]);

  const effectiveAreaSqm = useMemo(() => {
    if (selectedParcelObjects.length > 0) {
      // 도로·하천·구거 등 건축 불가 필지는 건립 면적 합산에서 제외
      return buildableSelectedParcels.reduce((acc, p) => acc + p.areaSqm, 0);
    }
    return vworld?.parcelAreaSqm;
  }, [buildableSelectedParcels, selectedParcelObjects.length, vworld?.parcelAreaSqm]);

  const sim = useMemo(
    () =>
      buildMassingSimulation({
        propertyType,
        regionName: data.region,
        landUseZones:
          vworld?.landUseZones && vworld.landUseZones.length > 0
            ? vworld.landUseZones
            : fallbackZones,
        realPolygon: vworld?.parcelPolygonMeters,
        realPolygons: effectivePolygons,
        realAreaSqm: effectiveAreaSqm,
        customAreaPyeong: customPyeong,
        donationRatePercent: donationRate,
        parkingParamOverride: parkingParam,
      }),
    [propertyType, data.region, vworld, fallbackZones, effectivePolygons, effectiveAreaSqm, customPyeong, donationRate, parkingParam]
  );

  const feasibility = useMemo(
    () =>
      calculateProjectFeasibility(sim, {
        landPricePerPyeongManwon: landPerPyeong,
        salePricePerFloorPyeongManwon: salePerPyeong,
        buildCostPerFloorPyeongManwon: buildCostPerPyeong,
        propertyType,
        loanProgram: activeProgram,
        ltvPercent,
        annualRatePercent,
        loanMonths,
      }),
    [
      sim,
      landPerPyeong,
      salePerPyeong,
      buildCostPerPyeong,
      propertyType,
      activeProgram,
      ltvPercent,
      annualRatePercent,
      loanMonths,
    ]
  );

  const isAptOrLandResidual =
    propertyType === 'apt_large' || propertyType === 'apt_small' || propertyType === 'land';
  const residualLandBench = useMemo(() => {
    if (!isAptOrLandResidual) return null;
    const est84Manwon = Math.round(salePerPyeong * 34);
    return calculateMaxLandPrice(data.region, {
      targetPrice84Manwon: est84Manwon,
      farPercent: sim.zoningRule.farLimitPercent || 200,
      askingLandPricePerPyeong: landPerPyeong || 350,
      donationRatePercent: donationRate,
      projectYears: 2.5,
    });
  }, [isAptOrLandResidual, data.region, salePerPyeong, sim.zoningRule.farLimitPercent, landPerPyeong, donationRate]);

  // 지적상 도로(지목 '도') 접도 여부 4중 오탐 가드 검사
  const roadAccessCheck = useMemo(() => {
    const hasLotPrecision =
      data.precisionLevel === 'lot' || Boolean(data.lotAddress?.trim());
    if (!hasLotPrecision || isLoadingNearby || nearbyParcels.length < 2) {
      return null;
    }
    const selectedObjects = nearbyParcels.filter((p) => selectedPnus.includes(p.pnu));
    if (selectedObjects.length === 0) return null;
    const roadParcels = nearbyParcels.filter((p) => p.ineligibleReason === '도로');
    if (roadParcels.length === 0) {
      return {
        status: 'unknown' as const,
        label: '지목상 도로 미검출 · 토지이음 확인 권장',
      };
    }
    const hasAdjacentRoad = selectedObjects.some((sel) =>
      roadParcels.some((rd) => arePolygonsAdjacent(sel.polygonMeters, rd.polygonMeters, 2.5))
    );
    return hasAdjacentRoad
      ? { status: 'connected' as const, label: '지적상 도로(도) 접도 확인' }
      : {
          status: 'warning' as const,
          label: '지적상 도로(도) 미접 · 현황도로/접도 확인 필요',
        };
  }, [data.precisionLevel, data.lotAddress, isLoadingNearby, nearbyParcels, selectedPnus]);

  const handleToggleParcel = (pnu: string) => {
    const target = nearbyParcels.find((p) => p.pnu === pnu);
    if (target && target.isDevelopable === false && !selectedPnus.includes(pnu)) {
      setNonBuildableNotice(
        `${target.jibun} 필지는 도로·하천·구거 등 건축 불가 지목이므로 합필할 수 없습니다.`
      );
      return;
    }
    setNonBuildableNotice(null);
    setActiveBundleRank(null);
    setSelectedPnus((prev) => {
      if (prev.includes(pnu)) {
        if (prev.length <= 1) return prev; // 최소 1필지는 유지
        return prev.filter((id) => id !== pnu);
      }
      return [...prev, pnu];
    });
  };

  // SVG viewBox 계산 (주변 필지 전체가 보일 수 있도록 적정 범위 산출)
  const svgMeta = useMemo(() => {
    const allPts =
      nearbyParcels.length > 0
        ? nearbyParcels.flatMap((p) => p.polygonMeters)
        : sim.polygon;

    const xs = allPts.map((p) => p.x);
    const ys = allPts.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const width = Math.max(20, maxX - minX);
    const height = Math.max(20, maxY - minY);
    const pad = Math.max(width, height) * 0.08;

    const polyStrings = sim.polygons.map((poly) =>
      poly.map((p) => `${p.x},${-p.y}`).join(' ')
    );

    const simXs = sim.polygon.map((p) => p.x);
    const simYs = sim.polygon.map((p) => p.y);
    const simW = Math.round(Math.max(...simXs) - Math.min(...simXs));
    const simH = Math.round(Math.max(...simYs) - Math.min(...simYs));
    return {
      viewBox: `${minX - pad} ${-maxY - pad} ${width + pad * 2} ${height + pad * 2}`,
      polyStrings,
      widthMeters: simW,
      heightMeters: simH,
      fontScale: Math.max(1.6, Math.min(7, Math.max(width, height) * 0.026)),
    };
  }, [nearbyParcels, sim.polygon, sim.polygons]);

  return (
    <section className="rounded-2xl border border-cyan-200 bg-white p-4 sm:p-5 shadow-lg space-y-4">
      {/* 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700">
            <Building2 className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
              땅 합치기 · 건물 자동 배치도
            </h3>
            <p className="text-[11px] text-slate-500">
              회색 옆 땅을 눌러 합쳐보세요! 건물 세대수와 예상 수익이 바로 바뀝니다
            </p>
          </div>
        </div>

        <span
          className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${
            sim.isRealPolygon
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-amber-200 bg-amber-50 text-amber-800'
          }`}
        >
          {sim.isRealPolygon
            ? `실제 땅 ${selectedParcelObjects.length > 1 ? `${selectedParcelObjects.length}개 합쳐짐` : '1개 선택됨'}`
            : '가상 땅 크기 모드'}
        </span>
      </div>

      {/* 추천 합필 부지 1~3안 선택 (추천 후보지 진입 또는 다필지 조회 시) */}
      {recommendedBundles.length > 0 && (data.isRecommendedAutoAssemble || nearbyParcels.length >= 4) && (
        <div className="rounded-xl border border-emerald-200 bg-slate-50 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-emerald-700">
              추천 땅 묶음 1~3안 (바로 붙어있는 땅만 추천 · 누르면 바로 계산됩니다)
            </span>
            <span className="text-[11px] text-slate-500">
              목표 면적 {getAutoAssembleTargetPyeong(propertyType).toLocaleString('ko-KR')}평 기준
            </span>
          </div>
          <div className="space-y-1.5">
            {recommendedBundles.map((bundle) => {
              const isActive = activeBundleRank === bundle.rank;
              return (
                <button
                  key={bundle.rank}
                  type="button"
                  onClick={() => {
                    setSelectedPnus(bundle.pnuList);
                    setActiveBundleRank(bundle.rank);
                  }}
                  className={`w-full flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                    isActive
                      ? 'border-emerald-400 bg-emerald-50 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`rounded-lg px-2 py-0.5 text-xs font-extrabold ${
                        isActive
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      추천 {bundle.rank}
                    </span>
                    <span className="text-xs font-extrabold text-slate-900 tabular-nums">
                      {bundle.pnuList.length}필지 · {bundle.totalPyeong.toLocaleString('ko-KR')}평
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-700 shrink-0">
                      #{bundle.keyword}
                    </span>
                    <span className="text-xs text-slate-600 truncate sm:whitespace-normal">
                      {bundle.summary}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 수동 터치 합필 시 떨어진(비연접) 필지가 포함된 경우 경고 */}
      {selectedParcelObjects.length > 1 && !isSelectionConnected && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
          ⚠️ 서로 떨어져 있는 땅이 섞여 있습니다! 도로나 다른 땅을 건너뛰고는 건물을 같이 지을 수 없으니, 경계가 바로 붙어있는 땅만 선택해 주세요.
        </div>
      )}

      {/* 인터랙티브 주변 필지 터치 합필 SVG 도면 (다크 캔버스 고대비 + 2D/2.5D 매스 토글) */}
      <div className="relative rounded-2xl border border-slate-700 bg-[#0B1220] p-3 overflow-hidden space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-cyan-300 px-1">
          <span className="inline-flex items-center gap-1 font-bold">
            <Compass className="h-3.5 w-3.5" />
            정북(N) 상단 ·{' '}
            {isLoadingNearby
              ? '주변 필지 불러오는 중...'
              : nearbyParcels.length > 0
              ? `주변 땅 ${nearbyParcels.length}곳 (빨간 점선: 도로·하천이라 못 짓는 땅)`
              : '건물 크기·층수 자동 배치'}
          </span>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-0.5">
              <button
                type="button"
                onClick={() => setMassingViewMode('2d')}
                className={`rounded-md px-2.5 py-1 text-[10px] font-bold transition ${
                  massingViewMode === '2d'
                    ? 'bg-cyan-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                2D 평면·땅 합치기
              </button>
              <button
                type="button"
                onClick={() => setMassingViewMode('3d')}
                className={`rounded-md px-2.5 py-1 text-[10px] font-bold transition ${
                  massingViewMode === '3d'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                3D 일조·스카이라인
              </button>
            </div>
            <span className="tabular-nums text-slate-300">
              선택 부지 약 {svgMeta.widthMeters}m × {svgMeta.heightMeters}m
            </span>
          </div>
        </div>

        {massingViewMode === '3d' ? (
          <div className="rounded-2xl border border-slate-700 bg-slate-900 p-2.5">
            <WebGLMassingViewer
              sim={sim}
              propertyType={propertyType}
              theme="dark"
            />
          </div>
        ) : (
          <div className="relative w-full h-72 sm:h-80 flex items-center justify-center overflow-hidden rounded-xl">
            <div className="absolute top-2 right-2 z-10 flex items-center gap-1 rounded-lg bg-slate-800/85 border border-slate-600/80 px-1.5 py-1 text-[10px] font-bold text-white shadow">
              <button
                type="button"
                onClick={() => setSvgZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
                className="px-1.5 hover:text-cyan-300"
                title="축소"
              >
                -
              </button>
              <span className="tabular-nums">{Math.round(svgZoom * 100)}%</span>
              <button
                type="button"
                onClick={() => setSvgZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
                className="px-1.5 hover:text-cyan-300"
                title="확대"
              >
                +
              </button>
              {svgZoom !== 1 && (
                <button
                  type="button"
                  onClick={() => setSvgZoom(1)}
                  className="px-1 text-cyan-300 hover:underline"
                >
                  초기화
                </button>
              )}
            </div>
          <svg
            viewBox={svgMeta.viewBox}
            style={{ transform: `scale(${svgZoom})`, transition: 'transform 0.15s ease-out' }}
            className="w-full h-full select-none"
            role="img"
            aria-label="주변 필지 터치 합필 및 가설계 배치도"
          >
            {/* 1) 주변 모든 필지 렌더링 (터치로 선택/해제) */}
            {nearbyParcels.length > 0
              ? nearbyParcels.map((parcel) => {
                  const isSelected = selectedPnus.includes(parcel.pnu);
                  const isIneligible = parcel.isDevelopable === false;
                  const pts = parcel.polygonMeters.map((p) => `${p.x},${-p.y}`).join(' ');
                  const center = getPolygonCenter(parcel.polygonMeters);
                  const shortJibun = parcel.jibun.replace(/\s*(대|전|답|임|잡|창|공|도|천|구|제|학|철|수|유|묘|사|종).*$/, '');

                  return (
                    <g
                      key={parcel.pnu}
                      onClick={() => handleToggleParcel(parcel.pnu)}
                      className="cursor-pointer group"
                    >
                      <polygon
                        points={pts}
                        fill={
                          isSelected
                            ? 'rgba(16, 185, 129, 0.25)'
                            : isIneligible
                            ? 'rgba(244, 63, 94, 0.12)'
                            : 'rgba(51, 65, 85, 0.35)'
                        }
                        stroke={
                          isSelected
                            ? '#10B981'
                            : isIneligible
                            ? '#FB7185'
                            : '#64748B'
                        }
                        strokeDasharray={isIneligible && !isSelected ? `${svgMeta.fontScale * 0.6} ${svgMeta.fontScale * 0.4}` : undefined}
                        strokeWidth={
                          isSelected
                            ? svgMeta.fontScale * 0.42
                            : svgMeta.fontScale * 0.2
                        }
                        strokeLinejoin="round"
                        className="transition-colors group-hover:fill-sky-500/30"
                      />
                      <text
                        x={center.x}
                        y={-center.y}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill={
                          isSelected
                            ? '#A7F3D0'
                            : isIneligible
                            ? '#FDA4AF'
                            : '#94A3B8'
                        }
                        fontSize={svgMeta.fontScale * 0.78}
                        fontWeight={isSelected ? '800' : '600'}
                        pointerEvents="none"
                      >
                        {isIneligible && parcel.ineligibleReason
                          ? `${shortJibun}(${parcel.ineligibleReason.slice(0, 2)})`
                          : shortJibun}
                      </text>
                    </g>
                  );
                })
              : svgMeta.polyStrings.map((pts, idx) => (
                  <polygon
                    key={idx}
                    points={pts}
                    fill="rgba(16, 185, 129, 0.15)"
                    stroke="#10B981"
                    strokeWidth={svgMeta.fontScale * 0.45}
                    strokeLinejoin="round"
                  />
                ))}

            {/* 2) 선택된 합필 부지 위에 자동 배치된 건물 주동 (2D 평면배치) */}
            {sim.buildings.map((b) => {
              const svgY = -(b.y + b.height);
              return (
                <g key={b.id} pointerEvents="none">
                  <rect
                    x={b.x + svgMeta.fontScale * 0.3}
                    y={svgY + svgMeta.fontScale * 0.3}
                    width={b.width}
                    height={b.height}
                    rx={svgMeta.fontScale * 0.25}
                    fill="rgba(15, 23, 42, 0.8)"
                  />
                  <rect
                    x={b.x}
                    y={svgY}
                    width={b.width}
                    height={b.height}
                    rx={svgMeta.fontScale * 0.25}
                    fill="#0284C7"
                    stroke="#7DD3FC"
                    strokeWidth={svgMeta.fontScale * 0.22}
                  />
                  <text
                    x={b.x + b.width / 2}
                    y={svgY + b.height / 2}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#FFFFFF"
                    fontSize={svgMeta.fontScale * 0.72}
                    fontWeight="700"
                  >
                    {b.label} ({b.floors}F)
                  </text>
                </g>
              );
            })}
          </svg>
          </div>
        )}

        {/* 선택된 합필 필지 주소 목록 & 복사 (다크 캔버스 고대비 스타일) */}
        {selectedParcelObjects.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-300">
                <MousePointerClick className="h-3.5 w-3.5" />
                {data.isRecommendedAutoAssemble
                  ? `추천 땅 묶음 (${selectedParcelObjects.length}개 · 총 ${sim.grossLandPyeong.toLocaleString('ko-KR')}평):`
                  : `내가 고른 땅 (${selectedParcelObjects.length}개 · 총 ${sim.grossLandPyeong.toLocaleString('ko-KR')}평):`}
              </span>
              <button
                type="button"
                onClick={() => {
                  const fullAddressList = `${data.region} ${selectedParcelObjects
                    .map((p) => p.jibun)
                    .join(', ')}`;
                  navigator.clipboard?.writeText(fullAddressList);
                  setCopiedJibun(true);
                  window.setTimeout(() => setCopiedJibun(false), 2500);
                }}
                className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                  copiedJibun
                    ? 'border-emerald-400 bg-emerald-600 text-white'
                    : 'border-cyan-500/40 bg-cyan-950/60 text-cyan-200 hover:bg-cyan-900/80'
                }`}
              >
                {copiedJibun ? '✓ 복사됨! (클립보드 저장)' : '고른 땅 주소 한 번에 복사'}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {selectedParcelObjects.map((p) => (
                <button
                  key={p.pnu}
                  type="button"
                  onClick={() => handleToggleParcel(p.pnu)}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-950/60 px-2 py-1 text-[11px] font-bold text-emerald-200 hover:bg-rose-950/60"
                >
                  <span>
                    {p.jibun} ({Math.round(p.areaSqm / 3.3058)}평)
                  </span>
                  {selectedParcelObjects.length > 1 && <X className="h-3 w-3" />}
                </button>
              ))}
              {selectedParcelObjects.length > 1 && (
                <button
                  type="button"
                  onClick={() => setSelectedPnus([selectedParcelObjects[0].pnu])}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-600 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" />
                  처음 1개 땅으로 되돌리기
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 조건 조절 (기부채납 & 실측/가상 면적) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
          <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <Layers className="h-3.5 w-3.5 text-cyan-600" />
            나라에 내놓는 땅 비율 (도로·공원용)
          </span>
          <div className="flex gap-1">
            {[0, 10, 15, 20, 25].map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => setDonationRate(rate)}
                className={`flex-1 min-h-[44px] rounded-lg border text-xs font-bold tabular-nums ${
                  donationRate === rate
                    ? 'border-cyan-600 bg-cyan-600 text-white font-extrabold'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                {rate}%
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-slate-800">
            <span className="flex items-center gap-1.5">
              <Ruler className="h-3.5 w-3.5 text-emerald-600" />
              {sim.isRealPolygon ? '합친 전체 땅 넓이' : '시뮬레이션 땅 넓이 (평)'}
            </span>
            <span className="text-emerald-700 tabular-nums">
              {sim.grossLandPyeong.toLocaleString('ko-KR')}평 ({sim.grossLandSqm.toLocaleString('ko-KR')}㎡)
            </span>
          </div>
          {!sim.isRealPolygon ? (
            <input
              type="range"
              min={propertyType === 'villa' || propertyType === 'house' ? 50 : 500}
              max={propertyType === 'villa' || propertyType === 'house' ? 1000 : 30000}
              step={propertyType === 'villa' || propertyType === 'house' ? 10 : 200}
              value={customPyeong}
              onChange={(e) => setCustomPyeong(Number(e.target.value))}
              className="w-full h-2 rounded-lg bg-slate-100 cursor-pointer accent-emerald-500"
            />
          ) : (
            <p className="text-[11px] text-slate-500">
              도로·공원 {donationRate}% 빼고 실제 건물 지을 수 있는 땅: {sim.usableLandPyeong.toLocaleString('ko-KR')}평
            </p>
          )}
        </div>
      </div>

      {/* 법정·지자체 조례·교통영향평가 자동 주차 산정 & 변수 조절 */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <span className="block text-xs font-bold text-slate-800">
              {sim.estimatedHouseholds > 0
                ? '주차 자동 산정 (법정 × 지자체 조례 · 교통영향평가 · 평형구성)'
                : '주차 자동 산정 (법정 × 지자체 조례 · 교통영향평가)'}
            </span>
            <span className="block text-[11px] text-amber-700/90 font-medium">
              {isManualParking
                ? '수동 변수 적용 중 (자동 심의 계산으로 돌아가려면 "자동심의" 클릭)'
                : `자동 산정: ${autoParkingSpec.formulaLabel} = ${autoParkingSpec.value}${
                    sim.estimatedHouseholds > 0 ? '대/세대' : '㎡/대'
                  }`}
            </span>
          </div>

          {sim.estimatedHouseholds > 0 && (
            <div className="flex items-center gap-1">
              {[
                { id: 'small_heavy' as const, label: '59㎡ 위주' },
                { id: 'balanced' as const, label: '84㎡ 혼합' },
                { id: 'large_heavy' as const, label: '중대형 위주' },
              ].map((mix) => (
                <button
                  key={mix.id}
                  type="button"
                  onClick={() => {
                    setUnitMix(mix.id);
                    setIsManualParking(false);
                    setParkingParam(
                      calculateAutoParkingSpec(data.region, propertyType, mix.id).value
                    );
                  }}
                  className={`min-h-[44px] rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                    unitMix === mix.id && !isManualParking
                      ? 'border-cyan-600 bg-cyan-50 text-cyan-800'
                      : 'border-slate-200 bg-white text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {mix.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80">
          <div className="flex flex-wrap items-center gap-1.5">
            {(sim.estimatedHouseholds > 0
              ? [
                  { label: `자동심의 (${autoParkingSpec.value}대)`, val: autoParkingSpec.value, manual: false },
                  { label: '1.0대(법정최소)', val: 1.0, manual: true },
                  { label: '1.2대', val: 1.2, manual: true },
                  { label: '1.4대', val: 1.4, manual: true },
                ]
              : propertyType === 'factory_warehouse'
              ? [
                  { label: `자동심의 (${autoParkingSpec.value}㎡)`, val: autoParkingSpec.value, manual: false },
                  { label: '350㎡(공장)', val: 350, manual: true },
                  { label: '400㎡(창고)', val: 400, manual: true },
                ]
              : propertyType === 'data_center'
              ? [
                  { label: `자동심의 (${autoParkingSpec.value}㎡)`, val: autoParkingSpec.value, manual: false },
                  { label: '150㎡(법정)', val: 150, manual: true },
                  { label: '200㎡(완화)', val: 200, manual: true },
                  { label: '300㎡(특례)', val: 300, manual: true },
                ]
              : [
                  { label: `자동심의 (${autoParkingSpec.value}㎡)`, val: autoParkingSpec.value, manual: false },
                  { label: '134㎡(법정)', val: 134, manual: true },
                  { label: '150㎡', val: 150, manual: true },
                ]
            ).map((preset, pIdx) => (
              <button
                key={`${preset.label}-${pIdx}`}
                type="button"
                onClick={() => {
                  setIsManualParking(preset.manual);
                  setParkingParam(preset.val);
                }}
                className={`min-h-[44px] rounded-lg border px-2.5 py-1 text-[11px] font-bold tabular-nums transition ${
                  Math.abs(parkingParam - preset.val) < 0.01 &&
                  isManualParking === preset.manual
                    ? 'border-amber-600 bg-amber-600 text-white font-extrabold'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-500'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <input
              type="text"
              inputMode="decimal"
              aria-label="주차 기준 직접 입력"
              value={parkingParam === 0 ? '' : String(parkingParam)}
              onChange={(e) => {
                const cleaned = e.target.value.replace(/[^0-9.]/g, '');
                const num = Number(cleaned);
                setIsManualParking(true);
                setParkingParam(Number.isFinite(num) ? num : 0);
              }}
              className="w-16 min-h-[34px] rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-900 text-right tabular-nums"
            />
            <span className="text-[11px] font-semibold text-slate-500">
              {sim.estimatedHouseholds > 0 ? '대/세대' : '㎡/대'}
            </span>
          </div>
        </div>
      </div>

      {/* 가설계 산출 결과 4대 핵심 지표 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <span className="block text-[11px] text-slate-500">적용 용도지역</span>
          <span className="text-sm font-extrabold text-cyan-700 block mt-0.5">
            {sim.zoningRule.zoneName}
          </span>
          <span className="text-[10px] text-slate-500">
            건폐 {sim.zoningRule.coverageLimitPercent}% · 용적 {sim.zoningRule.farLimitPercent}%
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <span className="block text-[11px] text-slate-500">
            {isAllNonBuildableSelection
              ? '건축 가능 여부'
              : sim.estimatedHouseholds > 0
              ? '예상 건립 세대수'
              : '예상 배치 주동'}
          </span>
          <span
            className={`text-lg font-extrabold block mt-0.5 ${
              isAllNonBuildableSelection ? 'text-rose-600' : 'text-emerald-600'
            }`}
          >
            {isAllNonBuildableSelection
              ? '0세대 (건축 불가)'
              : sim.estimatedHouseholds > 0
              ? `약 ${sim.estimatedHouseholds.toLocaleString('ko-KR')}세대`
              : `${sim.buildings.length}개동`}
          </span>
          <span className="text-[10px] text-slate-500">
            {isAllNonBuildableSelection
              ? '도로·하천·구거 등 비개발 지목'
              : `최고 약 ${sim.estimatedFloors}층 규모`}
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <span className="block text-[11px] text-slate-500">지상 최대 연면적</span>
          <span className="text-lg font-extrabold text-slate-900 block mt-0.5">
            {isAllNonBuildableSelection
              ? '0평'
              : `${sim.maxTotalFloorAreaPyeong.toLocaleString('ko-KR')}평`}
          </span>
          <span className="text-[10px] text-slate-500">
            {isAllNonBuildableSelection
              ? '건축면적 0평'
              : `건축면적 ${Math.round(sim.maxBuildingAreaSqm / 3.3058).toLocaleString('ko-KR')}평`}
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <span className="block text-[11px] text-slate-500">법정 최소 주차</span>
          <span className="text-lg font-extrabold text-amber-700 block mt-0.5">
            {isAllNonBuildableSelection
              ? '0대'
              : `${sim.requiredParkingSpaces.toLocaleString('ko-KR')}대`}
          </span>
          <span className="text-[10px] text-slate-500">
            {isAllNonBuildableSelection
              ? '건축 불가 필지 제외'
              : sim.estimatedHouseholds > 0
              ? `세대당 ${parkingParam || getDefaultParkingParamByType(propertyType)}대 기준`
              : `${parkingParam || getDefaultParkingParamByType(propertyType)}㎡당 1대 기준`}
          </span>
        </div>
      </div>

      {nonBuildableNotice && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
          ⚠️ {nonBuildableNotice}
        </div>
      )}

      {isAllNonBuildableSelection && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
          🚫 현재 선택된 필지가 도로·하천·구거 등 건축 불가 지목이므로 세대수 및 개발 사업성을 산정할 수 없습니다. 주변 대지 필지를 선택해 주세요.
        </div>
      )}

      {/* 가설계 연동 예상 사업수지(수익성) 자동 계산기 */}
      <div className="rounded-2xl border border-amber-200 bg-slate-50 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-extrabold text-amber-700 flex items-center gap-1.5 break-keep">
            <Calculator className="h-4 w-4 shrink-0" />
            <span>가설계 연동 예상 사업수지 (매출 · 원가 · 순이익)</span>
          </h4>
          <div className="flex flex-wrap items-center gap-1.5">
            {roadAccessCheck && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                  roadAccessCheck.status === 'connected'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : roadAccessCheck.status === 'warning'
                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                {roadAccessCheck.label}
              </span>
            )}
            {residualLandBench && (
              <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
                {propertyType === 'land' ? '공동주택 가정 ' : ''}적정 땅값 상한 평당{' '}
                {residualLandBench.maxLandPricePerPyeong.toLocaleString('ko-KR')}만
              </span>
            )}
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                feasibility.verdict === '우수'
                  ? 'bg-emerald-600 text-white'
                  : feasibility.verdict === '적정'
                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                  : 'bg-rose-600 text-white'
              }`}
            >
              사업성 {feasibility.verdict} (이익률 {feasibility.profitMarginPercent}% · 본전 분양률 {feasibility.bepSaleRatePercent}%)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="space-y-1">
            <label className="block font-bold text-slate-600">
              원토지 매입가 (평당 만원)
            </label>
            <input
              type="text"
              inputMode="numeric"
              placeholder="예: 350"
              value={landPerPyeong === 0 ? '' : String(landPerPyeong)}
              onChange={(e) => {
                const digits = e.target.value.replace(/[^0-9]/g, '');
                setIsManualLandPrice(true);
                setLandPerPyeong(digits ? Number(digits) : 0);
              }}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-bold text-slate-900 tabular-nums"
            />
          </div>
          <div className="space-y-1">
            <label className="block font-bold text-slate-600">
              예상 분양/매각가 (평당 만원)
            </label>
            <input
              type="text"
              inputMode="numeric"
              placeholder="예: 1500"
              value={salePerPyeong === 0 ? '' : String(salePerPyeong)}
              onChange={(e) => {
                const digits = e.target.value.replace(/[^0-9]/g, '');
                setSalePerPyeong(digits ? Number(digits) : 0);
              }}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-bold text-slate-900 tabular-nums"
            />
          </div>
          <div className="space-y-1">
            <label className="block font-bold text-slate-600">
              표준 건축비 (평당 만원)
            </label>
            <input
              type="text"
              inputMode="numeric"
              placeholder="예: 750"
              value={buildCostPerPyeong === 0 ? '' : String(buildCostPerPyeong)}
              onChange={(e) => {
                const digits = e.target.value.replace(/[^0-9]/g, '');
                setBuildCostPerPyeong(digits ? Number(digits) : 0);
              }}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-bold text-slate-900 tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200 tabular-nums">
          <div>
            <span className="block text-[10px] text-slate-500">예상 총 매출</span>
            <span className="text-sm font-extrabold text-sky-700">
              {feasibility.totalRevenueEok.toLocaleString('ko-KR')}억 원
            </span>
          </div>
          <div>
            <span className="block text-[10px] text-slate-500">토지 + 건축비</span>
            <span className="text-sm font-bold text-slate-800">
              {Number(
                (feasibility.landCostEok + feasibility.constructionCostEok).toFixed(1)
              ).toLocaleString('ko-KR')}억 원
            </span>
          </div>
          <div>
            <span className="block text-[10px] text-slate-500">간접비(10% 가정)</span>
            <span className="text-sm font-bold text-slate-600">
              {Number(
                ((feasibility.landCostEok + feasibility.constructionCostEok) * 0.1).toFixed(1)
              ).toLocaleString('ko-KR')}억 원
            </span>
          </div>
          <div>
            <span className="block text-[10px] text-slate-500">금융 전 사업이익</span>
            <span
              className={`text-base font-black ${
                feasibility.totalRevenueEok -
                  (feasibility.landCostEok + feasibility.constructionCostEok) * 1.1 >=
                0
                  ? 'text-emerald-600'
                  : 'text-rose-600'
              }`}
            >
              {(() => {
                const preFin = Number(
                  (
                    feasibility.totalRevenueEok -
                    (feasibility.landCostEok + feasibility.constructionCostEok) * 1.1
                  ).toFixed(1)
                );
                return `${preFin >= 0 ? '+' : ''}${preFin.toLocaleString('ko-KR')}억 원`;
              })()}
            </span>
          </div>
        </div>

        {/* 내 예산 · 예상 대출 · 유형별 실전 대출 프로그램 & 금리 이자 계산 (feasibilityEngine 단일화) */}
        {(() => {
          const totalDirectCostEok = Number(
            (feasibility.landCostEok + feasibility.constructionCostEok).toFixed(1)
          );
          const expectedLoanEok = Number(
            ((totalDirectCostEok * ltvPercent) / 100).toFixed(1)
          );
          const totalAvailableEok = Number((myBudgetEok + expectedLoanEok).toFixed(1));
          const requiredEquityEok = Number(
            Math.max(0, feasibility.totalCostEok - expectedLoanEok).toFixed(1)
          );
          const fundingGapEok = Number((myBudgetEok - requiredEquityEok).toFixed(1));
          const effectiveLoanEok = expectedLoanEok * activeProgram.avgUtilizationRatio;
          const annualInterestEok = Number(
            (effectiveLoanEok * (annualRatePercent / 100)).toFixed(1)
          );
          const totalInterestEok = Number(
            (effectiveLoanEok * (annualRatePercent / 100) * (loanMonths / 12)).toFixed(1)
          );
          const originationFeeEok = Number(
            (expectedLoanEok * (activeProgram.originationFeePercent / 100)).toFixed(1)
          );
          const monthlyInterestManwon = Math.round(
            (effectiveLoanEok * 10000 * (annualRatePercent / 100)) / 12
          );
          const loanPhase =
            activeProgram.loanPhase ?? (loanMonths >= 60 ? 'long_term_hold' : 'development_pf');
          const isLongTermHold = loanPhase === 'long_term_hold';
          const effectiveYears = isLongTermHold ? Math.min(loanMonths / 12, 2) : loanMonths / 12;
          const profitInterestDeductionEok = Number(
            (feasibility.financeCostEok - originationFeeEok).toFixed(1)
          );
          void profitInterestDeductionEok;
          const stressExtraInterestEok = Number(
            (effectiveLoanEok * 0.01 * effectiveYears).toFixed(1)
          );
          const isCustomRateModified =
            Math.abs(annualRatePercent - rateEstimate.estimatedRatePercent) > 0.01;
          const financeAdjustedProfitEok = feasibility.netProfitEok;
          const equityBaseEok = Math.max(myBudgetEok, requiredEquityEok);
          const roePercent =
            equityBaseEok > 0
              ? Math.round((financeAdjustedProfitEok / equityBaseEok) * 100)
              : 0;
          const isNonResidentialPf =
            !isLongTermHold &&
            (propertyType === 'commercial' ||
              propertyType === 'officetel' ||
              propertyType === 'factory_warehouse' ||
              propertyType === 'data_center' ||
              propertyType === 'land');
          const equityRatioPercent =
            feasibility.totalCostEok > 0
              ? Number(((myBudgetEok / feasibility.totalCostEok) * 100).toFixed(1))
              : 0;
          const hasPfEquityRisk = isNonResidentialPf && equityRatioPercent < 20;
          const activeDurationLabel =
            activeProgram.durationOptionsMonths.find((d) => d.months === loanMonths)?.label ??
            (loanMonths >= 12 && loanMonths % 12 === 0
              ? `${loanMonths / 12}년`
              : `${loanMonths}개월`);

          return (
            <div className="mt-2 rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-900">
                  내 예산 · 유형별 대출 프로그램 · 예상 금리 계산
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {hasPfEquityRisk && (
                    <span className="rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-700">
                      자기자본 {equityRatioPercent}% (&lt;20% · 2027 비주거 PF 규제 위험)
                    </span>
                  )}
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                      fundingGapEok >= 0
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-rose-200 bg-rose-50 text-rose-700'
                    }`}
                  >
                    {fundingGapEok >= 0
                      ? `자금 여유 +${fundingGapEok.toLocaleString('ko-KR')}억`
                      : `자금 부족 ${Math.abs(fundingGapEok).toLocaleString('ko-KR')}억`}
                  </span>
                </div>
              </div>

              {/* 부동산 유형별 실전 대출 프로그램 선택 */}
              <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-[11px] font-bold text-slate-700">
                    유형 맞춤 대출 프로그램 선택
                  </span>
                  <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                    {activeProgram.badge}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {loanPrograms.map((prog) => (
                    <button
                      key={prog.id}
                      type="button"
                      onClick={() => handleSelectLoanProgram(prog.id)}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                        activeProgram.id === prog.id
                          ? 'border-emerald-500 bg-emerald-600 text-white shadow-sm'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {prog.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {activeProgram.description}
                  {activeProgram.avgUtilizationRatio < 1 &&
                    ` · 평균 인출률 ${Math.round(activeProgram.avgUtilizationRatio * 100)}% 반영`}
                  {activeProgram.originationFeePercent > 0 &&
                    ` · 취급수수료 약 ${activeProgram.originationFeePercent}% (${originationFeeEok.toLocaleString('ko-KR')}억)`}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="space-y-1">
                  <label className="block font-bold text-slate-600">
                    내 보유 예산 (억 원)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={myBudgetEok === 0 ? '' : myBudgetEok}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setMyBudgetEok(Number.isFinite(val) && val >= 0 ? val : 0);
                    }}
                    className="w-full min-h-[38px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-bold text-slate-900 tabular-nums"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block font-bold text-slate-600">
                    땅·건물값 대비 대출 비율 ({ltvPercent}%)
                  </label>
                  <div className="grid grid-cols-5 gap-1">
                    {[50, 60, 65, 70, 80].map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setLtvPercent(v)}
                        className={`min-h-[44px] rounded-xl border text-xs font-bold transition ${
                          ltvPercent === v
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        {v}%
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block font-bold text-slate-600">
                    금리 방식 &amp; 예상 연 이자율 (%)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <div className="grid grid-cols-2 gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setRateType('fixed');
                          setAnnualRatePercent(
                            estimateLoanRate(activeProgram, 'fixed', data.scores.totalScore, {
                              region: data.region,
                              propertyPriceManwon: target84Estimate,
                            }).estimatedRatePercent
                          );
                        }}
                        className={`min-h-[44px] rounded-xl border px-2 text-[11px] font-bold ${
                          rateType === 'fixed'
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        고정금리
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRateType('variable');
                          setAnnualRatePercent(
                            estimateLoanRate(activeProgram, 'variable', data.scores.totalScore, {
                              region: data.region,
                              propertyPriceManwon: target84Estimate,
                            }).estimatedRatePercent
                          );
                        }}
                        className={`min-h-[44px] rounded-xl border px-2 text-[11px] font-bold ${
                          rateType === 'variable'
                            ? 'border-amber-600 bg-amber-600 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        변동금리
                      </button>
                    </div>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      step={0.1}
                      placeholder="예: 5.5"
                      value={annualRatePercent === 0 ? '' : annualRatePercent}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setAnnualRatePercent(Number.isFinite(val) && val >= 0 ? val : 0);
                      }}
                      className="w-full min-h-[38px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm font-bold text-slate-900 tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-1.5 text-slate-500">
                  <span>
                    {isCustomRateModified
                      ? `직접 입력 금리 적용 중 (자동 예상: ${rateEstimate.estimatedRatePercent}%)`
                      : rateEstimate.breakdownNote}
                  </span>
                  {isCustomRateModified && (
                    <button
                      type="button"
                      onClick={() => setAnnualRatePercent(rateEstimate.estimatedRatePercent)}
                      className="rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
                    >
                      자동 금리 복원
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-slate-600 font-semibold">대출 기간:</span>
                  {activeProgram.durationOptionsMonths.map((opt) => (
                    <button
                      key={opt.months}
                      type="button"
                      onClick={() => setLoanMonths(opt.months)}
                      className={`rounded-lg border px-2.5 py-1 font-bold ${
                        loanMonths === opt.months
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200 tabular-nums text-xs">
                <div>
                  <span className="block text-[10px] text-slate-500">예상 대출 가능액</span>
                  <span className="font-extrabold text-slate-900">
                    {expectedLoanEok.toLocaleString('ko-KR')}억 원
                  </span>
                  <span className="block text-[10px] text-slate-400">
                    총 가용 {totalAvailableEok.toLocaleString('ko-KR')}억
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500">
                    {isLongTermHold
                      ? `연간 이자 (${activeDurationLabel} 기준)`
                      : `예상 총 이자 (${activeDurationLabel})`}
                  </span>
                  <span className="font-extrabold text-amber-600">
                    {(isLongTermHold ? annualInterestEok : totalInterestEok).toLocaleString('ko-KR')}억 원
                  </span>
                  <span className="block text-[10px] text-slate-400">
                    월 평균 약 {monthlyInterestManwon.toLocaleString('ko-KR')}만 원
                    {isLongTermHold ? ` · 총 ${totalInterestEok.toLocaleString('ko-KR')}억` : ''}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500">
                    {isLongTermHold ? '초기 1년 이자 반영 순이익' : '금융비용 반영 순이익'}
                  </span>
                  <span
                    className={`font-black ${
                      financeAdjustedProfitEok >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {financeAdjustedProfitEok >= 0 ? '+' : ''}
                    {financeAdjustedProfitEok.toLocaleString('ko-KR')}억 원
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500">내 예산 대비 수익률</span>
                  <span className="font-extrabold text-sky-700">
                    {roePercent.toLocaleString('ko-KR')}%
                  </span>
                </div>
              </div>

              {/* 1줄 PF/DSR 스트레스 신호등 스트립 + 클릭 시 3단계 민감도 표 */}
              {(() => {
                const worstScenario =
                  feasibility.stressScenarios[feasibility.stressScenarios.length - 1];
                const isDanger =
                  feasibility.bepSaleRatePercent > 90 ||
                  (worstScenario && worstScenario.netProfitEok < 0);
                const isCaution =
                  !isDanger &&
                  (feasibility.bepSaleRatePercent > 80 || rateType === 'variable');
                const stripStyle = isDanger
                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                  : isCaution
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800';
                const dotColor = isDanger
                  ? 'bg-rose-500'
                  : isCaution
                  ? 'bg-amber-500'
                  : 'bg-emerald-500';
                const statusWord = isDanger ? '위험' : isCaution ? '주의' : '안전';
                return (
                  <div className={`rounded-xl border overflow-hidden ${stripStyle}`}>
                    <button
                      type="button"
                      onClick={() => setIsStressDetailOpen((v) => !v)}
                      className="w-full min-h-[40px] flex items-center justify-between gap-2 px-3 py-1.5 text-left text-[11px]"
                    >
                      <span className="inline-flex items-center gap-1.5 font-bold truncate">
                        <span className={`h-2 w-2 rounded-full shrink-0 ${dotColor}`} />
                        <span className="truncate">
                          [대출 안전성 {statusWord}] 최소 {feasibility.bepSaleRatePercent}% 팔려야 본전 · 심사금리{' '}
                          {rateEstimate.dsrScreeningRatePercent}%
                          {rateType === 'variable'
                            ? ` (+1%p 시 이자 +${stressExtraInterestEok.toLocaleString('ko-KR')}억)`
                            : ''}
                        </span>
                      </span>
                      <span className="shrink-0 font-extrabold">
                        {isStressDetailOpen ? '접기 ▴' : '금리·분양가 변하면? ▾'}
                      </span>
                    </button>
                    {isStressDetailOpen && (
                      <div className="border-t border-slate-200 bg-white px-3 py-2 grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-[11px] tabular-nums">
                        {feasibility.stressScenarios.map((sc) => (
                          <div
                            key={sc.label}
                            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5"
                          >
                            <span className="block text-[10px] font-bold text-slate-600">
                              {sc.label}
                            </span>
                            <span
                              className={`block font-extrabold ${
                                sc.netProfitEok >= 0 ? 'text-emerald-700' : 'text-rose-600'
                              }`}
                            >
                              {sc.netProfitEok >= 0 ? '+' : ''}
                              {sc.netProfitEok.toLocaleString('ko-KR')}억 ({sc.profitMarginPercent}%)
                            </span>
                            <span className="block text-[10px] text-slate-500">
                              본전 분양률 {sc.bepSaleRatePercent}%
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* 유형 맞춤 공적자금 · 정책금융 바로 연결 */}
              <div className="pt-2.5 border-t border-slate-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                    <Landmark className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>유형 맞춤 공적자금 · 정책금융 바로 연결</span>
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500">
                    공식 신청·자격 조회 사이트 이동
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {getPublicFundsForPropertyType(propertyType).map((fund) => (
                    <a
                      key={fund.id}
                      href={fund.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex flex-col justify-between gap-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-2.5 hover:border-emerald-400 hover:bg-emerald-50 transition"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="rounded-md border border-emerald-200 bg-white px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-700">
                            {fund.agency}
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 group-hover:underline">
                            <span>공식 신청·조회</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </span>
                        </div>
                        <p className="text-xs font-extrabold text-slate-900 leading-snug">
                          {fund.name}
                        </p>
                        <p className="text-[11px] font-bold text-emerald-700">
                          {fund.benefit}
                        </p>
                      </div>
                      <p className="text-[10px] text-slate-500 leading-snug">
                        {fund.targetNote}
                        {fund.phone ? ` · 상담 ${fund.phone}` : ''}
                      </p>
                    </a>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}
      </div>
    </section>
  );
}
