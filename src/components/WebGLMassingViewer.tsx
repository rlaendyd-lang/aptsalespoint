'use client';

import { useEffect, useRef, useState } from 'react';
import { Box, RotateCcw, Sun } from 'lucide-react';
import { MassingSimulationResult } from '@/lib/massingEngine';
import { PropertyType } from '@/types/analysis';

interface WebGLMassingViewerProps {
  sim: MassingSimulationResult;
  propertyType: PropertyType;
}

/** 부동산 유형별 Tripo 대표 3D GLB 모델 경로 매핑 */
function getModelPathForType(propertyType: PropertyType): string {
  switch (propertyType) {
    case 'officetel':
      return '/models/officetel.glb';
    case 'commercial':
      return '/models/commercial.glb';
    case 'factory_warehouse':
    case 'data_center':
      return '/models/industrial.glb';
    default:
      return '/models/apartment.glb';
  }
}

/**
 * Three.js 기반 360° 회전 및 시간대별 일조·음영 시뮬레이션 WebGL 3D 매스 뷰어
 */
export default function WebGLMassingViewer({
  sim,
  propertyType,
}: WebGLMassingViewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sunLightRef = useRef<{
    position: { set: (x: number, y: number, z: number) => void };
    color: { setHex: (hex: number) => void };
    intensity: number;
  } | null>(null);
  const controlsResetRef = useRef<(() => void) | null>(null);

  const [sunHour, setSunHour] = useState<number>(13); // 기본 오후 1시(13:00)
  const [viewMode, setViewMode] = useState<'massing' | 'glb'>('massing');
  const [glbAvailable, setGlbAvailable] = useState<boolean>(false);

  // 대표 .glb 파일 존재 여부 확인 (있을 때만 3D 에셋 프리뷰 토글 활성화)
  useEffect(() => {
    const path = getModelPathForType(propertyType);
    let active = true;
    fetch(path, { method: 'HEAD' })
      .then((res) => {
        if (active) setGlbAvailable(res.ok);
      })
      .catch(() => {
        if (active) setGlbAvailable(false);
      });
    return () => {
      active = false;
    };
  }, [propertyType]);

  // WebGL 씬 초기화 및 매스/GLB 렌더링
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
      const { GLTFLoader } = await import(
        'three/examples/jsm/loaders/GLTFLoader.js'
      );

      if (cancelled || !container) return;

      const width = container.clientWidth || 480;
      const height = 290;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#eef4f8');

      const camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 2000);
      camera.position.set(110, 95, 115);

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
      controls.maxPolarAngle = Math.PI / 2.05;
      controls.minDistance = 30;
      controls.maxDistance = 420;

      controlsResetRef.current = () => {
        camera.position.set(110, 95, 115);
        controls.target.set(0, 12, 0);
        controls.update();
      };

      // 주변광 + 태양광 (그림자)
      const ambient = new THREE.AmbientLight(0xffffff, 0.68);
      scene.add(ambient);

      const sunLight = new THREE.DirectionalLight(0xfff6e5, 1.45);
      sunLight.position.set(80, 130, 60);
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.width = 1024;
      sunLight.shadow.mapSize.height = 1024;
      sunLight.shadow.camera.near = 10;
      sunLight.shadow.camera.far = 420;
      const d = 140;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      scene.add(sunLight);
      sunLightRef.current = sunLight;

      // 지반 그리드
      const groundGeo = new THREE.PlaneGeometry(360, 360);
      const groundMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.95,
      });
      const ground = new THREE.Mesh(groundGeo, groundMat);
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      scene.add(ground);

      const grid = new THREE.GridHelper(320, 32, 0xcbd5e1, 0xdbeafe);
      grid.position.y = 0.05;
      scene.add(grid);

      if (viewMode === 'glb' && glbAvailable) {
        const loader = new GLTFLoader();
        loader.load(
          getModelPathForType(propertyType),
          (gltf) => {
            if (cancelled) return;
            const model = gltf.scene;
            const box = new THREE.Box3().setFromObject(model);
            const size = box.getSize(new THREE.Vector3());
            const maxDim = Math.max(size.x, size.y, size.z, 1);
            const scale = 75 / maxDim;
            model.scale.setScalar(scale);
            const scaledBox = new THREE.Box3().setFromObject(model);
            const center = scaledBox.getCenter(new THREE.Vector3());
            model.position.x -= center.x;
            model.position.z -= center.z;
            model.position.y -= scaledBox.min.y;
            model.traverse((child) => {
              const mesh = child as unknown as {
                isMesh?: boolean;
                castShadow?: boolean;
                receiveShadow?: boolean;
              };
              if (mesh.isMesh) {
                mesh.castShadow = true;
                mesh.receiveShadow = true;
              }
            });
            scene.add(model);
          },
          undefined,
          () => {}
        );
      } else {
        // 필지 경계 폴리곤 (녹색 반투명 대지 판)
        const targetPolys =
          sim.polygons && sim.polygons.length > 0 ? sim.polygons : [sim.polygon];
        for (const poly of targetPolys) {
          if (poly.length < 3) continue;
          const shape = new THREE.Shape();
          poly.forEach((p, idx) => {
            if (idx === 0) shape.moveTo(p.x, -p.y);
            else shape.lineTo(p.x, -p.y);
          });
          shape.closePath();

          const extrude = new THREE.ExtrudeGeometry(shape, {
            depth: 0.6,
            bevelEnabled: false,
          });
          const siteMat = new THREE.MeshStandardMaterial({
            color: 0xd1fae5,
            roughness: 0.8,
          });
          const siteMesh = new THREE.Mesh(extrude, siteMat);
          siteMesh.rotation.x = -Math.PI / 2;
          siteMesh.position.y = 0.08;
          siteMesh.receiveShadow = true;
          scene.add(siteMesh);
        }

        // 가설계 건물 블록 3D 매스 배치 (층고 3.0m 환산)
        const bMat = new THREE.MeshStandardMaterial({
          color: 0x059669,
          roughness: 0.45,
          metalness: 0.08,
        });
        const edgeMat = new THREE.LineBasicMaterial({ color: 0x064e3b });

        for (const b of sim.buildings) {
          const h = Math.max(4, b.floors * 2.8);
          const geo = new THREE.BoxGeometry(b.width, h, b.height);
          const mesh = new THREE.Mesh(geo, bMat);
          mesh.position.set(b.x + b.width / 2, h / 2 + 0.6, b.y + b.height / 2);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          scene.add(mesh);

          const edges = new THREE.EdgesGeometry(geo);
          const line = new THREE.LineSegments(edges, edgeMat);
          line.position.copy(mesh.position);
          scene.add(line);
        }
      }

      const animate = () => {
        if (cancelled) return;
        frameId = requestAnimationFrame(animate);
        controls.update();
        renderer.render(scene, camera);
      };
      animate();

      const handleResize = () => {
        if (!container) return;
        const nextW = container.clientWidth || 480;
        camera.aspect = nextW / height;
        camera.updateProjectionMatrix();
        renderer.setSize(nextW, height);
      };
      window.addEventListener('resize', handleResize);

      rendererCleanup = () => {
        window.removeEventListener('resize', handleResize);
        cancelAnimationFrame(frameId);
        controls.dispose();
        renderer.dispose();
      };
    }

    initThree();

    return () => {
      cancelled = true;
      if (rendererCleanup) rendererCleanup();
    };
  }, [sim, propertyType, viewMode, glbAvailable]);

  // 시간대별(6시~19시) 태양 방위각·고도 및 그림자 실시간 업데이트
  useEffect(() => {
    const sun = sunLightRef.current;
    if (!sun) return;
    const progress = (sunHour - 6) / 13; // 0 (일출) ~ 1 (일몰)
    const angle = progress * Math.PI; // 0 ~ PI
    const radius = 150;
    const x = -Math.cos(angle) * radius;
    const y = Math.max(18, Math.sin(angle) * radius);
    const z = 55 + Math.cos(angle) * 25;
    sun.position.set(x, y, z);

    if (sunHour <= 8 || sunHour >= 17) {
      sun.color.setHex(0xffd6a5); // 아침·저녁 노을빛
      sun.intensity = 1.15;
    } else {
      sun.color.setHex(0xfffbeb); // 주간 자연광
      sun.intensity = 1.5;
    }
  }, [sunHour]);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
          <Box className="h-3.5 w-3.5 text-emerald-600" />
          <span>360° 드래그 회전 · 휠/핀치 확대</span>
        </div>
        <div className="flex items-center gap-1.5">
          {glbAvailable && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setViewMode('massing')}
                className={`rounded-md px-2 py-0.5 transition ${
                  viewMode === 'massing'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600'
                }`}
              >
                가설계 매스
              </button>
              <button
                type="button"
                onClick={() => setViewMode('glb')}
                className={`rounded-md px-2 py-0.5 transition ${
                  viewMode === 'glb'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600'
                }`}
              >
                Tripo 3D 모델
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => controlsResetRef.current?.()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="h-3 w-3" />
            초기화
          </button>
        </div>
      </div>

      <div
        ref={mountRef}
        className="w-full h-[290px] rounded-xl border border-slate-200 bg-slate-100 overflow-hidden cursor-grab active:cursor-grabbing"
      />

      {/* 시간대별 일조·음영 슬라이더 */}
      <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 px-3 py-2 flex flex-col sm:flex-row sm:items-center gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 shrink-0">
          <Sun className="h-3.5 w-3.5 text-amber-600" />
          <span>일조·그림자 시뮬레이션 ({sunHour}:00)</span>
        </div>
        <input
          type="range"
          min={6}
          max={19}
          step={1}
          value={sunHour}
          onChange={(e) => setSunHour(Number(e.target.value))}
          className="flex-1 accent-amber-500 h-1.5 cursor-pointer"
        />
        <span className="text-[11px] font-semibold text-amber-800 shrink-0 tabular-nums">
          {sunHour < 10 ? '오전 동향채광' : sunHour <= 15 ? '정남향 주간일조' : '오후 서향음영'}
        </span>
      </div>
    </div>
  );
}
