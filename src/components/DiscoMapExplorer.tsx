'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Compass,
  Gavel,
  Layers,
  Loader2,
  Map as MapIcon,
  MapPin,
  MousePointerClick,
  Satellite,
  Search,
} from 'lucide-react';
import type LType from 'leaflet';
import type { ParcelAtPointResult } from '@/app/api/parcel-at-point/route';
import type { RegionAnalysisResult } from '@/types/analysis';

interface DiscoMapExplorerProps {
  data: RegionAnalysisResult;
  onSelectLotForAnalysis?: (lotAddress: string) => void;
}

/**
 * 미터 단위 상대 폴리곤 좌표를 기준 위·경도 주변의 [lat, lng] 좌표로 복원합니다.
 */
function metersToLatLngRing(
  ring: Array<{ x: number; y: number }>,
  originLat: number,
  originLng: number
): Array<[number, number]> {
  const mPerLat = 111320;
  const mPerLng = 111320 * Math.cos((originLat * Math.PI) / 180);
  return ring.map((pt) => [
    originLat + pt.y / mPerLat,
    originLng + pt.x / mPerLng,
  ]);
}

export default function DiscoMapExplorer({
  data,
  onSelectLotForAnalysis,
}: DiscoMapExplorerProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<LType.Map | null>(null);
  const leafletRef = useRef<typeof LType | null>(null);
  const baseLayersRef = useRef<{
    satellite: LType.TileLayer;
    hybrid: LType.TileLayer;
    base: LType.TileLayer;
    cadastral: LType.TileLayer.WMS;
    zoning: LType.TileLayer.WMS;
  } | null>(null);
  const highlightLayerRef = useRef<LType.LayerGroup | null>(null);
  const auctionLayerRef = useRef<LType.LayerGroup | null>(null);

  const [mapMode, setMapMode] = useState<'satellite' | 'base'>('satellite');
  const [showCadastral, setShowCadastral] = useState(true);
  const [showZoning, setShowZoning] = useState(false);
  const [showAuctionPins, setShowAuctionPins] = useState(true);
  const [isFetchingParcel, setIsFetchingParcel] = useState(false);
  const [selectedParcel, setSelectedParcel] = useState<ParcelAtPointResult | null>(null);
  const [clickHintMsg, setClickHintMsg] = useState<string | null>(null);

  const vworldInfo = data.officialData?.vworldLandInfo;
  const centerLat = vworldInfo?.lat ?? 37.0435;
  const centerLng = vworldInfo?.lng ?? 127.1525;

  // Leaflet 지도 초기화 및 클릭 이벤트 바인딩
  useEffect(() => {
    let isMounted = true;

    async function initMap() {
      if (!mapContainerRef.current || mapInstanceRef.current) return;

      // 클라이언트 전용 Leaflet 동적 로드
      const L = (await import('leaflet')).default;
      if (!isMounted || !mapContainerRef.current) return;
      leafletRef.current = L;

      const map = L.map(mapContainerRef.current, {
        center: [centerLat, centerLng],
        zoom: 17,
        minZoom: 11,
        maxZoom: 19,
        zoomControl: true,
      });

      const satellite = L.tileLayer('/api/vworld-tile?layer=Satellite&z={z}&y={y}&x={x}', {
        maxZoom: 19,
        attribution: 'VWorld Satellite',
      });
      const hybrid = L.tileLayer('/api/vworld-tile?layer=Hybrid&z={z}&y={y}&x={x}', {
        maxZoom: 19,
        opacity: 0.9,
      });
      const base = L.tileLayer('/api/vworld-tile?layer=Base&z={z}&y={y}&x={x}', {
        maxZoom: 19,
        attribution: 'VWorld Base',
      });

      const cadastral = L.tileLayer.wms('/api/vworld-wms', {
        layers: 'lp_pa_cbnd_bubun,lp_pa_cbnd_bonbun',
        format: 'image/png',
        transparent: true,
        opacity: 0.85,
        maxZoom: 19,
      });

      const zoning = L.tileLayer.wms('/api/vworld-wms', {
        layers: 'lt_c_uq111',
        format: 'image/png',
        transparent: true,
        opacity: 0.45,
        maxZoom: 19,
      });

      satellite.addTo(map);
      hybrid.addTo(map);
      cadastral.addTo(map);

      const highlightLayer = L.layerGroup().addTo(map);
      const auctionLayer = L.layerGroup().addTo(map);

      baseLayersRef.current = { satellite, hybrid, base, cadastral, zoning };
      highlightLayerRef.current = highlightLayer;
      auctionLayerRef.current = auctionLayer;
      mapInstanceRef.current = map;

      // 지도 클릭 시 해당 좌표의 실제 필지·공시지가·용도지역 조회
      map.on('click', async (ev: LType.LeafletMouseEvent) => {
        const { lat, lng } = ev.latlng;
        setIsFetchingParcel(true);
        setClickHintMsg(null);
        try {
          const res = await fetch(
            `/api/parcel-at-point?lat=${lat}&lng=${lng}&originLat=${centerLat}&originLng=${centerLng}`
          );
          const parcel = (await res.json()) as ParcelAtPointResult;
          if (!isMounted) return;

          if (!parcel.found) {
            setClickHintMsg('선택한 지점에 등록된 필지 정보가 없습니다. 도로 밖 필지 안쪽을 눌러 보세요.');
            setSelectedParcel(null);
            return;
          }

          setSelectedParcel(parcel);
          if (highlightLayerRef.current && leafletRef.current) {
            highlightLayerRef.current.clearLayers();
            if (parcel.polygonLatLng.length > 2) {
              leafletRef.current
                .polygon(parcel.polygonLatLng, {
                  color: '#F59E0B',
                  weight: 3,
                  fillColor: '#F59E0B',
                  fillOpacity: 0.28,
                })
                .addTo(highlightLayerRef.current);
            }
          }
        } catch {
          if (isMounted) {
            setClickHintMsg('필지 정보를 불러오는 중 일시적인 오류가 발생했습니다.');
          }
        } finally {
          if (isMounted) setIsFetchingParcel(false);
        }
      });
    }

    initMap();

    return () => {
      isMounted = false;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 지역/지번 변경 시 지도 중심 이동 및 기준 필지 폴리곤 표시
  useEffect(() => {
    const map = mapInstanceRef.current;
    const L = leafletRef.current;
    const highlight = highlightLayerRef.current;
    if (!map || !L || !highlight) return;

    map.setView([centerLat, centerLng], vworldInfo ? 17 : 14);
    highlight.clearLayers();
    setSelectedParcel(null);

    if (vworldInfo) {
      L.circleMarker([centerLat, centerLng], {
        radius: 7,
        color: '#10B981',
        fillColor: '#10B981',
        fillOpacity: 0.9,
        weight: 2,
      })
        .bindTooltip(vworldInfo.address || data.region, { direction: 'top' })
        .addTo(highlight);

      if (vworldInfo.parcelPolygonMeters && vworldInfo.parcelPolygonMeters.length > 2) {
        const ring = metersToLatLngRing(
          vworldInfo.parcelPolygonMeters,
          centerLat,
          centerLng
        );
        L.polygon(ring, {
          color: '#10B981',
          weight: 3,
          fillColor: '#10B981',
          fillOpacity: 0.22,
        }).addTo(highlight);
      }
    }
  }, [centerLat, centerLng, data.region, vworldInfo]);

  // 지도 모드(위성/일반) 및 지적도·용도지역 오버레이 토글
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layers = baseLayersRef.current;
    if (!map || !layers) return;

    if (mapMode === 'satellite') {
      if (!map.hasLayer(layers.satellite)) layers.satellite.addTo(map);
      if (!map.hasLayer(layers.hybrid)) layers.hybrid.addTo(map);
      if (map.hasLayer(layers.base)) map.removeLayer(layers.base);
    } else {
      if (!map.hasLayer(layers.base)) layers.base.addTo(map);
      if (map.hasLayer(layers.satellite)) map.removeLayer(layers.satellite);
      if (map.hasLayer(layers.hybrid)) map.removeLayer(layers.hybrid);
    }

    if (showCadastral) {
      if (!map.hasLayer(layers.cadastral)) layers.cadastral.addTo(map);
    } else if (map.hasLayer(layers.cadastral)) {
      map.removeLayer(layers.cadastral);
    }

    if (showZoning) {
      if (!map.hasLayer(layers.zoning)) layers.zoning.addTo(map);
    } else if (map.hasLayer(layers.zoning)) {
      map.removeLayer(layers.zoning);
    }
  }, [mapMode, showCadastral, showZoning]);

  // 지도 위 주변 온비드 공매 물건 핀(마커) 렌더링
  useEffect(() => {
    const map = mapInstanceRef.current;
    const L = leafletRef.current;
    const auctionLayer = auctionLayerRef.current;
    if (!map || !L || !auctionLayer) return;

    auctionLayer.clearLayers();
    if (!showAuctionPins) return;

    const items = data.officialData?.onbidAuction?.sampleItems || [];
    for (const item of items) {
      if (typeof item.lat !== 'number' || typeof item.lng !== 'number') continue;
      const marker = L.circleMarker([item.lat, item.lng], {
        radius: 9,
        color: '#FFFFFF',
        weight: 2,
        fillColor: '#F97316',
        fillOpacity: 0.95,
      });
      marker.bindPopup(
        `<div style="min-width:190px;font-size:12px;line-height:1.45;color:#0f172a;">
          <div style="font-weight:800;color:#c2410c;margin-bottom:3px;">[공매] ${item.categoryLabel || '부동산'}</div>
          <div style="font-weight:700;margin-bottom:4px;">${item.name}</div>
          <div>감정가: <b>${item.appraisalManwon.toLocaleString('ko-KR')}만 원</b></div>
          <div>최저가: <b style="color:#0369a1;">${item.minBidManwon.toLocaleString('ko-KR')}만 원</b> (${item.minBidRatePercent}%)</div>
          <div>유찰: ${item.failedCount}회${item.bidCloseDate ? ` · 마감 ${item.bidCloseDate}` : ''}</div>
        </div>`
      );
      marker.addTo(auctionLayer);
    }
  }, [data.officialData?.onbidAuction?.sampleItems, showAuctionPins]);

  return (
    <section className="rounded-2xl border border-emerald-500/35 bg-[#1E293B] p-4 sm:p-5 shadow-lg space-y-3.5">
      {/* 상단 헤더 & 레이어 컨트롤 */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-white">
              실시간 위성·지적도 필지 탐색기
            </h2>
            <p className="text-[11px] text-slate-300">
              지도 위 원하는 땅을 터치하면 지번·면적·공시지가·용도지역이 즉시 조회됩니다.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMapMode('satellite')}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
              mapMode === 'satellite'
                ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                : 'border-slate-600 bg-slate-800 text-slate-200 hover:border-slate-400'
            }`}
          >
            <Satellite className="h-3.5 w-3.5" />
            항공위성
          </button>
          <button
            type="button"
            onClick={() => setMapMode('base')}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
              mapMode === 'base'
                ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                : 'border-slate-600 bg-slate-800 text-slate-200 hover:border-slate-400'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
            일반지도
          </button>
          <button
            type="button"
            onClick={() => setShowCadastral((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
              showCadastral
                ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                : 'border-slate-600 bg-slate-800 text-slate-300'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            지적편집선
          </button>
          <button
            type="button"
            onClick={() => setShowZoning((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
              showZoning
                ? 'border-sky-400/70 bg-sky-500/20 text-sky-200'
                : 'border-slate-600 bg-slate-800 text-slate-300'
            }`}
          >
            용도지역도
          </button>
          <button
            type="button"
            onClick={() => setShowAuctionPins((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
              showAuctionPins
                ? 'border-orange-400/70 bg-orange-500/20 text-orange-200'
                : 'border-slate-600 bg-slate-800 text-slate-300'
            }`}
          >
            <Gavel className="h-3.5 w-3.5" />
            공매핀
          </button>
        </div>
      </div>

      {/* 실제 Leaflet 지도 캔버스 */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-700 bg-slate-950">
        <div ref={mapContainerRef} className="h-[340px] sm:h-[420px] w-full z-0" />

        {isFetchingParcel && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[400] inline-flex items-center gap-2 rounded-full border border-amber-400/60 bg-slate-900/95 px-3.5 py-1.5 text-xs font-bold text-amber-200 shadow-lg">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            필지·공시지가·용도지역 조회 중...
          </div>
        )}

        <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-[400] rounded-lg bg-slate-950/80 border border-slate-700 px-2.5 py-1 text-[11px] text-slate-200 flex items-center gap-1.5">
          <MousePointerClick className="h-3.5 w-3.5 text-amber-300" />
          <span>지도 위 필지를 클릭하면 상세 정보가 열립니다</span>
        </div>
      </div>

      {clickHintMsg && (
        <p className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2">
          {clickHintMsg}
        </p>
      )}

      {/* 클릭한 필지 상세 카드 (디스코/밸류맵 스타일) */}
      {selectedParcel && (
        <div className="rounded-2xl border border-amber-400/50 bg-[#0F172A] p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <MapPin className="h-4 w-4 text-amber-400 shrink-0" />
                <span className="text-sm sm:text-base font-extrabold text-white">
                  {selectedParcel.addr || selectedParcel.jibun}
                </span>
                {selectedParcel.jimok && (
                  <span className="rounded-md border border-slate-600 bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-200">
                    지목: {selectedParcel.jimok}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                PNU: {selectedParcel.pnu || '-'} · 지번: {selectedParcel.jibun || '-'}
              </p>
            </div>

            {onSelectLotForAnalysis && (selectedParcel.addr || selectedParcel.jibun) && (
              <button
                type="button"
                onClick={() =>
                  onSelectLotForAnalysis(selectedParcel.addr || selectedParcel.jibun)
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 transition"
              >
                <Search className="h-3.5 w-3.5" />
                이 지번 정밀 분석하기
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-2.5">
              <span className="block text-[11px] text-slate-400">토지 면적</span>
              <span className="font-extrabold text-white tabular-nums">
                {selectedParcel.areaPyeong.toLocaleString('ko-KR')}평
              </span>
              <span className="block text-[11px] text-slate-400 tabular-nums">
                ({selectedParcel.areaSqm.toLocaleString('ko-KR')}㎡)
              </span>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-2.5">
              <span className="block text-[11px] text-slate-400">개별공시지가</span>
              <span className="font-extrabold text-emerald-300 tabular-nums">
                {selectedParcel.officialPricePerPyeongManwon != null
                  ? `평당 ${selectedParcel.officialPricePerPyeongManwon.toLocaleString('ko-KR')}만 원`
                  : '조회 정보 없음'}
              </span>
              {selectedParcel.officialPricePerSqm != null && (
                <span className="block text-[11px] text-slate-400 tabular-nums">
                  ({selectedParcel.officialPricePerSqm.toLocaleString('ko-KR')}원/㎡)
                </span>
              )}
            </div>

            <div className="col-span-2 sm:col-span-1 rounded-xl border border-slate-800 bg-slate-900/80 p-2.5">
              <span className="block text-[11px] text-slate-400">용도지역</span>
              <span className="font-bold text-sky-300">
                {selectedParcel.landUseZones.length > 0
                  ? selectedParcel.landUseZones.join(', ')
                  : '미확인'}
              </span>
            </div>
          </div>

          {/* 건축물대장 표제부 정보 */}
          {selectedParcel.buildingInfo && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-200">
                  <Building2 className="h-3.5 w-3.5 text-cyan-400" />
                  건축물대장 표제부
                </span>
                {selectedParcel.buildingInfo.status === 'not_subscribed' && (
                  <a
                    href="https://www.data.go.kr/data/15134735/openapi.do"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-sky-300 underline hover:text-sky-200"
                  >
                    건축물대장 API 활용신청 →
                  </a>
                )}
              </div>

              {selectedParcel.buildingInfo.status === 'live' ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px]">
                  <div>
                    <span className="block text-slate-400">건물명 · 주용도</span>
                    <span className="font-bold text-white">
                      {selectedParcel.buildingInfo.bldNm
                        ? `${selectedParcel.buildingInfo.bldNm} · `
                        : ''}
                      {selectedParcel.buildingInfo.mainPurpsCdNm || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-slate-400">연면적 · 구조</span>
                    <span className="font-bold text-cyan-200 tabular-nums">
                      {selectedParcel.buildingInfo.totAreaSqm
                        ? `${selectedParcel.buildingInfo.totAreaSqm.toLocaleString('ko-KR')}㎡ (${Math.round(
                            selectedParcel.buildingInfo.totAreaSqm / 3.305785
                          ).toLocaleString('ko-KR')}평)`
                        : '-'}
                    </span>
                    {selectedParcel.buildingInfo.strctCdNm && (
                      <span className="block text-slate-400">
                        {selectedParcel.buildingInfo.strctCdNm}
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="block text-slate-400">규모 · 건폐/용적률</span>
                    <span className="font-bold text-slate-200 tabular-nums">
                      지상 {selectedParcel.buildingInfo.grndFlrCnt ?? '-'}층
                      {selectedParcel.buildingInfo.ugrndFlrCnt
                        ? ` / 지하 ${selectedParcel.buildingInfo.ugrndFlrCnt}층`
                        : ''}
                    </span>
                    {(selectedParcel.buildingInfo.bcRat || selectedParcel.buildingInfo.vlRat) && (
                      <span className="block text-slate-400 tabular-nums">
                        건폐 {selectedParcel.buildingInfo.bcRat ?? '-'}% · 용적{' '}
                        {selectedParcel.buildingInfo.vlRat ?? '-'}%
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="block text-slate-400">사용승인일</span>
                    <span className="font-bold text-amber-200 tabular-nums">
                      {selectedParcel.buildingInfo.useAprDay || '-'}
                    </span>
                  </div>
                </div>
              ) : selectedParcel.buildingInfo.status === 'empty' ? (
                <p className="text-[11px] text-slate-400">
                  등록된 건축물이 없는 토지(나대지·임야 등)입니다.
                </p>
              ) : (
                <p className="text-[11px] text-slate-400">
                  공공데이터포털에서 &apos;건축HUB 건축물대장정보 서비스&apos; 활용신청 시 주용도·연면적·사용승인일이 자동 표시됩니다.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
