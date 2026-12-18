'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { MassingSimulationResult } from '@/lib/massingEngine';
import { PropertyType } from '@/types/analysis';

interface WebGLMassingViewerProps {
  sim: MassingSimulationResult;
  propertyType: PropertyType;
  /** 사업지 실제 위도 (미입력 시 서울 37.5°N 기준) */
  lat?: number;
  /** B2B 다크/라이트 캔버스 테마 */
  theme?: 'light' | 'dark';
}

type SeasonType = 'winter' | 'equinox' | 'summer';

const SEASON_META: Record<
  SeasonType,
  { label: string; shortLabel: string; declDeg: number; desc: string }
> = {
  winter: {
    label: '겨울(동지 12/22 · 그림자 제일 긴 날)',
    shortLabel: '겨울 (동지)',
    declDeg: -23.44,
    desc: '1년 중 해가 가장 낮고 그림자가 제일 길어서 햇빛 조건을 가장 깐깐하게 보는 날',
  },
  equinox: {
    label: '봄·가을 (3·9월 평균)',
    shortLabel: '봄·가을',
    declDeg: 0,
    desc: '해가 정동에서 떠서 정서로 지는 보통 계절 기준',
  },
  summer: {
    label: '여름(하지 6/21 · 햇빛 제일 좋은 날)',
    shortLabel: '여름 (하지)',
    declDeg: 23.44,
    desc: '해가 가장 높이 떠서 그림자가 짧고 집집마다 햇빛이 가장 잘 드는 날',
  },
};

/**
 * 서울 위도(37.5°N) 기준 계절·시각별 태양 고도각(altitude)과 방위각(azimuth) 계산
 * 반환 벡터는 Three.js 월드 좌표(-Z = 북, +Z = 남, +X = 동, -X = 서, +Y = 상) 기준 태양 방향 단위벡터
 */
function computeSunPosition(season: SeasonType, hour: number, latDeg = 37.5) {
  const latRad = (latDeg * Math.PI) / 180;
  const declRad = (SEASON_META[season].declDeg * Math.PI) / 180;
  const hourAngleRad = ((hour - 12) * 15 * Math.PI) / 180;

  const sinAlt =
    Math.sin(latRad) * Math.sin(declRad) +
    Math.cos(latRad) * Math.cos(declRad) * Math.cos(hourAngleRad);
  const altRad = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const altDeg = (altRad * 180) / Math.PI;

  // 방위각(남=0, 동=-90, 서=+90 기준 수평 투영)
  const cosAlt = Math.max(0.001, Math.cos(altRad));
  const sinAz = (Math.cos(declRad) * Math.sin(hourAngleRad)) / cosAlt;
  const cosAz =
    (Math.sin(altRad) * Math.sin(latRad) - Math.sin(declRad)) /
    (cosAlt * Math.cos(latRad));

  // Three.js: +Z=남, -Z=북, +X=동(오전), -X=서(오후)
  // 방위각 공식에서 오전(hour<12)은 hourAngle<0 -> sinAz<0이므로 동쪽(+X)에 맞추기 위해 -sinAz 사용
  const dirX = -sinAz * cosAlt;
  const dirY = Math.max(0.06, Math.sin(altRad));
  const dirZ = cosAz * cosAlt;

  // 그림자 배율 (건물 높이 1m당 지면에 맺히는 그림자 길이)
  const effectiveAltRad = Math.max((6 * Math.PI) / 180, altRad);
  const shadowRatio = 1 / Math.tan(effectiveAltRad);

  return {
    altDeg: Math.max(0, altDeg),
    shadowRatio,
    dirX,
    dirY,
    dirZ,
  };
}

/**
 * 두 건물 사이의 동간 음영 간섭률(%)을 태양 투영 기반으로 계산
 */
