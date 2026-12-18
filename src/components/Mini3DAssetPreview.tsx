'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { Building2, Home } from 'lucide-react';

interface Mini3DAssetPreviewProps {
  /** public/models/ 내 Tripo GLB 경로 */
  modelPath: string;
  /** 배경/조명 테마 톤 ('sky' = 개인용, 'emerald' = 기업·개발자용) */
  tone: 'sky' | 'emerald';
  /** 캔버스 높이 (px) */
  height?: number;
  /** 시간대별 일조 각도 (0=오전9시, 1=정오12시, 2=오후4시) */
  sunSlot?: number;
}

const SUN_SLOT_PRESETS = [
  { pos: [6.5, 4.5, 3.0] as const, color: 0xfff3d6, intensity: 2.0 },
  { pos: [0.6, 8.5, 4.2] as const, color: 0xffffff, intensity: 2.2 },
  { pos: [-6.5, 4.0, 2.5] as const, color: 0xffd2a6, intensity: 1.9 },
];

/**
 * Tripo Studio 3D 에셋(.glb)을 로드해 시간대별 일조 방향과 마우스/터치 회전을 지원하는 3D 프리뷰
 */
export default function Mini3DAssetPreview({
  modelPath,
  tone,
  height = 116,
  sunSlot,
}: Mini3DAssetPreviewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [loadPercent, setLoadPercent] = useState(0);
  // GLB 재다운로드 없이 시간대 조명만 갱신하기 위한 ref
  const keyLightRef = useRef<{
    position: { set: (x: number, y: number, z: number) => void };
    color: { setHex: (hex: number) => void };
    intensity: number;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;
    let frameId = 0;
    let cleanup: (() => void) | null = null;
    setLoaded(false);
    setHasError(false);
    setLoadPercent(0);

    async function init() {
      try {
        const THREE = await import('three');
        const { GLTFLoader } = await import(
          'three/examples/jsm/loaders/GLTFLoader.js'
        );
        const { OrbitControls } = await import(
          'three/examples/jsm/controls/OrbitControls.js'
        );
        const { MeshoptDecoder } = await import(
          'three/examples/jsm/libs/meshopt_decoder.module.js'
        );
        await MeshoptDecoder.ready;
        if (cancelled || !container) return;

        const w = container.clientWidth || 220;
        const h = height;

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 200);
        camera.position.set(0, 2.35, 5.9);
        camera.lookAt(0, 0.45, 0);

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setSize(w, h);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.shadowMap.enabled = true;
        container.innerHTML = '';
        container.appendChild(renderer.domElement);

        // 일조 모드(sunSlot)일 때 그림자 투영을 위한 원형 지반(receiveShadow) 추가
        if (sunSlot !== undefined) {
          const groundGeo = new THREE.CircleGeometry(3.4, 48);
          const groundMat = new THREE.MeshStandardMaterial({
            color: tone === 'sky' ? 0xe0f2fe : 0xd1fae5,
            roughness: 0.92,
          });
          const groundMesh = new THREE.Mesh(groundGeo, groundMat);
          groundMesh.rotation.x = -Math.PI / 2;
          groundMesh.position.y = -0.35;
          groundMesh.receiveShadow = true;
          scene.add(groundMesh);
        }

        // 모바일 세로 스크롤 간섭 차단을 위해 줌·팬 비활성화, 회전만 허용
        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableZoom = false;
        controls.enablePan = false;
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.target.set(0, 0.45, 0);

        const ambient = new THREE.AmbientLight(0xffffff, 1.05);
        scene.add(ambient);

        const initPreset = SUN_SLOT_PRESETS[sunSlot ?? 1] ?? SUN_SLOT_PRESETS[1];
        const keyLight = new THREE.DirectionalLight(
          sunSlot !== undefined
            ? initPreset.color
            : tone === 'sky'
            ? 0xe0f2fe
            : 0xd1fae5,
          sunSlot !== undefined ? initPreset.intensity : 1.8
        );
        keyLight.position.set(initPreset.pos[0], initPreset.pos[1], initPreset.pos[2]);
        keyLight.castShadow = true;
        scene.add(keyLight);
        keyLightRef.current = keyLight;

        const rimLight = new THREE.DirectionalLight(0xffffff, 0.8);
        rimLight.position.set(-4, 3, -3);
        scene.add(rimLight);

        const loader = new GLTFLoader();
        loader.setMeshoptDecoder(MeshoptDecoder);
        let pivot: InstanceType<typeof THREE.Group> | null = null;

        loader.load(
          modelPath,
          (gltf) => {
            if (cancelled) return;
            const model = gltf.scene;
            model.traverse((obj) => {
              const mesh = obj as { isMesh?: boolean; castShadow?: boolean; receiveShadow?: boolean };
              if (mesh.isMesh) {
                mesh.castShadow = true;
                mesh.receiveShadow = true;
              }
            });

            const box = new THREE.Box3().setFromObject(model);
            const size = box.getSize(new THREE.Vector3());
            const maxDim = Math.max(size.x, size.y, size.z, 0.1);
            // 좁은 카드 높이(180px)에서도 상단 지붕이 잘리지 않도록 여유 스케일 적용
            const scale = 1.95 / maxDim;
            model.scale.setScalar(scale);

            const scaledBox = new THREE.Box3().setFromObject(model);
            const center = scaledBox.getCenter(new THREE.Vector3());
            model.position.x -= center.x;
            model.position.z -= center.z;
            model.position.y -= scaledBox.min.y + 0.35;

            pivot = new THREE.Group();
            pivot.add(model);
            scene.add(pivot);
            setLoadPercent(100);
            setLoaded(true);
          },
          (xhr) => {
            if (!cancelled && xhr.total > 0) {
              setLoadPercent(Math.min(99, Math.round((xhr.loaded / xhr.total) * 100)));
            }
          },
          () => {
            if (!cancelled) setLoaded(false);
          }
        );

        const animate = () => {
          if (cancelled) return;
          frameId = requestAnimationFrame(animate);
          if (pivot && sunSlot === undefined) {
            pivot.rotation.y += 0.008;
          }
          controls.update();
          renderer.render(scene, camera);
        };
        animate();

        cleanup = () => {
          cancelAnimationFrame(frameId);
          controls.dispose();
          keyLightRef.current = null;
          // GPU 메모리 누수 방지를 위해 Geometry·Material·Texture 완전 해제
          scene.traverse((obj) => {
            const mesh = obj as {
              geometry?: { dispose: () => void };
              material?: unknown;
            };
            if (mesh.geometry) mesh.geometry.dispose();
            const mats = Array.isArray(mesh.material)
              ? mesh.material
              : mesh.material
              ? [mesh.material]
              : [];
            for (const mat of mats) {
              if (!mat || typeof mat !== 'object') continue;
              const rec = mat as Record<string, unknown>;
              for (const val of Object.values(rec)) {
                if (val && typeof val === 'object' && 'isTexture' in val && typeof (val as { dispose?: () => void }).dispose === 'function') {
                  (val as unknown as { dispose: () => void }).dispose();
                }
              }
              if (typeof (mat as { dispose?: () => void }).dispose === 'function') {
                (mat as { dispose: () => void }).dispose();
              }
            }
          });
          renderer.dispose();
          if (container) container.innerHTML = '';
        };
      } catch {
        if (!cancelled) {
          setLoaded(false);
          setHasError(true);
        }
      }
    }

    init();

    return () => {
      cancelled = true;
      if (cleanup) cleanup();
    };
    // GLB 재로드는 modelPath/tone/height 변경 시에만 수행 (sunSlot은 아래 useEffect에서 조명만 갱신)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelPath, tone, height]);

  // 시간대 버튼 변경 시 GLB 재로드 없이 태양광 각도·색온도만 즉시 전환
  useEffect(() => {
    if (sunSlot === undefined || !keyLightRef.current) return;
    const preset = SUN_SLOT_PRESETS[sunSlot] ?? SUN_SLOT_PRESETS[1];
    keyLightRef.current.position.set(preset.pos[0], preset.pos[1], preset.pos[2]);
    keyLightRef.current.color.setHex(preset.color);
    keyLightRef.current.intensity = preset.intensity;
  }, [sunSlot]);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border ${
        tone === 'sky'
          ? 'border-sky-100 bg-gradient-to-b from-sky-50/90 to-white'
          : 'border-emerald-100 bg-gradient-to-b from-emerald-50/90 to-white'
      }`}
      style={{ height }}
    >
      <div ref={mountRef} className="w-full h-full" />
      {!loaded && !hasError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
          {tone === 'sky' ? (
            <Home className="h-8 w-8 text-sky-500/80 animate-pulse" />
          ) : (
            <Building2 className="h-8 w-8 text-emerald-600/80 animate-pulse" />
          )}
          {loadPercent > 0 && (
            <span className="text-[10px] font-bold text-slate-500 tabular-nums">
              3D 로딩 {loadPercent}%
            </span>
          )}
        </div>
      )}
      {hasError && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-50">
          <Image
            src={
              modelPath.includes('commercial')
                ? '/assets/commercial-tower-3d.jpg'
                : modelPath.includes('industrial')
                ? '/assets/hero-building-3d.jpg'
                : '/assets/apt-complex-3d.jpg'
            }
            alt="3D 건물 미리보기 대체 이미지"
            fill
            className="object-cover opacity-90"
          />
          <span className="relative z-10 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-bold text-slate-700 shadow-sm">
            3D 이미지 대체 보기
          </span>
        </div>
      )}
      <span
        className={`pointer-events-none absolute top-2 right-2 rounded-full px-2 py-0.5 text-[9px] font-extrabold ${
          tone === 'sky'
            ? 'bg-sky-100 text-sky-700'
            : 'bg-emerald-100 text-emerald-700'
        }`}
      >
        {sunSlot !== undefined ? '드래그 회전 · 3D 일조' : '3D 프리뷰'}
      </span>
    </div>
  );
}
