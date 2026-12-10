'use client';

import { FormEvent, useState } from 'react';
import { Lock, ArrowRight, ShieldCheck, AlertCircle, KeyRound } from 'lucide-react';

/**
 * 허가된 사용자만 5자리 사용키를 입력해 서비스에 입장할 수 있는 전용 인증 페이지입니다.
 */
export default function AccessPage() {
  const [accessKey, setAccessKey] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // 영문 대문자·숫자 5자리만 입력되도록 정규화합니다.
  const handleKeyChange = (value: string) => {
    const cleaned = value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 5);
    setAccessKey(cleaned);
    if (errorMsg) setErrorMsg(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (accessKey.length !== 5) {
      setErrorMsg('사용키 5자리(영문·숫자 조합)를 모두 입력해 주세요.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/auth/verify-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: accessKey }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        setErrorMsg(
          data.error || '사용키가 올바르지 않습니다. 다시 확인해 주세요.'
        );
        setIsSubmitting(false);
        return;
      }

      // 쿠키가 서버 미들웨어에 즉시 반영되도록 전체 페이지 이동으로 메인 화면에 진입합니다.
      window.location.href = '/';
    } catch {
      setErrorMsg('네트워크 연결을 확인한 뒤 다시 시도해 주세요.');
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#0F172A] text-slate-100 flex items-center justify-center px-4 py-10 relative overflow-hidden">
      {/* 은은한 배경 그라데이션 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(16,185,129,0.12),_transparent_55%)]"
      />

      <div className="relative z-10 w-full max-w-md rounded-3xl border border-slate-700/80 bg-slate-900/90 p-7 sm:p-9 shadow-2xl backdrop-blur-md">
        {/* 상단 브랜드 배지 */}
        <div className="flex flex-col items-center text-center mb-7">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 shadow-inner">
            <Lock className="h-7 w-7" />
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300 mb-3">
            <ShieldCheck className="h-3.5 w-3.5" />
            허가된 사용자 전용 서비스
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            랜드 인사이트
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-300 leading-relaxed">
            전달받으신 <strong className="text-emerald-300 font-semibold">5자리 사용키</strong>를
            입력하시면 바로 이용하실 수 있습니다.
          </p>
        </div>

        {/* 사용키 입력 폼 */}
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="access-key-input"
              className="block text-sm font-semibold text-slate-200 mb-2"
            >
              사용키 (영문·숫자 5자리)
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
              <input
                id="access-key-input"
                type="text"
                inputMode="text"
                autoCapitalize="characters"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                maxLength={5}
                value={accessKey}
                onChange={(e) => handleKeyChange(e.target.value)}
                placeholder="예: A1B2C"
                autoFocus
                className="w-full rounded-2xl border-2 border-slate-700 bg-slate-950/80 py-4 pl-12 pr-4 text-center text-2xl sm:text-3xl font-bold tracking-[0.35em] text-white placeholder:text-slate-600 placeholder:tracking-normal placeholder:text-base focus:border-emerald-400 focus:outline-none focus:ring-4 focus:ring-emerald-500/20 transition"
              />
            </div>
            <p className="mt-2 text-xs text-slate-400 text-center">
              영문 소문자로 입력하셔도 자동으로 대문자로 변환됩니다.
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
            >
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-400 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || accessKey.length < 5}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400 px-6 py-4 text-base sm:text-lg font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition cursor-pointer disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <span>사용키 확인 중...</span>
            ) : (
              <>
                <span>서비스 입장하기</span>
                <ArrowRight className="h-5 w-5" />
              </>
            )}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-800 text-center text-xs text-slate-400 space-y-1">
          <p>발급받으신 사용키(영구 또는 7일 이용권)에 따라 이용 기간이 자동 적용됩니다.</p>
          <p>사용키를 분실하셨거나 추가 발급이 필요하시면 관리자에게 문의해 주세요.</p>
        </div>
      </div>
    </main>
  );
}
