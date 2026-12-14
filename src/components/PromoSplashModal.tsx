'use client';

import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, X } from 'lucide-react';

// 로테이션 재생할 프로모 영상 목록 (1.mp4 ~ 5.mp4 순환) 및 타깃별 엔드카드 슬로건
const PROMO_VIDEOS = [
  {
    src: '/promo/1.mp4',
    label: '시행사·디벨로퍼 편',
    tagline: '지번 하나로 가설계부터 PF 이자까지 5분 검증',
  },
  {
    src: '/promo/2.mp4',
    label: '공인중개사·컨설턴트 편',
    tagline: '말이 아닌 데이터로 계약을 부르는 브리핑',
  },
  {
    src: '/promo/3.mp4',
    label: '건축주·지주 편',
    tagline: '남 말만 믿지 않고 직접 확인하는 내 땅의 진짜 가치',
  },
  {
    src: '/promo/4.mp4',
    label: '기업·산업단지 편',
    tagline: '공장·물류·데이터센터 전용 입지·정책자금 AI',
  },
  {
    src: '/promo/5.mp4',
    label: 'PF 심사·투자자 편',
    tagline: '실거래·경매 감정가로 거품을 걷어내는 냉정한 기준',
  },
] as const;

const PROMO_ROTATION_KEY = 'land_insight_promo_idx';
const PROMO_HIDE_TODAY_KEY = 'land_insight_promo_hide_date';

/** 오늘 날짜 문자열(YYYY-MM-DD) 반환 (한국 표준시 기준) */
function getTodayDateKey(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Seoul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}

/**
 * 사용키 인증 후 메인 화면 진입 시 1~5번 광고 영상을 매번 로테이션으로 1편씩 재생하는 팝업입니다.
 * 재생 중에는 공식 로고 워터마크를 띄우고, 종료 2.2초 전부터는 선명한 공식 로고 엔드카드로 자연스럽게 덮어 브랜드 완성도를 높입니다.
 */
interface PromoSplashModalProps {
  onFinish?: () => void;
}