function analyzeSolarInterference(
  buildings: MassingSimulationResult['buildings'],
  season: SeasonType,
  hour: number,
  latDeg = 37.5,
  propertyType: PropertyType = 'apt_large'
) {
  if (buildings.length === 0) {
    return {
      shadedRatioPercent: 0,
      shadedIndices: [] as number[],
      maxHeightMeters: 0,
      northSetbackMeters: 0,
      daylightHoursEstimate: 0,
      status: 'good' as const,
      setbackNotice: '',
    };
  }

  const sun = computeSunPosition(season, hour, latDeg);
  const maxFloors = Math.max(...buildings.map((b) => b.floors));
  const maxHeightMeters = Number((maxFloors * 2.9).toFixed(1));
  // 2026년 11월 시행 정북방향 일조 사선제한 개정 (주거지역 한정: 10m 이하 1.5m, 10m 초과~17m 이하 5.0m 고정, 17m 초과 H/2)
  const isResidential = !['commercial', 'factory_warehouse', 'data_center'].includes(
    propertyType
  );
  const northSetbackMeters = !isResidential
    ? 0
    : maxHeightMeters <= 10
    ? 1.5
    : maxHeightMeters <= 17
    ? 5.0
    : Number((maxHeightMeters * 0.5).toFixed(1));
  const setbackNotice = !isResidential
    ? '비주거지역은 정북일조 사선제한 미적용 (인접 대지 경계 이격만 준수)'
    : maxHeightMeters > 10 && maxHeightMeters <= 17
    ? '2026.11 개정 기준(10~17m 이하 5m · 지자체 조례 완화 여부 확인)'
    : '2026.11 개정 정북일조 기준(10m↓ 1.5m / 17m↑ H/2)';
  void setbackNotice;

  // 그림자 투영 방향 (태양 반대 방향, Three.js 좌표 기준)
  const sx = (-sun.dirX / Math.max(0.15, sun.dirY));
  const sz = (-sun.dirZ / Math.max(0.15, sun.dirY));

  let shadedCount = 0;
  const shadedIndices: number[] = [];
  if (buildings.length > 1) {
    for (let i = 0; i < buildings.length; i++) {
      const target = buildings[i];
      const txCenter = target.x + target.width / 2;
      const tzCenter = -(target.y + target.height / 2);

      let isShaded = false;
      for (let j = 0; j < buildings.length; j++) {
        if (i === j) continue;
        const caster = buildings[j];
        const casterH = caster.floors * 2.9;
        // 투영된 그림자 박스가 target 중심 근처를 덮는지 근사 판정
        const shadowCenterX = caster.x + caster.width / 2 + (sx * casterH) * 0.5;
        const shadowCenterZ = -(caster.y + caster.height / 2) + (sz * casterH) * 0.5;
        const halfSpanX = caster.width / 2 + Math.abs(sx * casterH) * 0.5;
        const halfSpanZ = caster.height / 2 + Math.abs(sz * casterH) * 0.5;

        if (
          Math.abs(txCenter - shadowCenterX) <= halfSpanX &&
          Math.abs(tzCenter - shadowCenterZ) <= halfSpanZ
        ) {
          isShaded = true;
          break;
        }
      }
      if (isShaded) {
        shadedCount += 1;
        shadedIndices.push(i);
      }
    }
  }

  const shadedRatioPercent =
    buildings.length > 1 ? Math.round((shadedCount / buildings.length) * 100) : 0;

  // 09:00 ~ 15:00 (6시간) 중 음영 간섭 비율에 따른 평균 연속 일조시간 추정
  let clearSlots = 0;
  for (let h = 9; h <= 15; h += 0.5) {
    const s = computeSunPosition(season, h, latDeg);
    if (s.altDeg >= 12) {
      // 동간 거리가 그림자 길이보다 크면 가점
      clearSlots += shadedRatioPercent <= 25 ? 0.5 : shadedRatioPercent <= 50 ? 0.35 : 0.2;
    }
  }
  const daylightHoursEstimate = Number(Math.min(6, Math.max(1.5, clearSlots)).toFixed(1));

  const status =
    shadedRatioPercent <= 25 && daylightHoursEstimate >= 3.5
      ? ('good' as const)
      : shadedRatioPercent <= 50
      ? ('caution' as const)
      : ('warn' as const);

  return {
    shadedRatioPercent,
    shadedIndices,
    maxHeightMeters,
    northSetbackMeters,
    daylightHoursEstimate,
    status,
  };
}

