'use client';

import { useEffect, useRef, useState } from 'react';
import { Building2, Home } from 'lucide-react';

interface Mini3DAssetPreviewProps {
  /** public/models/ 내 Tripo GLB 경로 */
  modelPath: string;
  /** 배경/조명 테마 톤 ('sky' = 개인용, 'emerald' = 기업·개발자용) */
  tone: 'sky' | 'emerald';
  /** 캔버스 높이 (px) */
  height?: number;
}

/**
 * Tripo Studio 3D 에셋(.glb)을 가볍게 로드해 부드럽게 회전시켜 보여주는 미니 WebGL 프리뷰
 */
export default function Mini3DAssetPreview({
  modelPath,
  tone,
  height = 116,
}: Mini3DAssetPreviewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;
    let frameId = 0;
    let cleanup: (() => void) | null = null;

    async function init() {
      try {
        const THREE = await import('three');
        const { GLTFLoader } = await import(
          'three/examples/jsm/loaders/GLTFLoader.js'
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
        camera.position.set(0, 2.2, 5.2);
        camera.lookAt(0, 0.6, 0);

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setSize(w, h);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        container.innerHTML = '';
        container.appendChild(renderer.domElement);

        const ambient = new THREE.AmbientLight(0xffffff, 1.15);
        scene.add(ambient);

        const keyLight = new THREE.DirectionalLight(
          tone === 'sky' ? 0xe0f2fe : 0xd1fae5,
          1.8
        );
        keyLight.position.set(4, 6, 5);
        scene.add(keyLight);

        const rimLight = new THREE.DirectionalLight(0xffffff, 0.9);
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
            const box = new THREE.Box3().setFromObject(model);
            const size = box.getSize(new THREE.Vector3());
            const maxDim = Math.max(size.x, size.y, size.z, 0.1);
            const scale = 2.6 / maxDim;
            model.scale.setScalar(scale);

            const scaledBox = new THREE.Box3().setFromObject(model);
            const center = scaledBox.getCenter(new THREE.Vector3());
            model.position.x -= center.x;
            model.position.z -= center.z;
            model.position.y -= scaledBox.min.y + 0.15;

            pivot = new THREE.Group();
            pivot.add(model);
            scene.add(pivot);
            setLoaded(true);
          },
          undefined,
          () => {
            if (!cancelled) setLoaded(false);
          }
        );

        const animate = () => {
          if (cancelled) return;
          frameId = requestAnimationFrame(animate);
          if (pivot) {
            pivot.rotation.y += 0.008;
          }
          renderer.render(scene, camera);
        };
        animate();

        cleanup = () => {
          cancelAnimationFrame(frameId);
          renderer.dispose();
        };
      } catch {
        if (!cancelled) setLoaded(false);
      }
    }

    init();

    return () => {
      cancelled = true;
      if (cleanup) cleanup();
    };
  }, [modelPath, tone, height]);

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
      {!loaded && (
        <div className="absolute inset-0 flex items-center justify-center">
          {tone === 'sky' ? (
            <Home className="h-9 w-9 text-sky-500/80 animate-pulse" />
          ) : (
            <Building2 className="h-9 w-9 text-emerald-600/80 animate-pulse" />
          )}
        </div>
      )}
      <span
        className={`pointer-events-none absolute top-2 right-2 rounded-full px-2 py-0.5 text-[9px] font-extrabold ${
          tone === 'sky'
            ? 'bg-sky-100 text-sky-700'
            : 'bg-emerald-100 text-emerald-700'
        }`}
      >
        3D 프리뷰
      </span>
    </div>
  );
}
