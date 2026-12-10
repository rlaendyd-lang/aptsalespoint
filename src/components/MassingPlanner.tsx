'use client';

import { useEffect, useMemo, useState } from 'react';
import { Building2, Calculator, Compass, Layers, Ruler } from 'lucide-react';
import {
  calculateProjectFeasibility,
  getDefaultBuildCostPerPyeong,
} from '@/lib/feasibilityEngine';
import {
  buildMassingSimulation,
  getDefaultLandPyeongByType,
} from '@/lib/massingEngine';
import { RegionAnalysisResult } from '@/types/analysis';

interface MassingPlannerProps {
  data: RegionAnalysisResult;
}

/**
 * 브이월드 지적도 폴리곤 기반 AI 자동 가설계 도면 & 규모 산출 패널
 */
export default function MassingPlanner({ data }: MassingPlannerProps) {
  const vworld = data.officialData?.vworldLandInfo;
  const propertyType = data.propertyType || 'apt_large';

  const [donationRate, setDonationRate] = useState<number>(
    propertyType === 'apt_large' || propertyType === 'apt_small' ? 15 : 5
  );
  const [customPyeong, setCustomPyeong] = useState<number>(() =>
    getDefaultLandPyeongByType(propertyType)
  );

  // 사업수지 계산기 입력값
  const defaultSalePerPyeong = Math.max(
    600,
    Math.round((data.priceBenchmark?.defaultTargetPrice84 || 45000) / 34)
  );
  const defaultLandPerPyeong =
    data.officialData?.landAvgPerPyeongManwon ||
    (vworld?.officialLandPricePerPyeongManwon
      ? Math.round(vworld.officialLandPricePerPyeongManwon * 2.5)
      : 350);

  const [landPerPyeong, setLandPerPyeong] = useState<number>(defaultLandPerPyeong);
  const [salePerPyeong, setSalePerPyeong] = useState<number>(defaultSalePerPyeong);
  const [buildCostPerPyeong, setBuildCostPerPyeong] = useState<number>(() =>
    getDefaultBuildCostPerPyeong(propertyType)
  );

  // 지역 또는 부동산 유형이 바뀔 때 가설계·사업수지 입력값을 새 기준에 맞춰 자동 리셋
  useEffect(() => {
    setDonationRate(propertyType === 'apt_large' || propertyType === 'apt_small' ? 15 : 5);
    setCustomPyeong(getDefaultLandPyeongByType(propertyType));
    setLandPerPyeong(defaultLandPerPyeong);
    setSalePerPyeong(defaultSalePerPyeong);
    setBuildCostPerPyeong(getDefaultBuildCostPerPyeong(propertyType));
  }, [data.region, propertyType, defaultLandPerPyeong, defaultSalePerPyeong]);

  const sim = useMemo(
    () =>
      buildMassingSimulation({
        propertyType,
        landUseZones: vworld?.landUseZones || [],
        realPolygon: vworld?.parcelPolygonMeters,
        realPolygons: vworld?.parcelPolygonsMeters,
        realAreaSqm: vworld?.parcelAreaSqm,
        customAreaPyeong: customPyeong,
        donationRatePercent: donationRate,
      }),
    [propertyType, vworld, customPyeong, donationRate]
  );

  const feasibility = useMemo(
    () =>
      calculateProjectFeasibility(sim, {
        landPricePerPyeongManwon: landPerPyeong,
        salePricePerFloorPyeongManwon: salePerPyeong,
        buildCostPerFloorPyeongManwon: buildCostPerPyeong,
      }),
    [sim, landPerPyeong, salePerPyeong, buildCostPerPyeong]
  );

  // SVG viewBox 계산 (실제 미터 좌표 기준 여백 포함)
  const svgMeta = useMemo(() => {
    const xs = sim.polygon.map((p) => p.x);
    const ys = sim.polygon.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const width = Math.max(10, maxX - minX);
    const height = Math.max(10, maxY - minY);
    const pad = Math.max(width, height) * 0.14;

    // SVG Y축은 아래가 +이므로 미터 좌표 Y를 반전해 북쪽(N)이 위로 오도록 변환
    const polyStrings = sim.polygons.map((poly) =>
      poly.map((p) => `${p.x},${-p.y}`).join(' ')
    );

    return {
      viewBox: `${minX - pad} ${-maxY - pad} ${width + pad * 2} ${height + pad * 2}`,
      polyStrings,
      widthMeters: Math.round(width),
      heightMeters: Math.round(height),
      fontScale: Math.max(1.4, Math.min(6, Math.max(width, height) * 0.032)),
    };
  }, [sim.polygon, sim.polygons]);

  return (
    <section className="rounded-2xl border border-cyan-500/40 bg-[#1E293B] p-4 sm:p-5 shadow-lg space-y-4">
      {/* 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300">
            <Building2 className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-white">
              지적도 기반 AI 자동 가설계 (배치도 · 규모 산출)
            </h3>
            <p className="text-[11px] text-slate-400">
              용도지역 건폐율·용적률·동간 일조 이격을 반영한 사전 사업성 검토용 배치입니다
            </p>
          </div>
        </div>

        <span
          className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${
            sim.isRealPolygon
              ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
              : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
          }`}
        >
          {sim.isRealPolygon
            ? `실제 지적도 ${sim.polygons.length > 1 ? `${sim.polygons.length}필지 합필` : '모양 적용됨'}`
            : '표준 필지 시뮬레이션 (쉼표로 다필지 입력 가능)'}
        </span>
      </div>

      {/* 블루프린트 SVG 도면 영역 */}
      <div className="relative rounded-2xl border border-[#334155] bg-[#0B1220] p-3 overflow-hidden">
        {/* 정북(N) 나침반 및 대지 폭 표기 */}
        <div className="flex items-center justify-between text-[11px] text-cyan-300/90 mb-2 px-1">
          <span className="inline-flex items-center gap-1 font-bold">
            <Compass className="h-3.5 w-3.5" />
            정북(N) 상단 · 일조권 기준
          </span>
          <span className="tabular-nums text-slate-300">
            부지 폭 약 {svgMeta.widthMeters}m × {svgMeta.heightMeters}m
          </span>
        </div>

        <div className="w-full h-64 sm:h-72 flex items-center justify-center">
          <svg
            viewBox={svgMeta.viewBox}
            className="w-full h-full"
            role="img"
            aria-label="지적도 기반 자동 가설계 배치도"
          >
            {/* 대지 경계 다각형 (단일 또는 다필지 합필) */}
            {svgMeta.polyStrings.map((pts, idx) => (
              <polygon
                key={idx}
                points={pts}
                fill="rgba(16, 185, 129, 0.12)"
                stroke="#10B981"
                strokeWidth={svgMeta.fontScale * 0.45}
                strokeLinejoin="round"
              />
            ))}

            {/* 자동 배치 건물 주동 */}
            {sim.buildings.map((b) => {
              const svgY = -(b.y + b.height);
              return (
                <g key={b.id}>
                  {/* 3D 그림자 */}
                  <rect
                    x={b.x + svgMeta.fontScale * 0.4}
                    y={svgY + svgMeta.fontScale * 0.4}
                    width={b.width}
                    height={b.height}
                    rx={svgMeta.fontScale * 0.3}
                    fill="rgba(15, 23, 42, 0.75)"
                  />
                  {/* 건물 본체 */}
                  <rect
                    x={b.x}
                    y={svgY}
                    width={b.width}
                    height={b.height}
                    rx={svgMeta.fontScale * 0.3}
                    fill="#0284C7"
                    stroke="#7DD3FC"
                    strokeWidth={svgMeta.fontScale * 0.25}
                  />
                  {/* 동 번호 / 층수 라벨 */}
                  <text
                    x={b.x + b.width / 2}
                    y={svgY + b.height / 2}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#FFFFFF"
                    fontSize={svgMeta.fontScale * 0.9}
                    fontWeight="700"
                  >
                    {b.label} ({b.floors}F)
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* 조건 조절 (기부채납 & 가상 면적) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl border border-[#334155] bg-[#0F172A]/80 p-3 space-y-1.5">
          <span className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
            <Layers className="h-3.5 w-3.5 text-cyan-400" />
            기부채납 비율 (도로·공원 제외)
          </span>
          <div className="flex gap-1">
            {[0, 10, 15, 20, 25].map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => setDonationRate(rate)}
                className={`flex-1 min-h-[36px] rounded-lg border text-xs font-bold tabular-nums ${
                  donationRate === rate
                    ? 'border-cyan-400 bg-cyan-500 text-slate-950 font-extrabold'
                    : 'border-[#334155] bg-[#1E293B] text-slate-300'
                }`}
              >
                {rate}%
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#334155] bg-[#0F172A]/80 p-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-slate-200">
            <span className="flex items-center gap-1.5">
              <Ruler className="h-3.5 w-3.5 text-emerald-400" />
              {sim.isRealPolygon ? '실측 대지면적 (고정)' : '시뮬레이션 대지면적 (평)'}
            </span>
            <span className="text-emerald-300 tabular-nums">
              {sim.grossLandPyeong.toLocaleString('ko-KR')}평 ({sim.grossLandSqm.toLocaleString('ko-KR')}㎡)
            </span>
          </div>
          {!sim.isRealPolygon && (
            <input
              type="range"
              min={propertyType === 'villa' || propertyType === 'house' ? 50 : 500}
              max={propertyType === 'villa' || propertyType === 'house' ? 1000 : 30000}
              step={propertyType === 'villa' || propertyType === 'house' ? 10 : 200}
              value={customPyeong}
              onChange={(e) => setCustomPyeong(Number(e.target.value))}
              className="w-full h-2 rounded-lg bg-slate-800 cursor-pointer accent-emerald-500"
            />
          )}
          {sim.isRealPolygon && (
            <p className="text-[11px] text-slate-400">
              기부채납 {donationRate}% 제외 실가용 대지: {sim.usableLandPyeong.toLocaleString('ko-KR')}평
            </p>
          )}
        </div>
      </div>

      {/* 가설계 산출 결과 4대 핵심 지표 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
        <div className="rounded-xl border border-[#334155] bg-[#0F172A] p-3">
          <span className="block text-[11px] text-slate-400">적용 용도지역</span>
          <span className="text-sm font-extrabold text-cyan-300 block mt-0.5">
            {sim.zoningRule.zoneName}
          </span>
          <span className="text-[10px] text-slate-400">
            건폐 {sim.zoningRule.coverageLimitPercent}% · 용적 {sim.zoningRule.farLimitPercent}%
          </span>
        </div>

        <div className="rounded-xl border border-[#334155] bg-[#0F172A] p-3">
          <span className="block text-[11px] text-slate-400">
            {sim.estimatedHouseholds > 0 ? '예상 건립 세대수' : '예상 배치 주동'}
          </span>
          <span className="text-lg font-extrabold text-emerald-400 block mt-0.5">
            {sim.estimatedHouseholds > 0
              ? `약 ${sim.estimatedHouseholds.toLocaleString('ko-KR')}세대`
              : `${sim.buildings.length}개동`}
          </span>
          <span className="text-[10px] text-slate-400">
            최고 약 {sim.estimatedFloors}층 규모
          </span>
        </div>

        <div className="rounded-xl border border-[#334155] bg-[#0F172A] p-3">
          <span className="block text-[11px] text-slate-400">지상 최대 연면적</span>
          <span className="text-lg font-extrabold text-white block mt-0.5">
            {sim.maxTotalFloorAreaPyeong.toLocaleString('ko-KR')}평
          </span>
          <span className="text-[10px] text-slate-400">
            건축면적 {Math.round(sim.maxBuildingAreaSqm / 3.3058).toLocaleString('ko-KR')}평
          </span>
        </div>

        <div className="rounded-xl border border-[#334155] bg-[#0F172A] p-3">
          <span className="block text-[11px] text-slate-400">법정 최소 주차</span>
          <span className="text-lg font-extrabold text-amber-300 block mt-0.5">
            {sim.requiredParkingSpaces.toLocaleString('ko-KR')}대
          </span>
          <span className="text-[10px] text-slate-400">지하/옥외 주차 확보 필요</span>
        </div>
      </div>

      {/* 가설계 연동 예상 사업수지(수익성) 자동 계산기 */}
      <div className="rounded-2xl border border-amber-400/40 bg-[#0F172A]/90 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-extrabold text-amber-300 flex items-center gap-1.5">
            <Calculator className="h-4 w-4" />
            <span>가설계 연동 예상 사업수지 (매출 · 원가 · 순이익)</span>
          </h4>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
              feasibility.verdict === '우수'
                ? 'bg-emerald-500 text-slate-950'
                : feasibility.verdict === '적정'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-rose-500 text-white'
            }`}
          >
            사업성 {feasibility.verdict} (이익률 {feasibility.profitMarginPercent}%)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="space-y-1">
            <label className="block font-bold text-slate-300">
              원토지 매입가 (평당 만원)
            </label>
            <input
              type="number"
              step={10}
              value={landPerPyeong}
              onChange={(e) => setLandPerPyeong(Number(e.target.value) || 0)}
              className="w-full min-h-[40px] rounded-xl border border-[#475569] bg-[#1E293B] px-3 py-1.5 text-sm font-bold text-white tabular-nums"
            />
          </div>
          <div className="space-y-1">
            <label className="block font-bold text-slate-300">
              예상 분양/매각가 (평당 만원)
            </label>
            <input
              type="number"
              step={50}
              value={salePerPyeong}
              onChange={(e) => setSalePerPyeong(Number(e.target.value) || 0)}
              className="w-full min-h-[40px] rounded-xl border border-[#475569] bg-[#1E293B] px-3 py-1.5 text-sm font-bold text-white tabular-nums"
            />
          </div>
          <div className="space-y-1">
            <label className="block font-bold text-slate-300">
              표준 건축비 (평당 만원)
            </label>
            <input
              type="number"
              step={20}
              value={buildCostPerPyeong}
              onChange={(e) => setBuildCostPerPyeong(Number(e.target.value) || 0)}
              className="w-full min-h-[40px] rounded-xl border border-[#475569] bg-[#1E293B] px-3 py-1.5 text-sm font-bold text-white tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-800 tabular-nums">
          <div>
            <span className="block text-[10px] text-slate-400">예상 총 매출</span>
            <span className="text-sm font-extrabold text-sky-300">
              {feasibility.totalRevenueEok.toLocaleString('ko-KR')}억 원
            </span>
          </div>
          <div>
            <span className="block text-[10px] text-slate-400">토지 + 건축비</span>
            <span className="text-sm font-bold text-slate-200">
              {(feasibility.landCostEok + feasibility.constructionCostEok).toFixed(1)}억 원
            </span>
          </div>
          <div>
            <span className="block text-[10px] text-slate-400">금융·간접비(18%)</span>
            <span className="text-sm font-bold text-slate-300">
              {feasibility.indirectAndFinanceCostEok.toLocaleString('ko-KR')}억 원
            </span>
          </div>
          <div>
            <span className="block text-[10px] text-slate-400">예상 개발 순이익</span>
            <span
              className={`text-base font-black ${
                feasibility.netProfitEok >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {feasibility.netProfitEok >= 0 ? '+' : ''}
              {feasibility.netProfitEok.toLocaleString('ko-KR')}억 원
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
