'use client';

import { useEffect } from 'react';

/**
 * 프로덕션 환경에서 무단 소스 보기, 개발자 도구 단축키 및 우클릭 검사를 방어하는 보안 가드
 */
export default function SecurityShield() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;

    const handleContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      e.preventDefault();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toUpperCase();
      // F12 차단
      if (e.key === 'F12') {
        e.preventDefault();
        return;
      }
      // Ctrl+Shift+I / J / C (Windows/Linux) 또는 Cmd+Option+I / J / C (macOS)
      if ((e.ctrlKey && e.shiftKey && ['I', 'J', 'C'].includes(key)) ||
          (e.metaKey && e.altKey && ['I', 'J', 'C'].includes(key))) {
        e.preventDefault();
        return;
      }
      // Ctrl+U / Cmd+Option+U (소스 보기) 및 Ctrl+S / Cmd+S (페이지 저장)
      if (
        (e.ctrlKey && ['U', 'S'].includes(key)) ||
        (e.metaKey && e.altKey && key === 'U') ||
        (e.metaKey && key === 'S')
      ) {
        e.preventDefault();
      }
    };

    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return null;
}