/**
 * 건축 모형용 절차적(Procedural) 창호·슬래브 파사드 텍스처 생성
 */
function createBuildingFacadeTexture(
  THREE: typeof import('three'),
  floors: number,
  propertyType: PropertyType
) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const isCommercial = propertyType === 'commercial' || propertyType === 'officetel';
  const isIndustrial =
    propertyType === 'factory_warehouse' || propertyType === 'data_center';

  // 외벽 기본 톤 (모던 건축 모형: 밝은 웜그레이 / 커튼월 블루그레이 / 테크 슬레이트)
  ctx.fillStyle = isIndustrial ? '#CBD5E1' : isCommercial ? '#E2E8F0' : '#F1F5F9';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const visibleFloors = Math.max(2, Math.min(35, floors));
  const floorPx = canvas.height / visibleFloors;

  for (let f = 0; f < visibleFloors; f++) {
    const yTop = f * floorPx;
    const isGround = f === visibleFloors - 1;

    // 층간 슬래브 라인
    ctx.fillStyle = isIndustrial ? '#94A3B8' : '#CBD5E1';
    ctx.fillRect(0, yTop, canvas.width, Math.max(1.5, floorPx * 0.14));

    // 창호/발코니 유리 띠
    const cols = isIndustrial ? 4 : isCommercial ? 8 : 6;
    const marginX = canvas.width * 0.06;
    const usableW = canvas.width - marginX * 2;
    const cellW = usableW / cols;

    for (let c = 0; c < cols; c++) {
      const wx = marginX + c * cellW + cellW * 0.14;
      const ww = cellW * 0.72;
      const wy = yTop + floorPx * 0.24;
      const wh = floorPx * (isGround ? 0.65 : 0.58);

      ctx.fillStyle = isGround
        ? '#0F766E'
        : isCommercial
        ? '#0284C7'
        : isIndustrial
        ? '#334155'
        : '#0D9488';
      ctx.fillRect(wx, wy, ww, wh);

      // 유리 하이라이트
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(wx, wy, ww * 0.35, wh);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 지반 위 방위 라벨(N·S·E·W) 스프라이트 생성
 */
function createCompassSprite(
  THREE: typeof import('three'),
  text: string,
  bgColor: string,
  textColor: string
) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgColor;
    ctx.beginPath();
    ctx.roundRect(8, 8, 112, 48, 20);
    ctx.fill();
    ctx.font = 'bold 28px sans-serif';
    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 64, 33);
  }
  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  return new THREE.Sprite(mat);
}

/**
 * Three.js 기반 고품질 건축 매스 + 실제 계절·시간대별 일조권·그림자 시뮬레이터
 */
