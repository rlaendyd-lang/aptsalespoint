'use client';

import { useEffect, useRef } from 'react';

// 백그라운드 비활성 유지 한도: 10분 (600,000ms)
const BACKGROUND_REFRESH_THRESHOLD_MS = 10 * 60 * 1000;
const STORAGE_KEY = 'land_insight_hidden_at';

/**
 * 스마트폰 홈 화면 이동 또는 백그라운드 전환 시 불필요한 백그라운드 동작을 멈추고,
 * 10분 이상 복귀하지 않았다가 다시 앱을 열면 자동으로 페이지를 새로고침하는 전역 가드입니다.
 */
export default function BackgroundRefreshGuard() {
  const hiddenAtRef = useRef<number | null>(null);

  useEffect(() => {
    // 백그라운드 진입 시각 기록
    const markHidden = () => {
      if (hiddenAtRef.current !== null) return;
      const now = Date.now();
      hiddenAtRef.current = now;
      try {
        sessionStorage.setItem(STORAGE_KEY, String(now));
      } catch {
        // 프라이빗 브라우징 등 스토리지 접근 불가 환경 무시
      }

      // 백그라운드 진입 시 음성 합성 등 활성 미디어 즉시 중단
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // 무시
        }
      }
      window.dispatchEvent(new CustomEvent('app:enter-background'));
    };

    // 포그라운드 복귀 시 10분 이상 경과 여부 확인 후 자동 새로고침
    const checkAndRefreshIfExpired = () => {
      if (document.visibilityState === 'hidden') return;

      let hiddenAt = hiddenAtRef.current;
      if (hiddenAt === null) {
        try {
          const saved = sessionStorage.getItem(STORAGE_KEY);
          if (saved) {
            const parsed = Number(saved);
            if (Number.isFinite(parsed) && parsed > 0) hiddenAt = parsed;
          }
        } catch {
          // 무시
        }
      }

      if (hiddenAt !== null) {
        const elapsedMs = Date.now() - hiddenAt;
        if (elapsedMs >= BACKGROUND_REFRESH_THRESHOLD_MS) {
          try {
            sessionStorage.removeItem(STORAGE_KEY);
          } catch {
            // 무시
          }
          window.location.reload();
          return;
        }
      }

      // 10분 미만 복귀 시 기록 초기화
      hiddenAtRef.current = null;
      try {
        sessionStorage.removeItem(STORAGE_KEY);
      } catch {
        // 무시
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        markHidden();
      } else {
        checkAndRefreshIfExpired();
      }
    };

    const handlePageHide = () => {
      markHidden();
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      // 모바일 브라우저 bfcache 복원 포함 복귀 시 경과 시간 검사
      if (event.persisted || document.visibilityState === 'visible') {
        checkAndRefreshIfExpired();
      }
    };

    const handleFocus = () => {
      checkAndRefreshIfExpired();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('focus', handleFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  return null;
}