export default function PromoSplashModal({ onFinish }: PromoSplashModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [videoIndex, setVideoIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [showEndCard, setShowEndCard] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  // 앱(메인 화면) 최초 마운트 시 '오늘 하루 보지 않기' 여부 확인 후 로테이션 영상 번호 결정 및 팝업 표시
  useEffect(() => {
    try {
      const hiddenDate = localStorage.getItem(PROMO_HIDE_TODAY_KEY);
      if (hiddenDate === getTodayDateKey()) {
        onFinishRef.current?.();
        return;
      }
    } catch {
      // 스토리지 접근 불가 환경에서는 기본 표시
    }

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
    setShowEndCard(false);
    setIsOpen(true);

    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  // 모달이 열려 있는 동안 뒤쪽 화면 스크롤 잠금
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  // 팝업이 열리면 먼저 소리 있는 재생을 시도하고, 브라우저 정책상 차단될 때만 음소거 재생으로 자동 전환
  useEffect(() => {
    if (!isOpen) return;
    const vid = videoRef.current;
    if (!vid) return;

    let cancelled = false;
    const tryPlayWithSound = async () => {
      try {
        vid.muted = false;
        await vid.play();
        if (!cancelled) setIsMuted(false);
      } catch {
        // 모바일 사파리/크롬 등 사용자 제스처 전 소리 자동재생이 막힌 경우 음소거 폴백으로 즉시 재생
        if (cancelled) return;
        vid.muted = true;
        setIsMuted(true);
        vid.play().catch(() => {});
      }
    };
    tryPlayWithSound();

    return () => {
      cancelled = true;
    };
  }, [isOpen, videoIndex]);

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
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
    setIsOpen(false);
    onFinishRef.current?.();
  };

  const handleHideToday = () => {
    try {
      localStorage.setItem(PROMO_HIDE_TODAY_KEY, getTodayDateKey());
    } catch {
      // 무시
    }
    handleClose();
  };

  // 영상 종료 2.2초 전부터 선명한 공식 로고 엔드카드 오버레이를 페이드인
  const handleTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid || !Number.isFinite(vid.duration) || vid.duration <= 0) return;
    const remaining = vid.duration - vid.currentTime;
    if (remaining <= 2.2 && !showEndCard) {
      setShowEndCard(true);
    }
  };

  // 영상이 끝나면 공식 로고 엔드카드를 1.3초간 여운 있게 보여준 뒤 자동 닫기
  const handleVideoEnded = () => {
    setShowEndCard(true);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setIsOpen(false);
    }, 1300);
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

        {/* 세로형 영상 플레이어 + 상시 워터마크 + 엔딩 공식 로고 엔드카드 */}
        <div className="relative w-full overflow-hidden rounded-2xl bg-black aspect-[9/16] max-h-[68dvh] mx-auto">
          <video
            ref={videoRef}
            key={activeVideo.src}
            src={activeVideo.src}
            poster="/assets/hero-building-3d.jpg"
            playsInline
            preload="auto"
            onClick={() => {
              if (isMuted) toggleMute();
            }}
            onTimeUpdate={handleTimeUpdate}
            onEnded={handleVideoEnded}
            onError={handleClose}
            className="h-full w-full object-contain cursor-pointer"
          />

          {/* 재생 중 좌측 상단 공식 로고 워터마크 */}
          <div
            className={`pointer-events-none absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-slate-950/65 border border-white/15 px-2.5 py-1 backdrop-blur-md transition-opacity duration-300 ${
              showEndCard ? 'opacity-0' : 'opacity-100'
            }`}
          >
            <div className="h-5 w-5 overflow-hidden rounded-md shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/brand-logo.jpg"
                alt="랜드 인사이트 로고"
                className="h-full w-full object-cover scale-[1.08]"
              />
            </div>
            <span className="text-[11px] font-extrabold tracking-tight text-white">
              랜드 인사이트
            </span>
          </div>

          {/* 종료 2.2초 전부터 페이드인되는 선명한 공식 로고 엔드카드 */}
          <div
            className={`pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-slate-950/95 via-slate-900/95 to-emerald-950/95 px-6 text-center transition-opacity duration-500 ${
              showEndCard ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <div className="mb-4 h-24 w-24 overflow-hidden rounded-[26px] border-2 border-emerald-400/40 shadow-[0_0_35px_rgba(16,185,129,0.35)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/brand-logo.jpg"
                alt="랜드 인사이트 공식 로고"
                className="h-full w-full object-cover scale-[1.08]"
              />
            </div>
            <span className="inline-flex items-center rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-0.5 text-[11px] font-bold text-emerald-300 mb-2">
              {activeVideo.label}
            </span>
            <h2 className="text-2xl font-black tracking-tight text-white">
              랜드 인사이트
            </h2>
            <p className="mt-2 text-sm font-semibold text-slate-200 leading-snug break-keep">
              {activeVideo.tagline}
            </p>
          </div>

          {/* 소리 켜기/끄기 버튼 (엔드카드 표시 전까지만 노출) */}
          {!showEndCard && (
            <button
              type="button"
              onClick={toggleMute}
              className={`z-10 absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold backdrop-blur-md transition ${
                isMuted
                  ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-lg animate-pulse'
                  : 'bg-slate-950/75 text-white border-white/20 hover:bg-slate-900'
              }`}
            >
              {isMuted ? (
                <>
                  <VolumeX className="h-3.5 w-3.5" />
                  터치해서 소리 켜기
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
                  소리 끄기
                </>
              )}
            </button>
          )}
        </div>

        {/* 하단 닫기 · 오늘 하루 보지 않기 버튼 */}
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleHideToday}
            className="w-full min-h-[44px] rounded-xl border border-white/25 bg-slate-900/80 text-slate-200 text-xs sm:text-sm font-bold hover:bg-slate-800 active:scale-[0.99] transition"
          >
            오늘은 더 이상 보지 않기
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="w-full min-h-[44px] rounded-xl bg-white text-slate-900 text-xs sm:text-sm font-extrabold hover:bg-slate-100 active:scale-[0.99] transition"
          >
            닫고 바로 시작하기
          </button>
        </div>
      </div>
    </div>
  );
}
