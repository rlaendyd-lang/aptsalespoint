'use client';

import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, X } from 'lucide-react';

// 로테이션 재생할 프로모 영상 목록 (1.mp4 ~ 5.mp4 순환)
const PROMO_VIDEOS = [
  { src: '/promo/1.mp4', label: '시행사·디벨로퍼 편' },
  { src: '/promo/2.mp4', label: '공인중개사·컨설턴트 편' },
  { src: '/promo/3.mp4', label: '건축주·지주 편' },
  { src: '/promo/4.mp4', label: '기업·산업단지 편' },
  { src: '/promo/5.mp4', label: 'PF 심사·투자자 편' },
] as const;

const PROMO_ROTATION_KEY = 'land_insight_promo_idx';

/**
 * 사용키 인증 후 메인 화면 진입 시 1~5번 광고 영상을 매번 로테이션으로 1편씩 재생하는 팝업입니다.
 * 원치 않으면 우측 상단 닫기(X) 또는 하단 '광고 닫고 바로 시작하기' 버튼으로 즉시 닫을 수 있습니다.
 */
export default function PromoSplashModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [videoIndex, setVideoIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // 앱(메인 화면) 최초 마운트 시 다음 로테이션 영상 번호를 결정하고 팝업 표시
  useEffect(() => {
    let nextIdx = 0;
    try {
      const saved = localStorage.getItem(PROMO_ROTATION_KEY);
      if (saved !== null) {
        const parsed = Number(saved);
        if (Number.isInteger(parsed) && parsed >= 0 && parsed < PROMO_VIDEOS.length) {
          nextIdx = (parsed + 1) % PROMO_VIDEOS.length;
        }
      }
      localStorage.setItem(PROMO_ROTATION_KEY, String(nextIdx));
    } catch {
      // 스토리지 접근 불가 환경에서는 0번 기본 재생
    }

    setVideoIndex(nextIdx);
    setIsOpen(true);
  }, []);

  // 백그라운드로 나가면 광고 영상도 일시정지
  useEffect(() => {
    if (!isOpen) return;
    const pauseVideo = () => {
      if (videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') pauseVideo();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('app:enter-background', pauseVideo);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('app:enter-background', pauseVideo);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const activeVideo = PROMO_VIDEOS[videoIndex];

  const handleClose = () => {
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
    setIsOpen(false);
  };

  const toggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (videoRef.current) {
      videoRef.current.muted = nextMuted;
      if (videoRef.current.paused) {
        videoRef.current.play().catch(() => {});
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="랜드 인사이트 소개 영상"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 print:hidden"
    >
      <div className="relative w-full max-w-[360px] rounded-3xl border border-slate-700/60 bg-slate-900 p-3 shadow-2xl">
        {/* 상단 배지 및 닫기 버튼 */}
        <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
            랜드 인사이트 · {activeVideo.label} ({videoIndex + 1}/{PROMO_VIDEOS.length})
          </span>
          <button
            type="button"
            onClick={handleClose}
            aria-label="광고 닫기"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 세로형 영상 플레이어 */}
        <div className="relative w-full overflow-hidden rounded-2xl bg-black aspect-[9/16] max-h-[68dvh] mx-auto">
          <video
            ref={videoRef}
            key={activeVideo.src}
            src={activeVideo.src}
            autoPlay
            muted={isMuted}
            playsInline
            preload="auto"
            onEnded={handleClose}
            onError={handleClose}
            className="h-full w-full object-contain"
          />

          {/* 소리 켜기/끄기 버튼 */}
          <button
            type="button"
            onClick={toggleMute}
            className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-slate-950/75 border border-white/20 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-md hover:bg-slate-900 transition"
          >
            {isMuted ? (
              <>
                <VolumeX className="h-3.5 w-3.5 text-amber-300" />
                소리 켜기
              </>
            ) : (
              <>
                <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
                소리 끄기
              </>
            )}
          </button>
        </div>

        {/* 하단 큰 닫기 버튼 (시니어 친화) */}
        <button
          type="button"
          onClick={handleClose}
          className="mt-3 w-full min-h-[44px] rounded-xl bg-white text-slate-900 text-sm font-extrabold hover:bg-slate-100 active:scale-[0.99] transition"
        >
          닫고 바로 시작하기
        </button>
      </div>
    </div>
  );
}