export default function WebGLMassingViewer({
  sim,
  propertyType,
  lat = 37.5,
  theme = 'light',
}: WebGLMassingViewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const isDark = theme === 'dark';
  const buildingMatsRef = useRef<
    Array<{
      sideMat: { color: { setHex: (h: number) => void } };
      roofMat: { color: { setHex: (h: number) => void } };
      edgeMat: { color: { setHex: (h: number) => void } };
    }>
  >([]);
  const sunLightRef = useRef<{
    position: { set: (x: number, y: number, z: number) => void };
    color: { setHex: (hex: number) => void };
    intensity: number;
  } | null>(null);
  const sunOrbRef = useRef<{
    position: { set: (x: number, y: number, z: number) => void };
    visible: boolean;
  } | null>(null);
  const cameraApiRef = useRef<{
    setPreset: (preset: 'iso' | 'south' | 'north') => void;
  } | null>(null);

  const [season, setSeason] = useState<SeasonType>('winter'); // 기본값: 동지 (법정 일조 기준)
  const [sunHour, setSunHour] = useState<number>(12); // 기본 낮 12:00
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const solarMetrics = useMemo(
    () => analyzeSolarInterference(sim.buildings, season, sunHour, lat, propertyType),
    [sim.buildings, season, sunHour, lat, propertyType]
  );
  const currentSun = useMemo(
    () => computeSunPosition(season, sunHour, lat),
    [season, sunHour, lat]
  );

  // 하루 일조 애니메이션 자동 재생 (07:00 ~ 18:00 반복)
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setSunHour((prev) => {
        const next = prev + 0.25;
        return next > 18 ? 7 : next;
      });
    }, 120);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  // WebGL 씬 초기화 및 건축 모형·대지·방위·태양궤적 렌더링
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;
    let frameId = 0;
    let rendererCleanup: (() => void) | null = null;

    async function initThree() {
      const THREE = await import('three');
      const { OrbitControls } = await import(
        'three/examples/jsm/controls/OrbitControls.js'
      );

      if (cancelled || !container) return;

      const width = container.clientWidth || 520;
      const height = 340;

      // 대지 중심 및 반경 자동 계산 (필지 크기와 무관하게 화면에 꽉 차도록 Auto-Fit)
      const allPts =
        sim.polygons && sim.polygons.length > 0 ? sim.polygons.flat() : sim.polygon;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const p of allPts) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      if (!Number.isFinite(minX)) {
        minX = -30;
        maxX = 30;
        minY = -30;
        maxY = 30;
      }
      const cx = (minX + maxX) / 2;
      const cz = -((minY + maxY) / 2); // +y(북) -> -z
      const span = Math.max(35, maxX - minX, maxY - minY);
      const maxBuildH = Math.max(
        12,
        ...sim.buildings.map((b) => Math.max(5, b.floors * 2.9))
      );
      const camDist = Math.max(span * 1.45, maxBuildH * 2.4, 55);

      const scene = new THREE.Scene();
      const bgHex = isDark ? '#0f172a' : '#eef4f9';
      scene.background = new THREE.Color(bgHex);
      scene.fog = new THREE.Fog(bgHex, camDist * 2.2, camDist * 5.2);

      const camera = new THREE.PerspectiveCamera(40, width / height, 0.5, camDist * 8);
      camera.position.set(cx + camDist * 0.78, camDist * 0.68, cz + camDist * 0.92);

      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.maxPolarAngle = Math.PI / 2.04;
      controls.minDistance = span * 0.35;
      controls.maxDistance = camDist * 3.2;
      controls.target.set(cx, maxBuildH * 0.25, cz);
      controls.update();

      cameraApiRef.current = {
        setPreset: (preset) => {
          if (preset === 'iso') {
            camera.position.set(cx + camDist * 0.78, camDist * 0.68, cz + camDist * 0.92);
          } else if (preset === 'south') {
            // 남쪽(+Z)에서 북쪽(-Z)을 바라보는 정남향 뷰
            camera.position.set(cx, maxBuildH * 0.65 + span * 0.28, cz + camDist * 1.15);
          } else {
            // 북쪽(-Z)에서 그림자 길이를 확인하는 일조 검토 뷰
            camera.position.set(cx + camDist * 0.45, camDist * 0.72, cz - camDist * 1.05);
          }
          controls.target.set(cx, maxBuildH * 0.25, cz);
          controls.update();
        },
      };

      // 스튜디오 하늘광 + 지면 반사광
      const hemi = new THREE.HemisphereLight(0xf8fafc, 0xcbd5e1, 0.72);
      scene.add(hemi);

      const sunLight = new THREE.DirectionalLight(0xfff7ed, 1.85);
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.width = 2048;
      sunLight.shadow.mapSize.height = 2048;
      sunLight.shadow.bias = -0.0005;
      const shadowBound = Math.max(span * 1.6, maxBuildH * 2.2);
      sunLight.shadow.camera.near = 5;
      sunLight.shadow.camera.far = shadowBound * 6;
      sunLight.shadow.camera.left = -shadowBound;
      sunLight.shadow.camera.right = shadowBound;
      sunLight.shadow.camera.top = shadowBound;
      sunLight.shadow.camera.bottom = -shadowBound;
      sunLight.target.position.set(cx, 0, cz);
      scene.add(sunLight);
      scene.add(sunLight.target);
      sunLightRef.current = sunLight;

      // 지반 판 (그림자 선명도를 높이기 위한 깔끔한 밝은 스튜디오 그라운드)
      const groundSize = shadowBound * 4;
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(groundSize, groundSize),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.92 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.set(cx, 0, cz);
      ground.receiveShadow = true;
      scene.add(ground);

      const grid = new THREE.GridHelper(
        Math.round(shadowBound * 3),
        30,
        0x94a3b8,
        0xcbd5e1
      );
      grid.position.set(cx, 0.04, cz);
      scene.add(grid);

      // 방위 나침반 마커 (N 정북 / S 정남 / E 동 / W 서)
      const compassR = span * 0.68 + 8;
      const compassDefs = [
        { label: 'N 정북', x: cx, z: cz - compassR, bg: '#0f172a', fg: '#38bdf8' },
        { label: 'S 정남', x: cx, z: cz + compassR, bg: '#f59e0b', fg: '#ffffff' },
        { label: 'E 동', x: cx + compassR, z: cz, bg: '#ffffff', fg: '#334155' },
        { label: 'W 서', x: cx - compassR, z: cz, bg: '#ffffff', fg: '#334155' },
      ];
      for (const c of compassDefs) {
        const sprite = createCompassSprite(THREE, c.label, c.bg, c.fg);
        const sScale = Math.max(7, span * 0.14);
        sprite.scale.set(sScale * 1.6, sScale * 0.8, 1);
        sprite.position.set(c.x, sScale * 0.45, c.z);
        scene.add(sprite);
      }

      // 3D 태양 궤적 아크 & 태양 구체
      const orbitR = Math.max(span * 1.25, maxBuildH * 2.2);
      const arcPts: Array<InstanceType<typeof THREE.Vector3>> = [];
      for (let h = 6.5; h <= 18; h += 0.5) {
        const p = computeSunPosition(season, h, lat);
        arcPts.push(
          new THREE.Vector3(cx + p.dirX * orbitR, p.dirY * orbitR, cz + p.dirZ * orbitR)
        );
      }
      const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPts);
      const arcLine = new THREE.Line(
        arcGeo,
        new THREE.LineDashedMaterial({
          color: 0xf59e0b,
          dashSize: 3,
          gapSize: 2,
          transparent: true,
          opacity: 0.65,
        })
      );
      arcLine.computeLineDistances();
      scene.add(arcLine);

      const sunOrb = new THREE.Mesh(
        new THREE.SphereGeometry(Math.max(2.2, span * 0.04), 20, 20),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
      );
      scene.add(sunOrb);
      sunOrbRef.current = sunOrb;

      // 필지 경계 폴리곤 (대지 판 + 에메랄드 경계 테두리)
      const targetPolys =
        sim.polygons && sim.polygons.length > 0 ? sim.polygons : [sim.polygon];
      for (const poly of targetPolys) {
        if (poly.length < 3) continue;
        const shape = new THREE.Shape();
        poly.forEach((p, idx) => {
          // rotation.x = -PI/2 적용 시 shape의 (x, y) -> (x, 0, -y)가 되므로 p.y 그대로 입력
          if (idx === 0) shape.moveTo(p.x, p.y);
          else shape.lineTo(p.x, p.y);
        });
        shape.closePath();

        const extrude = new THREE.ExtrudeGeometry(shape, {
          depth: 0.45,
          bevelEnabled: false,
        });
        const siteMesh = new THREE.Mesh(
          extrude,
          new THREE.MeshStandardMaterial({
            color: 0xd1fae5,
            roughness: 0.85,
          })
        );
        siteMesh.rotation.x = -Math.PI / 2;
        siteMesh.position.y = 0.06;
        siteMesh.receiveShadow = true;
        scene.add(siteMesh);

        // 대지 경계선 강조 라인
        const borderPts = poly.map((p) => new THREE.Vector3(p.x, 0.55, -p.y));
        borderPts.push(new THREE.Vector3(poly[0].x, 0.55, -poly[0].y));
        scene.add(
          new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(borderPts),
            new THREE.LineBasicMaterial({ color: 0x059669 })
          )
        );
      }

      // 각 동별 일조 히트맵(0ms 컬러 갱신)을 위해 머티리얼을 동별로 분리 생성해 ref에 보관
      const coreMat = new THREE.MeshStandardMaterial({
        color: isDark ? 0x64748b : 0x94a3b8,
        roughness: 0.5,
      });
      buildingMatsRef.current = [];

      for (const b of sim.buildings) {
        const h = Math.max(4.5, b.floors * 2.9);
        const bx = b.x + b.width / 2;
        const bz = -(b.y + b.height / 2);

        const facadeTex = createBuildingFacadeTexture(THREE, b.floors, propertyType);
        const sideMat = facadeTex
          ? new THREE.MeshStandardMaterial({
              map: facadeTex,
              roughness: 0.35,
              metalness: 0.1,
            })
          : new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.4 });
        const roofMat = new THREE.MeshStandardMaterial({
          color: 0x10b981,
          roughness: 0.65,
        });
        const edgeMat = new THREE.LineBasicMaterial({
          color: isDark ? 0x38bdf8 : 0x334155,
          transparent: true,
          opacity: 0.55,
        });
        buildingMatsRef.current.push({ sideMat, roofMat, edgeMat });

        const boxGeo = new THREE.BoxGeometry(b.width, h, b.height);
        // BoxGeometry 6면: [+x, -x, +y(지붕), -y(바닥), +z, -z]
        const mesh = new THREE.Mesh(boxGeo, [
          sideMat,
          sideMat,
          roofMat,
          roofMat,
          sideMat,
          sideMat,
        ]);
        mesh.position.set(bx, h / 2 + 0.5, bz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        scene.add(mesh);

        const line = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), edgeMat);
        line.position.copy(mesh.position);
        scene.add(line);

        // 옥상 코어/옥탑 (실제 아파트·빌딩 입체감 강조)
        const coreW = Math.max(2, b.width * 0.36);
        const coreD = Math.max(2, b.height * 0.38);
        const coreH = Math.min(3.2, h * 0.14);
        const coreMesh = new THREE.Mesh(
          new THREE.BoxGeometry(coreW, coreH, coreD),
          coreMat
        );
        coreMesh.position.set(bx, h + 0.5 + coreH / 2, bz);
        coreMesh.castShadow = true;
        coreMesh.receiveShadow = true;
        scene.add(coreMesh);
      }

      // 초기 태양 위치 즉시 반영
      const initSun = computeSunPosition(season, sunHour, lat);
      const sunDist = Math.max(span * 2.2, maxBuildH * 3.5);
      sunLight.position.set(
        cx + initSun.dirX * sunDist,
        initSun.dirY * sunDist,
        cz + initSun.dirZ * sunDist
      );
      sunOrb.position.set(
        cx + initSun.dirX * orbitR,
        initSun.dirY * orbitR,
        cz + initSun.dirZ * orbitR
      );

      const animate = () => {
        if (cancelled) return;
        frameId = requestAnimationFrame(animate);
        controls.update();
        renderer.render(scene, camera);
      };
      animate();

      const handleResize = () => {
        if (!container) return;
        const nextW = container.clientWidth || 520;
        camera.aspect = nextW / height;
        camera.updateProjectionMatrix();
        renderer.setSize(nextW, height);
      };
      window.addEventListener('resize', handleResize);

      rendererCleanup = () => {
        window.removeEventListener('resize', handleResize);
        cancelAnimationFrame(frameId);
        controls.dispose();
        buildingMatsRef.current = [];
        // Three.js GPU 자원 누수 방지를 위해 Geometry · 배열 Material · Texture 완전 해제
        scene.traverse((obj) => {
          const item = obj as {
            geometry?: { dispose: () => void };
            material?: unknown;
          };
          if (item.geometry) item.geometry.dispose();
          const mats = Array.isArray(item.material)
            ? item.material
            : item.material
            ? [item.material]
            : [];
          for (const mat of mats) {
            if (!mat || typeof mat !== 'object') continue;
            const rec = mat as Record<string, unknown>;
            for (const val of Object.values(rec)) {
              if (
                val &&
                typeof val === 'object' &&
                'isTexture' in val &&
                typeof (val as { dispose?: () => void }).dispose === 'function'
              ) {
                (val as unknown as { dispose: () => void }).dispose();
              }
            }
            if (typeof (mat as { dispose?: () => void }).dispose === 'function') {
              (mat as { dispose?: () => void }).dispose?.();
            }
          }
        });
        renderer.dispose();
        if (container) container.innerHTML = '';
      };
    }

    initThree();

    return () => {
      cancelled = true;
      if (rendererCleanup) rendererCleanup();
    };
    // season 변경 시 태양 궤적 아크를 다시 그리기 위해 dependency에 포함
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim, propertyType, season, lat, isDark]);

  // 시간대 변경 시 태양광 & 태양 구체 위치 실시간 이동
  useEffect(() => {
    const sun = sunLightRef.current;
    const orb = sunOrbRef.current;
    if (!sun) return;

    const allPts =
      sim.polygons && sim.polygons.length > 0 ? sim.polygons.flat() : sim.polygon;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of allPts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const cx = Number.isFinite(minX) ? (minX + maxX) / 2 : 0;
    const cz = Number.isFinite(minY) ? -((minY + maxY) / 2) : 0;
    const span = Number.isFinite(minX) ? Math.max(35, maxX - minX, maxY - minY) : 60;
    const maxBuildH = Math.max(
      12,
      ...sim.buildings.map((b) => Math.max(5, b.floors * 2.9))
    );
    const sunDist = Math.max(span * 2.2, maxBuildH * 3.5);
    const orbitR = Math.max(span * 1.25, maxBuildH * 2.2);

    const pos = computeSunPosition(season, sunHour, lat);
    sun.position.set(
      cx + pos.dirX * sunDist,
      pos.dirY * sunDist,
      cz + pos.dirZ * sunDist
    );
    if (orb) {
      orb.position.set(
        cx + pos.dirX * orbitR,
        pos.dirY * orbitR,
        cz + pos.dirZ * orbitR
      );
      orb.visible = pos.altDeg > 1;
    }

    if (sunHour <= 8.5 || sunHour >= 16.5) {
      sun.color.setHex(0xfdba74);
      sun.intensity = 1.45;
    } else {
      sun.color.setHex(0xfffbeb);
      sun.intensity = 1.9;
    }

    // 씬 재빌드 없이 0ms로 동별 일조 히트맵 컬러(양호 에메랄드 vs 음영간섭 로즈) 반영
    const shadedSet = new Set(solarMetrics.shadedIndices);
    buildingMatsRef.current.forEach((mats, idx) => {
      const isShaded = shadedSet.has(idx);
      mats.sideMat.color.setHex(isShaded ? 0xfecaca : 0xffffff);
      mats.roofMat.color.setHex(isShaded ? 0xf43f5e : 0x10b981);
      mats.edgeMat.color.setHex(isShaded ? 0xfb7185 : isDark ? 0x38bdf8 : 0x334155);
    });
  }, [sunHour, season, sim, lat, isDark, solarMetrics.shadedIndices]);

  const formatHour = (h: number) => {
    const hh = Math.floor(h);
    const mm = Math.round((h - hh) * 60);
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-3">
      {/* 상단 계절 프리셋 + 카메라 시점 프리셋 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
          {(['winter', 'equinox', 'summer'] as SeasonType[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSeason(s)}
              className={`rounded-lg px-2.5 py-1 transition ${
                season === s
                  ? 'bg-amber-500 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {SEASON_META[s].shortLabel}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => cameraApiRef.current?.setPreset('iso')}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-50"
          >
            조감도
          </button>
          <button
            type="button"
            onClick={() => cameraApiRef.current?.setPreset('south')}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-50"
          >
            정남향 뷰
          </button>
          <button
            type="button"
            onClick={() => cameraApiRef.current?.setPreset('north')}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-50"
          >
            정북 일조뷰
          </button>
          <button
            type="button"
            onClick={() => cameraApiRef.current?.setPreset('iso')}
            title="시점 초기화"
            className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* 3D WebGL 캔버스 */}
      <div className="relative rounded-xl border border-slate-200 bg-[#eef4f9] overflow-hidden">
        <div ref={mountRef} className="w-full h-[340px] cursor-grab active:cursor-grabbing" />
        <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5 rounded-lg bg-white/90 border border-slate-200 px-2.5 py-1 text-[10px] font-bold text-slate-700 shadow-sm backdrop-blur-sm">
          <Compass className="h-3.5 w-3.5 text-sky-600" />
          <span>드래그 회전 · 휠/핀치 확대 · 주황 점선: 태양 궤적</span>
        </div>
      </div>

      {/* 시간대 슬라이더 & 하루 일조 재생 */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPlaying((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                isPlaying
                  ? 'bg-rose-600 text-white'
                  : 'bg-emerald-600 text-white hover:bg-emerald-500'
              }`}
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3 w-3" />
                  정지
                </>
              ) : (
                <>
                  <Play className="h-3 w-3" />
                  일조 재생
                </>
              )}
            </button>
            <span className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-800">
              <Sun className="h-3.5 w-3.5 text-amber-500" />
              {SEASON_META[season].label}
            </span>
          </div>
          <span className="text-xs font-extrabold text-amber-700 tabular-nums">
            {formatHour(sunHour)} (태양 고도 {currentSun.altDeg.toFixed(1)}°)
          </span>
        </div>

        <input
          type="range"
          min={7}
          max={18}
          step={0.25}
          value={sunHour}
          onChange={(e) => {
            setIsPlaying(false);
            setSunHour(Number(e.target.value));
          }}
          className="w-full accent-amber-500"
        />
        <div className="flex justify-between text-[10px] text-slate-500 font-semibold tabular-nums">
          <span>07:00 (일출)</span>
          <span>09:00</span>
          <span>12:00 (정오)</span>
          <span>15:00</span>
          <span>18:00 (일몰)</span>
        </div>
      </div>

      {/* 실시간 일조권 정량 판정 카드 */}
      <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-slate-900">
            햇빛 · 그림자 겹침 분석 리포트
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${
              solarMetrics.status === 'good'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : solarMetrics.status === 'caution'
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            {solarMetrics.status === 'good' ? (
              <ShieldCheck className="h-3.5 w-3.5" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5" />
            )}
            {solarMetrics.status === 'good'
              ? '햇빛 잘 듦 (양호)'
              : solarMetrics.status === 'caution'
              ? '앞 건물 그림자 약간 주의'
              : '겨울 햇빛 가림 주의'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2">
            <p className="text-[10px] font-semibold text-slate-500">그림자 길이</p>
            <p className="text-sm font-extrabold text-slate-900 tabular-nums mt-0.5">
              높이의 {currentSun.shadowRatio.toFixed(2)}배
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2">
            <p className="text-[10px] font-semibold text-slate-500">앞 건물 그림자 가림</p>
            <p className="text-sm font-extrabold text-amber-700 tabular-nums mt-0.5">
              {solarMetrics.shadedRatioPercent}%
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2">
            <p className="text-[10px] font-semibold text-slate-500">북쪽 땅과 띄울 거리</p>
            <p className="text-sm font-extrabold text-sky-700 tabular-nums mt-0.5">
              {solarMetrics.northSetbackMeters}m
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2">
            <p className="text-[10px] font-semibold text-slate-500">낮(9~15시) 햇빛 시간</p>
            <p className="text-sm font-extrabold text-emerald-700 tabular-nums mt-0.5">
              약 {solarMetrics.daylightHoursEstimate}시간
            </p>
          </div>
        </div>

        <p className="text-[11px] text-slate-500 leading-relaxed">
          · 건물 최고 높이 약 {solarMetrics.maxHeightMeters}m 기준으로 북쪽 이웃집 햇빛을 가리지 않으려면 땅 경계에서 최소{' '}
          <strong className={isDark ? 'text-slate-100' : 'text-slate-700'}>
            {solarMetrics.northSetbackMeters}m
          </strong>{' '}
          띄워 지어야 합니다 · {solarMetrics.setbackNotice || SEASON_META[season].desc}
        </p>
      </div>
    </div>
  );
}
