'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import {
  Building2,
  ChevronDown,
  ChevronUp,
  Gavel,
  Layers,
  Loader2,
  Map as MapIcon,
  MapPin,
  MousePointerClick,
  Satellite,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type LType from 'leaflet';
import type { ParcelAtPointResult } from '@/app/api/parcel-at-point/route';
import { parseEncryptedResponse } from '@/lib/payloadCipher';
import { fetchParcelAtPointJsonp, geocodeVWorldJsonp } from '@/lib/vworldClientJsonp';
import type { RegionAnalysisResult } from '@/types/analysis';
import type { UserMode } from '@/components/ModeSelectorModal';

interface DiscoMapExplorerProps {
  data: RegionAnalysisResult;
  userMode?: UserMode;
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
  userMode = 'pro',
  onSelectLotForAnalysis,
}: DiscoMapExplorerProps) {
  const isPersonal = userMode === 'personal';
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
  const baseParcelLayerRef = useRef<LType.LayerGroup | null>(null);
  const highlightLayerRef = useRef<LType.LayerGroup | null>(null);
  const auctionLayerRef = useRef<LType.LayerGroup | null>(null);
  const icLayerRef = useRef<LType.LayerGroup | null>(null);
  const icRadiusLayerRef = useRef<LType.LayerGroup | null>(null);
  const radiusLayerRef = useRef<LType.LayerGroup | null>(null);

  const [mapMode, setMapMode] = useState<'satellite' | 'base'>('satellite');
  const [mapReady, setMapReady] = useState(false);
  const [showCadastral, setShowCadastral] = useState(true);
  const [showZoning, setShowZoning] = useState(false);
  const [showAuctionPins, setShowAuctionPins] = useState(true);
  const [showIcPins, setShowIcPins] = useState(true);
  const [selectedIcForRadius, setSelectedIcForRadius] = useState<{
    name: string;
    lat: number;
    lng: number;
    distanceMeters: number;
    weightScore?: number;
    status?: 'open' | 'planned';
    expectedOpenYear?: string;
    routeName?: string;
  } | null>(null);
  const [showRadiusOverlay, setShowRadiusOverlay] = useState(() => Boolean(isPersonal));
  const [isLayerDrawerOpen, setIsLayerDrawerOpen] = useState(false);
  const [isSheetExpanded, setIsSheetExpanded] = useState(false);
  const [isFetchingParcel, setIsFetchingParcel] = useState(false);
  const [selectedParcel, setSelectedParcel] = useState<ParcelAtPointResult | null>(null);
  const [selectedFeatureInfo, setSelectedFeatureInfo] = useState<{
    kind: 'auction' | 'facility';
    title: string;
    subtitle: string;
    detail: string;
  } | null>(null);
  const [clickHintMsg, setClickHintMsg] = useState<string | null>(null);
  const [hasTileError, setHasTileError] = useState(false);
  const hasSwitchedToTileProxyRef = useRef(false);
  const facilityLayerRef = useRef<LType.LayerGroup | null>(null);
  const [vworldClientConfig, setVworldClientConfig] = useState<{
    key: string;
    domain: string;
  } | null>(null);
  const [geocodedCenter, setGeocodedCenter] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [fallbackBaseParcel, setFallbackBaseParcel] = useState<ParcelAtPointResult | null>(null);
  const vworldClientConfigRef = useRef<{ key: string; domain: string } | null>(null);
  useEffect(() => {
    vworldClientConfigRef.current = vworldClientConfig;
  }, [vworldClientConfig]);

  const vworldInfo = data.officialData?.vworldLandInfo;
  const resolvedLat =
    typeof vworldInfo?.lat === 'number' && Number.isFinite(vworldInfo.lat)
      ? vworldInfo.lat
      : geocodedCenter?.lat ?? null;
  const resolvedLng =
    typeof vworldInfo?.lng === 'number' && Number.isFinite(vworldInfo.lng)
      ? vworldInfo.lng
      : geocodedCenter?.lng ?? null;
  const hasValidCenter = resolvedLat !== null && resolvedLng !== null;
  const centerLat = resolvedLat ?? 36.5;
  const centerLng = resolvedLng ?? 127.8;
  // map.on('click') 마운트 1회 클로저에서 최신 기준 좌표를 참조하기 위한 ref 동기화
  const centerRef = useRef({ lat: centerLat, lng: centerLng });
  useEffect(() => {
    centerRef.current = { lat: centerLat, lng: centerLng };
  }, [centerLat, centerLng]);

  // Vercel 등에서 서버 브이월드 연동이 타임아웃될 경우 브라우저 직접 JSONP 지오코딩 & 직접 WMS용 키 확보
  useEffect(() => {
    let cancelled = false;
    setGeocodedCenter(null);
    setFallbackBaseParcel(null);

    (async () => {
      try {
        let cfg = vworldClientConfig;
        if (!cfg) {
          const res = await fetch('/api/nearby-parcels');
          if (res.ok) {
            const parsed = await parseEncryptedResponse<{
              fallbackKey?: string;
              vworldDomain?: string;
            }>(res);
            if (parsed.fallbackKey) {
              cfg = {
                key: parsed.fallbackKey,
                domain: parsed.vworldDomain || window.location.origin,
              };
              if (!cancelled) setVworldClientConfig(cfg);
            }
          }
        }

        if (cancelled || !cfg?.key) return;
        if (!vworldInfo?.lat || !vworldInfo?.lng) {
          const geo = await geocodeVWorldJsonp(cfg.key, data.region, data.lotAddress);
          if (!cancelled && geo) {
            setGeocodedCenter({ lat: geo.lat, lng: geo.lng });
            const baseParcel = await fetchParcelAtPointJsonp(
              cfg.key,
              geo.lat,
              geo.lng,
              geo.lat,
              geo.lng,
              cfg.domain
            );
            if (!cancelled && baseParcel?.found) {
              setFallbackBaseParcel(baseParcel);
            }
          }
        }
      } catch {
        // 폴백 지오코딩 실패 시 기존 좌표 유지
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [data.region, data.lotAddress, vworldInfo?.lat, vworldInfo?.lng, vworldClientConfig]);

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
        zoom: hasValidCenter ? 17 : 7,
        minZoom: 6,
        maxZoom: 19,
        zoomControl: true,
      });

      // 브이월드 CDN(CORS 허용, 초고속)에서 직접 타일 로드해 서버 프록시 지연·제한 방지
      const satellite = L.tileLayer(
        'https://xdworld.vworld.kr/2d/Satellite/service/{z}/{x}/{y}.jpeg',
        {
          maxZoom: 19,
          crossOrigin: 'anonymous',
          attribution: 'VWorld Satellite',
        }
      );
      const hybrid = L.tileLayer(
        'https://xdworld.vworld.kr/2d/Hybrid/service/{z}/{x}/{y}.png',
        {
          maxZoom: 19,
          crossOrigin: 'anonymous',
          opacity: 0.9,
        }
      );
      const base = L.tileLayer(
        'https://xdworld.vworld.kr/2d/Base/service/{z}/{x}/{y}.png',
        {
          maxZoom: 19,
          crossOrigin: 'anonymous',
          attribution: 'VWorld Base',
        }
      );

      let consecutiveTileErrors = 0;
      const onTileError = () => {
        consecutiveTileErrors += 1;
        if (consecutiveTileErrors >= 3 && !hasSwitchedToTileProxyRef.current) {
          hasSwitchedToTileProxyRef.current = true;
          satellite.setUrl('/api/vworld-tile?layer=Satellite&z={z}&y={y}&x={x}');
          hybrid.setUrl('/api/vworld-tile?layer=Hybrid&z={z}&y={y}&x={x}');
          base.setUrl('/api/vworld-tile?layer=Base&z={z}&y={y}&x={x}');
          consecutiveTileErrors = 0;
          return;
        }
        if (isMounted && consecutiveTileErrors >= 3) {
          setHasTileError(true);
        }
      };
      const onTileLoad = () => {
        consecutiveTileErrors = 0;
        if (isMounted) {
          setHasTileError(false);
        }
      };
      satellite.on('tileerror', onTileError);
      satellite.on('tileload', onTileLoad);
      base.on('tileerror', onTileError);
      base.on('tileload', onTileLoad);

      const cadastral = L.tileLayer.wms('/api/vworld-wms', {
        layers: 'lp_pa_cbnd_bubun,lp_pa_cbnd_bonbun',
        format: 'image/png',
        transparent: true,
        version: '1.3.0',
        opacity: 0.88,
        maxZoom: 19,
        zIndex: 450,
      });

      const zoning = L.tileLayer.wms('/api/vworld-wms', {
        layers: 'lt_c_uq111',
        format: 'image/png',
        transparent: true,
        version: '1.3.0',
        opacity: 0.48,
        maxZoom: 19,
        zIndex: 400,
      });

      satellite.setZIndex(100);
      base.setZIndex(100);
      hybrid.setZIndex(200);
      satellite.addTo(map);
      hybrid.addTo(map);
      cadastral.addTo(map);

      // 탭 전환·모바일 레이아웃 변동 시 회색 타일 방지를 위해 지도 크기 재계산
      window.setTimeout(() => {
        if (isMounted) map.invalidateSize();
      }, 150);
      window.setTimeout(() => {
        if (isMounted) map.invalidateSize();
      }, 450);

      const baseParcelLayer = L.layerGroup().addTo(map);
      const highlightLayer = L.layerGroup().addTo(map);
      const auctionLayer = L.layerGroup().addTo(map);
      const icLayer = L.layerGroup().addTo(map);
      const icRadiusLayer = L.layerGroup().addTo(map);
      const radiusLayer = L.layerGroup().addTo(map);

      baseLayersRef.current = { satellite, hybrid, base, cadastral, zoning };
      baseParcelLayerRef.current = baseParcelLayer;
      highlightLayerRef.current = highlightLayer;
      auctionLayerRef.current = auctionLayer;
      icLayerRef.current = icLayer;
      icRadiusLayerRef.current = icRadiusLayer;
      radiusLayerRef.current = radiusLayer;
      const facilityLayer = L.layerGroup().addTo(map);
      facilityLayerRef.current = facilityLayer;
      mapInstanceRef.current = map;
      if (isMounted) setMapReady(true);

      // 지도 클릭 시 해당 좌표의 실제 필지·공시지가·용도지역 조회 (서버 504 시 브라우저 JSONP 폴백)
      map.on('click', async (ev: LType.LeafletMouseEvent) => {
        const { lat, lng } = ev.latlng;
        setIsFetchingParcel(true);
        setClickHintMsg(null);
        setIsSheetExpanded(false);
        try {
          const origin = centerRef.current;
          let parcel: ParcelAtPointResult | null = null;
          try {
            const res = await fetch(
              `/api/parcel-at-point?lat=${lat}&lng=${lng}&originLat=${origin.lat}&originLng=${origin.lng}`
            );
            if (res.ok) {
              parcel = (await res.json()) as ParcelAtPointResult;
            }
          } catch {
            // 서버 프록시 타임아웃/오류 시 클라이언트 JSONP 폴백 진행
          }

          if ((!parcel || !parcel.found) && vworldClientConfigRef.current?.key) {
            const cfg = vworldClientConfigRef.current;
            const jsonpParcel = await fetchParcelAtPointJsonp(
              cfg.key,
              lat,
              lng,
              origin.lat,
              origin.lng,
              cfg.domain
            );
            if (jsonpParcel?.found) {
              parcel = jsonpParcel;
            }
          }

          if (!isMounted) return;

          if (!parcel || !parcel.found) {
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

  // 지역/지번 변경 시 지도 중심 이동 및 기준 다필지 폴리곤 표시 (클릭 필지 레이어와 분리 유지)
  useEffect(() => {
    const map = mapInstanceRef.current;
    const L = leafletRef.current;
    const baseParcelLayer = baseParcelLayerRef.current;
    const highlight = highlightLayerRef.current;
    if (!map || !L || !baseParcelLayer || !highlight) return;

    if (hasValidCenter) {
      map.setView([centerLat, centerLng], 17);
    } else {
      map.setView([36.5, 127.8], 7);
    }
    baseParcelLayer.clearLayers();
    highlight.clearLayers();
    setSelectedParcel(null);
    setSelectedFeatureInfo(null);
    setSelectedIcForRadius(null);
    setIsSheetExpanded(false);

    if (vworldInfo || geocodedCenter) {
      L.circleMarker([centerLat, centerLng], {
        radius: 7,
        color: '#10B981',
        fillColor: '#10B981',
        fillOpacity: 0.9,
        weight: 2,
      })
        .bindTooltip(
          vworldInfo?.address || fallbackBaseParcel?.addr || data.lotAddress || data.region,
          { direction: 'top' }
        )
        .addTo(baseParcelLayer);

      const polygonsToDraw = vworldInfo
        ? vworldInfo.parcelPolygonsMeters && vworldInfo.parcelPolygonsMeters.length > 0
          ? vworldInfo.parcelPolygonsMeters
          : vworldInfo.parcelPolygonMeters && vworldInfo.parcelPolygonMeters.length > 2
          ? [vworldInfo.parcelPolygonMeters]
          : []
        : [];

      for (const polyMeters of polygonsToDraw) {
        if (polyMeters.length <= 2) continue;
        const ring = metersToLatLngRing(polyMeters, centerLat, centerLng);
        L.polygon(ring, {
          color: '#10B981',
          weight: 3,
          fillColor: '#10B981',
          fillOpacity: 0.22,
        }).addTo(baseParcelLayer);
      }

      if (!vworldInfo && fallbackBaseParcel && fallbackBaseParcel.polygonLatLng.length > 2) {
        L.polygon(fallbackBaseParcel.polygonLatLng, {
          color: '#10B981',
          weight: 3,
          fillColor: '#10B981',
          fillOpacity: 0.22,
        }).addTo(baseParcelLayer);
      }
    }
  }, [mapReady, centerLat, centerLng, hasValidCenter, data.region, data.lotAddress, vworldInfo, geocodedCenter, fallbackBaseParcel]);

  // 브라우저 직접 WMS 키가 확보되면 지적선·용도지역도를 브이월드 직접 WMS(클라이언트 IP)로 전환해 서버 504 우회
  useEffect(() => {
    const map = mapInstanceRef.current;
    const L = leafletRef.current;
    const layers = baseLayersRef.current;
    if (!map || !L || !layers || !mapReady || !vworldClientConfig?.key) return;

    const commonOpts = {
      format: 'image/png',
      transparent: true,
      version: '1.3.0',
      maxZoom: 19,
      KEY: vworldClientConfig.key,
      DOMAIN: vworldClientConfig.domain,
    };

    const nextCadastral = L.tileLayer.wms(
      'https://api.vworld.kr/req/wms',
      {
        ...commonOpts,
        layers: 'lp_pa_cbnd_bubun,lp_pa_cbnd_bonbun',
        opacity: 0.88,
        zIndex: 450,
      } as LType.WMSOptions
    );

    const nextZoning = L.tileLayer.wms(
      'https://api.vworld.kr/req/wms',
      {
        ...commonOpts,
        layers: 'lt_c_uq111',
        opacity: 0.48,
        zIndex: 400,
      } as LType.WMSOptions
    );

    if (map.hasLayer(layers.cadastral)) map.removeLayer(layers.cadastral);
    if (map.hasLayer(layers.zoning)) map.removeLayer(layers.zoning);

    layers.cadastral = nextCadastral;
    layers.zoning = nextZoning;

    if (showCadastral) nextCadastral.addTo(map);
    if (showZoning) nextZoning.addTo(map);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, vworldClientConfig]);

  // 지도 모드(위성/일반) 및 지적도·용도지역 오버레이 토글
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layers = baseLayersRef.current;
    if (!map || !layers || !mapReady) return;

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
      layers.cadastral.bringToFront();
    } else if (map.hasLayer(layers.cadastral)) {
      map.removeLayer(layers.cadastral);
    }

    if (showZoning) {
      if (!map.hasLayer(layers.zoning)) layers.zoning.addTo(map);
      layers.zoning.bringToFront();
      if (showCadastral && map.hasLayer(layers.cadastral)) {
        layers.cadastral.bringToFront();
      }
    } else if (map.hasLayer(layers.zoning)) {
      map.removeLayer(layers.zoning);
    }
  }, [mapReady, mapMode, showCadastral, showZoning]);

  // 지도 위 주변 온비드 공매 물건 핀(마커) 렌더링
  useEffect(() => {
    const map = mapInstanceRef.current;
    const L = leafletRef.current;
    const auctionLayer = auctionLayerRef.current;
    if (!map || !L || !auctionLayer || !mapReady) return;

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
      marker.on('click', (ev: LType.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(ev);
        setSelectedParcel(null);
        setSelectedFeatureInfo({
          kind: 'auction',
          title: `[공매] ${item.name}`,
          subtitle: `${item.categoryLabel || '부동산'} · 유찰 ${item.failedCount}회${item.bidCloseDate ? ` · 마감 ${item.bidCloseDate}` : ''}`,
          detail: `감정가 ${item.appraisalManwon.toLocaleString('ko-KR')}만 / 최저가 ${item.minBidManwon.toLocaleString('ko-KR')}만 (${item.minBidRatePercent}%) · 보증금=입찰가 10% (인도명령 없음)`,
        });
      });
      marker.addTo(auctionLayer);
    }
  }, [mapReady, data.officialData?.onbidAuction?.sampleItems, showAuctionPins]);

  // 브이월드 실측 선호·기피시설 마커 및 기피시설 500m 버퍼 렌더링
  useEffect(() => {
    const L = leafletRef.current;
    const facilityLayer = facilityLayerRef.current;
    if (!L || !facilityLayer || !mapReady) return;

    facilityLayer.clearLayers();
    if (!hasValidCenter) return;

    const facilities = vworldInfo?.nearbyMeasuredFacilities || [];
    for (const fac of facilities) {
      if (typeof fac.lat !== 'number' || typeof fac.lng !== 'number') continue;
      const isNimby = fac.category === '기피시설';
      const fillColor = isNimby ? '#E11D48' : fac.category === '학교' ? '#0284C7' : '#10B981';

      if (isNimby && !fac.mitigated) {
        L.circle([fac.lat, fac.lng], {
          radius: 500,
          color: '#E11D48',
          weight: 1.5,
          dashArray: '4 4',
          fillColor: '#E11D48',
          fillOpacity: 0.08,
          interactive: false,
        }).addTo(facilityLayer);
      }

      const marker = L.circleMarker([fac.lat, fac.lng], {
        radius: isNimby ? 8 : 6,
        color: '#FFFFFF',
        weight: 2,
        fillColor,
        fillOpacity: 0.95,
      });
      marker.on('click', (ev: LType.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(ev);
        setSelectedParcel(null);
        setSelectedFeatureInfo({
          kind: 'facility',
          title: `[${fac.category}] ${fac.name}`,
          subtitle: `중심점 직선거리 ${fac.distanceMeters.toLocaleString('ko-KR')}m${fac.mitigated ? ' · 친환경 완화 시설' : ''}`,
          detail: isNimby
            ? '기피시설 반경 500m 버퍼가 표시되었습니다. 입지 감점(최대 2km)에 실측 반영됩니다.'
            : '브이월드 공간정보 API 실측 선호 생활 인프라입니다.',
        });
      });
      marker.addTo(facilityLayer);
    }
  }, [mapReady, hasValidCenter, vworldInfo?.nearbyMeasuredFacilities]);

  // 반경 약 10km 내 GIS 실측 고속도로 IC·나들목 파란색 핀 + 상시 가중치 라벨 + 클릭 시 반경 원 토글
  useEffect(() => {
    const L = leafletRef.current;
    const icLayer = icLayerRef.current;
    if (!L || !icLayer || !mapReady) return;

    icLayer.clearLayers();
    if (!showIcPins) {
      setSelectedIcForRadius(null);
      return;
    }

    const ics = vworldInfo?.highwayICs || [];
    for (const ic of ics) {
      if (typeof ic.lat !== 'number' || typeof ic.lng !== 'number' || (ic.lat === 0 && ic.lng === 0)) {
        continue;
      }
      const distText =
        ic.distanceMeters >= 1000
          ? `${(ic.distanceMeters / 1000).toFixed(1)}km`
          : `${ic.distanceMeters}m`;
      const weightText = typeof ic.weightScore === 'number' ? ` · ${ic.weightScore}점` : '';
      const isPlanned = ic.status === 'planned';
      const isActive = selectedIcForRadius?.name === ic.name;

      const handleSelectIc = (ev: LType.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(ev);
        setSelectedIcForRadius((prev) => (prev?.name === ic.name ? null : ic));
      };

      const pinFill = isPlanned
        ? isActive
          ? '#EA580C'
          : '#F59E0B'
        : isActive
        ? '#1D4ED8'
        : '#2563EB';
      const marker = L.circleMarker([ic.lat, ic.lng], {
        radius: isActive ? 10 : 8,
        color: '#FFFFFF',
        weight: 2.5,
        fillColor: pinFill,
        fillOpacity: 0.95,
      });
      marker.bindPopup(
        isPlanned
          ? `<div style="min-width:205px;font-size:12px;line-height:1.45;color:#0f172a;">
              <div style="font-weight:800;color:#c2410c;margin-bottom:3px;">[개통 예정 IC] ${ic.name}</div>
              ${ic.routeName ? `<div>노선: <b>${ic.routeName}</b></div>` : ''}
              ${ic.expectedOpenYear ? `<div>개통 목표: <b style="color:#d97706;">${ic.expectedOpenYear}</b></div>` : ''}
              <div>직선거리: <b>${distText}</b> (${ic.distanceTier || '접근권'})</div>
              <div>미래 가중치: <b style="color:#d97706;">${ic.weightScore ?? '-'}점 / 100점</b></div>
              <div style="margin-top:4px;font-size:11px;color:#475569;">핀을 누르면 미래가치 반경(1.5·3·6km)이 표시됩니다.</div>
            </div>`
          : `<div style="min-width:190px;font-size:12px;line-height:1.45;color:#0f172a;">
              <div style="font-weight:800;color:#1d4ed8;margin-bottom:3px;">[고속도로 IC] ${ic.name}</div>
              <div>직선거리: <b>${distText}</b> (${ic.distanceTier || '접근권'})</div>
              <div>거리 가중치: <b style="color:#059669;">${ic.weightScore ?? '-'}점 / 100점</b></div>
              <div style="margin-top:4px;font-size:11px;color:#475569;">핀을 누르면 1.5·3·6km 가중치 반경이 표시됩니다.</div>
            </div>`
      );
      marker.on('click', handleSelectIc);
      marker.addTo(icLayer);

      // 모바일에서도 호버 없이 바로 읽히는 상시 가중치 알약 라벨 (개통 예정은 주황/앰버 구분)
      const badgeBg = isPlanned
        ? isActive
          ? '#EA580C'
          : 'rgba(255,251,235,0.96)'
        : isActive
        ? '#1D4ED8'
        : 'rgba(255,255,255,0.95)';
      const badgeBorder = isPlanned ? '#EA580C' : '#2563EB';
      const badgeTextColor = isActive ? '#FFFFFF' : isPlanned ? '#9A3412' : '#1E3A8A';
      const badgeLabel = isPlanned
        ? `[예정] ${ic.name.replace('(예정)', '')}${ic.expectedOpenYear ? `(${ic.expectedOpenYear})` : ''} · ${distText}`
        : `${ic.name} · ${distText}${weightText}`;

      const badgeIcon = L.divIcon({
        className: 'ic-pin-badge',
        html: `<div style="display:inline-flex;align-items:center;gap:3px;white-space:nowrap;transform:translate(-50%,-135%);padding:2px 7px;border-radius:9999px;background:${badgeBg};border:1.5px ${
          isPlanned ? 'dashed' : 'solid'
        } ${badgeBorder};color:${badgeTextColor};font-size:10px;font-weight:800;box-shadow:0 2px 6px rgba(15,23,42,0.18);cursor:pointer;">${badgeLabel}</div>`,
        iconSize: [0, 0],
      });
      const badgeMarker = L.marker([ic.lat, ic.lng], { icon: badgeIcon });
      badgeMarker.on('click', handleSelectIc);
      badgeMarker.addTo(icLayer);
    }
  }, [mapReady, vworldInfo?.highwayICs, showIcPins, selectedIcForRadius]);

  // 선택된 IC 중심 1.5km(초근접) · 3km(핵심접근권) · 6km(유효생활권) 가중치 반경 원 렌더링
  useEffect(() => {
    const map = mapInstanceRef.current;
    const L = leafletRef.current;
    const icRadiusLayer = icRadiusLayerRef.current;
    if (!map || !L || !icRadiusLayer || !mapReady) return;

    icRadiusLayer.clearLayers();
    if (!selectedIcForRadius) return;

    const ic = selectedIcForRadius;
    const midLat = (centerLat + ic.lat) / 2;
    const midLng = (centerLng + ic.lng) / 2;
    map.setView([midLat, midLng], 12, { animate: true });

    const isPlanned = ic.status === 'planned';
    const icRings = isPlanned
      ? [
          { radius: 1500, color: '#EA580C', bg: '#FFF7ED', text: '#C2410C', label: '미래 1.5km 초근접(+2점)' },
          { radius: 3000, color: '#F59E0B', bg: '#FFFBEB', text: '#B45309', label: '미래 3km 핵심접근(+1~2점)' },
          { radius: 6000, color: '#A855F7', bg: '#FAF5FF', text: '#7E22CE', label: '미래 6km 수혜생활권' },
        ]
      : [
          { radius: 1500, color: '#2563EB', bg: '#EFF6FF', text: '#1D4ED8', label: '1.5km 초근접(95~100점)' },
          { radius: 3000, color: '#059669', bg: '#ECFDF5', text: '#047857', label: '3km 핵심접근(75~94점)' },
          { radius: 6000, color: '#D97706', bg: '#FFFBEB', text: '#B45309', label: '6km 생활권(45~74점)' },
        ];
    for (const r of icRings) {
      L.circle([ic.lat, ic.lng], {
        radius: r.radius,
        color: r.color,
        weight: 2,
        dashArray: '6 5',
        fillColor: r.color,
        fillOpacity: 0.04,
        interactive: false,
      }).addTo(icRadiusLayer);

      const labelLat = ic.lat + r.radius / 111320;
      const labelIcon = L.divIcon({
        className: 'ic-radius-ring-label',
        html: `<div style="display:inline-block;white-space:nowrap;transform:translate(-50%,-50%);padding:2px 7px;border-radius:9999px;background:${r.bg};border:1.5px solid ${r.color};color:${r.text};font-size:10px;font-weight:800;box-shadow:0 1px 4px rgba(15,23,42,0.18);">${r.label}</div>`,
        iconSize: [0, 0],
      });
      L.marker([labelLat, ic.lng], {
        icon: labelIcon,
        interactive: false,
      }).addTo(icRadiusLayer);
    }
  }, [mapReady, selectedIcForRadius, centerLat, centerLng]);

  // 기피·입지 영향권 반경(300m / 500m / 1km) 서클 오버레이 렌더링 + 자동 줌 아웃 및 상시 라벨
  useEffect(() => {
    const map = mapInstanceRef.current;
    const L = leafletRef.current;
    const radiusLayer = radiusLayerRef.current;
    if (!map || !L || !radiusLayer || !mapReady) return;

    radiusLayer.clearLayers();
    if (!hasValidCenter) return;
    if (!showRadiusOverlay) {
      if (map.getZoom() <= 14) {
        map.setView([centerLat, centerLng], 17, { animate: true });
      }
      return;
    }

    // 1km 반경이 화면 안에 한눈에 들어오도록 줌 레벨 14로 자동 축소
    map.setView([centerLat, centerLng], 14, { animate: true });

    const rings = [
      { radius: 300, color: '#F43F5E', bg: '#FFF1F2', text: '#BE123C', label: '300m 초근접' },
      { radius: 500, color: '#F59E0B', bg: '#FFFBEB', text: '#B45309', label: '500m 도보권' },
      { radius: 1000, color: '#0284C7', bg: '#F0F9FF', text: '#0369A1', label: '1km 생활권' },
    ];
    for (const r of rings) {
      L.circle([centerLat, centerLng], {
        radius: r.radius,
        color: r.color,
        weight: 2.5,
        dashArray: '6 5',
        fillColor: r.color,
        fillOpacity: 0.05,
        interactive: false,
      }).addTo(radiusLayer);

      // 각 반경 원의 북쪽(12시 방향) 경계선에 거리 라벨 배지 고정 표시
      const labelLat = centerLat + r.radius / 111320;
      const labelIcon = L.divIcon({
        className: 'radius-ring-label',
        html: `<div style="display:inline-block;white-space:nowrap;transform:translate(-50%,-50%);padding:2px 7px;border-radius:9999px;background:${r.bg};border:1.5px solid ${r.color};color:${r.text};font-size:10px;font-weight:800;box-shadow:0 1px 4px rgba(15,23,42,0.18);">${r.label}</div>`,
        iconSize: [0, 0],
      });
      L.marker([labelLat, centerLng], {
        icon: labelIcon,
        interactive: false,
      }).addTo(radiusLayer);
    }
  }, [mapReady, centerLat, centerLng, showRadiusOverlay, hasValidCenter]);

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-[0_6px_24px_rgba(15,23,42,0.06)] space-y-3.5">
      {/* 상단 헤더 & 3D 에셋 + 레이어 컨트롤 */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <Image
            src="/assets/map-pin-3d.jpg"
            alt="3D 지적도 필지 보드"
            width={44}
            height={44}
            className="h-11 w-11 shrink-0 rounded-xl object-cover border border-slate-200/80 shadow-sm"
          />
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              {isPersonal
                ? '생활권 · 통학 · 전세위험 위성지도'
                : '실시간 위성·지적도 필지 탐색기'}
            </h2>
            <p className="text-[11px] text-slate-500">
              {isPersonal
                ? '도보 반경(300m/500m/1km)으로 학교·교통·기피시설과 경매 주의 구간을 확인하세요.'
                : data.lotAddress
                ? `'${data.lotAddress}' 기준 표시 중 · 다른 필지를 터치하면 즉시 재조회됩니다.`
                : '상세 지번 미입력 상태 · 지번을 입력하거나 지도에서 필지를 터치해야 필지 분석·가설계가 열립니다.'}
            </p>
          </div>
        </div>

        {/* 1-Tap 핵심 레이어(위성/일반·지적선) + 추가 레이어(용도·공매핀) 컴팩트 드로어 */}
        <div className="relative flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMapMode('satellite')}
            className={`min-h-[38px] inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
              mapMode === 'satellite'
                ? isPersonal
                  ? 'border-sky-600 bg-sky-600 text-white shadow-sm'
                  : 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
            }`}
          >
            <Satellite className="h-3.5 w-3.5" />
            항공위성
          </button>
          <button
            type="button"
            onClick={() => setMapMode('base')}
            className={`min-h-[38px] inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
              mapMode === 'base'
                ? isPersonal
                  ? 'border-sky-600 bg-sky-600 text-white shadow-sm'
                  : 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
            일반지도
          </button>
          {!isPersonal && (
            <button
              type="button"
              onClick={() => setShowCadastral((v) => !v)}
              className={`min-h-[38px] inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                showCadastral
                  ? 'border-amber-300 bg-amber-50 text-amber-800'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              지적선
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsLayerDrawerOpen((v) => !v)}
            className={`min-h-[38px] inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
              showZoning || showAuctionPins
                ? 'border-sky-300 bg-sky-50 text-sky-800'
                : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>옵션</span>
            {(data.officialData?.onbidAuction?.sampleItems?.length ?? 0) > 0 && showAuctionPins && (
              <span className="rounded-full bg-orange-500 px-1.5 text-[10px] font-extrabold text-white tabular-nums">
                공매 {data.officialData?.onbidAuction?.sampleItems?.length}
              </span>
            )}
            {(vworldInfo?.highwayICs?.length ?? 0) > 0 && showIcPins && (
              <span className="rounded-full bg-blue-600 px-1.5 text-[10px] font-extrabold text-white tabular-nums">
                IC {vworldInfo?.highwayICs?.length}
              </span>
            )}
          </button>

          {isLayerDrawerOpen && (
            <div className="absolute right-0 top-11 z-[420] flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
              <button
                type="button"
                onClick={() => setShowZoning((v) => !v)}
                className={`min-h-[36px] inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-bold transition ${
                  showZoning
                    ? 'border-sky-400 bg-sky-50 text-sky-800'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                용도지역도
              </button>
              <button
                type="button"
                onClick={() => {
                  const count = data.officialData?.onbidAuction?.sampleItems?.length ?? 0;
                  if (count === 0) {
                    setClickHintMsg('현재 조회된 시·군·구 반경 내 진행 중인 온비드 공매 물건이 없습니다.');
                    return;
                  }
                  setShowAuctionPins((v) => !v);
                }}
                className={`min-h-[36px] inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-bold transition ${
                  showAuctionPins && (data.officialData?.onbidAuction?.sampleItems?.length ?? 0) > 0
                    ? 'border-orange-400 bg-orange-50 text-orange-800'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                <Gavel className="h-3.5 w-3.5" />
                공매핀 ({data.officialData?.onbidAuction?.sampleItems?.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setShowIcPins((v) => !v)}
                className={`min-h-[36px] inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-bold transition ${
                  showIcPins
                    ? 'border-blue-400 bg-blue-50 text-blue-800'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                고속도로 IC ({vworldInfo?.highwayICs?.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setShowRadiusOverlay((v) => !v)}
                className={`min-h-[36px] inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-bold transition ${
                  showRadiusOverlay
                    ? 'border-rose-400 bg-rose-50 text-rose-800'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                반경(300·500·1km)
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 실제 Leaflet 지도 캔버스 */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
        <div ref={mapContainerRef} className="h-[300px] sm:h-[420px] w-full z-0" />

        {!hasValidCenter && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-[405] rounded-full border border-amber-200 bg-white/95 px-3.5 py-1.5 text-[11px] font-bold text-amber-800 shadow-md">
            위치 좌표 확인 중입니다 (지번을 입력하면 정밀 위치로 이동합니다)
          </div>
        )}

        {isFetchingParcel && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[400] inline-flex items-center gap-2 rounded-full border border-amber-200 bg-white/95 px-3.5 py-1.5 text-xs font-bold text-amber-700 shadow-lg">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            필지·공시지가·용도지역 조회 중...
          </div>
        )}

        {selectedIcForRadius && (
          <div
            onClick={(e) => e.stopPropagation()}
            className={`absolute top-3 left-1/2 -translate-x-1/2 z-[415] inline-flex items-center gap-2 rounded-full border bg-white/95 px-3 py-1 text-[11px] font-extrabold shadow-lg backdrop-blur-sm ${
              selectedIcForRadius.status === 'planned'
                ? 'border-orange-300 text-orange-800'
                : 'border-blue-300 text-blue-800'
            }`}
          >
            <span>
              {selectedIcForRadius.name}{' '}
              {selectedIcForRadius.status === 'planned'
                ? `미래반경(${selectedIcForRadius.expectedOpenYear || '개통예정'})`
                : '가중치 반경(1.5·3·6km)'}
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedIcForRadius(null);
                mapInstanceRef.current?.setView([centerLat, centerLng], 16, { animate: true });
              }}
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                selectedIcForRadius.status === 'planned'
                  ? 'bg-orange-100 hover:bg-orange-200 text-orange-900'
                  : 'bg-blue-100 hover:bg-blue-200 text-blue-900'
              }`}
            >
              닫기 ✕
            </button>
          </div>
        )}

        {hasTileError && (
          <div className="absolute top-3 right-3 z-[410] flex items-center gap-2 rounded-xl border border-amber-200 bg-white/95 px-3 py-1.5 shadow-md backdrop-blur-sm">
            <span className="text-[11px] font-bold text-slate-700">
              일부 지도 타일 지연
            </span>
            <button
              type="button"
              onClick={() => {
                setHasTileError(false);
                baseLayersRef.current?.satellite.redraw();
                baseLayersRef.current?.base.redraw();
                mapInstanceRef.current?.invalidateSize();
              }}
              className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-[11px] font-extrabold text-white transition"
            >
              새로고침
            </button>
          </div>
        )}

        {!selectedParcel && !selectedFeatureInfo && (
          <div className="pointer-events-none absolute bottom-7 left-3 z-[400] rounded-lg bg-white/90 border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-800 flex items-center gap-1.5 shadow-sm backdrop-blur-sm">
            <MousePointerClick className="h-3.5 w-3.5 text-amber-600 shrink-0" />
            <span>지도 위 필지·핀을 클릭하면 상세 정보가 열립니다</span>
          </div>
        )}

        {/* 공매·인프라 핀 선택 시 통합 싱크 바텀시트 */}
        {selectedFeatureInfo && !selectedParcel && (
          <div
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            className="relative mt-2 sm:mt-0 sm:absolute sm:inset-x-2.5 sm:bottom-2.5 z-[430] rounded-2xl border border-sky-300 bg-white/95 backdrop-blur-md p-3 shadow-xl space-y-1"
          >
            <div className="sm:hidden mx-auto mb-1 h-1 w-10 rounded-full bg-slate-300" />
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                  {selectedFeatureInfo.title}
                </p>
                <p className="text-[11px] font-bold text-sky-700">{selectedFeatureInfo.subtitle}</p>
              </div>
              <button
                type="button"
                aria-label="핀 정보 닫기"
                onClick={() => setSelectedFeatureInfo(null)}
                className="min-h-[32px] w-8 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">{selectedFeatureInfo.detail}</p>
          </div>
        )}

        {/* 지도 내 접이식 미니 바텀시트 (모바일에서는 지도 아래 분리 카드로 0% 가림 유지) */}
        {selectedParcel && (
          <div
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            className="relative mt-2 sm:mt-0 sm:absolute sm:inset-x-2.5 sm:bottom-2.5 z-[430] rounded-2xl border border-amber-300 bg-white/95 backdrop-blur-md p-3 shadow-xl space-y-2 sm:max-h-[62%] overflow-y-auto"
          >
            <div className="sm:hidden mx-auto mb-1 h-1 w-10 rounded-full bg-slate-300" />
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                  <span className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                    {selectedParcel.addr || selectedParcel.jibun}
                  </span>
                  {selectedParcel.jimok && (
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                      지목: {selectedParcel.jimok}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                  {selectedParcel.areaPyeong.toLocaleString('ko-KR')}평 ({selectedParcel.areaSqm.toLocaleString('ko-KR')}㎡) ·{' '}
                  {selectedParcel.officialPricePerPyeongManwon != null
                    ? `공시지가 평당 ${selectedParcel.officialPricePerPyeongManwon.toLocaleString('ko-KR')}만`
                    : '공시지가 미조회'}
                  {selectedParcel.landUseZones.length > 0 ? ` · ${selectedParcel.landUseZones[0]}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {onSelectLotForAnalysis && (selectedParcel.addr || selectedParcel.jibun) && (
                  <button
                    type="button"
                    onClick={() => {
                      const rawAddr = (selectedParcel.jibun || selectedParcel.addr || '').trim();
                      // 1) 앞에 붙은 시/도·구/군·읍/면/동 이름 제거 (동명 중복 방지)
                      const regionTokens = data.region.trim().split(/\s+/);
                      const lastDong = regionTokens[regionTokens.length - 1] || '';
                      let cleanLot = rawAddr.startsWith(data.region)
                        ? rawAddr.slice(data.region.length).trim()
                        : rawAddr;
                      if (lastDong && cleanLot.startsWith(lastDong)) {
                        cleanLot = cleanLot.slice(lastDong.length).trim();
                      }
                      // 2) 브이월드 지적도 지번 끝의 지목 한글 1글자 제거 (예: '12대' -> '12', '285전' -> '285')
                      cleanLot = cleanLot
                        .replace(/[대전답과목임광염공장학철도제천구유양수체사종묘잡]$/, '')
                        .trim();
                      onSelectLotForAnalysis(cleanLot || selectedParcel.jibun || selectedParcel.addr);
                    }}
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-[11px] font-extrabold text-white transition shadow-sm"
                  >
                    <Search className="h-3 w-3" />
                    정밀 분석
                  </button>
                )}
                <button
                  type="button"
                  aria-label="필지 상세 접기/펼치기"
                  onClick={() => setIsSheetExpanded((v) => !v)}
                  className="min-h-[36px] inline-flex items-center gap-0.5 rounded-xl border border-slate-200 bg-slate-50 px-2 text-[11px] font-bold text-slate-700"
                >
                  {isSheetExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  aria-label="선택 필지 닫기"
                  onClick={() => {
                    setSelectedParcel(null);
                    highlightLayerRef.current?.clearLayers();
                  }}
                  className="min-h-[36px] w-8 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-900"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {isSheetExpanded && (
              <div className="pt-2 border-t border-slate-200 space-y-2 animate-fadeIn">
                <p className="text-[10px] text-slate-500">
                  PNU: {selectedParcel.pnu || '-'} · 용도: {selectedParcel.landUseZones.join(', ') || '미확인'}
                </p>
                {vworldInfo?.regulatoryAlerts && vworldInfo.regulatoryAlerts.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {vworldInfo.regulatoryAlerts.map((alert, idx) => (
                      <span
                        key={idx}
                        className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700"
                      >
                        ⚠️ {isPersonal ? `생활·규제 주의: ${alert}` : alert}
                      </span>
                    ))}
                  </div>
                )}
                {selectedParcel.buildingInfo && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[11px] space-y-1">
                    <span className="inline-flex items-center gap-1 font-bold text-slate-800">
                      <Building2 className="h-3.5 w-3.5 text-sky-600" />
                      건축물대장 표제부
                    </span>
                    {selectedParcel.buildingInfo.status === 'live' ? (
                      <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-700">
                        <div>
                          건물·용도: <b>{selectedParcel.buildingInfo.bldNm || selectedParcel.buildingInfo.mainPurpsCdNm || '-'}</b>
                        </div>
                        <div>
                          연면적: <b>{selectedParcel.buildingInfo.totAreaSqm ? `${selectedParcel.buildingInfo.totAreaSqm.toLocaleString('ko-KR')}㎡` : '-'}</b>
                        </div>
                        <div>
                          규모: <b>지상 {selectedParcel.buildingInfo.grndFlrCnt ?? '-'}층</b>
                        </div>
                        <div>
                          사용승인:{' '}
                          <b>{selectedParcel.buildingInfo.useAprDay || '-'}</b>
                          {(() => {
                            const rawYear = String(selectedParcel.buildingInfo.useAprDay || '').slice(0, 4);
                            const yr = Number(rawYear);
                            const age = yr >= 1950 && yr <= new Date().getFullYear() ? new Date().getFullYear() - yr : null;
                            return age !== null ? (
                              <span className="ml-1 rounded bg-sky-100 px-1 py-0.5 text-[9px] font-extrabold text-sky-800">
                                준공 {age}년차
                              </span>
                            ) : null;
                          })()}
                        </div>
                      </div>
                    ) : selectedParcel.buildingInfo.status === 'empty' ? (
                      <p className="text-[10px] text-slate-500">
                        등록된 건축물이 없는 토지(나대지·임야 등)입니다.
                      </p>
                    ) : (
                      <p className="text-[10px] text-slate-500">
                        공공데이터포털에서 &apos;건축HUB 건축물대장정보 서비스&apos; 활용신청 시 주용도·연면적·사용승인일이 자동 표시됩니다.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 실제 지도에 현재 표시 중인 레이어만 동적으로 범례 표시 */}
      {(() => {
        const hasBaseMarker = Boolean(vworldInfo || geocodedCenter);
        const hasSelected = Boolean(selectedParcel);
        const hasAuction =
          showAuctionPins && (data.officialData?.onbidAuction?.sampleItems?.length ?? 0) > 0;
        const basePrice =
          vworldInfo?.officialLandPricePerPyeongManwon ??
          fallbackBaseParcel?.officialPricePerPyeongManwon;
        const baseZone =
          vworldInfo?.landUseZones[0] ?? fallbackBaseParcel?.landUseZones[0];
        if (!hasBaseMarker && !hasSelected && !hasAuction && !showZoning && !showRadiusOverlay && !basePrice) {
          return null;
        }
        return (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-700">
            <div className="flex flex-wrap items-center gap-2.5">
              {hasBaseMarker && (
                <span className="inline-flex items-center gap-1 font-bold">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500 inline-block" />
                  기준·합필 필지
                </span>
              )}
              {hasSelected && (
                <span className="inline-flex items-center gap-1 font-bold">
                  <span className="h-2.5 w-2.5 rounded-sm bg-amber-500 inline-block" />
                  선택 필지(공시지가·건폐율)
                </span>
              )}
              {hasAuction && (
                <span className="inline-flex items-center gap-1 font-bold">
                  <span className="h-2.5 w-2.5 rounded-full bg-orange-500 inline-block" />
                  온비드 공매
                </span>
              )}
              {showZoning && (
                <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                  <span className="h-2.5 w-2.5 rounded-sm border border-sky-400 bg-sky-100 inline-block" />
                  용도지역(주거·상업·공업·녹지)
                </span>
              )}
              {showRadiusOverlay && (
                <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                  <span className="h-2.5 w-2.5 rounded-full border-2 border-dashed border-rose-500 inline-block" />
                  입지 반경(300m·500m·1km)
                </span>
              )}
            </div>
            {basePrice && (
              <span className="font-extrabold text-emerald-700 tabular-nums">
                기준 공시지가 평당 {basePrice.toLocaleString('ko-KR')}만 원
                {baseZone ? ` · ${baseZone}` : ''}
              </span>
            )}
          </div>
        );
      })()}

      {clickHintMsg && !selectedParcel && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
          {clickHintMsg}
        </p>
      )}
    </section>
  );
}
